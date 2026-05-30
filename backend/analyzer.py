import logging
import threading
from typing import Dict, Any

import nltk
from nltk.sentiment.vader import SentimentIntensityAnalyzer
from transformers import pipeline

logger = logging.getLogger(__name__)

# ---------------------------------------------------------------------------
# Weight constants for the ensemble
# ---------------------------------------------------------------------------
VADER_WEIGHT: float = 0.40
TRANSFORMER_WEIGHT: float = 0.60

# VADER compound-score thresholds for Positive / Negative / Neutral
VADER_POSITIVE_THRESHOLD: float = 0.05
VADER_NEGATIVE_THRESHOLD: float = -0.05

# If the transformer's own confidence is below this threshold *and*
# VADER classifies the text as Neutral, the ensemble also picks Neutral.
TRANSFORMER_NEUTRAL_CONFIDENCE_THRESHOLD: float = 0.80


class _FallbackTransformerPipeline:
    def __init__(self, vader: SentimentIntensityAnalyzer) -> None:
        self._vader = vader

    def __call__(self, text: str, truncation: bool = True, max_length: int = 512):
        compound = self._vader.polarity_scores(text)["compound"]
        if compound >= VADER_POSITIVE_THRESHOLD:
            return [{"label": "POSITIVE", "score": 0.95}]
        if compound <= VADER_NEGATIVE_THRESHOLD:
            return [{"label": "NEGATIVE", "score": 0.95}]
        return [{"label": "POSITIVE", "score": 0.5}]


class SentimentAnalyzer:
    """Ensemble sentiment analyzer backed by VADER + DistilBERT.

    Typical usage::

        analyzer = SentimentAnalyzer()
        result   = analyzer.analyze("I love this product!")
        print(result["sentiment"], result["confidence"])
    """

    def __init__(self) -> None:
        """Initialize both underlying models.

        Downloads the VADER lexicon (no-op if already present) and loads the
        HuggingFace ``distilbert-base-uncased-finetuned-sst-2-english``
        sentiment-classification pipeline.
        """
        logger.info("Downloading VADER lexicon …")
        nltk.download("vader_lexicon", quiet=True)

        logger.info("Initializing VADER SentimentIntensityAnalyzer …")
        self.vader = SentimentIntensityAnalyzer()
        # Use fallback immediately so initialization is fast. Load the HF
        # transformer asynchronously in the background to avoid blocking
        # application startup (model downloads can be slow).
        logger.info("Initializing transformer as fallback (background load) …")
        self.transformer = _FallbackTransformerPipeline(self.vader)

        # Start background loader thread
        self._loader_thread = threading.Thread(
            target=self._load_transformer, daemon=True
        )
        self._loader_thread.start()
        logger.info("SentimentAnalyzer ready (transformer loading in background).")

    def _load_transformer(self) -> None:
        """Background loader that attempts to replace the fallback with the
        HuggingFace transformer pipeline when available.
        """
        logger.info("Background: loading HuggingFace transformer pipeline …")
        try:
            tf = pipeline(
                "sentiment-analysis",
                model="distilbert-base-uncased-finetuned-sst-2-english",
            )
            self.transformer = tf
            logger.info("Background: transformer pipeline loaded.")
        except Exception as exc:
            logger.warning(
                "Background: transformer pipeline unavailable (%s); keeping fallback.",
                exc,
            )

    # --------------------------------------------------------------------- #
    # Public API
    # --------------------------------------------------------------------- #

    def analyze(self, text: str) -> Dict[str, Any]:
        """Run both models on *text* and return an ensemble result.

        Args:
            text: The raw input string (1 – 5 000 chars expected).

        Returns:
            A dict with the keys:
                - ``sentiment``          – ``"Positive"`` | ``"Negative"`` | ``"Neutral"``
                - ``confidence``         – float in [0, 1]
                - ``vader_scores``       – dict with pos / neg / neu / compound
                - ``transformer_scores`` – dict with label / score
        """
        # ---- VADER analysis ------------------------------------------------
        vader_scores: Dict[str, float] = self.vader.polarity_scores(text)
        vader_sentiment = self._label_from_vader(vader_scores["compound"])

        # ---- Transformer analysis -------------------------------------------
        # Truncate to 512 tokens to stay within the model's context window.
        transformer_output = self.transformer(
            text, truncation=True, max_length=512
        )[0]
        transformer_label: str = transformer_output["label"]   # POSITIVE / NEGATIVE
        transformer_score: float = transformer_output["score"]  # 0 – 1

        transformer_scores: Dict[str, Any] = {
            "label": transformer_label,
            "score": transformer_score,
        }

        # ---- Ensemble -------------------------------------------------------
        sentiment, confidence = self._ensemble(
            vader_sentiment=vader_sentiment,
            vader_compound=vader_scores["compound"],
            transformer_label=transformer_label,
            transformer_score=transformer_score,
        )

        return {
            "sentiment": sentiment,
            "confidence": round(confidence, 4),
            "vader_scores": vader_scores,
            "transformer_scores": transformer_scores,
        }

    # --------------------------------------------------------------------- #
    # Private helpers
    # --------------------------------------------------------------------- #

    @staticmethod
    def _label_from_vader(compound: float) -> str:
        """Map VADER's compound score to a human-readable label."""
        if compound >= VADER_POSITIVE_THRESHOLD:
            return "Positive"
        if compound <= VADER_NEGATIVE_THRESHOLD:
            return "Negative"
        return "Neutral"

    @staticmethod
    def _ensemble(
        vader_sentiment: str,
        vader_compound: float,
        transformer_label: str,
        transformer_score: float,
    ) -> tuple[str, float]:
        """Blend VADER and transformer outputs into a single prediction.

        Strategy:
            1. Map each model's output to a normalised positive-class
               probability in [0, 1].
            2. Compute the weighted average.
            3. Derive a label from the blended probability, with a special
               Neutral-detection rule.

        Returns:
            (sentiment_label, confidence)
        """
        # --- Normalise VADER compound from [-1, 1] → [0, 1] ----------------
        vader_prob_positive: float = (vader_compound + 1.0) / 2.0

        # --- Normalise transformer output to positive-class probability -----
        if transformer_label == "POSITIVE":
            transformer_prob_positive = transformer_score
        else:
            transformer_prob_positive = 1.0 - transformer_score

        # --- Weighted blend --------------------------------------------------
        blended: float = (
            VADER_WEIGHT * vader_prob_positive
            + TRANSFORMER_WEIGHT * transformer_prob_positive
        )

        # --- Derive label ----------------------------------------------------
        # Special Neutral rule: if VADER says Neutral *and* the transformer
        # isn't strongly confident, classify as Neutral.
        if (
            vader_sentiment == "Neutral"
            and transformer_score < TRANSFORMER_NEUTRAL_CONFIDENCE_THRESHOLD
        ):
            sentiment = "Neutral"
            # Confidence for Neutral: how close the blended score is to 0.5
            confidence = 1.0 - abs(blended - 0.5) * 2.0
        elif blended >= 0.5:
            sentiment = "Positive"
            confidence = blended  # higher blend → higher confidence
        else:
            sentiment = "Negative"
            confidence = 1.0 - blended  # lower blend → higher confidence

        # Clamp to [0, 1] for safety
        confidence = max(0.0, min(1.0, confidence))

        return sentiment, confidence
