import json
import re
import joblib
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from vaderSentiment.vaderSentiment import SentimentIntensityAnalyzer

app = FastAPI(title="Smart Triage NLP Microservice", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

with open("data/keywords.json", "r") as f:
    CONFIG = json.load(f)

analyzer = SentimentIntensityAnalyzer()
vectorizer = joblib.load("models/tfidf_vectorizer.pkl")
classifier = joblib.load("models/dept_classifier.pkl")

STOPWORDS = {
    "the", "is", "in", "at", "of", "on", "and", "a", "to", "for", "with",
    "are", "was", "were", "be", "been", "being", "have", "has", "had", "do",
    "does", "did", "but", "by", "this", "that", "from", "or", "as", "an",
    "it", "its", "my", "our", "your", "their", "am", "into", "please", "sir"
}

class ComplaintRequest(BaseModel):
    text: str

def preprocess_text(text: str) -> str:
    text = re.sub(r"\s+", " ", text.strip().lower())
    tokens = re.findall(r"[a-z0-9]+|[!?]", text)
    cleaned = [t for t in tokens if t in {"no", "not", "never"} or t not in STOPWORDS]
    return " ".join(cleaned)

def compute_sentiment_score(text: str) -> float:
    scores = analyzer.polarity_scores(text)
    neg_intensity = max(0.0, -scores["compound"])
    return round(min(1.0, neg_intensity), 3)

def compute_keyword_severity(text: str):
    lower_text = text.lower()
    keywords_dict = CONFIG["keywords"]
    negations = set(CONFIG["negations"])

    matched = []
    max_severity = 0.0

    for phrase, weight in keywords_dict.items():
        pattern = r"\b" + re.escape(phrase) + r"\b"
        for match in re.finditer(pattern, lower_text):
            prefix_text = lower_text[:match.start()].strip()
            prev_words = re.findall(r"\b\w+\b", prefix_text)[-3:]
            if any(w in negations for w in prev_words):
                continue
            matched.append({"phrase": phrase, "weight": weight})
            if weight > max_severity:
                max_severity = weight

    return round(max_severity, 3), matched

@app.get("/health")
def health_check():
    return {"status": "NLP service running"}

@app.post("/analyze")
def analyze_complaint(payload: ComplaintRequest):
    raw_text = payload.text.strip()
    if not raw_text:
        raise HTTPException(status_code=400, detail="Complaint text cannot be empty.")

    clean_text = preprocess_text(raw_text)
    vec = vectorizer.transform([clean_text])
    predicted_dept = classifier.predict(vec)[0]
    dept_probs = classifier.predict_proba(vec)[0]
    confidence = round(float(max(dept_probs)), 3)

    S = compute_sentiment_score(raw_text)
    K, matched_keywords = compute_keyword_severity(raw_text)
    C = CONFIG["department_risk"].get(predicted_dept, 0.3)

    weights = CONFIG["weights"]
    U = (weights["w_s"] * S) + (weights["w_k"] * K) + (weights["w_c"] * C)
    U = round(min(1.0, max(0.0, U)), 3)

    thresholds = CONFIG["thresholds"]
    if K >= 0.95 or U >= thresholds["critical"]:
        urgency_level = "Critical"
    elif U >= thresholds["high"]:
        urgency_level = "High"
    elif U >= thresholds["medium"]:
        urgency_level = "Medium"
    else:
        urgency_level = "Low"

    return {
        "predicted_department": predicted_dept,
        "department_confidence": confidence,
        "urgency_level": urgency_level,
        "urgency_score": U,
        "explanation": {
            "sentiment_score_S": S,
            "keyword_severity_K": K,
            "context_risk_C": C,
            "matched_keywords": matched_keywords,
            "formula_weights": weights
        }
    }
