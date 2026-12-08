const express = require("express");
const cors = require("cors");
const crypto = require("crypto");
const fs = require("fs");
const path = require("path");

const app = express();
const PORT = 5000;
const NLP_URL = "http://127.0.0.1:8000/analyze";

app.use(cors());
app.use(express.json());

const DATA_DIR = path.join(__dirname, "data");
const USERS_FILE = path.join(DATA_DIR, "users.json");
const TICKETS_FILE = path.join(DATA_DIR, "grievances.json");

if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

function hashPassword(pwd) {
  return crypto.createHash("sha256").update(pwd).digest("hex");
}

function initStorage() {
  if (!fs.existsSync(USERS_FILE)) {
    const defaultUsers = [
      {
        id: "USR-01",
        name: "Super Admin",
        rollId: "ADMIN-001",
        email: "admin@college.edu",
        password: hashPassword("admin123"),
        role: "admin",
        department: "ALL"
      },
      {
        id: "USR-02",
        name: "Safety Officer",
        rollId: "ADMIN-002",
        email: "safety@college.edu",
        password: hashPassword("safety123"),
        role: "admin",
        department: "Safety & Security"
      },
      {
        id: "USR-03",
        name: "IT Head",
        rollId: "ADMIN-003",
        email: "it@college.edu",
        password: hashPassword("it123"),
        role: "admin",
        department: "IT"
      }
    ];
    fs.writeFileSync(USERS_FILE, JSON.stringify(defaultUsers, null, 2));
  }

  if (!fs.existsSync(TICKETS_FILE)) {
    const seedTickets = [
      {
        id: "GRV-1042",
        tokenHash: null,
        trackingToken: null,
        submittedBy: "rohan@college.edu",
        isAnonymous: false,
        studentName: "Rohan Verma",
        studentId: "2200320130088",
        title: "Sparking in Block B electrical panel",
        text: "There is a short circuit and sparking near the second floor chemistry lab.",
        department: "Safety & Security",
        urgency: "Critical",
        score: 0.84,
        status: "Open",
        createdAt: Date.now() - 3 * 3600 * 1000,
        deadline: Date.now() - 1 * 3600 * 1000,
        explanation: {
          sentiment_score_S: 0.35,
          keyword_severity_K: 1.0,
          context_risk_C: 0.9,
          matched_keywords: [
            { phrase: "short circuit", weight: 1.0 },
            { phrase: "sparking", weight: 0.95 }
          ]
        },
        audit: [
          {
            time: new Date(Date.now() - 3 * 3600 * 1000).toLocaleString(),
            note: "Complaint lodged & auto-routed to Safety & Security."
          }
        ]
      }
    ];
    fs.writeFileSync(TICKETS_FILE, JSON.stringify(seedTickets, null, 2));
  }
}

initStorage();

const readUsers = () => JSON.parse(fs.readFileSync(USERS_FILE, "utf8"));
const writeUsers = (data) => fs.writeFileSync(USERS_FILE, JSON.stringify(data, null, 2));
const readTickets = () => JSON.parse(fs.readFileSync(TICKETS_FILE, "utf8"));
const writeTickets = (data) => fs.writeFileSync(TICKETS_FILE, JSON.stringify(data, null, 2));

const TTR_HOURS = {
  Critical: 2,
  High: 12,
  Medium: 48,
  Low: 72
};

function runEscalationCheck() {
  const tickets = readTickets();
  const now = Date.now();
  let updated = false;

  tickets.forEach((t) => {
    if (t.status !== "Resolved" && t.status !== "Escalated" && now > t.deadline) {
      t.status = "Escalated";
      t.audit.push({
        time: new Date().toLocaleString(),
        note: `TTR SLA (${TTR_HOURS[t.urgency]}h) breached. Auto-escalated to Super Admin.`
      });
      updated = true;
    }
  });

  if (updated) writeTickets(tickets);
}

setInterval(runEscalationCheck, 60 * 1000);

app.post("/api/auth/register", (req, res) => {
  const { name, rollId, email, password } = req.body;
  if (!name || !rollId || !email || !password) {
    return res.status(400).json({ error: "All fields are required." });
  }

  const users = readUsers();
  if (users.some((u) => u.email.toLowerCase() === email.toLowerCase())) {
    return res.status(409).json({ error: "Email already registered." });
  }

  const newUser = {
    id: "USR-" + Math.floor(1000 + Math.random() * 9000),
    name: name.trim(),
    rollId: rollId.trim(),
    email: email.trim().toLowerCase(),
    password: hashPassword(password),
    role: "student",
    department: null
  };

  users.push(newUser);
  writeUsers(users);

  const { password: _, ...safeUser } = newUser;
  res.status(201).json({ user: safeUser });
});

