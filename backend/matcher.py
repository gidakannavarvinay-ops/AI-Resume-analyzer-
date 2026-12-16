import re
from typing import Any

import numpy as np
from sentence_transformers import SentenceTransformer
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity

from parser import _SKILL_PATTERNS, extract_skills

_MODEL_NAME = "all-MiniLM-L6-v2"
_embedding_model: SentenceTransformer | None = None


def get_embedding_model() -> SentenceTransformer:
    """Singleton accessor for the SentenceTransformer model."""
    global _embedding_model
    if _embedding_model is None:
        _embedding_model = SentenceTransformer(_MODEL_NAME)
    return _embedding_model


def _clean_text(text: str) -> str:
    """Normalize whitespace and strip non-printable noise for TF-IDF."""
    text = re.sub(r"https?://\S+", " ", text)
    text = re.sub(r"[^\w\s+#./-]", " ", text)
    return re.sub(r"\s+", " ", text).strip()


def _split_sentences(text: str) -> list[str]:
    """Split text into meaningful requirement/experience sentences or bullet lines."""
    raw_chunks = re.split(r"[\n•●▪]+|(?<=[.!?])\s+", text)
    sentences = []
    for chunk in raw_chunks:
        clean = re.sub(r"\s+", " ", chunk).strip(" -*|\t")
        if len(clean) >= 20 and len(clean.split()) >= 4:
            sentences.append(clean)
    return sentences


def _count_skill_mentions(text: str) -> dict[str, int]:
    """Count how many times each canonical skill (or its aliases) appears in text."""
    counts: dict[str, int] = {}
    for pattern, canonical_name, _category in _SKILL_PATTERNS:
        matches = pattern.findall(text)
        if matches:
            counts[canonical_name] = counts.get(canonical_name, 0) + len(matches)
    return counts


def _flatten_skills(categorized_skills: dict[str, list[str]]) -> tuple[set[str], dict[str, str]]:
    """Return a set of all canonical skills and a skill -> category lookup."""
    all_skills: set[str] = set()
    skill_to_cat: dict[str, str] = {}
    for category, skills in categorized_skills.items():
        for skill in skills:
            all_skills.add(skill)
            skill_to_cat[skill] = category
    return all_skills, skill_to_cat


def _compute_tfidf_score(resume_text: str, jd_text: str) -> float:
    """Compute TF-IDF cosine similarity (0–100) between cleaned resume and JD."""
    clean_resume = _clean_text(resume_text)
    clean_jd = _clean_text(jd_text)
    if not clean_resume or not clean_jd:
        return 0.0

    vectorizer = TfidfVectorizer(stop_words="english")
    try:
        matrix = vectorizer.fit_transform([clean_resume, clean_jd])
        sim = float(cosine_similarity(matrix[0:1], matrix[1:2])[0][0])
    except ValueError:
        return 0.0

    return round(max(0.0, min(1.0, sim)) * 100.0, 1)


def _compute_semantic_score(resume_text: str, jd_text: str) -> float:
    """
    Compute Sentence-Transformer cosine similarity (0–100) between resume
    experience/project sentences and JD requirements.
    """
    model = get_embedding_model()

    resume_sentences = _split_sentences(resume_text) or [resume_text[:1500]]
    jd_sentences = _split_sentences(jd_text) or [jd_text[:1500]]

    # Cap sentence count for predictable latency
    resume_sentences = resume_sentences[:60]
    jd_sentences = jd_sentences[:40]

    resume_emb = model.encode(resume_sentences, normalize_embeddings=True)
    jd_emb = model.encode(jd_sentences, normalize_embeddings=True)

    # Pairwise cosine similarity matrix: shape (len(jd_sentences), len(resume_sentences))
    sim_matrix = np.matmul(jd_emb, resume_emb.T)
    best_per_jd_req = np.max(sim_matrix, axis=1)
    sentence_sim = float(np.mean(best_per_jd_req))

    # Also compute document-level similarity for holistic context
    doc_emb = model.encode(
        [resume_text[:3000], jd_text[:3000]], normalize_embeddings=True
    )
    doc_sim = float(np.dot(doc_emb[0], doc_emb[1]))

    blended = 0.7 * sentence_sim + 0.3 * doc_sim
    return round(max(0.0, min(1.0, blended)) * 100.0, 1)


