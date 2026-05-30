# 🧠 AI Text Sentiment Analyzer

A full-stack web application that analyzes user-entered text and predicts whether the sentiment is **Positive**, **Negative**, or **Neutral** using dual AI/NLP models.

![Python](https://img.shields.io/badge/Python-3.9+-blue?logo=python&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-0.115-009688?logo=fastapi&logoColor=white)
![HuggingFace](https://img.shields.io/badge/HuggingFace-Transformers-yellow?logo=huggingface&logoColor=white)
![NLTK](https://img.shields.io/badge/NLTK-VADER-green)
![License](https://img.shields.io/badge/License-MIT-purple)

---

## 📋 Table of Contents

- [Features](#-features)
- [Tech Stack](#-tech-stack)
- [Project Structure](#-project-structure)
- [Installation](#-installation)
- [Usage](#-usage)
- [API Documentation](#-api-documentation)
- [How It Works](#-how-it-works)
- [Screenshots](#-screenshots)
- [License](#-license)

---

## ✨ Features

### Core Features
- **Text Sentiment Analysis** — Enter any text and get instant sentiment prediction
- **Dual AI Models** — Uses both VADER (rule-based) and DistilBERT (deep learning) for accurate results
- **Confidence Scoring** — Weighted ensemble of both models provides a combined confidence score
- **Real-time Results** — Instant analysis with animated result display

### Bonus Features
- 📊 **Analytics Dashboard** — Interactive charts showing sentiment distribution and confidence trends
- 📜 **History Page** — Persistent analysis history stored in SQLite database
- 🌙 **Dark/Light Mode** — Premium dark-mode UI with light mode toggle
- 🎤 **Voice Input** — Speak your text using the Web Speech API
- 📥 **CSV Export** — Download your analysis history as a CSV file

---

## 🛠 Tech Stack

| Layer | Technology | Purpose |
|-------|-----------|---------|
| **Frontend** | HTML5, CSS3, JavaScript | User interface |
| **Backend** | FastAPI (Python) | REST API server |
| **AI Model 1** | VADER (NLTK) | Rule-based sentiment analysis |
| **AI Model 2** | DistilBERT (HuggingFace) | Deep learning sentiment analysis |
| **Database** | SQLite (aiosqlite) | Analysis history storage |
| **Charts** | Chart.js | Analytics visualizations |
| **Voice** | Web Speech API | Voice-to-text input |

---

## 📁 Project Structure

```
ai-sentiment-analyzer/
├── backend/
│   ├── main.py              # FastAPI app, routes, and server config
│   ├── analyzer.py          # Dual-model sentiment analysis engine
│   ├── database.py          # SQLite database operations
│   ├── models.py            # Pydantic request/response schemas
│   ├── README.md            # Backend run instructions and helper scripts
│   └── requirements.txt     # Python dependencies
├── frontend/
│   ├── index.html           # Single-page application
│   ├── css/
│   │   └── styles.css       # Premium dark-mode styling
│   └── js/
│       ├── app.js           # Core application logic
│       ├── charts.js        # Chart.js analytics
│       └── voice.js         # Web Speech API integration
├── README.md                # This file
└── .gitignore               # Git ignore rules
```

---

## 🚀 Installation

### Prerequisites
- Python 3.9 or higher
- pip (Python package manager)
- Git

### Step-by-Step Setup

1. **Clone the repository**
   ```bash
   git clone https://github.com/yourusername/ai-sentiment-analyzer.git
   cd ai-sentiment-analyzer
   ```

2. **Create a virtual environment** (recommended)
   ```bash
   python -m venv venv
   
   # Windows
   venv\Scripts\activate
   
   # macOS/Linux
   source venv/bin/activate
   ```

3. **Install dependencies**
   ```bash
   pip install -r backend/requirements.txt
   ```

4. **Run the application**
  - Easiest (recommended): use the included run scripts in `backend/` for your platform. They create a virtual environment, install dependencies, and start the server.

  ```bash
  # Windows (PowerShell)
  cd backend
  ./run_backend.ps1

  # Windows (cmd)
  cd backend
  run_backend.bat

  # macOS / Linux
  cd backend
  ./run_backend.sh
  ```

5. **Open in browser**
   ```
   http://localhost:8000
   ```

> **Note:** On the first run, the HuggingFace DistilBERT model (~260MB) will be downloaded automatically and cached for future use.

---

## 💡 Usage

### Analyzing Text
1. Enter your text in the input box (up to 5,000 characters)
2. Click **"Analyze Sentiment"** or press `Ctrl+Enter`
3. View the results: sentiment label, confidence score, and detailed model breakdown

### Using Voice Input
1. Click the **🎤 microphone button**
2. Speak your text clearly
3. The recognized text will appear in the input box
4. Click "Analyze Sentiment" to analyze

### Viewing History
- Scroll to the **History** section to see past analyses
- Click the **delete** button to remove individual entries
- Click **"Export CSV"** to download all history

### Analytics
- The **Analytics** section shows:
  - Sentiment distribution (doughnut chart)
  - Confidence score trends (line chart)
  - Summary statistics

---

## 📡 API Documentation

### Analyze Sentiment

```http
POST /api/analyze
Content-Type: application/json
```

**Request Body:**
```json
{
  "text": "I love this application! It's amazing."
}
```

**Response:**
```json
{
  "id": "a1b2c3d4-e5f6-7890-abcd-ef1234567890",
  "text": "I love this application! It's amazing.",
  "sentiment": "Positive",
  "confidence": 0.95,
  "vader_scores": {
    "pos": 0.567,
    "neg": 0.0,
    "neu": 0.433,
    "compound": 0.8516
  },
  "transformer_scores": {
    "label": "POSITIVE",
    "score": 0.9998
  },
  "timestamp": "2026-05-30T00:40:00"
}
```

### Get History

```http
GET /api/history?limit=50&offset=0
```

### Delete History Entry

```http
DELETE /api/history/{item_id}
```

### Clear All History

```http
DELETE /api/history
```

### Get Analytics

```http
GET /api/analytics
```

### Export CSV

```http
GET /api/history/export
```

---

## 🧪 How It Works

### Dual-Model Ensemble Approach

This application uses **two complementary AI models** for sentiment analysis:

#### 1. VADER (Valence Aware Dictionary and sEntiment Reasoner)
- **Type:** Rule-based lexicon model
- **Library:** NLTK (`nltk.sentiment.vader`)
- **Strengths:** Fast, handles social media text, emojis, slang, and punctuation emphasis
- **Output:** Compound score (-1 to +1) with breakdown (positive, negative, neutral proportions)
- **Classification Thresholds:**
  - Compound ≥ 0.05 → Positive
  - Compound ≤ -0.05 → Negative
  - Otherwise → Neutral

#### 2. DistilBERT (Transformer Model)
- **Type:** Deep learning transformer (fine-tuned for sentiment)
- **Model:** `distilbert-base-uncased-finetuned-sst-2-english`
- **Library:** HuggingFace Transformers
- **Strengths:** Understands context, sarcasm, and complex language patterns
- **Output:** Label (POSITIVE/NEGATIVE) with confidence score (0 to 1)

#### Ensemble Logic
The final prediction combines both models with a weighted approach:
- **40% weight** for VADER (good at catching explicit sentiment signals)
- **60% weight** for DistilBERT (better at understanding context)
- If both models agree, their combined confidence increases
- If they disagree, the higher-confidence model's prediction is favored
- **Neutral** is assigned when VADER detects neutrality and the transformer's confidence is below 0.8

---

## 📸 Screenshots

> Demo video included below — it autoplays muted for quick previews.

<div align="center">
  <video src="My Video.mp4" poster="My Video-Thumbnail.jpg" autoplay muted loop controls width="720">
    Your browser does not support the video tag. Download the demo: <a href="My Video.mp4">My Video.mp4</a>
  </video>
</div>

Note: Some browsers block autoplay unless the video is muted; the file is muted by default for compatibility.

---

## 📄 License

This project is licensed under the MIT License.

---

## 🙏 Acknowledgments

- [FastAPI](https://fastapi.tiangolo.com/) — Modern Python web framework
- [NLTK](https://www.nltk.org/) — Natural Language Toolkit
- [HuggingFace Transformers](https://huggingface.co/transformers/) — State-of-the-art NLP models
- [Chart.js](https://www.chartjs.org/) — JavaScript charting library
- [Google Fonts](https://fonts.google.com/) — Inter & Outfit typefaces
