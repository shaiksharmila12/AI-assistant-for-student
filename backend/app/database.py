"""MongoDB-backed persistence compatibility for the existing application."""

from datetime import datetime, timezone
from functools import lru_cache
from typing import Iterable

from pymongo import MongoClient
from sqlalchemy.orm import DeclarativeBase
from sqlalchemy.inspection import inspect
from sqlalchemy.sql.elements import UnaryExpression
from sqlalchemy.sql.expression import BooleanClauseList

from app.config import get_settings


settings = get_settings()


class Base(DeclarativeBase):
    pass


def joinedload(_attribute):
    return None


class OrClause:
    def __init__(self, clauses):
        self.clauses = clauses


def or_(*clauses):
    return OrClause(clauses)


def _column_key(expression):
    left = getattr(expression, "left", None)
    return getattr(left, "key", None) or getattr(left, "name", None)


def _expression_value(expression):
    expression_type = expression.__class__.__name__
    if expression_type == "True_":
        return True
    if expression_type == "False_":
        return False
    right = getattr(expression, "right", None)
    if right is not None and right.__class__.__name__ in ("True_", "False_"):
        return right.__class__.__name__ == "True_"
    if hasattr(right, "value"):
        return right.value
    return getattr(expression, "value", None)


def _operator_name(expression):
    operator = getattr(expression, "operator", None)
    return getattr(operator, "__name__", str(operator))


def _matches_expression(document, expression):
    if isinstance(expression, OrClause):
        return any(_matches_expression(document, clause) for clause in expression.clauses)
    if isinstance(expression, BooleanClauseList):
        clauses = list(expression.clauses)
        operator_text = str(getattr(expression, "operator", ""))
        if "or_" in operator_text or "or" in operator_text:
            return any(_matches_expression(document, clause) for clause in clauses)
        return all(_matches_expression(document, clause) for clause in clauses)

    key = _column_key(expression)
    if not key:
        return True
    actual = document.get(key)
    value = _expression_value(expression)
    operator = _operator_name(expression)

    if operator in ("eq", "is", "is_"):
        if value is None:
            return actual is None
        return actual == value
    if operator in ("ne", "is_not", "is_not"):
        if value is None:
            return actual is not None
        return actual != value
    if isinstance(actual, datetime) and isinstance(value, datetime):
        if actual.tzinfo is None and value.tzinfo is not None:
            actual = actual.replace(tzinfo=timezone.utc)
        elif actual.tzinfo is not None and value.tzinfo is None:
            value = value.replace(tzinfo=timezone.utc)
    if operator in ("lt",):
        return actual is not None and actual < value
    if operator in ("le",):
        return actual is not None and actual <= value
    if operator in ("gt",):
        return actual is not None and actual > value
    if operator in ("ge",):
        return actual is not None and actual >= value
    if "in" in operator:
        values = value if isinstance(value, (list, tuple, set)) else [value]
        return actual in values
    return True


class MongoQuery:
    def __init__(self, session, entities):
        self.session = session
        entities = entities if isinstance(entities, (tuple, list)) else (entities,)
        self.column = entities[0] if hasattr(entities[0], "table") else None
        self.model = entities[0] if hasattr(entities[0], "__tablename__") else (
            entities[0].table.columns if hasattr(entities[0], "table") else None
        )
        if hasattr(entities[0], "table") and hasattr(entities[0].table, "name"):
            self.model = next(
                (mapper.class_ for mapper in Base.registry.mappers
                 if mapper.class_.__tablename__ == entities[0].table.name),
                None,
            )
        self.filters = []
        self.ordering = []
        self.limit_value = None
        self.joined = []

    def options(self, *_options):
        return self

    def join(self, model):
        self.joined.append(model)
        return self

    def filter(self, *clauses):
        self.filters.extend(clauses)
        return self

    def order_by(self, *clauses):
        self.ordering.extend(clauses)
        return self

    def limit(self, value):
        self.limit_value = value
        return self

    def _documents(self):
        if not self.model:
            return []
        documents = list(self.session.database[self.model.__tablename__].find({}))
        for document in documents:
            document.pop("_id", None)
        for expression in self.filters:
            if isinstance(expression, (list, tuple)):
                expression = expression[0] if expression else None
            documents = [document for document in documents if _matches_expression(document, expression)]

        for ordering in reversed(self.ordering):
            expression = ordering
            descending = isinstance(expression, UnaryExpression)
            if descending:
                expression = expression.element
            key = getattr(expression, "key", getattr(expression, "name", None))
            if key:
                documents.sort(key=lambda item, k=key: (item.get(k) is None, item.get(k)), reverse=descending)

        if self.limit_value is not None:
            documents = documents[:self.limit_value]
        return documents

    def all(self):
        if self.column is not None and not hasattr(self.column, "__tablename__"):
            return [document.get(getattr(self.column, "key", None)) for document in self._documents()]
        return [self.session._hydrate(self.model, document) for document in self._documents()]

    def first(self):
        documents = self._documents()
        if not documents:
            return None
        if self.column is not None and not hasattr(self.column, "__tablename__"):
            key = getattr(self.column, "key", None)
            return documents[0].get(key)
        return self.session._hydrate(self.model, documents[0])

    def count(self):
        return len(self._documents())

    def delete(self, synchronize_session=None):
        if not self.model:
            return 0
        count = 0
        for document in self._documents():
            count += self.session.database[self.model.__tablename__].delete_many({"id": document.get("id")}).deleted_count
        return count


