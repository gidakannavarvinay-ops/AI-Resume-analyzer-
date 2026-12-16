# AI-Powered Resume Analyzer

A full-stack **AI-Powered Resume Analyzer** combining deterministic layout-aware parsing, hybrid NLP/ML job matching, rule-based ATS auditing, and generative AI resume optimization.

---

## Hybrid AI/ML Architecture

1. **Layout-Aware Document Parsing & NLP Extraction (`backend/parser.py`)**
   - **PDF & DOCX Extraction:** Uses `PyMuPDF` (`fitz`) with `(y0, x0)` block sorting per page so multi-column resumes read in the correct order without scrambling lines, and `python-docx` for `.docx` paragraphs and tables.
   - **spaCy NER (`en_core_web_sm`):** Extracts candidate names (`PERSON`), education institutions, and organizations (`ORG`), paired with regex extractors for email and phone numbers.
   - **Curated Skill Taxonomy (`backend/skills_db.json`):** 280+ canonical skills across 7 categories (`Programming Languages`, `AI & Machine Learning`, `Web & Backend`, `Databases & Cloud`, `Data & Analytics`, `Tools & DevOps`, `Soft Skills`) with alias normalization (`ML` → `Machine Learning`, `JS` → `JavaScript`, `NLP` → `Natural Language Processing`) and boundary-safe regex matching.

2. **Hybrid Job Description Matching Engine (`backend/matcher.py`)**
   - **Skill Taxonomy Score (50% weight):** Measures required JD skill coverage and per-skill match percentages based on presence and contextual mention frequency.
   - **Semantic Similarity Score (35% weight):** Uses the `all-MiniLM-L6-v2` Sentence Transformer (loaded once as a singleton at Flask startup) to compute cosine similarity between resume experience/project sentences and JD requirements.
   - **TF-IDF Keyword Score (15% weight):** Uses `scikit-learn` `TfidfVectorizer(stop_words="english")` + cosine similarity on cleaned text.
   - Outputs a calibrated `0–100%` **Overall Match Score** (`Strong Match`, `Good Match`, `Partial Match`, `Low Match`) plus **Matched**, **Missing**, and **Bonus** skills.

3. **Deterministic ATS Compatibility Engine (`backend/ats_checker.py`)**
   - Audits resumes on a `0–100` scale across 5 deterministic rules: Contact Info (email, phone, LinkedIn/GitHub), Core Section Headers (`Education`, `Experience`, `Projects`, `Skills`), Quantifiable Impact (`%`, `2x`, `$`, `100+`, latency/scale metrics), Action Verbs vs. passive phrasing, and Word Count / Layout structure.

4. **Generative AI Resume Optimizer (`backend/ai_advisor.py`)**
   - Integrates **Google Gemini (`gemini-2.5-flash`)** via `google-genai` with Pydantic structured JSON output to generate:
     - 3–5 rewritten resume bullets in **XYZ / STAR** format incorporating JD keywords truthfully.
     - 2 practical **Bridge Project** ideas targeting missing skills.
     - 5 tailored **Technical & Scenario Interview Prep** questions with expected key points.

5. **Version Tracking & Multi-Resume Comparison (`backend/app.py`)**
   - **Version History:** Tracks iterative resume revisions (`v1 → v2 → ...`) against a target JD with score deltas, newly gained skills, and Recharts progression charts.
   - **Recruiter Mode:** Compares 2–5 uploaded resumes against a single JD in a sortable leaderboard.

---

## Tech Stack

- **Frontend:** React 19, Vite, Tailwind CSS, Recharts, Lucide React
- **Backend:** Python 3.14, Flask, Flask-CORS, SQLAlchemy, SQLite (`resume_analyzer.db`)
- **NLP / ML / AI:** `spaCy` (`en_core_web_sm`), `sentence-transformers` (`all-MiniLM-L6-v2`), `scikit-learn`, `PyMuPDF`, `python-docx`, `google-genai` (`gemini-2.5-flash`)

---

## Setup Instructions

### 1. Backend Setup
```powershell
cd backend
python -m venv venv
venv\Scripts\pip.exe install -r requirements.txt
venv\Scripts\python.exe -m spacy download en_core_web_sm
```

Copy `backend/.env.example` to `backend/.env` and configure your Gemini API key:
```powershell
copy .env.example .env
```

Start the Flask API server (`http://127.0.0.1:5000`):
```powershell
venv\Scripts\python.exe app.py
```

### 2. Frontend Setup
```powershell
cd frontend
npm install
npm run dev
```

Open **`http://localhost:5174/`** (or the port printed by Vite) in your browser.

---

## System Limitations

- **Selectable Text Required:** Scanned image-only PDFs without embedded selectable text (fewer than 50 extracted words) are rejected rather than OCR-processed.
- **Heuristic NER & Layout Parsing:** `en_core_web_sm` entity recognition and `(y0, x0)` block sorting work reliably on standard single- and two-column resumes, but highly stylized graphic templates or non-standard section names may reduce entity recall.
- **Local Single-Tenant Storage:** Data is persisted in a local SQLite database (`backend/resume_analyzer.db`) without multi-user authentication.
- **External API Dependency:** The **AI Bullet Rewriter** and **Interview Prep** tabs require a valid `GEMINI_API_KEY` and are subject to Google Gemini API availability and rate limits.
