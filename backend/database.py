
import json
import logging
from pathlib import Path
from typing import Any, Dict, List, Optional

import aiosqlite

logger = logging.getLogger(__name__)

# Path to the SQLite database file (lives alongside the backend code).
DB_PATH: Path = Path(__file__).parent / "sentiment_history.db"


# --------------------------------------------------------------------------- #
# Schema initialisation
# --------------------------------------------------------------------------- #

async def init_db() -> None:
    """Create the ``analysis_history`` table if it does not already exist.

    Called once during application startup.
    """
    async with aiosqlite.connect(DB_PATH) as db:
        await db.execute(
            """
            CREATE TABLE IF NOT EXISTS analysis_history (
                id               TEXT PRIMARY KEY,
                text             TEXT    NOT NULL,
                sentiment        TEXT    NOT NULL,
                confidence       REAL    NOT NULL,
                vader_scores     TEXT    NOT NULL,   -- JSON string
                transformer_scores TEXT  NOT NULL,   -- JSON string
                created_at       TEXT    NOT NULL     -- ISO-8601 timestamp
            )
            """
        )
        await db.commit()
    logger.info("Database initialised at %s", DB_PATH)


# --------------------------------------------------------------------------- #
# CRUD helpers
# --------------------------------------------------------------------------- #

async def save_analysis(data: Dict[str, Any]) -> None:
    """Persist a single analysis result.

    Args:
        data: A dict that must contain the keys
              ``id``, ``text``, ``sentiment``, ``confidence``,
              ``vader_scores`` (dict), ``transformer_scores`` (dict),
              and ``timestamp``.
    """
    async with aiosqlite.connect(DB_PATH) as db:
        await db.execute(
            """
            INSERT INTO analysis_history
                (id, text, sentiment, confidence, vader_scores,
                 transformer_scores, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?)
            """,
            (
                data["id"],
                data["text"],
                data["sentiment"],
                data["confidence"],
                json.dumps(data["vader_scores"]),
                json.dumps(data["transformer_scores"]),
                data["timestamp"],
            ),
        )
        await db.commit()
    logger.debug("Saved analysis %s", data["id"])


async def get_history(
    limit: int = 50,
    offset: int = 0,
) -> List[Dict[str, Any]]:
    """Return paginated analysis history, newest first.

    Args:
        limit:  Maximum number of rows to return.
        offset: Number of rows to skip (for pagination).

    Returns:
        A list of dicts matching the ``HistoryItem`` schema.
    """
    async with aiosqlite.connect(DB_PATH) as db:
        db.row_factory = aiosqlite.Row
        cursor = await db.execute(
            """
            SELECT id, text, sentiment, confidence,
                   vader_scores, transformer_scores, created_at
            FROM analysis_history
            ORDER BY created_at DESC
            LIMIT ? OFFSET ?
            """,
            (limit, offset),
        )
        rows = await cursor.fetchall()

    return [_row_to_dict(row) for row in rows]


async def delete_entry(entry_id: str) -> bool:
    """Delete a single analysis entry by its ID.

    Args:
        entry_id: The unique identifier of the entry to delete.

    Returns:
        ``True`` if a row was deleted, ``False`` if no matching row existed.
    """
    async with aiosqlite.connect(DB_PATH) as db:
        cursor = await db.execute(
            "DELETE FROM analysis_history WHERE id = ?",
            (entry_id,),
        )
        await db.commit()
        return cursor.rowcount > 0


async def clear_history() -> int:
    """Delete **all** rows from the history table.

    Returns:
        The number of rows deleted.
    """
    async with aiosqlite.connect(DB_PATH) as db:
        cursor = await db.execute("DELETE FROM analysis_history")
        await db.commit()
        deleted = cursor.rowcount
    logger.info("Cleared history – %d rows deleted", deleted)
    return deleted


# --------------------------------------------------------------------------- #
# Analytics
# --------------------------------------------------------------------------- #

async def get_analytics() -> Dict[str, Any]:
    """Compute aggregated statistics over the full history.

    Returns:
        A dict with ``total_analyses``, ``sentiment_distribution``,
        ``average_confidence``, and ``recent_trend``.
    """
    async with aiosqlite.connect(DB_PATH) as db:
        # Total count
        cursor = await db.execute(
            "SELECT COUNT(*) FROM analysis_history"
        )
        total: int = (await cursor.fetchone())[0]

        # Sentiment distribution (group counts)
        cursor = await db.execute(
            """
            SELECT sentiment, COUNT(*) AS cnt
            FROM analysis_history
            GROUP BY sentiment
            """
        )
        distribution: Dict[str, int] = {
            row[0]: row[1] for row in await cursor.fetchall()
        }

        # Average confidence
        cursor = await db.execute(
            "SELECT AVG(confidence) FROM analysis_history"
        )
        avg_row = await cursor.fetchone()
        avg_confidence: float = avg_row[0] if avg_row[0] is not None else 0.0

        # Recent trend: last 10 sentiment labels
        cursor = await db.execute(
            """
            SELECT sentiment
            FROM analysis_history
            ORDER BY created_at DESC
            LIMIT 10
            """
        )
        recent_trend: List[str] = [row[0] for row in await cursor.fetchall()]

    return {
        "total_analyses": total,
        "sentiment_distribution": distribution,
        "average_confidence": round(avg_confidence, 4),
        "recent_trend": recent_trend,
    }


# --------------------------------------------------------------------------- #
# Internal helpers
# --------------------------------------------------------------------------- #

def _row_to_dict(row: aiosqlite.Row) -> Dict[str, Any]:
    """Convert a database row into a dict suitable for the API response.

    Deserialises JSON-encoded score columns back into Python dicts and
    renames the DB column ``created_at`` → ``timestamp`` to match the
    Pydantic response model.
    """
    return {
        "id": row["id"],
        "text": row["text"],
        "sentiment": row["sentiment"],
        "confidence": row["confidence"],
        "vader_scores": json.loads(row["vader_scores"]),
        "transformer_scores": json.loads(row["transformer_scores"]),
        "timestamp": row["created_at"],
    }
