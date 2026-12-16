import re
from typing import Any

_EMAIL_RE = re.compile(r"[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}")
_PHONE_RE = re.compile(
    r"(?:\+?\d{1,3}[\s.-]?)?(?:\(?\d{3}\)?[\s.-]?)\d{3}[\s.-]?\d{4}"
)
_LINKEDIN_RE = re.compile(r"(?:https?://)?(?:www\.)?linkedin\.com/in/[A-Za-z0-9_-]+", re.IGNORECASE)
_GITHUB_RE = re.compile(r"(?:https?://)?(?:www\.)?github\.com/[A-Za-z0-9_-]+", re.IGNORECASE)

_SECTION_PATTERNS: dict[str, re.Pattern[str]] = {
    "Education": re.compile(r"\b(?:education|academic\s+background|academics)\b", re.IGNORECASE),
    "Experience": re.compile(
        r"\b(?:experience|work\s+experience|professional\s+experience|internships?|employment)\b",
        re.IGNORECASE,
    ),
    "Projects": re.compile(r"\b(?:projects?|personal\s+projects?|academic\s+projects?)\b", re.IGNORECASE),
    "Skills": re.compile(
        r"\b(?:skills|technical\s+skills|core\s+competencies|technologies)\b",
        re.IGNORECASE,
    ),
}

_METRIC_RE = re.compile(
    r"(?:"
    r"\d+(?:\.\d+)?\s*%"
    r"|\b\d+(?:\.\d+)?x\b"
    r"|\$\s*\d[\d,]*(?:\.\d+)?[kKmMbB]?"
    r"|\b\d[\d,]*\+"
    r"|\b\d+(?:\.\d+)?\s*(?:ms|sec|seconds|mins|minutes|hours|hrs|GB|MB|TB|RPS|QPS|requests/s)\b"
    r")",
    re.IGNORECASE,
)

_STRONG_ACTION_VERBS = {
    "accelerated", "achieved", "analyzed", "architected", "automated",
    "built", "collaborated", "configured", "created", "decreased",
    "delivered", "deployed", "designed", "developed", "devised",
    "engineered", "enhanced", "established", "evaluated", "executed",
    "fine-tuned", "implemented", "improved", "increased", "integrated",
    "launched", "led", "managed", "mentored", "migrated",
    "modeled", "optimized", "orchestrated", "pioneered", "reduced",
    "refactored", "researched", "resolved", "scaled", "spearheaded",
    "streamlined", "trained", "transformed", "validated",
}

_PASSIVE_PHRASE_RE = re.compile(
    r"\b(?:responsible\s+for|worked\s+on|helped\s+(?:with|in)|assisted\s+(?:with|in)|"
    r"involved\s+in|duties\s+included|tasked\s+with|participated\s+in)\b",
    re.IGNORECASE,
)


def _extract_candidate_bullets(raw_text: str) -> list[str]:
    """Extract bullet-like or achievement lines from resume text."""
    bullets: list[str] = []
    for line in raw_text.splitlines():
        stripped = line.strip()
        if not stripped:
            continue
        is_bullet = stripped[0] in {"-", "•", "*", "▪", "◦"}
        clean = stripped.lstrip("-•*▪◦ \t").strip()
        words = clean.split()
        if is_bullet and len(words) >= 4:
            bullets.append(clean)
        elif (
            len(words) >= 6
            and "@" not in clean
            and ":" not in clean[:25]
            and not _LINKEDIN_RE.search(clean)
            and not _GITHUB_RE.search(clean)
        ):
            # Include sentence-like experience/project lines (excluding skill-category lists)
            bullets.append(clean)
    return bullets


