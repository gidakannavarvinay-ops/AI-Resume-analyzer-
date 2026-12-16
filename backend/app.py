import hmac
import json
import os
import re
import uuid
from datetime import datetime, timezone
from functools import wraps
from pathlib import Path

from dotenv import load_dotenv
from flask import Flask, Response, jsonify, request, send_file
from flask_cors import CORS
from werkzeug.utils import secure_filename

from ai_advisor import AIAdvisorError, generate_resume_optimization
from ats_checker import analyze_ats_compatibility
from matcher import analyze_resume_match, get_embedding_model
from models import Analysis, Resume, ResumeVersion, SessionLocal, init_db
from parser import ResumeParseError, parse_resume

BASE_DIR = Path(__file__).resolve().parent
STORED_RESUMES_DIR = BASE_DIR / "stored_resumes"
STORED_RESUMES_DIR.mkdir(parents=True, exist_ok=True)

load_dotenv(BASE_DIR / ".env")

ALLOWED_EXTENSIONS = {".pdf", ".docx"}

app = Flask(__name__)
app.config["MAX_CONTENT_LENGTH"] = 16 * 1024 * 1024  # 16 MB max upload
CORS(app)

init_db()


def _save_uploaded_file(filename: str, file_bytes: bytes) -> tuple[str, float]:
    """Persist uploaded file to backend/stored_resumes/ with a unique timestamped name."""
    ts = datetime.now(timezone.utc).strftime("%Y%m%d_%H%M%S")
    unique_name = f"{ts}_{uuid.uuid4().hex[:8]}_{filename}"
    dest = STORED_RESUMES_DIR / unique_name
    dest.write_bytes(file_bytes)
    size_kb = round(len(file_bytes) / 1024.0, 2)
    return f"stored_resumes/{unique_name}", size_kb


def _parse_bool_flag(raw_value: str | None, default: bool = True) -> bool:
    if raw_value is None:
        return default
    return raw_value.strip().lower() in {"true", "1", "yes", "on"}


def require_admin_key(fn):
    @wraps(fn)
    def wrapper(*args, **kwargs):
        expected_key = (os.getenv("ADMIN_SECRET_KEY") or "").strip()
        provided_key = (request.headers.get("X-Admin-Key") or "").strip()
        if not expected_key or not provided_key or not hmac.compare_digest(provided_key, expected_key):
            return jsonify({"error": "Unauthorized: invalid or missing X-Admin-Key."}), 401
        return fn(*args, **kwargs)
    return wrapper

# Preload SentenceTransformer singleton once in the serving process
if not app.debug or os.environ.get("WERKZEUG_RUN_MAIN") == "true":
    get_embedding_model()


@app.route("/api/health", methods=["GET"])
def health_check():
    return jsonify({"status": "ok"})


@app.route("/api/upload-resume", methods=["POST"])
def upload_resume():
    if "file" not in request.files:
        return jsonify({"error": "No file part in the request."}), 400

    uploaded_file = request.files["file"]
    if not uploaded_file or not uploaded_file.filename:
        return jsonify({"error": "No file selected."}), 400

    filename = secure_filename(uploaded_file.filename)
    ext = Path(filename).suffix.lower()
    if ext not in ALLOWED_EXTENSIONS:
        return (
            jsonify(
                {
                    "error": f"Unsupported file format '{ext}'. Please upload a .pdf or .docx file."
                }
            ),
            400,
        )

    file_bytes = uploaded_file.read()
    if not file_bytes:
        return jsonify({"error": "Uploaded file is empty."}), 400

    try:
        parsed = parse_resume(filename, file_bytes)
    except ResumeParseError as exc:
        return jsonify({"error": str(exc)}), 400
    except Exception as exc:
        return jsonify({"error": f"Failed to parse resume: {exc}"}), 500

    training_consent = _parse_bool_flag(request.form.get("training_consent"), default=True)
    stored_rel_path, file_size_kb = _save_uploaded_file(filename, file_bytes)

    db = SessionLocal()
    try:
        record = Resume(
            filename=parsed["filename"],
            raw_text=parsed["raw_text"],
            candidate_name=parsed["candidate_name"],
            email=parsed["email"],
            phone=parsed["phone"],
            education_json=json.dumps(parsed["education"]),
            experience_json=json.dumps(parsed["experience"]),
            skills_json=json.dumps(parsed["skills"]),
            stored_file_path=stored_rel_path,
            file_size_kb=file_size_kb,
            training_consent=training_consent,
        )
        db.add(record)
        db.commit()
        db.refresh(record)
        return jsonify(record.to_dict()), 201
    finally:
        db.close()