class MongoSession:
    def __init__(self):
        uri = settings.MONGODB_URI
        if not uri:
            raise RuntimeError("MONGODB_URI is not configured")
        self.client = MongoClient(uri, serverSelectionTimeoutMS=10000)
        self.database = self.client[settings.MONGODB_DATABASE]
        self.pending = []
        self.deleted = []
        self.known = []

    def query(self, *entities):
        return MongoQuery(self, entities)

    def add(self, instance):
        self.pending.append(instance)
        self.known.append(instance)

    def add_all(self, instances):
        for instance in instances:
            self.add(instance)

    def flush(self):
        for instance in list(self.pending):
            if getattr(instance, "id", None) is None:
                collection = self.database[instance.__tablename__]
                highest = collection.find_one(sort=[("id", -1)])
                instance.id = (highest or {}).get("id", 0) + 1
            for column in inspect(instance.__class__).columns:
                if getattr(instance, column.key, None) is None and column.default is not None:
                    default = column.default.arg
                    if callable(default):
                        try:
                            value = default()
                        except TypeError:
                            value = default(None)
                    else:
                        value = default
                    setattr(instance, column.key, value)
            document = self._serialize(instance)
            self.database[instance.__tablename__].replace_one({"id": instance.id}, document, upsert=True)
        self.pending = []

    def commit(self):
        self.flush()
        for instance in self.deleted:
            collection_name = getattr(instance, "__tablename__", None)
            if collection_name:
                self.database[collection_name].delete_one({"id": getattr(instance, "id", None)})
        self.deleted = []
        seen = set()
        for instance in self.known:
            collection_name = getattr(instance, "__tablename__", None)
            instance_id = getattr(instance, "id", None)
            identity = (collection_name, instance_id)
            if not collection_name or instance_id is None or identity in seen:
                continue
            seen.add(identity)
            if collection_name and instance_id is not None:
                self.database[collection_name].replace_one(
                    {"id": instance_id},
                    self._serialize(instance),
                    upsert=True,
                )
        self.known = []

    def rollback(self):
        self.pending = []
        self.deleted = []

    def refresh(self, instance):
        document = self.database[instance.__tablename__].find_one({"id": instance.id})
        if document:
            document.pop("_id", None)
            for column in inspect(instance.__class__).columns:
                setattr(instance, column.key, document.get(column.key))

    def delete(self, instance):
        self.deleted.append(instance)

    def close(self):
        self.client.close()

    def _serialize(self, instance):
        document = {}
        for column in inspect(instance.__class__).columns:
            value = getattr(instance, column.key, None)
            if isinstance(value, datetime):
                document[column.key] = value
            elif value is not None:
                document[column.key] = value
            else:
                document[column.key] = None
        document["id"] = getattr(instance, "id", None)
        return document

    def _hydrate(self, model, document, depth=0):
        kwargs = {}
        for column in inspect(model).columns:
            kwargs[column.key] = document.get(column.key)
        instance = model(**kwargs)
        self.known.append(instance)
        if depth < 2:
            self._hydrate_relationships(instance, depth)
        return instance

    def _hydrate_relationships(self, instance, depth=0):
        model = instance.__class__
        tablename = model.__tablename__

        if depth < 2:
            for relation in inspect(model).relationships:
                if not relation.uselist:
                    continue
                target = relation.mapper.class_
                foreign_key = f"{tablename[:-1] if tablename.endswith('s') else tablename}_id"
                foreign_key_candidates = [foreign_key]
                if tablename == "fee_notices":
                    foreign_key_candidates = ["fee_notice_id"]
                if tablename == "test_submissions":
                    foreign_key_candidates = ["test_id", "submission_id"]
                documents = []
                for candidate in foreign_key_candidates:
                    documents.extend(
                        self.database[target.__tablename__].find({candidate: getattr(instance, "id", None)})
                    )
                if documents:
                    hydrated = []
                    seen = set()
                    for document in documents:
                        document_id = document.get("id")
                        if document_id in seen:
                            continue
                        seen.add(document_id)
                        document.pop("_id", None)
                        hydrated.append(self._hydrate(target, document, depth + 1))
                    setattr(instance, relation.key, hydrated)

        for column in inspect(model).columns:
            name = column.key
            if not name.endswith("_id"):
                continue
            base = name[:-3]
            candidates = [mapper.class_ for mapper in Base.registry.mappers
                          if mapper.class_.__tablename__ == base + "s" or mapper.class_.__tablename__ == base]
            if not candidates:
                continue
            target = candidates[0]
            value = getattr(instance, name, None)
            if value is None:
                continue
            document = self.database[target.__tablename__].find_one({"id": value})
            if document:
                document.pop("_id", None)
                setattr(instance, name[:-3], self._hydrate(target, document, depth + 1))

        relation_names = {relation.key for relation in inspect(model).relationships}

        if tablename == "users":
            profile = self.database["student_profiles"].find_one({"user_id": instance.id})
            if profile and "student_profile" in relation_names:
                profile.pop("_id", None)
                setattr(instance, "student_profile", self._hydrate(Base.registry._class_registry["StudentProfile"], profile, depth + 1))
            profile = self.database["faculty_profiles"].find_one({"user_id": instance.id})
            if profile and "faculty_profile" in relation_names:
                profile.pop("_id", None)
                setattr(instance, "faculty_profile", self._hydrate(Base.registry._class_registry["FacultyProfile"], profile, depth + 1))


def SessionLocal():
    return MongoSession()


@lru_cache
def get_mongo_database():
    if not settings.MONGODB_URI:
        return None
    session = MongoSession()
    return session.database


def get_db():
    db = MongoSession()
    try:
        yield db
    finally:
        db.close()


def init_db():
    if not settings.MONGODB_URI:
        raise RuntimeError("MONGODB_URI is not configured")
    session = MongoSession()
    try:
        session.database.command("ping")
        for mapper in Base.registry.mappers:
            session.database[mapper.class_.__tablename__].create_index("id")
    finally:
        session.close()