def _get_status_label(score: float) -> str:
    if score >= 80.0:
        return "Strong Match"
    if score >= 60.0:
        return "Good Match"
    if score >= 40.0:
        return "Partial Match"
    return "Low Match"


def analyze_resume_match(
    resume_text: str,
    resume_skills_dict: dict[str, list[str]],
    job_title: str,
    job_description: str,
) -> dict[str, Any]:
    """
    Run the hybrid matching engine combining:
      - Skill Taxonomy Score (50%)
      - Semantic Similarity Score (35%)
      - TF-IDF Keyword Score (15%)
    """
    jd_skills_dict = extract_skills(job_description)
    jd_skills_set, jd_skill_cats = _flatten_skills(jd_skills_dict)

    # Ensure resume skills include any fresh matches from raw_text
    if not resume_skills_dict:
        resume_skills_dict = extract_skills(resume_text)
    resume_skills_set, resume_skill_cats = _flatten_skills(resume_skills_dict)

    resume_mention_counts = _count_skill_mentions(resume_text)

    matched_skills = sorted(jd_skills_set & resume_skills_set)
    missing_skills = sorted(jd_skills_set - resume_skills_set)
    bonus_skills = sorted(resume_skills_set - jd_skills_set)

    # 1. Skill Taxonomy Score (50%)
    if jd_skills_set:
        skill_match_score = round((len(matched_skills) / len(jd_skills_set)) * 100.0, 1)
    else:
        skill_match_score = 0.0

    # Per-skill breakdown for JD required skills
    per_skill: list[dict[str, Any]] = []
    for skill in sorted(jd_skills_set):
        category = jd_skill_cats.get(skill, "Other")
        if skill in resume_skills_set:
            mentions = resume_mention_counts.get(skill, 1)
            # 1 mention -> 80%, 2 -> 85%, 3 -> 90%, 4 -> 95%, 5+ -> 100%
            pct = min(100, 75 + min(mentions, 5) * 5)
            per_skill.append(
                {
                    "skill": skill,
                    "category": category,
                    "score": pct,
                    "mentions": mentions,
                    "status": "Matched",
                }
            )
        else:
            per_skill.append(
                {
                    "skill": skill,
                    "category": category,
                    "score": 0,
                    "mentions": 0,
                    "status": "Missing",
                }
            )

    # Sort breakdown: matched highest first, then missing alphabetically
    per_skill.sort(key=lambda item: (-item["score"], item["skill"].lower()))

    # 2. Semantic Similarity Score (35%)
    semantic_score = _compute_semantic_score(resume_text, job_description)

    # 3. TF-IDF Keyword Score (15%)
    tfidf_score = _compute_tfidf_score(resume_text, job_description)

    overall_score = round(
        0.50 * skill_match_score + 0.35 * semantic_score + 0.15 * tfidf_score,
        1,
    )
    status_label = _get_status_label(overall_score)

    return {
        "job_title": job_title,
        "job_description": job_description,
        "overall_score": overall_score,
        "status_label": status_label,
        "skill_match_score": skill_match_score,
        "semantic_score": semantic_score,
        "tfidf_score": tfidf_score,
        "matched_skills": [
            {"skill": s, "category": jd_skill_cats.get(s, "Other")}
            for s in matched_skills
        ],
        "missing_skills": [
            {"skill": s, "category": jd_skill_cats.get(s, "Other")}
            for s in missing_skills
        ],
        "bonus_skills": [
            {"skill": s, "category": resume_skill_cats.get(s, "Other")}
            for s in bonus_skills
        ],
        "skill_breakdown": per_skill,
    }
