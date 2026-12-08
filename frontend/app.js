const API_BASE = "http://localhost:5000/api";
const SESSION_KEY = "smart_triage_user";

const URGENCY_RANK = { Critical: 4, High: 3, Medium: 2, Low: 1 };
let cachedTickets = [];
let myTicketsCache = [];

function getCurrentUser() {
  const raw = sessionStorage.getItem(SESSION_KEY);
  return raw ? JSON.parse(raw) : null;
}

function setCurrentUser(user) {
  if (user) {
    sessionStorage.setItem(SESSION_KEY, JSON.stringify(user));
  } else {
    sessionStorage.removeItem(SESSION_KEY);
  }
  syncUIWithAuth();
}

function switchTab(tabId) {
  document.querySelectorAll(".tab-btn").forEach((b) => b.classList.remove("active"));
  document.querySelectorAll(".tab-panel").forEach((p) => p.classList.remove("active"));

  const targetBtn = document.querySelector(`.tab-btn[data-tab="${tabId}"]`);
  const targetPanel = document.getElementById(tabId);
  if (targetBtn) targetBtn.classList.add("active");
  if (targetPanel) targetPanel.classList.add("active");

  if (tabId === "admin") loadAdminQueue();
  if (tabId === "my-list") loadMyComplaints();
}

function syncUIWithAuth() {
  const user = getCurrentUser();
  const authSection = document.getElementById("auth-section");
  const appViews = document.getElementById("app-views");
  const navTabs = document.getElementById("nav-tabs");
  const userControls = document.getElementById("user-controls");
  const adminTabBtn = document.getElementById("admin-tab-btn");
  const myComplaintsBtn = document.getElementById("my-complaints-btn");

  if (!user) {
    authSection.classList.remove("hidden");
    appViews.classList.add("hidden");
    navTabs.classList.add("hidden");
    userControls.classList.add("hidden");
    return;
  }

  authSection.classList.add("hidden");
  appViews.classList.remove("hidden");
  navTabs.classList.remove("hidden");
  userControls.classList.remove("hidden");

  document.getElementById("user-badge").textContent =
    user.role === "admin" ? `${user.name} (${user.department})` : `${user.name} (${user.rollId})`;

  document.getElementById("student-name").value = user.name;
  document.getElementById("student-id").value = user.rollId;

  if (user.role === "admin") {
    adminTabBtn.classList.remove("hidden");
    myComplaintsBtn.classList.add("hidden");
    const deptDropdown = document.getElementById("filter-dept");
    if (user.department && user.department !== "ALL") {
      deptDropdown.value = user.department;
      deptDropdown.disabled = true;
      document.getElementById("admin-heading").textContent = `${user.department} Triage Queue`;
    } else {
      deptDropdown.disabled = false;
      document.getElementById("admin-heading").textContent = "Institution Triage Queue";
    }
    switchTab("admin");
  } else {
    adminTabBtn.classList.add("hidden");
    myComplaintsBtn.classList.remove("hidden");
    loadMyComplaints();
    switchTab("submit");
  }
}

document.getElementById("show-login-btn").addEventListener("click", () => {
  document.getElementById("show-login-btn").classList.add("active");
  document.getElementById("show-register-btn").classList.remove("active");
  document.getElementById("login-form").classList.remove("hidden");
  document.getElementById("register-form").classList.add("hidden");
});

document.getElementById("show-register-btn").addEventListener("click", () => {
  document.getElementById("show-register-btn").classList.add("active");
  document.getElementById("show-login-btn").classList.remove("active");
  document.getElementById("register-form").classList.remove("hidden");
  document.getElementById("login-form").classList.add("hidden");
});

