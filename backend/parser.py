import json
import re
from pathlib import Path
from typing import Any

import docx
import fitz  # PyMuPDF
import spacy

BASE_DIR = Path(__file__).resolve().parent
SKILLS_DB_PATH = BASE_DIR / "skills_db.json"

MIN_WORD_COUNT = 50

_nlp = None


def get_nlp():
    """Lazy-load spaCy en_core_web_sm on first request to keep startup RAM low."""
    global _nlp
    if _nlp is None:
        _nlp = spacy.load("en_core_web_sm")
    return _nlp

# Load skills database
with open(SKILLS_DB_PATH, "r", encoding="utf-8") as f:
    _SKILLS_DATA = json.load(f)

CATEGORIES: dict[str, list[str]] = _SKILLS_DATA.get("categories", {})
ALIASES: dict[str, str] = _SKILLS_DATA.get("aliases", {})

# Build lookup from canonical skill (lowercase) -> (canonical_name, category)
_CANONICAL_LOOKUP: dict[str, tuple[str, str]] = {}
for category, skills in CATEGORIES.items():
    for skill in skills:
        _CANONICAL_LOOKUP[skill.lower()] = (skill, category)

# Terms that should be matched case-sensitively to avoid false positives on common English words
_CASE_SENSITIVE_TERMS = {"C", "R", "Go", "F#", "C#", "C++"}

# Precompile regex patterns for all canonical skills and aliases
_SKILL_PATTERNS: list[tuple[re.Pattern[str], str, str]] = []


def _compile_skill_pattern(term: str) -> re.Pattern[str]:
    escaped = re.escape(term)
    pattern_str = rf"(?<![A-Za-z0-9_+#./-]){escaped}(?![A-Za-z0-9_+#-])"
    flags = 0 if term in _CASE_SENSITIVE_TERMS else re.IGNORECASE
    return re.compile(pattern_str, flags)


for category, skills in CATEGORIES.items():
    for skill in skills:
        _SKILL_PATTERNS.append((_compile_skill_pattern(skill), skill, category))

for alias, canonical in ALIASES.items():
    resolved = _CANONICAL_LOOKUP.get(canonical.lower())
    if resolved:
        canonical_name, category = resolved
        _SKILL_PATTERNS.append((_compile_skill_pattern(alias), canonical_name, category))


class ResumeParseError(ValueError):
    """Raised when a resume cannot be parsed or fails validation."""


def extract_text_from_pdf(file_bytes: bytes) -> str:
    """
    Extract text from a PDF using PyMuPDF, sorting blocks on each page
    by (y0, x0) so multi-column resumes read in a clean, predictable order.
    """
    pages_text: list[str] = []
    with fitz.open(stream=file_bytes, filetype="pdf") as doc:
        for page in doc:
            blocks = page.get_text("blocks")
            # Block tuple: (x0, y0, x1, y1, text, block_no, block_type)
            text_blocks = [b for b in blocks if b[6] == 0 and b[4].strip()]
            # Sort by vertical (y0) then horizontal (x0) coordinate
            text_blocks.sort(key=lambda b: (round(b[1], 1), round(b[0], 1)))
            page_content = "\n".join(b[4].strip() for b in text_blocks)
            if page_content:
                pages_text.append(page_content)
    return "\n\n".join(pages_text).strip()


def extract_text_from_docx(file_bytes: bytes) -> str:
    """Extract text from a .docx file, including paragraphs and tables."""
    import io

    doc = docx.Document(io.BytesIO(file_bytes))
    parts: list[str] = []

    for para in doc.paragraphs:
        text = para.text.strip()
        if text:
            parts.append(text)

    for table in doc.tables:
        for row in table.rows:
            row_cells: list[str] = []
            seen_cells: set[str] = set()
            for cell in row.cells:
                cell_text = cell.text.strip()
                if cell_text and cell_text not in seen_cells:
                    seen_cells.add(cell_text)
                    row_cells.append(cell_text)
            if row_cells:
                parts.append(" | ".join(row_cells))

    return "\n".join(parts).strip()


def extract_text(filename: str, file_bytes: bytes) -> str:
    """Extract raw text from a .pdf or .docx file and validate word count."""
    ext = Path(filename).suffix.lower()
    if ext == ".pdf":
        raw_text = extract_text_from_pdf(file_bytes)
    elif ext == ".docx":
        raw_text = extract_text_from_docx(file_bytes)
    else:
        raise ResumeParseError(
            f"Unsupported file type '{ext}'. Please upload a .pdf or .docx file."
        )

    word_count = len(re.findall(r"\S+", raw_text))
    if word_count < MIN_WORD_COUNT:
        raise ResumeParseError(
            f"Extracted text has only {word_count} words (minimum {MIN_WORD_COUNT} required). "
            "This file appears to be a scanned image PDF without selectable text."
        )

    return raw_text


def extract_email(text: str) -> str | None:
    match = re.search(r"[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}", text)
    return match.group(0) if match else None


