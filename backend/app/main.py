from uuid import UUID
from pathlib import Path
from tempfile import NamedTemporaryFile

from fastapi import Depends, FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.database import Base, SessionLocal, engine
from app import models
from app.parser import extract_text, parse_resume

app = FastAPI(title="ResumeMaker API", version="0.1.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000", "http://127.0.0.1:3000"],
    allow_origin_regex=r"https://[a-zA-Z0-9-]+\.vercel\.app",
    allow_credentials=False,
    allow_methods=["GET", "POST", "PUT"],
    allow_headers=["Content-Type"],
)

# Starter convenience only. Use Alembic migrations for production.
Base.metadata.create_all(bind=engine)

class DraftRequest(BaseModel):
    data: dict = Field(default_factory=dict)

class DraftResponse(BaseModel):
    id: UUID
    data: dict

def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()

@app.get("/health")
def health():
    return {"status": "ok", "llm_enabled": False}

@app.post("/resumes", response_model=DraftResponse, status_code=201)
def create_resume_draft(payload: DraftRequest, db: Session = Depends(get_db)):
    draft = models.ResumeDraft(data=payload.data)
    db.add(draft)
    db.commit()
    db.refresh(draft)
    return DraftResponse(id=draft.id, data=draft.data)

@app.get("/resumes/{draft_id}", response_model=DraftResponse)
def get_resume_draft(draft_id: UUID, db: Session = Depends(get_db)):
    draft = db.get(models.ResumeDraft, draft_id)
    if draft is None:
        raise HTTPException(status_code=404, detail="Resume draft not found")
    return DraftResponse(id=draft.id, data=draft.data)

@app.put("/resumes/{draft_id}", response_model=DraftResponse)
def update_resume_draft(draft_id: UUID, payload: DraftRequest, db: Session = Depends(get_db)):
    draft = db.get(models.ResumeDraft, draft_id)
    if draft is None:
        raise HTTPException(status_code=404, detail="Resume draft not found")
    draft.data = payload.data
    db.commit()
    db.refresh(draft)
    return DraftResponse(id=draft.id, data=draft.data)

@app.post("/import-resume")
async def import_resume(file: UploadFile = File(...)):
    suffix = Path(file.filename or "").suffix.lower()
    if suffix not in {".pdf", ".docx"}:
        raise HTTPException(status_code=415, detail="Upload a PDF or Word DOCX file.")

    contents = await file.read(10 * 1024 * 1024 + 1)
    if len(contents) > 10 * 1024 * 1024:
        raise HTTPException(status_code=413, detail="Resume files must be 10 MB or smaller.")

    temporary_path = None
    try:
        with NamedTemporaryFile(suffix=suffix, delete=False) as temporary_file:
            temporary_file.write(contents)
            temporary_path = temporary_file.name
        text = extract_text(temporary_path)
        if not text.strip():
            raise HTTPException(status_code=422, detail="No selectable text was found. This may be a scanned PDF.")
        normalized_text = " ".join(text.lower().split())
        if suffix == ".pdf" and all(marker in normalized_text for marker in ("resume information", "have an existing resume", "import existing resume")):
            raise HTTPException(status_code=422, detail="This PDF is a printout of the ResumeMaker edit form, so some link addresses and fields are clipped. Import the original resume PDF or DOCX instead.")
        return parse_resume(text)
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=422, detail="We could not read this resume. Try a text-based PDF or DOCX file.") from exc
    finally:
        if temporary_path:
            Path(temporary_path).unlink(missing_ok=True)