document.getElementById("login-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const email = document.getElementById("login-email").value.trim();
  const password = document.getElementById("login-password").value;

  try {
    const res = await fetch(`${API_BASE}/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password })
    });
    const data = await res.json();
    if (!res.ok) return alert(data.error || "Login failed");

    setCurrentUser(data.user);
    e.target.reset();
  } catch (err) {
    alert("Backend server not running on port 5000.");
  }
});

document.getElementById("register-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const payload = {
    name: document.getElementById("reg-name").value.trim(),
    rollId: document.getElementById("reg-roll").value.trim(),
    email: document.getElementById("reg-email").value.trim(),
    password: document.getElementById("reg-password").value
  };

  try {
    const res = await fetch(`${API_BASE}/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (!res.ok) return alert(data.error || "Registration failed");

    setCurrentUser(data.user);
    e.target.reset();
  } catch (err) {
    alert("Backend server not running on port 5000.");
  }
});

document.getElementById("logout-btn").addEventListener("click", () => {
  setCurrentUser(null);
});

document.querySelectorAll(".tab-btn").forEach((btn) => {
  btn.addEventListener("click", () => switchTab(btn.dataset.tab));
});

const anonToggle = document.getElementById("anon-toggle");
anonToggle.addEventListener("change", () => {
  const user = getCurrentUser();
  const nameInput = document.getElementById("student-name");
  const idInput = document.getElementById("student-id");
  if (anonToggle.checked) {
    nameInput.value = "Anonymous (Identity Masked)";
    idInput.value = "ENCRYPTED";
  } else if (user) {
    nameInput.value = user.name;
    idInput.value = user.rollId;
  }
});

document.getElementById("grievance-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const user = getCurrentUser();
  if (!user) return;

  const btn = document.getElementById("submit-btn");
  btn.disabled = true;
  btn.textContent = "Analyzing & Routing...";

  const isAnonymous = anonToggle.checked;
  const payload = {
    title: document.getElementById("complaint-title").value.trim(),
    text: document.getElementById("complaint-text").value.trim(),
    isAnonymous,
    studentName: user.name,
    studentId: user.rollId,
    userEmail: user.email
  };

  try {
    const res = await fetch(`${API_BASE}/grievances`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (!res.ok) return alert(data.error || "Submission failed");

    document.getElementById("res-id").textContent = data.trackingId;
    document.getElementById("res-dept").textContent = data.ticket.department;
    document.getElementById("res-ttr").textContent = `${data.ttrHours} Hours`;
    document.getElementById("res-score").textContent = data.ticket.score;

    const badge = document.getElementById("res-urgency");
    badge.textContent = data.ticket.urgency;
    badge.className = `badge ${data.ticket.urgency}`;

    document.getElementById("receipt-box").classList.remove("hidden");
    document.getElementById("complaint-title").value = "";
    document.getElementById("complaint-text").value = "";
    loadMyComplaints();
  } catch (err) {
    alert("Error connecting to backend or NLP service.");
  } finally {
    btn.disabled = false;
    btn.textContent = "Analyze & Submit";
  }
});

async function loadMyComplaints() {
  const user = getCurrentUser();
  if (!user || user.role === "admin") return;

  try {
    const res = await fetch(`${API_BASE}/grievances/user/${encodeURIComponent(user.email)}`);
    const data = await res.json();
    myTicketsCache = data.tickets || [];

    document.getElementById("my-count").textContent = myTicketsCache.length;
    const container = document.getElementById("my-tickets-container");

    if (!myTicketsCache.length) {
      container.innerHTML = `<div class="card"><p class="subtext">You haven't lodged any grievances yet.</p></div>`;
      return;
    }

    container.innerHTML = myTicketsCache
      .map((t) => {
        const remainingHrs = Math.max(0, Math.round((t.deadline - Date.now()) / 3600000));
        const displayRef = t.isAnonymous && t.trackingToken ? `${t.id} (Token: ${t.trackingToken})` : t.id;
        return `
          <div class="ticket ${t.urgency}">
            <div class="ticket-top">
              <div>
                <strong>${t.title}</strong>
                <div class="ticket-meta">
                  <span class="mono">${displayRef}</span> • Dept: <strong>${t.department}</strong> •
                  ${t.isAnonymous ? "Submitted Anonymously" : "Standard Submission"}
                </div>
              </div>
              <span class="badge ${t.urgency}">${t.urgency}</span>
            </div>
            <p class="ticket-desc">${t.text}</p>
            <div class="ticket-actions">
              <div>
                <span>Status: <span class="status-pill ${t.status}">${t.status}</span></span>
                <span style="margin-left:1rem;font-size:0.84rem;color:var(--muted);">
                  SLA: ${t.status === "Resolved" ? "Completed" : remainingHrs + " hrs left"}
                </span>
              </div>
              <button class="ghost-btn" onclick="openUserTimeline('${t.id}')">View Timeline</button>
            </div>
          </div>
        `;
      })
      .join("");
  } catch (err) {
    console.error("Failed to fetch user complaints", err);
  }
}