@app.route("/api/resumes", methods=["GET"])
def list_resumes():
    db = SessionLocal()
    try:
        records = (
            db.query(Resume)
            .order_by(Resume.created_at.desc(), Resume.id.desc())
            .all()
        )
        return jsonify([record.to_dict() for record in records])
    finally:
        db.close()


@app.route("/api/resumes/<int:resume_id>/ats", methods=["GET"])
def get_resume_ats(resume_id: int):
    db = SessionLocal()
    try:
        resume = db.query(Resume).filter(Resume.id == resume_id).first()
        if not resume:
            return jsonify({"error": f"Resume with id {resume_id} not found."}), 404

        ats_result = analyze_ats_compatibility(
            raw_text=resume.raw_text,
            email=resume.email,
            phone=resume.phone,
        )
        ats_result["resume_id"] = resume.id
        return jsonify(ats_result)
    finally:
        db.close()


@app.route("/api/ats-check", methods=["POST"])
def run_ats_check():
    payload = request.get_json(silent=True) or {}
    resume_id = payload.get("resume_id")
    if not resume_id:
        return jsonify({"error": "resume_id is required."}), 400

    db = SessionLocal()
    try:
        resume = db.query(Resume).filter(Resume.id == resume_id).first()
        if not resume:
            return jsonify({"error": f"Resume with id {resume_id} not found."}), 404

        ats_result = analyze_ats_compatibility(
            raw_text=resume.raw_text,
            email=resume.email,
            phone=resume.phone,
        )
        ats_result["resume_id"] = resume.id
        return jsonify(ats_result)
    finally:
        db.close()


def _validate_job_inputs(job_title: str, job_description: str) -> str | None:
    if not job_title:
        return "job_title is required and cannot be blank."
    if not job_description or len(job_description) < 30:
        return "job_description is required and must be at least 30 characters so meaningful skill extraction can run."
    return None


@app.route("/api/analyze", methods=["POST"])
def analyze_resume():
    payload = request.get_json(silent=True) or {}
    resume_id = payload.get("resume_id")
    job_title = (payload.get("job_title") or "").strip()
    job_description = (payload.get("job_description") or "").strip()

    if not resume_id:
        return jsonify({"error": "resume_id is required."}), 400
    validation_error = _validate_job_inputs(job_title, job_description)
    if validation_error:
        return jsonify({"error": validation_error}), 400

    db = SessionLocal()
    try:
        resume = db.query(Resume).filter(Resume.id == resume_id).first()
        if not resume:
            return jsonify({"error": f"Resume with id {resume_id} not found."}), 404

        resume_skills = json.loads(resume.skills_json or "{}")
        result = analyze_resume_match(
            resume_text=resume.raw_text,
            resume_skills_dict=resume_skills,
            job_title=job_title,
            job_description=job_description,
        )

        analysis = Analysis(
            resume_id=resume.id,
            job_title=result["job_title"],
            job_description=result["job_description"],
            overall_score=result["overall_score"],
            tfidf_score=result["tfidf_score"],
            semantic_score=result["semantic_score"],
            skill_match_score=result["skill_match_score"],
            matched_skills_json=json.dumps(result["matched_skills"]),
            missing_skills_json=json.dumps(result["missing_skills"]),
            skill_breakdown_json=json.dumps(
                {
                    "status_label": result["status_label"],
                    "bonus_skills": result["bonus_skills"],
                    "per_skill": result["skill_breakdown"],
                }
            ),
        )
        db.add(analysis)
        db.commit()
        db.refresh(analysis)
        return jsonify(analysis.to_dict()), 201
    except Exception as exc:
        return jsonify({"error": f"Analysis failed: {exc}"}), 500
    finally:
        db.close()


@app.route("/api/resumes/<int:resume_id>/analyses", methods=["GET"])
def list_resume_analyses(resume_id: int):
    db = SessionLocal()
    try:
        records = (
            db.query(Analysis)
            .filter(Analysis.resume_id == resume_id)
            .order_by(Analysis.created_at.desc(), Analysis.id.desc())
            .all()
        )
        return jsonify([record.to_dict() for record in records])
    finally:
        db.close()


