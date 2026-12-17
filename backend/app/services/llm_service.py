"""Configurable LLM client for grounded RAG answer generation."""

from typing import Dict, List

import httpx

from app.config import get_settings
from app.services.embedding_service import AIProviderConfigError


def generate_grounded_completion(
    system_prompt: str,
    user_prompt: str,
    history: List[Dict[str, str]] | None = None,
) -> str:
    """Call the configured LLM provider (OpenAI, Gemini, or Ollama) with strict RAG context."""
    settings = get_settings()
    provider = settings.LLM_PROVIDER.lower().strip()

    messages: List[Dict[str, str]] = [{"role": "system", "content": system_prompt}]
    if history:
        for turn in history[-6:]:
            role = turn.get("role", "user")
            content = turn.get("content", "")
            if role in ("user", "assistant") and content:
                messages.append({"role": role, "content": content})
    messages.append({"role": "user", "content": user_prompt})

    if provider == "openai":
        if not settings.OPENAI_API_KEY:
            raise AIProviderConfigError(
                "OPENAI_API_KEY is not configured. Set OPENAI_API_KEY in backend/.env to enable AI answers."
            )
        from openai import OpenAI

        client = OpenAI(api_key=settings.OPENAI_API_KEY, base_url=settings.OPENAI_BASE_URL)
        completion = client.chat.completions.create(
            model=settings.LLM_MODEL,
            messages=messages,
            temperature=0.1,
        )
        return (completion.choices[0].message.content or "").strip()

    if provider == "gemini":
        if not settings.GEMINI_API_KEY:
            raise AIProviderConfigError(
                "GEMINI_API_KEY is not configured. Set GEMINI_API_KEY in backend/.env to enable AI answers."
            )
        import google.generativeai as genai

        genai.configure(api_key=settings.GEMINI_API_KEY)
        model = genai.GenerativeModel(
            model_name=settings.LLM_MODEL,
            system_instruction=system_prompt,
        )
        transcript_parts = []
        for turn in (history or [])[-6:]:
            transcript_parts.append(f"{turn.get('role', 'user').upper()}: {turn.get('content', '')}")
        transcript_parts.append(f"USER: {user_prompt}")
        response = model.generate_content(
            "\n\n".join(transcript_parts),
            generation_config={"temperature": 0.1},
        )
        return (response.text or "").strip()

    if provider == "ollama":
        url = f"{settings.OLLAMA_BASE_URL.rstrip('/')}/api/chat"
        try:
            with httpx.Client(timeout=90.0) as client:
                resp = client.post(
                    url,
                    json={
                        "model": settings.LLM_MODEL,
                        "messages": messages,
                        "stream": False,
                        "options": {"temperature": 0.1},
                    },
                )
                resp.raise_for_status()
                data = resp.json()
                return (data.get("message", {}).get("content") or "").strip()
        except Exception as exc:
            raise AIProviderConfigError(
                f"Failed to connect to Ollama at {settings.OLLAMA_BASE_URL}: {exc}"
            ) from exc

    raise AIProviderConfigError(
        f"Unsupported LLM_PROVIDER '{settings.LLM_PROVIDER}'. Use 'openai', 'gemini', or 'ollama'."
    )
