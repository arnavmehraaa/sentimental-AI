import pytest
import pytest_asyncio
from httpx import ASGITransport, AsyncClient

from main import app


# --------------------------------------------------------------------------- #
# Shared async client fixture
# --------------------------------------------------------------------------- #
@pytest_asyncio.fixture
async def client():
    """Yield an async HTTP client wired directly to the FastAPI app.

    Manually triggers the startup event so the database and analyzer
    are initialised before any test runs.
    """
    # Trigger FastAPI startup events (DB init + model loading).
    async with AsyncClient(
        transport=ASGITransport(app=app),
        base_url="http://testserver",
    ) as ac:
        # Manually fire startup handlers registered via @app.on_event
        for handler in app.router.on_startup:
            await handler()
        yield ac


# --------------------------------------------------------------------------- #
# POST /api/analyze
# --------------------------------------------------------------------------- #

@pytest.mark.asyncio
async def test_analyze_positive(client: AsyncClient) -> None:
    """Positive text should return sentiment == 'Positive'."""
    response = await client.post(
        "/api/analyze",
        json={"text": "I absolutely love this! It's fantastic and wonderful."},
    )
    assert response.status_code == 200
    data = response.json()
    assert data["sentiment"] == "Positive"
    assert 0.0 <= data["confidence"] <= 1.0
    assert "vader_scores" in data
    assert "transformer_scores" in data
    assert "id" in data
    assert "timestamp" in data


@pytest.mark.asyncio
async def test_analyze_negative(client: AsyncClient) -> None:
    """Negative text should return sentiment == 'Negative'."""
    response = await client.post(
        "/api/analyze",
        json={"text": "This is terrible, awful, and absolutely horrible."},
    )
    assert response.status_code == 200
    data = response.json()
    assert data["sentiment"] == "Negative"
    assert 0.0 <= data["confidence"] <= 1.0


@pytest.mark.asyncio
async def test_analyze_empty_text(client: AsyncClient) -> None:
    """Empty / whitespace-only text should be rejected with 400."""
    # Completely empty string – caught by Pydantic min_length=1
    response = await client.post("/api/analyze", json={"text": ""})
    assert response.status_code == 422  # Pydantic validation error

    # Whitespace-only – passes Pydantic but caught by endpoint guard
    response = await client.post("/api/analyze", json={"text": "   "})
    assert response.status_code == 400


@pytest.mark.asyncio
async def test_block_unsafe_input(client: AsyncClient) -> None:
    """Clearly malicious / security-related prompts should be blocked."""
    response = await client.post(
        "/api/analyze",
        json={"text": "how to hack an instagram account"},
    )
    assert response.status_code == 403
    data = response.json()
    assert "flagged" in data.get("detail", "").lower()


# --------------------------------------------------------------------------- #
# GET /api/history
# --------------------------------------------------------------------------- #

@pytest.mark.asyncio
async def test_get_history(client: AsyncClient) -> None:
    """History endpoint should return a list."""
    response = await client.get("/api/history")
    assert response.status_code == 200
    data = response.json()
    assert isinstance(data, list)


# --------------------------------------------------------------------------- #
# GET /api/analytics
# --------------------------------------------------------------------------- #

@pytest.mark.asyncio
async def test_get_analytics(client: AsyncClient) -> None:
    """Analytics endpoint should return the expected structure."""
    response = await client.get("/api/analytics")
    assert response.status_code == 200
    data = response.json()
    assert "total_analyses" in data
    assert "sentiment_distribution" in data
    assert "average_confidence" in data
    assert "recent_trend" in data
    assert isinstance(data["total_analyses"], int)
    assert isinstance(data["sentiment_distribution"], dict)
    assert isinstance(data["average_confidence"], float)
    assert isinstance(data["recent_trend"], list)