def analyze_ats_compatibility(
    raw_text: str,
    email: str | None = None,
    phone: str | None = None,
) -> dict[str, Any]:
    """
    Deterministic, rule-based ATS compatibility audit.
    Returns ats_score (0-100), passed_checks, warnings, metrics, and weak_bullets.
    """
    passed_checks: list[dict[str, str]] = []
    warnings: list[dict[str, str]] = []
    score = 0

    # 1. Contact Check (20 pts)
    has_email = bool(email or _EMAIL_RE.search(raw_text))
    has_phone = bool(phone or _PHONE_RE.search(raw_text))
    has_linkedin = bool(_LINKEDIN_RE.search(raw_text))
    has_github = bool(_GITHUB_RE.search(raw_text))

    if has_email:
        score += 7
        passed_checks.append({
            "category": "Contact Info",
            "title": "Valid Email Address Found",
            "detail": "ATS parsers can reliably extract your email contact.",
        })
    else:
        warnings.append({
            "category": "Contact Info",
            "title": "Missing Email Address",
            "detail": "Add a clear email address at the top of your resume.",
            "severity": "high",
        })

    if has_phone:
        score += 7
        passed_checks.append({
            "category": "Contact Info",
            "title": "Phone Number Detected",
            "detail": "A standard phone number format was detected.",
        })
    else:
        warnings.append({
            "category": "Contact Info",
            "title": "Missing Phone Number",
            "detail": "Include a phone number in a standard format (e.g., +1 415-555-0192).",
            "severity": "medium",
        })

    if has_linkedin or has_github:
        score += 6
        found_profiles = [
            name for name, flag in (("LinkedIn", has_linkedin), ("GitHub", has_github)) if flag
        ]
        passed_checks.append({
            "category": "Contact Info",
            "title": f"Professional Profile Link ({', '.join(found_profiles)})",
            "detail": "Direct profile URLs help recruiters and ATS enrich your profile.",
        })
    else:
        warnings.append({
            "category": "Contact Info",
            "title": "Missing LinkedIn / GitHub Link",
            "detail": "Add a full linkedin.com/in/... or github.com/... URL to your header.",
            "severity": "medium",
        })

    # 2. Section Headers Check (20 pts)
    found_sections: list[str] = []
    missing_sections: list[str] = []
    for section_name, pattern in _SECTION_PATTERNS.items():
        if pattern.search(raw_text):
            found_sections.append(section_name)
            score += 5
        else:
            missing_sections.append(section_name)

    if not missing_sections:
        passed_checks.append({
            "category": "Section Headers",
            "title": "All Core ATS Sections Present",
            "detail": f"Detected standard headings: {', '.join(found_sections)}.",
        })
    else:
        if found_sections:
            passed_checks.append({
                "category": "Section Headers",
                "title": f"Detected {len(found_sections)}/4 Core Sections",
                "detail": f"Found: {', '.join(found_sections)}.",
            })
        warnings.append({
            "category": "Section Headers",
            "title": f"Missing Standard Section(s): {', '.join(missing_sections)}",
            "detail": "Legacy ATS systems expect explicit headings for Education, Experience/Internships, Projects, and Skills.",
            "severity": "high" if len(missing_sections) >= 2 else "medium",
        })

    # 3. Quantifiable Impact Check (20 pts)
    bullets = _extract_candidate_bullets(raw_text)
    quantified_lines = [line for line in bullets if _METRIC_RE.search(line)]
    quantified_count = len(quantified_lines)

    if quantified_count >= 3:
        score += 20
        passed_checks.append({
            "category": "Quantifiable Impact",
            "title": f"{quantified_count} Quantified Achievements Found",
            "detail": "Strong use of percentages, multipliers, latency, or scale metrics.",
        })
    elif quantified_count >= 1:
        score += 10
        warnings.append({
            "category": "Quantifiable Impact",
            "title": f"Only {quantified_count} Quantified Achievement(s) Found",
            "detail": "Aim for at least 3 bullet points with measurable impact (%, 2x, $, 100+, ms latency, accuracy).",
            "severity": "medium",
        })
    else:
        warnings.append({
            "category": "Quantifiable Impact",
            "title": "No Quantifiable Metrics Detected",
            "detail": "Add numbers, percentages, or scale metrics (e.g., 'reduced latency by 35%') to demonstrate impact.",
            "severity": "high",
        })

    # 4. Action Verbs Check (20 pts)
    strong_verb_count = 0
    passive_bullets: list[str] = []
    weak_bullets: list[str] = []

    for line in bullets:
        first_word = re.sub(r"[^a-zA-Z-]", "", line.split()[0]).lower()
        is_passive = bool(_PASSIVE_PHRASE_RE.search(line))
        if is_passive:
            passive_bullets.append(line)
            weak_bullets.append(line)
        elif first_word in _STRONG_ACTION_VERBS:
            strong_verb_count += 1
        elif not _METRIC_RE.search(line):
            weak_bullets.append(line)

    if bullets:
        strong_ratio = strong_verb_count / len(bullets)
        if strong_ratio >= 0.4 and not passive_bullets:
            score += 20
            passed_checks.append({
                "category": "Action Verbs",
                "title": "Strong Action-Oriented Bullet Points",
                "detail": f"{strong_verb_count} statement(s) lead with impactful action verbs and no passive filler phrases were found.",
            })
        elif strong_verb_count >= 1 and len(passive_bullets) <= 1:
            score += 12
            warnings.append({
                "category": "Action Verbs",
                "title": "Some Bullets Lack Strong Leading Action Verbs",
                "detail": "Start every experience and project bullet with a decisive verb like Engineered, Built, Optimized, or Designed.",
                "severity": "low",
            })
        else:
            score += 5
            warnings.append({
                "category": "Action Verbs",
                "title": f"Weak or Passive Phrasing Detected ({len(passive_bullets)} passive)",
                "detail": "Replace passive phrases like 'Responsible for' or 'Worked on' with strong action verbs.",
                "severity": "medium",
            })
    else:
        warnings.append({
            "category": "Action Verbs",
            "title": "No Clear Bullet Points Detected",
            "detail": "Use concise bullet points starting with strong action verbs under Experience and Projects.",
            "severity": "medium",
        })

    # 5. Length & Formatting Check (20 pts)
    words = re.findall(r"\S+", raw_text)
    word_count = len(words)

    if 300 <= word_count <= 800:
        score += 10
        passed_checks.append({
            "category": "Length & Formatting",
            "title": f"Ideal Resume Length ({word_count} words)",
            "detail": "Falls cleanly within the 300–800 word sweet spot for a 1-page resume.",
        })
    elif 200 <= word_count < 300 or 800 < word_count <= 1050:
        score += 5
        warnings.append({
            "category": "Length & Formatting",
            "title": f"Suboptimal Word Count ({word_count} words)",
            "detail": "Ideal 1-page resumes contain 300–800 words. Tighten verbose bullets or expand thin project descriptions.",
            "severity": "low",
        })
    else:
        warnings.append({
            "category": "Length & Formatting",
            "title": f"Word Count Out of Range ({word_count} words)",
            "detail": "Resumes under 200 words appear sparse; resumes over 1050 words risk truncation or recruiter fatigue.",
            "severity": "medium",
        })

    non_empty_lines = [l.strip() for l in raw_text.splitlines() if l.strip()]
    short_lines = sum(1 for l in non_empty_lines if len(l.split()) <= 3)
    short_ratio = (short_lines / len(non_empty_lines)) if non_empty_lines else 0.0
    pipe_lines = sum(1 for l in non_empty_lines[2:] if "|" in l)

    if short_ratio <= 0.55 and pipe_lines <= 3:
        score += 10
        passed_checks.append({
            "category": "Length & Formatting",
            "title": "ATS-Friendly Layout Structure",
            "detail": "No excessive multi-column fragmentation or embedded table artifacts detected.",
        })
    else:
        score += 4
        warnings.append({
            "category": "Length & Formatting",
            "title": "Potential Multi-Column / Table Fragmentation",
            "detail": "Detected fragmented short lines or table delimiters that can scramble reading order in legacy ATS parsers.",
            "severity": "medium",
        })

    return {
        "ats_score": min(100, max(0, score)),
        "passed_checks": passed_checks,
        "warnings": warnings,
        "metrics": {
            "word_count": word_count,
            "quantified_achievements": quantified_count,
            "strong_action_verbs": strong_verb_count,
            "passive_phrases": len(passive_bullets),
            "sections_found": found_sections,
        },
        "weak_bullets": weak_bullets[:8],
    }