def extract_phone(text: str) -> str | None:
    pattern = re.compile(
        r"(?:\+?\d{1,3}[\s.-]?)?(?:\(?\d{3}\)?[\s.-]?)\d{3}[\s.-]?\d{4}"
    )
    for match in pattern.finditer(text):
        candidate = match.group(0).strip()
        digits = re.sub(r"\D", "", candidate)
        if 10 <= len(digits) <= 15:
            return candidate
    return None


def extract_candidate_name(text: str, doc: spacy.tokens.Doc) -> str | None:
    """
    Identify candidate name from the top lines of the resume using spaCy PERSON
    entities, falling back to heuristics or document-level PERSON entities.
    """
    header_lines = [line.strip() for line in text.splitlines() if line.strip()][:8]
    header_text = "\n".join(header_lines)
    header_doc = get_nlp()(header_text)

    for ent in header_doc.ents:
        if ent.label_ == "PERSON":
            name = " ".join(ent.text.split())
            if 2 <= len(name.split()) <= 4 and not re.search(r"\d|@", name):
                return name

    # Heuristic fallback on first 3 non-empty lines
    ignored_headers = {
        "resume",
        "curriculum vitae",
        "cv",
        "profile",
        "summary",
        "contact",
    }
    for line in header_lines[:3]:
        clean = line.strip()
        if (
            clean.lower() not in ignored_headers
            and not re.search(r"[@\d:/\\|]", clean)
            and 2 <= len(clean.split()) <= 4
            and clean.replace(" ", "").replace("-", "").replace(".", "").isalpha()
        ):
            return clean

    for ent in doc.ents:
        if ent.label_ == "PERSON":
            name = " ".join(ent.text.split())
            if 2 <= len(name.split()) <= 4 and not re.search(r"\d|@", name):
                return name

    return None


_EDU_ORG_KEYWORDS = (
    "university",
    "college",
    "institute",
    "school",
    "academy",
    "polytechnic",
)

_DEGREE_PATTERN = re.compile(
    r"\b(?:B\.?S\.?|B\.?Sc\.?|B\.?Tech\.?|B\.?E\.?|B\.?A\.?|"
    r"M\.?S\.?|M\.?Sc\.?|M\.?Tech\.?|M\.?E\.?|M\.?A\.?|M\.?B\.?A\.?|"
    r"Ph\.?D\.?|Bachelor(?:'s)?|Master(?:'s)?|Doctorate|Associate)\b",
    re.IGNORECASE,
)


def extract_education_and_experience(
    text: str, doc: spacy.tokens.Doc, known_skills_lower: set[str]
) -> tuple[list[str], list[str]]:
    """Extract education entries and organization/experience entities."""
    education: list[str] = []
    experience: list[str] = []
    seen_edu: set[str] = set()
    seen_exp: set[str] = set()

    for ent in doc.ents:
        if ent.label_ != "ORG":
            continue
        org = " ".join(ent.text.split()).strip(" ,.-|")
        if len(org) < 2 or org.lower() in known_skills_lower:
            continue
        org_lower = org.lower()
        if any(kw in org_lower for kw in _EDU_ORG_KEYWORDS):
            if org_lower not in seen_edu:
                seen_edu.add(org_lower)
                education.append(org)
        else:
            if org_lower not in seen_exp:
                seen_exp.add(org_lower)
                experience.append(org)

    # Also capture lines mentioning degrees if not already represented
    for line in text.splitlines():
        clean_line = " ".join(line.split())
        if not clean_line or len(clean_line) > 140:
            continue
        if _DEGREE_PATTERN.search(clean_line):
            lower_line = clean_line.lower()
            if lower_line not in seen_edu:
                seen_edu.add(lower_line)
                education.append(clean_line)

    return education[:15], experience[:20]


def extract_skills(text: str) -> dict[str, list[str]]:
    """
    Match skills and aliases from skills_db.json using whole-word boundary patterns.
    Returns a dictionary mapping each category to a sorted list of matched canonical skills.
    """
    categorized: dict[str, set[str]] = {cat: set() for cat in CATEGORIES}

    for pattern, canonical_name, category in _SKILL_PATTERNS:
        if pattern.search(text):
            categorized[category].add(canonical_name)

    return {
        category: sorted(skills)
        for category, skills in categorized.items()
        if skills
    }


def parse_resume(filename: str, file_bytes: bytes) -> dict[str, Any]:
    """Full resume parsing pipeline: text extraction, validation, NLP & skill extraction."""
    raw_text = extract_text(filename, file_bytes)
    doc = get_nlp()(raw_text)

    candidate_name = extract_candidate_name(raw_text, doc)
    email = extract_email(raw_text)
    phone = extract_phone(raw_text)
    skills = extract_skills(raw_text)

    known_skills_lower = set(_CANONICAL_LOOKUP.keys()) | {
        alias.lower() for alias in ALIASES
    }
    education, experience = extract_education_and_experience(
        raw_text, doc, known_skills_lower
    )

    return {
        "filename": filename,
        "raw_text": raw_text,
        "candidate_name": candidate_name,
        "email": email,
        "phone": phone,
        "education": education,
        "experience": experience,
        "skills": skills,
    }