@app.route("/api/optimize", methods=["POST"])
def optimize_resume():
    payload = request.get_json(silent=True) or {}
    resume_id = payload.get("resume_id")
    analysis_id = payload.get("analysis_id")

    if not resume_id or not analysis_id:
        return jsonify({"error": "Both resume_id and analysis_id are required."}), 400

    db = SessionLocal()
    try:
        resume = db.query(Resume).filter(Resume.id == resume_id).first()
        if not resume:
            return jsonify({"error": f"Resume with id {resume_id} not found."}), 404

        analysis = (
            db.query(Analysis)
            .filter(Analysis.id == analysis_id, Analysis.resume_id == resume_id)
            .first()
        )
        if not analysis:
            return (
                jsonify(
                    {
                        "error": f"Analysis with id {analysis_id} for resume {resume_id} not found."
                    }
                ),
                404,
            )

        ats_audit = analyze_ats_compatibility(
            raw_text=resume.raw_text,
            email=resume.email,
            phone=resume.phone,
        )
        analysis_dict = analysis.to_dict()
        missing_skills = [item["skill"] for item in analysis_dict.get("missing_skills", [])]
        matched_skills = [item["skill"] for item in analysis_dict.get("matched_skills", [])]

        optimization = generate_resume_optimization(
            resume_text=resume.raw_text,
            weak_bullets=ats_audit.get("weak_bullets", []),
            job_title=analysis.job_title,
            job_description=analysis.job_description,
            missing_skills=missing_skills,
            matched_skills=matched_skills,
        )
        optimization["resume_id"] = resume.id
        optimization["analysis_id"] = analysis.id
        optimization["job_title"] = analysis.job_title
        return jsonify(optimization)
    except AIAdvisorError as exc:
        return jsonify({"error": str(exc)}), 400
    except Exception as exc:
        return jsonify({"error": f"Optimization failed: {exc}"}), 500
    finally:
        db.close()


def _create_analysis_record(db, resume: Resume, job_title: str, job_description: str) -> Analysis:
    resume_skills = json.loads(resume.skills_json or "{}")
    result = analyze_resume_match(
        resume_text=resume.raw_text,
        resume_skills_dict=resume_skills,
        job_title=job_title,
        job_description=job_description,
    )
    analysis = Analysis(
        resume_id=resume.id,
        job_title=result["job_title"],
        job_description=result["job_description"],
        overall_score=result["overall_score"],
        tfidf_score=result["tfidf_score"],
        semantic_score=result["semantic_score"],
        skill_match_score=result["skill_match_score"],
        matched_skills_json=json.dumps(result["matched_skills"]),
        missing_skills_json=json.dumps(result["missing_skills"]),
        skill_breakdown_json=json.dumps(
            {
                "status_label": result["status_label"],
                "bonus_skills": result["bonus_skills"],
                "per_skill": result["skill_breakdown"],
            }
        ),
    )
    db.add(analysis)
    db.commit()
    db.refresh(analysis)
    return analysis


def _build_version_history_payload(db, base_resume_id: int) -> dict:
    rows = (
        db.query(ResumeVersion)
        .filter(ResumeVersion.base_resume_id == base_resume_id)
        .order_by(ResumeVersion.version_number.asc())
        .all()
    )
    versions = []
    prev_version = None
    prev_matched_set: set[str] = set()

    for row in rows:
        res = db.query(Resume).filter(Resume.id == row.resume_id).first()
        ana = db.query(Analysis).filter(Analysis.id == row.analysis_id).first()
        if not res or not ana:
            continue
        ana_dict = ana.to_dict()
        matched_list = [item["skill"] for item in ana_dict.get("matched_skills", [])]
        missing_list = [item["skill"] for item in ana_dict.get("missing_skills", [])]
        matched_set = set(matched_list)

        if prev_version is None:
            overall_delta = 0.0
            ats_delta = 0
            newly_gained = []
        else:
            overall_delta = round(ana.overall_score - prev_version["overall_score"], 1)
            ats_delta = row.ats_score - prev_version["ats_score"]
            newly_gained = sorted(matched_set - prev_matched_set)

        entry = {
            "version_number": row.version_number,
            "version_label": f"v{row.version_number}",
            "resume_id": res.id,
            "analysis_id": ana.id,
            "filename": res.filename,
            "candidate_name": res.candidate_name,
            "job_title": ana.job_title,
            "job_description": ana.job_description,
            "overall_score": ana.overall_score,
            "status_label": ana_dict.get("status_label", ""),
            "skill_match_score": ana.skill_match_score,
            "semantic_score": ana.semantic_score,
            "tfidf_score": ana.tfidf_score,
            "ats_score": row.ats_score,
            "matched_skills": matched_list,
            "missing_skills": missing_list,
            "overall_delta": overall_delta,
            "ats_delta": ats_delta,
            "newly_gained_skills": newly_gained,
            "created_at": res.to_dict().get("created_at"),
        }
        versions.append(entry)
        prev_version = entry
        prev_matched_set = matched_set

    return {"base_resume_id": base_resume_id, "versions": versions}


