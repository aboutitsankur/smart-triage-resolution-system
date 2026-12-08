import os
import re
import joblib
import pandas as pd
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.svm import LinearSVC
from sklearn.calibration import CalibratedClassifierCV
from sklearn.model_selection import train_test_split
from sklearn.metrics import classification_report

STOPWORDS = {
    "the", "is", "in", "at", "of", "on", "and", "a", "to", "for", "with",
    "are", "was", "were", "be", "been", "being", "have", "has", "had", "do",
    "does", "did", "but", "by", "this", "that", "from", "or", "as", "an",
    "it", "its", "my", "our", "your", "their", "am", "into", "please", "sir"
}

def preprocess_text(text: str) -> str:
    text = re.sub(r"\s+", " ", text.strip().lower())
    tokens = re.findall(r"[a-z0-9]+|[!?]", text)
    cleaned = [t for t in tokens if t in {"no", "not", "never"} or t not in STOPWORDS]
    return " ".join(cleaned)

def train():
    df = pd.read_csv("data/complaints_dataset.csv")
    df["clean_text"] = df["text"].apply(preprocess_text)

    X_train, X_test, y_train, y_test = train_test_split(
        df["clean_text"], df["department"], test_size=0.2, random_state=42, stratify=df["department"]
    )

    vectorizer = TfidfVectorizer(ngram_range=(1, 2), max_features=3000)
    X_train_vec = vectorizer.fit_transform(X_train)
    X_test_vec = vectorizer.transform(X_test)

    classifier = CalibratedClassifierCV(LinearSVC(random_state=42))
    classifier.fit(X_train_vec, y_train)

    print(classification_report(y_test, classifier.predict(X_test_vec)))

    os.makedirs("models", exist_ok=True)
    joblib.dump(vectorizer, "models/tfidf_vectorizer.pkl")
    joblib.dump(classifier, "models/dept_classifier.pkl")
    print("Models saved in models/")

if __name__ == "__main__":
    train()
