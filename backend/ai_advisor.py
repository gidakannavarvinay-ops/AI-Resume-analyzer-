import json
import os
import time
from typing import Literal

from google import genai
from google.genai import errors as genai_errors
from google.genai import types
from pydantic import BaseModel, Field


class AIAdvisorError(RuntimeError):
    """Raised when Gemini optimization cannot be completed."""


class RewrittenBullet(BaseModel):
    original: str = Field(description="Original bullet or sentence from the resume.")
    rewritten: str = Field(
        description="High-impact XYZ/STAR rewritten bullet incorporating JD keywords naturally without fabricating experience."
    )
    keywords_added: list[str] = Field(
        description="Relevant JD keywords naturally woven into the rewrite."
    )
    improvement_note: str = Field(
        description="Brief explanation of why the rewrite is stronger."
    )


class BridgeProject(BaseModel):
    title: str = Field(description="Practical mini-project title.")
    target_skills: list[str] = Field(
        description="Missing skills from the JD that this project proves."
    )
    description: str = Field(
        description="Concise 2-3 sentence project scope and architecture."
    )
    deliverables: list[str] = Field(
        description="2-3 concrete deliverables or metrics to include on the resume."
    )


class InterviewQuestion(BaseModel):
    question: str = Field(description="Technical or scenario-based interview question.")
    type: Literal["Technical", "Scenario"] = Field(
        description="Whether the question is Technical or Scenario-based."
    )
    focus_area: str = Field(
        description="Skill gap or resume project targeted by this question."
    )
    expected_key_points: list[str] = Field(
        description="3-4 key points expected in a strong candidate answer."
    )


class OptimizationResponse(BaseModel):
    rewritten_bullets: list[RewrittenBullet] = Field(
        description="3 to 5 rewritten resume bullets in XYZ/STAR format."
    )
    bridge_projects: list[BridgeProject] = Field(
        description="2 practical mini-project ideas to close missing skill gaps."
    )
    interview_prep: list[InterviewQuestion] = Field(
        description="5 tailored technical and scenario-based interview questions."
    )


def generate_resume_optimization(
    resume_text: str,
    weak_bullets: list[str],
    job_title: str,
    job_description: str,
    missing_skills: list[str],
    matched_skills: list[str],
) -> dict:
    """
    Call gemini-2.5-flash with structured JSON output to generate:
      1. 3-5 rewritten bullets (XYZ / STAR)
      2. 2 bridge project recommendations
      3. 5 tailored interview prep questions
    """
    api_key = (os.getenv("GEMINI_API_KEY") or "").strip()
    if not api_key:
        raise AIAdvisorError(
            "GEMINI_API_KEY is missing. Add a valid GEMINI_API_KEY to backend/.env and restart the backend."
        )

    client = genai.Client(api_key=api_key)

    weak_bullets_block = (
        "\n".join(f"- {b}" for b in weak_bullets)
        if weak_bullets
        else "Extract 3-5 experience/project statements directly from the resume text."
    )
    missing_block = ", ".join(missing_skills) if missing_skills else "None"
    matched_block = ", ".join(matched_skills) if matched_skills else "None"

    prompt = f"""You are an expert technical career coach and ATS resume strategist.
Analyze the candidate's resume against the target role and generate actionable, strictly truthful optimizations.

TARGET ROLE: {job_title}

JOB DESCRIPTION:
{job_description[:3000]}

MATCHED SKILLS: {matched_block}
MISSING SKILLS (GAPS): {missing_block}

WEAK OR CANDIDATE BULLETS TO IMPROVE:
{weak_bullets_block}

FULL RESUME TEXT:
{resume_text[:4500]}

INSTRUCTIONS:
1. Rewritten Bullet Points (3 to 5 items):
   - Select 3-5 real bullets or project/experience statements from the candidate's resume.
   - Rewrite each using the XYZ ("Accomplished [X] as measured by [Y], by doing [Z]") or STAR format.
   - Incorporate relevant JD keywords naturally ONLY where truthful to the candidate's actual work. Never fabricate fake companies, roles, or unverified metrics (if a metric is not in the resume, use qualitative scale or bracketed placeholder like [X%]).
2. Bridge Project Recommendations (exactly 2 items):
   - Propose 2 practical, portfolio-ready mini-projects that directly prove proficiency in the MISSING SKILLS ({missing_block}).
3. Tailored Interview Prep (exactly 5 items):
   - Create 5 technical and scenario-based interview questions targeting the candidate's specific skill gaps ({missing_block}) and their listed projects/experience, with 3-4 expected key points for a strong answer.
"""

    response = None
    last_exc: Exception | None = None
    for attempt in range(3):
        try:
            response = client.models.generate_content(
                model="gemini-2.5-flash",
                contents=prompt,
                config=types.GenerateContentConfig(
                    response_mime_type="application/json",
                    response_schema=OptimizationResponse,
                    temperature=0.4,
                ),
            )
            break
        except genai_errors.APIError as exc:
            msg = str(exc)
            if "API_KEY_INVALID" in msg or "401" in msg or "403" in msg or "API key" in msg.lower():
                raise AIAdvisorError(
                    "Invalid or unauthorized GEMINI_API_KEY. Please check backend/.env and try again."
                ) from exc
            last_exc = exc
            if ("503" in msg or "429" in msg or "UNAVAILABLE" in msg) and attempt < 2:
                time.sleep(2 * (attempt + 1))
                continue
            raise AIAdvisorError(f"Gemini API error: {msg}") from exc
        except Exception as exc:
            raise AIAdvisorError(f"Failed to contact Gemini API: {exc}") from exc

    if response is None and last_exc is not None:
        raise AIAdvisorError(f"Gemini API error: {last_exc}") from last_exc

    raw_json = response.text
    if not raw_json:
        raise AIAdvisorError("Gemini returned an empty response.")

    try:
        parsed = OptimizationResponse.model_validate_json(raw_json)
        return parsed.model_dump()
    except Exception:
        # Fallback if response.text is valid JSON but slightly off schema
        try:
            return json.loads(raw_json)
        except Exception as exc:
            raise AIAdvisorError(f"Failed to parse Gemini structured output: {exc}") from exc
