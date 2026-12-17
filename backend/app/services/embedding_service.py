"""Configurable embedding generation service (local SentenceTransformers, OpenAI, or Gemini)."""

from typing import List

from app.config import get_settings


class AIProviderConfigError(RuntimeError):
    """Raised when an external AI provider is selected without required credentials."""


_local_model = None


def _get_local_model():
    global _local_model
    if _local_model is None:
        from sentence_transformers import SentenceTransformer

        settings = get_settings()
        _local_model = SentenceTransformer(settings.LOCAL_EMBEDDING_MODEL)
    return _local_model


def generate_embeddings(texts: List[str]) -> List[List[float]]:
    """Generate vector embeddings for a list of strings using the configured provider."""
    if not texts:
        return []

    settings = get_settings()
    provider = settings.EMBEDDING_PROVIDER.lower().strip()

    if provider == "local":
        model = _get_local_model()
        vectors = model.encode(texts, normalize_embeddings=True)
        return [vec.tolist() for vec in vectors]

    if provider == "openai":
        if not settings.OPENAI_API_KEY:
            raise AIProviderConfigError(
                "OPENAI_API_KEY is not set. Configure OPENAI_API_KEY in backend/.env or set EMBEDDING_PROVIDER=local."
            )
        from openai import OpenAI

        client = OpenAI(api_key=settings.OPENAI_API_KEY, base_url=settings.OPENAI_BASE_URL)
        resp = client.embeddings.create(model=settings.OPENAI_EMBEDDING_MODEL, input=texts)
        return [item.embedding for item in resp.data]

    if provider == "gemini":
        if not settings.GEMINI_API_KEY:
            raise AIProviderConfigError(
                "GEMINI_API_KEY is not set. Configure GEMINI_API_KEY in backend/.env or set EMBEDDING_PROVIDER=local."
            )
        import google.generativeai as genai

        genai.configure(api_key=settings.GEMINI_API_KEY)
        embeddings: List[List[float]] = []
        for text in texts:
            result = genai.embed_content(model=settings.GEMINI_EMBEDDING_MODEL, content=text)
            embeddings.append(result["embedding"])
        return embeddings

    raise AIProviderConfigError(
        f"Unsupported EMBEDDING_PROVIDER '{settings.EMBEDDING_PROVIDER}'. Use 'local', 'openai', or 'gemini'."
    )


def generate_query_embedding(query: str) -> List[float]:
    """Generate a single embedding vector for a search query."""
    return generate_embeddings([query])[0]