window.openUserTimeline = function (id) {
  const item = myTicketsCache.find((t) => t.id === id);
  if (!item) return;

  document.getElementById("modal-title").textContent = `Audit Timeline (${item.id})`;
  const auditHtml = item.audit
    .map((a) => `<div class="timeline-item">${a.note}<span>${a.time}</span></div>`)
    .join("");

  document.getElementById("modal-body").innerHTML = `
    <p style="margin-bottom:0.8rem;font-size:0.92rem;"><strong>${item.title}</strong></p>
    <div class="timeline">${auditHtml}</div>
  `;
  document.getElementById("explain-modal").classList.remove("hidden");
};

document.getElementById("refresh-my-btn").addEventListener("click", loadMyComplaints);

document.getElementById("track-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const query = document.getElementById("track-input").value.trim();
  const box = document.getElementById("track-result");

  try {
    const res = await fetch(`${API_BASE}/grievances/track/${encodeURIComponent(query)}`);
    const data = await res.json();
    box.classList.remove("hidden");

    if (!res.ok) {
      box.innerHTML = `<p style="color:#dc2626;">${data.error}</p>`;
      return;
    }

    const match = data.ticket;
    const remainingHrs = Math.max(0, Math.round((match.deadline - Date.now()) / 3600000));
    const auditHtml = match.audit
      .map((a) => `<div class="timeline-item">${a.note}<span>${a.time}</span></div>`)
      .join("");

    box.innerHTML = `
      <div class="receipt-header">
        <div>
          <h3>${match.title}</h3>
          <small class="subtext">Case: ${match.id} | Dept: ${match.department}</small>
        </div>
        <span class="badge ${match.urgency}">${match.urgency}</span>
      </div>
      <p style="margin-bottom:0.8rem;">${match.text}</p>
      <p><strong>Status:</strong> ${match.status}  |  <strong>SLA Remaining:</strong> ${match.status === "Resolved" ? "Completed" : remainingHrs + " hrs"}</p>
      <div class="timeline">${auditHtml}</div>
    `;
  } catch (err) {
    alert("Unable to fetch tracking details from server.");
  }
});

async function loadAdminQueue() {
  const user = getCurrentUser();
  if (!user || user.role !== "admin") return;

  try {
    const res = await fetch(`${API_BASE}/grievances`);
    const data = await res.json();
    cachedTickets = data.tickets || [];
    renderAdminTickets();
  } catch (err) {
    alert("Failed to load grievances from backend.");
  }
}

