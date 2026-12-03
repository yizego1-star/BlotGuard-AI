"""Analysis task creation, lookup, report download, and deletion."""

from __future__ import annotations

from flask import current_app, g, request

from backend.blotguard.core.errors import AppError
from backend.blotguard.domain.contracts import REVIEW_DECISION_LABELS, REVIEW_NOTE_LIMIT
from . import api
from .reports import report_response


def _boolean_form(name: str, default: bool = False) -> bool:
    value = request.form.get(name)
    if value is None:
        return default
    normalized = value.strip().lower()
    if normalized in {"true", "1", "yes", "on"}:
        return True
    if normalized in {"false", "0", "no", "off"}:
        return False
    raise AppError(
        "INVALID_BOOLEAN",
        f"Form field '{name}' must be true or false",
        400,
    )


@api.post("/analyses")
def create_analysis():
    uploaded = request.files.get("file")
    if uploaded is None:
        raise AppError(
            "MISSING_FILE",
            "Multipart form field 'file' is required",
            400,
        )
    if not uploaded.filename:
        raise AppError("MISSING_FILENAME", "Uploaded file has no filename", 400)
    service = current_app.extensions["blotguard_analysis_service"]
    task = service.submit(
        filename=uploaded.filename,
        media_type=uploaded.mimetype,
        stream=uploaded.stream,
        localize=_boolean_form("localize"),
        owner_id=g.user["id"],
    )
    return task, 202


@api.get("/analyses")
def list_analyses():
    service = current_app.extensions["blotguard_analysis_service"]
    limit = request.args.get("limit", default=200, type=int)
    if limit is None or limit <= 0 or limit > 500:
        raise AppError("INVALID_LIMIT", "limit must be between 1 and 500", 400)
    return {"tasks": service.list(limit=limit, owner_id=g.user["id"])}


@api.get("/analyses/<task_id>")
def get_analysis(task_id: str):
    service = current_app.extensions["blotguard_analysis_service"]
    return service.get(task_id)


@api.get("/analyses/<task_id>/report")
def get_report(task_id: str):
    repository = current_app.extensions["blotguard_repository"]
    return report_response(repository.task_detail(task_id, include_paths=True))


@api.put("/analyses/<task_id>/items/<item_id>/review")
def save_review(task_id: str, item_id: str):
    payload = request.get_json(silent=True)
    if not isinstance(payload, dict):
        raise AppError("INVALID_REVIEW", "请提交复核状态和意见。", 400)
    decision = payload.get("decision")
    note = payload.get("note", "")
    if not isinstance(decision, str) or decision not in REVIEW_DECISION_LABELS:
        raise AppError("INVALID_REVIEW", "请选择有效的复核状态。", 400)
    if not isinstance(note, str) or len(note) > REVIEW_NOTE_LIMIT:
        raise AppError("INVALID_REVIEW", f"复核意见最多 {REVIEW_NOTE_LIMIT:,} 字。", 400)
    repository = current_app.extensions["blotguard_repository"]
    return repository.save_item_review(
        task_id, item_id, decision=decision, note=note.strip(), reviewer=g.user["username"],
    )


@api.delete("/analyses/<task_id>")
def delete_analysis(task_id: str):
    service = current_app.extensions["blotguard_analysis_service"]
    service.delete(task_id)
    return "", 204
