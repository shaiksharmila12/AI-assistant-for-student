"""AI Document Intelligence RAG Question-Answering endpoint."""

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.auth.dependencies import get_current_user
from app.database import get_db
from app.models.user import User
from app.schemas.documents import ChatRequest, ChatResponse
from app.services.embedding_service import AIProviderConfigError
from app.services.rag_service import answer_question_with_rag

router = APIRouter(prefix="/api/chat", tags=["AI Assistant (RAG)"])


@router.post("/ask", response_model=ChatResponse)
def ask_college_assistant(
    payload: ChatRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """
    Answer a natural-language question grounded strictly in authorized college documents.
    """
    domain_filter = None if payload.domain_filter == "all" else payload.domain_filter
    history = [{"role": t.role, "content": t.content} for t in payload.history]

    try:
        result = answer_question_with_rag(
            db=db,
            user=current_user,
            question=payload.question,
            domain_filter=domain_filter,
            subject_id=payload.subject_id,
            history=history,
        )
    except AIProviderConfigError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"AI assistant error: {exc}") from exc

    return ChatResponse(**result)