function renderAdminTickets() {
  const deptFilter = document.getElementById("filter-dept").value;
  const urgFilter = document.getElementById("filter-urgency").value;

  const activeCritical = cachedTickets.filter((t) => t.urgency === "Critical" && t.status !== "Resolved").length;
  document.getElementById("critical-count").textContent = activeCritical;
  document.getElementById("stat-total").textContent = cachedTickets.filter((t) => t.status !== "Resolved").length;
  document.getElementById("stat-critical").textContent = activeCritical;
  document.getElementById("stat-high").textContent = cachedTickets.filter((t) => t.urgency === "High" && t.status !== "Resolved").length;
  document.getElementById("stat-escalated").textContent = cachedTickets.filter((t) => t.status === "Escalated").length;

  const filtered = cachedTickets
    .filter((t) => deptFilter === "ALL" || t.department === deptFilter)
    .filter((t) => urgFilter === "ALL" || t.urgency === urgFilter)
    .sort((a, b) => URGENCY_RANK[b.urgency] - URGENCY_RANK[a.urgency]);

  const container = document.getElementById("ticket-list");
  if (!filtered.length) {
    container.innerHTML = `<div class="card"><p class="subtext">No complaints match the current filter.</p></div>`;
    return;
  }

  container.innerHTML = filtered
    .map(
      (t) => `
    <div class="ticket ${t.urgency}">
      <div class="ticket-top">
        <div>
          <strong>${t.title}</strong>
          ${t.status === "Escalated" ? `<span class="escalated-tag">SLA ESCALATED</span>` : ""}
          <div class="ticket-meta">
            ${t.id} • ${t.department} • Reporter: ${t.isAnonymous ? "Anonymous (Encrypted)" : t.studentName + " (" + t.studentId + ")"}
          </div>
        </div>
        <span class="badge ${t.urgency}">${t.urgency} (${t.score})</span>
      </div>
      <p class="ticket-desc">${t.text}</p>
      <div class="ticket-actions">
        <div>
          <button class="ghost-btn" onclick="openExplain('${t.id}')">Why this priority?</button>
          <button class="ghost-btn" onclick="overrideDept('${t.id}')">Reassign Dept</button>
        </div>
        <div>
          <select class="status-select" onchange="changeStatus('${t.id}', this.value)">
            <option value="Open" ${t.status === "Open" ? "selected" : ""}>Open</option>
            <option value="In Progress" ${t.status === "In Progress" ? "selected" : ""}>In Progress</option>
            <option value="Escalated" ${t.status === "Escalated" ? "selected" : ""}>Escalated</option>
            <option value="Resolved" ${t.status === "Resolved" ? "selected" : ""}>Resolved</option>
          </select>
        </div>
      </div>
    </div>
  `
    )
    .join("");
}

window.changeStatus = async function (id, newStatus) {
  const user = getCurrentUser();
  await fetch(`${API_BASE}/grievances/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ status: newStatus, actor: user ? user.name : "Admin" })
  });
  loadAdminQueue();
};

window.overrideDept = async function (id) {
  const depts = ["Safety & Security", "Maintenance", "IT", "Administration", "Finance"];
  const choice = prompt("Enter target department:\n" + depts.join(", "));
  if (!choice) return;

  const matched = depts.find((d) => d.toLowerCase() === choice.trim().toLowerCase());
  if (!matched) return alert("Invalid department name.");

  const user = getCurrentUser();
  await fetch(`${API_BASE}/grievances/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ department: matched, actor: user ? user.name : "Admin" })
  });
  loadAdminQueue();
};

window.openExplain = function (id) {
  const item = cachedTickets.find((t) => t.id === id);
  if (!item) return;
  const exp = item.explanation;

  document.getElementById("modal-title").textContent = "Urgency Fusion Breakdown";
  const kws =
    exp.matched_keywords && exp.matched_keywords.length
      ? exp.matched_keywords.map((k) => `<span class="kw-chip">${k.phrase} (${k.weight})</span>`).join("")
      : `<span class="subtext">None detected</span>`;

  document.getElementById("modal-body").innerHTML = `
    <div class="metric-row"><span>Predicted Department</span><strong>${item.department}</strong></div>
    <div class="metric-row"><span>Sentiment Intensity (S)</span><strong>${exp.sentiment_score_S}</strong></div>
    <div class="metric-row"><span>Keyword Severity (K)</span><strong>${exp.keyword_severity_K}</strong></div>
    <div class="metric-row"><span>Department Risk (C)</span><strong>${exp.context_risk_C}</strong></div>
    <div class="metric-row"><span>Final Urgency Score (U)</span><strong>${item.score} → ${item.urgency}</strong></div>
    <div style="margin-top:0.8rem;">
      <span style="font-size:0.85rem;font-weight:600;display:block;">Matched Contextual Phrases:</span>
      ${kws}
    </div>
  `;
  document.getElementById("explain-modal").classList.remove("hidden");
};

document.getElementById("close-modal").addEventListener("click", () => {
  document.getElementById("explain-modal").classList.add("hidden");
});

document.getElementById("filter-dept").addEventListener("change", renderAdminTickets);
document.getElementById("filter-urgency").addEventListener("change", renderAdminTickets);

syncUIWithAuth();