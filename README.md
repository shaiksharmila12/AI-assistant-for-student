# College AI Assistant

**AI Document Intelligence and Question Answering System for College Learning and Student Services**

A complete, full-stack web application built with **React + Vite + Tailwind CSS + Recharts** on the frontend and **FastAPI + MongoDB + Docling + ChromaDB + RAG** on the backend.

---

## Core Modules

1. **Module 1 — AI Document Intelligence & RAG Question Answering**
   - Role-gated PDF upload for Faculty (lecture notes, syllabi) and College Staff (official circulars, exam notices, fee notices).
   - **Docling** PDF extraction preserving page numbers, section headings, and tables.
   - Semantic chunking and configurable embeddings (`sentence-transformers` local offline model, OpenAI, or Gemini).
   - **ChromaDB** persistent vector storage with separate `academic_documents` and `administrative_documents` collections.
   - Strict Retrieval-Augmented Generation (RAG) with role-based access filtering, multi-turn follow-up support, inline + expandable source citations (document title, page number, section, snippet), and fallback refusal: `"I could not find sufficient information in the uploaded college documents."`

2. **Module 2 — Online Topic-Based MCQ Tests & Analytics**
   - Faculty test builder with subjects, topics, 4-option MCQs, marks, schedule windows, duration, retake control, and answer-key release policies (`immediate`, `after_end_time`, or `manual`).
   - Student timed MCQ test interface with question navigator, auto-submit on timeout, automatic evaluation, duplicate submission prevention, and protected answer keys.
   - Faculty analytics dashboard with **Recharts** visualizations: participation stats, score distribution, average/highest/lowest scores, most frequently missed questions, commonly selected wrong options, and topic-wise accuracy.

3. **Module 3 — College Fee Deadline Management & Notifications**
   - Staff interface for creating fee notices, linking official PDFs and payment instruction URLs/text, assigning student groups, and scheduling reminders (`7 days before`, `3 days before`, `1 day before`, `on due date`).
   - Background reminder scheduler + deduplicated in-app `notifications` (via unique `dedup_key`) ensuring no duplicate alerts.
   - Informational only (no payment card processing or storage).

---

## Project Structure

```text
college-ai-assistant/
├── .env.example
├── README.md
├── backend/
│   ├── .env.example
│   ├── requirements.txt
│   ├── app/
│   │   ├── main.py
│   │   ├── config.py
│   │   ├── database.py
│   │   ├── seed.py
│   │   ├── auth/
│   │   │   ├── dependencies.py
│   │   │   └── security.py
│   │   ├── models/
│   │   │   ├── user.py
│   │   │   ├── document.py
│   │   │   ├── test.py
│   │   │   └── fee.py
│   │   ├── schemas/
│   │   │   ├── auth.py
│   │   │   ├── documents.py
│   │   │   ├── tests.py
│   │   │   └── fees.py
│   │   ├── services/
│   │   │   ├── docling_extractor.py
│   │   │   ├── embedding_service.py
│   │   │   ├── vector_store.py
│   │   │   ├── llm_service.py
│   │   │   ├── rag_service.py
│   │   │   └── notification_service.py
│   │   └── routers/
│   │       ├── auth.py
│   │       ├── academics.py
│   │       ├── documents.py
│   │       ├── chat.py
│   │       ├── tests.py
│   │       ├── analytics.py
│   │       ├── fees.py
│   │       ├── notifications.py
│   │       └── dashboard.py
│   └── tests/
│       └── test_workflows.py
└── frontend/
    ├── package.json
    ├── vite.config.js
    ├── tailwind.config.js
    ├── postcss.config.js
    ├── index.html
    └── src/
        ├── main.jsx
        ├── App.jsx
        ├── index.css
        ├── services/api.js
        ├── context/
        ├── components/
        └── pages/
            ├── LoginPage.jsx
            ├── RegisterPage.jsx
            ├── student/
            ├── faculty/
            └── staff/
```

---

## Installation & Execution

### Prerequisites
- Python 3.10+
- Node.js 18+ and npm
- An LLM API key (`OPENAI_API_KEY` or `GEMINI_API_KEY`) or a running local [Ollama](https://ollama.com) instance for RAG answer generation.

### 1. Backend Setup

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
copy .env.example .env
```

Edit `backend/.env` and configure your AI credentials (never commit `.env` or hardcode keys):

- Configure MongoDB persistence:
  ```env
  MONGODB_URI=mongodb+srv://<username>:<password>@<cluster>/<database>?retryWrites=true&w=majority
  MONGODB_DATABASE=college_ai
  ```
  For MongoDB Atlas, create a database user restricted to the application database, allow the required network access, and URL-encode any special characters in the password.
  Do not reuse or commit a database password that has been exposed in logs, screenshots, chat, or source control. Rotate exposed Atlas credentials and update `backend/.env`.

- **Option A — OpenAI**:
  ```env
  LLM_PROVIDER=openai
  LLM_MODEL=gpt-4o-mini
  OPENAI_API_KEY=sk-...
  EMBEDDING_PROVIDER=local
  ```
- **Option B — Google Gemini**:
  ```env
  LLM_PROVIDER=gemini
  LLM_MODEL=gemini-2.0-flash
  GEMINI_API_KEY=AIza...
  EMBEDDING_PROVIDER=local
  ```
- **Option C — Local Ollama** (no cloud API key required):
  ```env
  LLM_PROVIDER=ollama
  LLM_MODEL=llama3.2
  OLLAMA_BASE_URL=http://localhost:11434
  EMBEDDING_PROVIDER=local
  ```

Start the FastAPI backend:

```powershell
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

Interactive API docs (Swagger UI) will be available at:
- http://127.0.0.1:8000/docs
- http://127.0.0.1:8000/redoc

### 2. Frontend Setup

Open a second terminal:

```powershell
cd frontend
npm install
npm run dev
```

Open the application at http://localhost:5173.

### 3. Running Automated Tests

From `backend/` (with virtual environment activated):

```powershell
pytest -v
```

---

## Demo Accounts (Seeded Automatically on First Boot)

| Role | Email | Password |
| :--- | :--- | :--- |
| Student | `student@college.edu` | `Student@123` |
| Faculty | `faculty@college.edu` | `Faculty@123` |
| College Staff | `staff@college.edu` | `Staff@123` |

Students can also register new accounts directly on `/register`.
