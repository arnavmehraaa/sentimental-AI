"""
Pydantic models for the AI Sentiment Analyzer API.

Defines request/response schemas used across the application for
input validation, serialization, and OpenAPI documentation.
"""

from pydantic import BaseModel, Field
from typing import Dict, List, Union


class AnalyzeRequest(BaseModel):
    """Request model for the /api/analyze endpoint.

    Attributes:
        text: The input text to analyze for sentiment.
              Must be between 1 and 5000 characters.
    """
    text: str = Field(
        ...,
        min_length=1,
        max_length=5000,
        description="Text to analyze for sentiment (1-5000 characters)"
    )


class AnalyzeResponse(BaseModel):
    """Response model returned after sentiment analysis.

    Contains the ensemble sentiment label, confidence score,
    individual model outputs, and metadata.

    Attributes:
        sentiment:          Unified sentiment label (Positive / Negative / Neutral).
        confidence:         Ensemble confidence score (0.0 – 1.0).
        vader_scores:       Raw VADER polarity scores (pos, neg, neu, compound).
        transformer_scores: Transformer pipeline output (label, score).
        text:               The original input text that was analyzed.
        timestamp:          ISO-8601 timestamp of when the analysis was performed.
        id:                 Unique identifier for this analysis result.
    """
    sentiment: str = Field(..., description="Sentiment label: Positive, Negative, or Neutral")
    confidence: float = Field(..., ge=0.0, le=1.0, description="Confidence score between 0 and 1")
    vader_scores: Dict[str, float] = Field(..., description="VADER polarity scores")
    transformer_scores: Dict[str, Union[float, str]] = Field(
        ..., description="Transformer model scores"
    )
    text: str = Field(..., description="Original analyzed text")
    timestamp: str = Field(..., description="ISO-8601 analysis timestamp")
    id: str = Field(..., description="Unique analysis ID")


class HistoryItem(AnalyzeResponse):
    """A single history entry, inheriting all fields from AnalyzeResponse.

    Used when returning persisted analysis results from the database.
    No additional fields are needed — the base class already contains
    everything stored per analysis.
    """
    pass


class AnalyticsResponse(BaseModel):
    """Aggregated analytics across all stored analyses.

    Attributes:
        total_analyses:        Total number of analyses performed.
        sentiment_distribution: Count of each sentiment label
                                (e.g. {"Positive": 42, "Negative": 7, "Neutral": 3}).
        average_confidence:    Mean confidence score across all analyses.
        recent_trend:          List of recent sentiment labels (most-recent first).
    """
    total_analyses: int = Field(..., description="Total number of analyses stored")
    sentiment_distribution: Dict[str, int] = Field(
        ..., description="Count per sentiment label"
    )
    average_confidence: float = Field(
        ..., ge=0.0, le=1.0, description="Mean confidence across all analyses"
    )
    recent_trend: List[str] = Field(
        ..., description="Recent sentiment labels, newest first"
    )
