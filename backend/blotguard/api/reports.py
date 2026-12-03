"""Serve the same reviewed PDF through all report download routes."""

from flask import current_app, send_file

from backend.blotguard.core.errors import AppError
from backend.blotguard.domain.contracts import TaskStatus


def report_response(task: dict, *, download_name: str | None = None, as_attachment: bool = True):
    report = next(
        (artifact for artifact in task["artifacts"] if artifact["kind"] == "report"),
        None,
    )
    if report is None:
        if task["status"] == TaskStatus.FAILED:
            error = task.get("error") or {}
            raise AppError("TASK_FAILED", error.get("message") or "Analysis task failed", 409,
                           {"task_error": error})
        raise AppError("REPORT_NOT_READY", "The report is not available for this task", 409)
    if any(item["review"] is not None for item in task["items"]):
        source = current_app.extensions["blotguard_report_service"].reviewed_snapshot(task)
    else:
        source = current_app.extensions["blotguard_storage"].absolute(report["path"])
    return send_file(
        source,
        mimetype=report["media_type"],
        as_attachment=as_attachment,
        download_name=download_name or report["filename"],
        conditional=True,
    )
