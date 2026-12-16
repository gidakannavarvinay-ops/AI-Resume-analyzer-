import json
from datetime import datetime, timezone
from pathlib import Path

from sqlalchemy import Boolean, Column, DateTime, Float, ForeignKey, Integer, String, Text, create_engine, text
from sqlalchemy.orm import declarative_base, relationship, sessionmaker

BASE_DIR = Path(__file__).resolve().parent
DATABASE_PATH = BASE_DIR / "resume_analyzer.db"
DATABASE_URL = f"sqlite:///{DATABASE_PATH.as_posix()}"

engine = create_engine(
    DATABASE_URL,
    connect_args={"check_same_thread": False},
    echo=False,
)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base = declarative_base()


def _format_dt(dt: datetime | None) -> str | None:
    if dt is None:
        return None
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc).isoformat()
    return dt.isoformat()


class Resume(Base):
    """SQLAlchemy model for storing parsed resume data."""

    __tablename__ = "resumes"

    id = Column(Integer, primary_key=True, index=True)
    filename = Column(String(255), nullable=False)
    raw_text = Column(Text, nullable=False)
    candidate_name = Column(String(255), nullable=True)
    email = Column(String(255), nullable=True)
    phone = Column(String(100), nullable=True)
    education_json = Column(Text, nullable=False, default="[]")
    experience_json = Column(Text, nullable=False, default="[]")
    skills_json = Column(Text, nullable=False, default="{}")
    stored_file_path = Column(String(500), nullable=True)
    file_size_kb = Column(Float, nullable=True)
    training_consent = Column(Boolean, nullable=False, default=True)
    created_at = Column(
        DateTime,
        nullable=False,
        default=lambda: datetime.now(timezone.utc),
    )

    analyses = relationship("Analysis", back_populates="resume", cascade="all, delete-orphan")

    def to_dict(self) -> dict:
        """Serialize the Resume record to a JSON-compatible dictionary."""
        skills = json.loads(self.skills_json or "{}")
        skills_count = sum(len(items) for items in skills.values()) if isinstance(skills, dict) else 0
        return {
            "id": self.id,
            "filename": self.filename,
            "raw_text": self.raw_text,
            "candidate_name": self.candidate_name,
            "email": self.email,
            "phone": self.phone,
            "education": json.loads(self.education_json or "[]"),
            "experience": json.loads(self.experience_json or "[]"),
            "skills": skills,
            "skills_count": skills_count,
            "has_stored_file": bool(self.stored_file_path),
            "file_size_kb": self.file_size_kb,
            "training_consent": bool(self.training_consent) if self.training_consent is not None else True,
            "created_at": _format_dt(self.created_at),
        }


class Analysis(Base):
    """SQLAlchemy model for storing hybrid job description match analyses."""

    __tablename__ = "analyses"

    id = Column(Integer, primary_key=True, index=True)
    resume_id = Column(Integer, ForeignKey("resumes.id"), nullable=False, index=True)
    job_title = Column(String(255), nullable=False)
    job_description = Column(Text, nullable=False)
    overall_score = Column(Float, nullable=False)
    tfidf_score = Column(Float, nullable=False)
    semantic_score = Column(Float, nullable=False)
    skill_match_score = Column(Float, nullable=False)
    matched_skills_json = Column(Text, nullable=False, default="[]")
    missing_skills_json = Column(Text, nullable=False, default="[]")
    skill_breakdown_json = Column(Text, nullable=False, default="{}")
    created_at = Column(
        DateTime,
        nullable=False,
        default=lambda: datetime.now(timezone.utc),
    )

    resume = relationship("Resume", back_populates="analyses")

    def to_dict(self) -> dict:
        breakdown = json.loads(self.skill_breakdown_json or "{}")
        # Support both dict-style breakdown (with bonus_skills, status_label, per_skill) and list-style
        if isinstance(breakdown, dict):
            per_skill = breakdown.get("per_skill", [])
            bonus_skills = breakdown.get("bonus_skills", [])
            status_label = breakdown.get("status_label", "")
        else:
            per_skill = breakdown
            bonus_skills = []
            status_label = ""

        return {
            "id": self.id,
            "resume_id": self.resume_id,
            "job_title": self.job_title,
            "job_description": self.job_description,
            "overall_score": self.overall_score,
            "status_label": status_label,
            "tfidf_score": self.tfidf_score,
            "semantic_score": self.semantic_score,
            "skill_match_score": self.skill_match_score,
            "matched_skills": json.loads(self.matched_skills_json or "[]"),
            "missing_skills": json.loads(self.missing_skills_json or "[]"),
            "bonus_skills": bonus_skills,
            "skill_breakdown": per_skill,
            "created_at": _format_dt(self.created_at),
        }


class ResumeVersion(Base):
    """Tracks iterative resume revisions against a base resume & target JD."""

    __tablename__ = "resume_versions"

    id = Column(Integer, primary_key=True, index=True)
    base_resume_id = Column(Integer, ForeignKey("resumes.id"), nullable=False, index=True)
    resume_id = Column(Integer, ForeignKey("resumes.id"), nullable=False)
    analysis_id = Column(Integer, ForeignKey("analyses.id"), nullable=False)
    version_number = Column(Integer, nullable=False)
    ats_score = Column(Integer, nullable=False)
    created_at = Column(
        DateTime,
        nullable=False,
        default=lambda: datetime.now(timezone.utc),
    )


def init_db() -> None:
    """Create all database tables and migrate missing columns on existing SQLite DBs."""
    Base.metadata.create_all(bind=engine)
    with engine.begin() as conn:
        cols = {row[1] for row in conn.execute(text("PRAGMA table_info(resumes)"))}
        if "stored_file_path" not in cols:
            conn.execute(text("ALTER TABLE resumes ADD COLUMN stored_file_path VARCHAR(500)"))
        if "file_size_kb" not in cols:
            conn.execute(text("ALTER TABLE resumes ADD COLUMN file_size_kb FLOAT"))
        if "training_consent" not in cols:
            conn.execute(text("ALTER TABLE resumes ADD COLUMN training_consent BOOLEAN NOT NULL DEFAULT 1"))
