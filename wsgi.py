"""Production WSGI entrypoint."""

from backend.blotguard import create_app


app = create_app()
app.extensions["blotguard_analysis_service"].resume_unfinished_tasks()
