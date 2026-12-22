"""ChromaDB vector storage service keeping academic and administrative collections separated."""

from typing import Any, Dict, List, Optional

from app.config import get_settings


COLLECTION_MAP = {
    "academic": "academic_documents",
    "administrative": "administrative_documents",
}

_chroma_client = None


def _get_client():
    global _chroma_client
    if _chroma_client is None:
        try:
            import chromadb
        except ImportError as exc:
            raise RuntimeError(
                "Document vector storage is not installed. "
                "Install chromadb in an environment that supports the document-RAG features."
            ) from exc
        settings = get_settings()
        _chroma_client = chromadb.PersistentClient(path=settings.CHROMA_PERSIST_DIR)
    return _chroma_client


def get_collection(domain_category: str):
    """Return the ChromaDB collection corresponding to academic or administrative documents."""
    collection_name = COLLECTION_MAP.get(domain_category, "academic_documents")
    client = _get_client()
    return client.get_or_create_collection(
        name=collection_name,
        metadata={"hnsw:space": "cosine"},
    )


def upsert_document_chunks(
    domain_category: str,
    ids: List[str],
    documents: List[str],
    embeddings: List[List[float]],
    metadatas: List[Dict[str, Any]],
) -> None:
    """Store chunk embeddings and metadata in the appropriate ChromaDB collection."""
    if not ids:
        return
    collection = get_collection(domain_category)
    collection.upsert(
        ids=ids,
        documents=documents,
        embeddings=embeddings,
        metadatas=metadatas,
    )


def delete_document_vectors(domain_category: str, document_id: int) -> None:
    """Remove all vectors belonging to a document from ChromaDB."""
    collection = get_collection(domain_category)
    collection.delete(where={"document_id": document_id})


def query_authorized_chunks(
    query_embedding: List[float],
    allowed_doc_ids: List[int],
    domain_filter: Optional[str] = None,
    top_k: int = 5,
) -> List[Dict[str, Any]]:
    """
    Search ChromaDB collections restricted strictly to authorized document IDs.

    Returns a merged list of matches sorted by descending cosine similarity.
    """
    if not allowed_doc_ids:
        return []

    domains = (
        [domain_filter]
        if domain_filter in COLLECTION_MAP
        else ["academic", "administrative"]
    )

    results: List[Dict[str, Any]] = []
    where_filter = {"document_id": {"$in": allowed_doc_ids}}

    for domain in domains:
        collection = get_collection(domain)
        count = collection.count()
        if count == 0:
            continue

        n_results = min(top_k, count)
        try:
            resp = collection.query(
                query_embeddings=[query_embedding],
                n_results=n_results,
                where=where_filter,
                include=["documents", "metadatas", "distances"],
            )
        except Exception:
            # Handle case where filter matches 0 items in collection
            continue

        ids_list = (resp.get("ids") or [[]])[0]
        docs_list = (resp.get("documents") or [[]])[0]
        metas_list = (resp.get("metadatas") or [[]])[0]
        dists_list = (resp.get("distances") or [[]])[0]

        for cid, doc_text, meta, dist in zip(ids_list, docs_list, metas_list, dists_list):
            similarity = max(0.0, 1.0 - float(dist)) if dist is not None else 0.0
            results.append(
                {
                    "chroma_id": cid,
                    "content": doc_text,
                    "metadata": meta or {},
                    "similarity": round(similarity, 4),
                    "domain_category": domain,
                }
            )

    results.sort(key=lambda item: item["similarity"], reverse=True)
    return results[:top_k]