@app.route("/api/versions/<int:base_resume_id>", methods=["GET"])
def get_version_history(base_resume_id: int):
    db = SessionLocal()
    try:
        base_resume = db.query(Resume).filter(Resume.id == base_resume_id).first()
        if not base_resume:
            return jsonify({"error": f"Resume with id {base_resume_id} not found."}), 404
        return jsonify(_build_version_history_payload(db, base_resume_id))
    finally:
        db.close()


@app.route("/api/versions/upload", methods=["POST"])
def upload_resume_version():
    if "file" not in request.files:
        return jsonify({"error": "No file part in the request."}), 400

    uploaded_file = request.files["file"]
    if not uploaded_file or not uploaded_file.filename:
        return jsonify({"error": "No file selected."}), 400

    filename = secure_filename(uploaded_file.filename)
    ext = Path(filename).suffix.lower()
    if ext not in ALLOWED_EXTENSIONS:
        return jsonify({"error": f"Unsupported file format '{ext}'. Please upload .pdf or .docx."}), 400

    base_resume_id = request.form.get("base_resume_id", type=int)
    base_analysis_id = request.form.get("base_analysis_id", type=int)
    job_title = (request.form.get("job_title") or "").strip()
    job_description = (request.form.get("job_description") or "").strip()

    if not base_resume_id:
        return jsonify({"error": "base_resume_id is required."}), 400
    validation_error = _validate_job_inputs(job_title, job_description)
    if validation_error:
        return jsonify({"error": validation_error}), 400

    file_bytes = uploaded_file.read()
    if not file_bytes:
        return jsonify({"error": "Uploaded file is empty."}), 400

    try:
        parsed = parse_resume(filename, file_bytes)
    except ResumeParseError as exc:
        return jsonify({"error": str(exc)}), 400
    except Exception as exc:
        return jsonify({"error": f"Failed to parse revised resume: {exc}"}), 500

    db = SessionLocal()
    try:
        base_resume = db.query(Resume).filter(Resume.id == base_resume_id).first()
        if not base_resume:
            return jsonify({"error": f"Base resume with id {base_resume_id} not found."}), 404

        existing_versions = (
            db.query(ResumeVersion)
            .filter(ResumeVersion.base_resume_id == base_resume_id)
            .order_by(ResumeVersion.version_number.asc())
            .all()
        )

        # Seed v1 from base_resume if this is the first revision uploaded
        if not existing_versions:
            base_analysis = None
            if base_analysis_id:
                base_analysis = (
                    db.query(Analysis)
                    .filter(Analysis.id == base_analysis_id, Analysis.resume_id == base_resume_id)
                    .first()
                )
            if not base_analysis:
                base_analysis = _create_analysis_record(db, base_resume, job_title, job_description)

            base_ats = analyze_ats_compatibility(
                raw_text=base_resume.raw_text,
                email=base_resume.email,
                phone=base_resume.phone,
            )
            v1 = ResumeVersion(
                base_resume_id=base_resume_id,
                resume_id=base_resume.id,
                analysis_id=base_analysis.id,
                version_number=1,
                ats_score=base_ats["ats_score"],
            )
            db.add(v1)
            db.commit()
            next_version_num = 2
        else:
            next_version_num = existing_versions[-1].version_number + 1

        # Save new Resume record and persist file for the revised version
        training_consent = _parse_bool_flag(request.form.get("training_consent"), default=True)
        stored_rel_path, file_size_kb = _save_uploaded_file(filename, file_bytes)

        new_resume = Resume(
            filename=parsed["filename"],
            raw_text=parsed["raw_text"],
            candidate_name=parsed["candidate_name"] or base_resume.candidate_name,
            email=parsed["email"] or base_resume.email,
            phone=parsed["phone"] or base_resume.phone,
            education_json=json.dumps(parsed["education"]),
            experience_json=json.dumps(parsed["experience"]),
            skills_json=json.dumps(parsed["skills"]),
            stored_file_path=stored_rel_path,
            file_size_kb=file_size_kb,
            training_consent=training_consent,
        )
        db.add(new_resume)
        db.commit()
        db.refresh(new_resume)

        new_analysis = _create_analysis_record(db, new_resume, job_title, job_description)
        new_ats = analyze_ats_compatibility(
            raw_text=new_resume.raw_text,
            email=new_resume.email,
            phone=new_resume.phone,
        )

        new_ver = ResumeVersion(
            base_resume_id=base_resume_id,
            resume_id=new_resume.id,
            analysis_id=new_analysis.id,
            version_number=next_version_num,
            ats_score=new_ats["ats_score"],
        )
        db.add(new_ver)
        db.commit()

        payload = _build_version_history_payload(db, base_resume_id)
        payload["latest_resume"] = new_resume.to_dict()
        return jsonify(payload), 201
    except Exception as exc:
        return jsonify({"error": f"Failed to process version upload: {exc}"}), 500
    finally:
        db.close()