app.post("/api/auth/login", (req, res) => {
  const { email, password } = req.body;
  const users = readUsers();
  const user = users.find(
    (u) => u.email.toLowerCase() === (email || "").trim().toLowerCase() && u.password === hashPassword(password || "")
  );

  if (!user) {
    return res.status(401).json({ error: "Invalid email or password." });
  }

  const { password: _, ...safeUser } = user;
  res.json({ user: safeUser });
});

app.post("/api/grievances", async (req, res) => {
  const { title, text, isAnonymous, studentName, studentId, userEmail } = req.body;
  if (!title || !text) {
    return res.status(400).json({ error: "Title and details are required." });
  }

  try {
    const nlpRes = await fetch(NLP_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: `${title}. ${text}` })
    });

    if (!nlpRes.ok) {
      return res.status(502).json({ error: "NLP service failed to analyze text." });
    }

    const nlp = await nlpRes.json();
    const caseId = "GRV-" + Math.floor(1000 + Math.random() * 9000);
    const rawToken = isAnonymous ? "ANON-" + crypto.randomBytes(4).toString("hex").toUpperCase() : null;
    const tokenHash = rawToken ? hashPassword(rawToken) : null;
    const hours = TTR_HOURS[nlp.urgency_level] || 48;

    const ticket = {
      id: caseId,
      tokenHash,
      trackingToken: rawToken,
      submittedBy: (userEmail || "").toLowerCase(),
      isAnonymous: Boolean(isAnonymous),
      studentName: isAnonymous ? "Anonymous Reporter" : studentName,
      studentId: isAnonymous ? "HIDDEN" : studentId,
      title: title.trim(),
      text: text.trim(),
      department: nlp.predicted_department,
      urgency: nlp.urgency_level,
      score: nlp.urgency_score,
      status: "Open",
      createdAt: Date.now(),
      deadline: Date.now() + hours * 3600 * 1000,
      explanation: nlp.explanation,
      audit: [
        {
          time: new Date().toLocaleString(),
          note: `Complaint analyzed (U=${nlp.urgency_score}) and routed to ${nlp.predicted_department}.`
        }
      ]
    };

    const tickets = readTickets();
    tickets.unshift(ticket);
    writeTickets(tickets);

    res.status(201).json({
      ticket,
      trackingId: isAnonymous ? rawToken : caseId,
      ttrHours: hours
    });
  } catch (err) {
    res.status(500).json({ error: "Could not reach Python NLP server at port 8000." });
  }
});

app.get("/api/grievances/user/:email", (req, res) => {
  runEscalationCheck();
  const email = req.params.email.trim().toLowerCase();
  const tickets = readTickets().filter((t) => t.submittedBy === email);
  res.json({ tickets });
});

app.get("/api/grievances/track/:query", (req, res) => {
  runEscalationCheck();
  const q = req.params.query.trim().toUpperCase();
  const tickets = readTickets();

  let found = tickets.find((t) => t.id.toUpperCase() === q);
  if (!found && q.startsWith("ANON-")) {
    const hashed = hashPassword(q);
    found = tickets.find((t) => t.tokenHash === hashed);
  }

  if (!found) {
    return res.status(404).json({ error: "No grievance found for this Case ID or Token." });
  }

  const { submittedBy, ...publicTicket } = found;
  res.json({ ticket: publicTicket });
});

app.get("/api/grievances", (req, res) => {
  runEscalationCheck();
  const tickets = readTickets().map(({ submittedBy, trackingToken, ...rest }) => rest);
  res.json({ tickets });
});

app.patch("/api/grievances/:id", (req, res) => {
  const { status, department, actor } = req.body;
  const tickets = readTickets();
  const ticket = tickets.find((t) => t.id === req.params.id);

  if (!ticket) {
    return res.status(404).json({ error: "Ticket not found." });
  }

  if (status && status !== ticket.status) {
    ticket.status = status;
    ticket.audit.push({
      time: new Date().toLocaleString(),
      note: `${actor || "Admin"} updated status to ${status}.`
    });
  }

  if (department && department !== ticket.department) {
    ticket.department = department;
    ticket.audit.push({
      time: new Date().toLocaleString(),
      note: `${actor || "Admin"} reassigned department to ${department}.`
    });
  }

  writeTickets(tickets);
  res.json({ ticket });
});

app.listen(PORT, () => {
  console.log(`Backend gateway running at http://localhost:${PORT}`);
});