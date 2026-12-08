# Smart Triage & Resolution System

**Automated Urgency Detection in Institutional Grievance Systems Using NLP Sentiment and Contextual Keyword Analysis**

Traditional campus grievance portals capture complaints digitally but still rely on manual review to judge severity, assign departments, and prioritize escalations. This project automates first-level grievance triage by combining supervised text classification, sentiment intensity analysis, negation-aware safety keyword detection, and department-specific risk scoring into a single explainable urgency score.

---

## Key Features

- **Automated Department Routing:** Classifies incoming complaints into institutional departments (`Safety & Security`, `Maintenance`, `IT`, `Administration`, `Finance`) using a TF-IDF and Calibrated Linear SVM pipeline.
- **Explainable Urgency Fusion ($U$):** Computes a normalized urgency score $U = w_s S + w_k K + w_c C$ combining VADER negative sentiment intensity ($S$), negation-aware contextual keyword severity ($K$), and department risk ($C$), mapping tickets into **Critical**, **High**, **Medium**, and **Low** priority bands.
- **Negation-Aware Context Filtering:** Distinguishes real emergencies from negated phrases (e.g., *"no fire in the lab"* vs. *"fire near server room"*).
- **Zero-Touch Routing & TTR Auto-Escalation:** Assigns Time-to-Resolution (TTR) SLA timers based on priority (`Critical: 2h`, `High: 12h`, `Medium: 48h`, `Low: 72h`) and automatically escalates overdue tickets with full audit logs.
- **Anonymous Grievance Privacy:** Supports confidential reporting by masking student identity and issuing SHA-256 hashed tracking tokens (`ANON-XXXXXXXX`).
- **Role-Based Access Control (RBAC):** Separate workflows for Students (lodge complaints, view personal history, track via ID/token) and Admins (department queues, explainability breakdown, manual reassignment, and status updates).

---

## System Architecture

```text
smart-triage-system/
├── nlp-service/          # Python FastAPI microservice (TF-IDF + SVM, VADER, Keyword Fusion)
│   ├── data/             # Labeled complaint corpus & weighted keyword dictionary
│   ├── models/           # Pre-trained vectorizer & classifier artifacts (.pkl)
│   ├── train.py          # Model training & evaluation script
│   └── main.py           # REST API (/analyze)
├── backend/              # Node.js & Express API gateway
│   ├── data/             # JSON persistence for users, grievances & audit trails
│   └── server.js         # Auth, RBAC, anonymous token hashing & TTR escalation scheduler
└── frontend/             # Responsive HTML5, CSS3 & Vanilla JavaScript portal
    ├── index.html
    ├── style.css
    └── app.js