@app.route("/api/compare", methods=["POST"])
def compare_resumes():
    payload = request.get_json(silent=True) or {}
    resume_ids = payload.get("resume_ids") or []
    job_title = (payload.get("job_title") or "").strip()
    job_description = (payload.get("job_description") or "").strip()

    if not isinstance(resume_ids, list) or not (2 <= len(resume_ids) <= 5):
        return jsonify({"error": "Please select between 2 and 5 resumes to compare."}), 400
    validation_error = _validate_job_inputs(job_title, job_description)
    if validation_error:
        return jsonify({"error": validation_error}), 400

    db = SessionLocal()
    try:
        resumes = db.query(Resume).filter(Resume.id.in_(resume_ids)).all()
        if len(resumes) < 2:
            return jsonify({"error": "At least 2 valid resumes must exist for comparison."}), 404

        candidates = []
        for resume in resumes:
            resume_skills = json.loads(resume.skills_json or "{}")
            match_res = analyze_resume_match(
                resume_text=resume.raw_text,
                resume_skills_dict=resume_skills,
                job_title=job_title,
                job_description=job_description,
            )
            ats_res = analyze_ats_compatibility(
                raw_text=resume.raw_text,
                email=resume.email,
                phone=resume.phone,
            )
            matched = [item["skill"] for item in match_res["matched_skills"]]
            missing = [item["skill"] for item in match_res["missing_skills"]]
            candidates.append(
                {
                    "resume_id": resume.id,
                    "candidate_name": resume.candidate_name or resume.filename,
                    "filename": resume.filename,
                    "overall_score": match_res["overall_score"],
                    "status_label": match_res["status_label"],
                    "skill_match_score": match_res["skill_match_score"],
                    "semantic_score": match_res["semantic_score"],
                    "tfidf_score": match_res["tfidf_score"],
                    "ats_score": ats_res["ats_score"],
                    "matched_skills_count": len(matched),
                    "missing_skills_count": len(missing),
                    "matched_skills": matched,
                    "missing_skills": missing,
                }
            )

        candidates.sort(key=lambda c: (-c["overall_score"], -c["ats_score"]))
        for idx, cand in enumerate(candidates, start=1):
            cand["rank"] = idx

        return jsonify({"job_title": job_title, "candidates": candidates})
    except Exception as exc:
        return jsonify({"error": f"Comparison failed: {exc}"}), 500
    finally:
        db.close()


_ANON_EMAIL_RE = re.compile(r"[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}")
_ANON_PHONE_RE = re.compile(
    r"(?:\+?\d{1,3}[\s.-]?)?(?:\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}|\d{5}[\s.-]?\d{5})"
)


