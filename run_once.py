"""Temporary, revision-pinned job. Only a Render environment change can start it."""

import os
import threading
from pathlib import Path

from fastapi.responses import FileResponse


def install(app):
    revision = os.getenv("RENDER_GIT_COMMIT")
    if not revision or os.getenv("AGENTLENS_BENCHMARK_REV") != revision:
        return
    from benchmark import benchmark

    out = Path(".cache/benchmark.json")
    status = {"running": True}

    def run():
        try:

            def update(x):
                status.pop("waiting", None)
                status.update(x)

            benchmark(out, update)
        except Exception as e:
            category = str(e).split(": ")[-1]
            status["failure"] = (
                category
                if category
                in (
                    "free_tier_quota",
                    "rate_or_quota",
                    "billing",
                    "timeout",
                    "busy",
                    "Daily budget reached",
                    "output_schema",
                    "Evidence alignment",
                    "Item order",
                    "provider",
                    "invalid_response",
                    "unauthorized",
                    "access_denied",
                    "model_unavailable",
                    "request_invalid",
                )
                else type(e).__name__
            )
        finally:
            status["running"] = False

    @app.get("/benchmark-progress", include_in_schema=False)
    def progress():
        if status.get("complete"):
            return FileResponse(out, media_type="application/json")
        return dict(status)

    threading.Thread(target=run, daemon=True).start()
