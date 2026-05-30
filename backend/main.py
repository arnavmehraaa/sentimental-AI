"""
FastAPI application for the AI Sentiment Analyzer.

Exposes REST endpoints for analysing text, browsing history,
exporting results, and viewing analytics.  A static-file mount
serves the frontend SPA from ``../frontend/``.
"""

import csv
import io
import logging
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import List

from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from fastapi.staticfiles import StaticFiles

from .analyzer import SentimentAnalyzer
from .safety import detect_unsafe
from .database import (
    clear_history,
    delete_entry,
    get_analytics,
    get_history,
    init_db,
    save_analysis,
)
from .models import AnalyzeRequest, AnalyzeResponse, AnalyticsResponse, HistoryItem

# --------------------------------------------------------------------------- #
# Logging
# --------------------------------------------------------------------------- #
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s  %(levelname)-8s  %(name)s  %(message)s",
)
logger = logging.getLogger(__name__)

# --------------------------------------------------------------------------- #
# Application factory
# --------------------------------------------------------------------------- #
app = FastAPI(
    title="AI Sentiment Analyzer",
    description=(
        "Analyse text sentiment using an ensemble of VADER and "
        "DistilBERT.  Stores results in SQLite and exposes history / "
        "analytics endpoints."
    ),
    version="1.0.0",
)

# Allow all origins during development so the frontend can talk to the API
# without CORS issues.
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# --------------------------------------------------------------------------- #
# Startup event – initialise DB & ML models once
# --------------------------------------------------------------------------- #
@app.on_event("startup")
async def startup_event() -> None:
    """Run once when the server starts.

    1. Creates / migrates the SQLite database.
    2. Loads VADER + transformer models into ``app.state.analyzer``.
    """
    logger.info("Starting up – initialising database …")
    await init_db()

    logger.info("Starting up – loading sentiment models …")
    app.state.analyzer = SentimentAnalyzer()

    logger.info("Startup complete.")


# --------------------------------------------------------------------------- #
# POST /api/analyze
# --------------------------------------------------------------------------- #
@app.post("/api/analyze", response_model=AnalyzeResponse)
async def analyze_text(request: AnalyzeRequest) -> AnalyzeResponse:
    """Analyse the sentiment of the supplied text.

    Runs both VADER and the DistilBERT transformer, blends their
    predictions, persists the result, and returns the full analysis.

    Raises:
        HTTPException 400: If the text is empty or whitespace-only.
        HTTPException 500: If the analysis pipeline fails unexpectedly.
    """
    # Guard against whitespace-only strings that pass min_length validation.
    cleaned_text: str = request.text.strip()
    if not cleaned_text:
        raise HTTPException(
            status_code=400,
            detail="Text must not be empty or whitespace-only.",
        )

    # Run a local, rule-based safety check before analysis. If the
    # input appears to request hacking, phishing, or other abuse, reject
    # the request with a clear 403 response.
    unsafe_reason = detect_unsafe(cleaned_text)
    if unsafe_reason:
        raise HTTPException(
            status_code=403,
            detail=(
                "Request flagged as potentially harmful or malicious: '"
                f"{unsafe_reason}'"
            ),
        )

    try:
        # Run the ensemble analyzer (CPU-bound but fast enough for sync call).
        analyzer: SentimentAnalyzer = app.state.analyzer
        result: dict = analyzer.analyze(cleaned_text)

        # Build the response payload.
        analysis_id: str = str(uuid.uuid4())
        timestamp: str = datetime.now(timezone.utc).isoformat()

        response_data = {
            "id": analysis_id,
            "text": cleaned_text,
            "sentiment": result["sentiment"],
            "confidence": result["confidence"],
            "vader_scores": result["vader_scores"],
            "transformer_scores": result["transformer_scores"],
            "timestamp": timestamp,
        }

        # Persist to SQLite.
        await save_analysis(response_data)

        return AnalyzeResponse(**response_data)

    except Exception as exc:
        logger.exception("Analysis failed for text: %.80s…", cleaned_text)
        raise HTTPException(
            status_code=500,
            detail=f"Analysis failed: {exc}",
        ) from exc


# --------------------------------------------------------------------------- #
# GET /api/history
# --------------------------------------------------------------------------- #
@app.get("/api/history", response_model=List[HistoryItem])
async def list_history(
    limit: int = Query(default=50, ge=1, le=500, description="Max items to return"),
    offset: int = Query(default=0, ge=0, description="Items to skip"),
) -> List[HistoryItem]:
    """Return paginated analysis history (newest first)."""
    rows = await get_history(limit=limit, offset=offset)
    return [HistoryItem(**row) for row in rows]


# --------------------------------------------------------------------------- #
# DELETE /api/history  (clear all)
# --------------------------------------------------------------------------- #
@app.delete("/api/history")
async def clear_all_history() -> dict:
    """Delete **all** analysis history entries.

    Returns:
        A confirmation message with the number of deleted rows.
    """
    deleted = await clear_history()
    return {"message": f"Cleared {deleted} entries."}


# --------------------------------------------------------------------------- #
# DELETE /api/history/{item_id}
# --------------------------------------------------------------------------- #
@app.delete("/api/history/{item_id}")
async def delete_history_item(item_id: str) -> dict:
    """Delete a single analysis entry by its UUID.

    Raises:
        HTTPException 404: If no entry with the given ID exists.
    """
    found = await delete_entry(item_id)
    if not found:
        raise HTTPException(status_code=404, detail="Entry not found.")
    return {"message": "Entry deleted."}


# --------------------------------------------------------------------------- #
# GET /api/analytics
# --------------------------------------------------------------------------- #
@app.get("/api/analytics", response_model=AnalyticsResponse)
async def analytics() -> AnalyticsResponse:
    """Return aggregated analytics over all stored analyses."""
    data = await get_analytics()
    return AnalyticsResponse(**data)


# --------------------------------------------------------------------------- #
# GET /api/history/export
# --------------------------------------------------------------------------- #
@app.get("/api/history/export")
async def export_history() -> StreamingResponse:
    """Export the full analysis history as a downloadable CSV file.

    The CSV contains columns: id, text, sentiment, confidence,
    vader_compound, transformer_label, transformer_score, timestamp.
    """
    rows = await get_history(limit=10_000, offset=0)

    # Build CSV in memory.
    buffer = io.StringIO()
    writer = csv.writer(buffer)
    writer.writerow([
        "id", "text", "sentiment", "confidence",
        "vader_compound", "transformer_label", "transformer_score",
        "timestamp",
    ])
    for row in rows:
        writer.writerow([
            row["id"],
            row["text"],
            row["sentiment"],
            row["confidence"],
            row["vader_scores"].get("compound", ""),
            row["transformer_scores"].get("label", ""),
            row["transformer_scores"].get("score", ""),
            row["timestamp"],
        ])

    # Rewind and stream the response.
    buffer.seek(0)
    return StreamingResponse(
        iter([buffer.getvalue()]),
        media_type="text/csv",
        headers={
            "Content-Disposition": "attachment; filename=sentiment_history.csv"
        },
    )


# --------------------------------------------------------------------------- #
# Static file mount (frontend SPA) – MUST come last so it doesn't shadow
# the API routes above.
# --------------------------------------------------------------------------- #
_frontend_dir: Path = Path(__file__).parent.parent / "frontend"
if _frontend_dir.is_dir():
    app.mount(
        "/",
        StaticFiles(directory=_frontend_dir, html=True),
        name="static",
    )
    logger.info("Serving frontend from %s", _frontend_dir)
else:
    logger.warning(
        "Frontend directory not found at %s – static file serving disabled.",
        _frontend_dir,
    )