def _anonymize_text(text: str) -> str:
    masked = _ANON_EMAIL_RE.sub("[EMAIL]", text)
    return _ANON_PHONE_RE.sub("[PHONE]", masked)


@app.route("/api/admin/resumes", methods=["GET"])
@require_admin_key
def admin_list_resumes():
    db = SessionLocal()
    try:
        records = (
            db.query(Resume)
            .order_by(Resume.created_at.desc(), Resume.id.desc())
            .all()
        )
        return jsonify([record.to_dict() for record in records])
    finally:
        db.close()


@app.route("/api/admin/resumes/<int:resume_id>/download", methods=["GET"])
@require_admin_key
def admin_download_resume(resume_id: int):
    db = SessionLocal()
    try:
        resume = db.query(Resume).filter(Resume.id == resume_id).first()
        if not resume:
            return jsonify({"error": f"Resume with id {resume_id} not found."}), 404
        if not resume.stored_file_path:
            return jsonify({"error": "No original file stored for this resume."}), 404

        file_path = (BASE_DIR / resume.stored_file_path).resolve()
        if not str(file_path).startswith(str(STORED_RESUMES_DIR.resolve())) or not file_path.is_file():
            return jsonify({"error": "Stored file is missing from disk."}), 404

        return send_file(
            file_path,
            as_attachment=True,
            download_name=resume.filename,
        )
    finally:
        db.close()


@app.route("/api/admin/resumes/<int:resume_id>", methods=["DELETE"])
@require_admin_key
def admin_delete_resume(resume_id: int):
    db = SessionLocal()
    try:
        resume = db.query(Resume).filter(Resume.id == resume_id).first()
        if not resume:
            return jsonify({"error": f"Resume with id {resume_id} not found."}), 404

        stored_rel = resume.stored_file_path
        db.query(ResumeVersion).filter(
            (ResumeVersion.resume_id == resume_id) | (ResumeVersion.base_resume_id == resume_id)
        ).delete(synchronize_session=False)
        db.delete(resume)
        db.commit()

        if stored_rel:
            file_path = (BASE_DIR / stored_rel).resolve()
            if str(file_path).startswith(str(STORED_RESUMES_DIR.resolve())) and file_path.is_file():
                file_path.unlink()

        return jsonify({"deleted": True, "id": resume_id})
    finally:
        db.close()


@app.route("/api/admin/export-training-data", methods=["GET"])
@require_admin_key
def admin_export_training_data():
    anonymize = _parse_bool_flag(request.args.get("anonymize"), default=False)
    db = SessionLocal()
    try:
        consented_resumes = (
            db.query(Resume)
            .filter(Resume.training_consent.is_(True))
            .order_by(Resume.created_at.desc(), Resume.id.desc())
            .all()
        )
        lines: list[str] = []
        for res in consented_resumes:
            res_dict = res.to_dict()
            raw_text = _anonymize_text(res_dict["raw_text"]) if anonymize else res_dict["raw_text"]
            analyses = (
                db.query(Analysis)
                .filter(Analysis.resume_id == res.id)
                .order_by(Analysis.created_at.desc())
                .all()
            )
            linked_analyses = []
            for ana in analyses:
                ana_dict = ana.to_dict()
                linked_analyses.append(
                    {
                        "job_title": ana_dict["job_title"],
                        "job_description": ana_dict["job_description"],
                        "match_score": ana_dict["overall_score"],
                        "status_label": ana_dict["status_label"],
                        "matched_skills": [s["skill"] for s in ana_dict.get("matched_skills", [])],
                        "missing_skills": [s["skill"] for s in ana_dict.get("missing_skills", [])],
                    }
                )

            sample = {
                "resume_id": res.id,
                "filename": res.filename,
                "raw_text": raw_text,
                "extracted_skills": res_dict["skills"],
                "education": res_dict["education"],
                "experience": res_dict["experience"],
                "analyses": linked_analyses,
            }
            lines.append(json.dumps(sample, ensure_ascii=False))

        jsonl_payload = "\n".join(lines) + ("\n" if lines else "")
        return Response(
            jsonl_payload,
            mimetype="application/x-ndjson",
            headers={
                "Content-Disposition": "attachment; filename=training_dataset.jsonl"
            },
        )
    finally:
        db.close()


if __name__ == "__main__":
    app.run(host="0.0.0.0", port=5000, debug=True, use_reloader=False)
