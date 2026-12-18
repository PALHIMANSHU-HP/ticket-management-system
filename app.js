"use strict";

const $ = id => document.getElementById(id);

let tickets = [];
let assets = [];
let maintenance = [];

// API CONNECTION

async function api(url, method = "GET", data) {
  const options = {
    method,
    credentials: "same-origin",
    headers: {
      "Content-Type": "application/json"
    }
  };

  if (data !== undefined) {
    options.body = JSON.stringify(data);
  }

  const response = await fetch("/api" + url, options);
  const result = await response.json();

  if (!response.ok) {
    if (response.status === 401 && url !== "/login") {
      showLogin();
    }

    throw new Error(
      result.error || "Something went wrong"
    );
  }

  return result;
}

function notify(message) {
  $("message").textContent = message;
}

function formData(form) {
  return Object.fromEntries(
    new FormData(form).entries()
  );
}

function escapeHTML(value) {
  return String(value ?? "").replace(
    /[&<>"']/g,
    char => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    })[char]
  );
}

// LOGIN AND LOGOUT

function showLogin() {
  $("loginPage").hidden = false;
  $("application").hidden = true;
}

async function showApplication() {
  $("loginPage").hidden = true;
  $("application").hidden = false;

  await loadAll();
  showPage("dashboard");
}

$("loginForm").addEventListener(
  "submit", async event => {

    event.preventDefault();

    try {
      await api(
        "/login", "POST",
        formData(event.target)
      );

      event.target.reset();
      $("loginMessage").textContent = "";

      await showApplication();

    } catch (error) {
      $("loginMessage").textContent = error.message;
    }
  }
);

$("logoutButton").addEventListener(
  "click", async () => {

    try {
      await api("/logout", "POST");

      tickets = [];
      assets = [];
      maintenance = [];

      showLogin();

    } catch (error) {
      notify(error.message);
    }
  }
);

// PAGE NAVIGATION

function showPage(page) {
  document.querySelectorAll(".page").forEach(section => {
    section.hidden = section.id !== page;
  });

  document.querySelectorAll("[data-page]").forEach(button => {
    button.classList.toggle(
      "active", button.dataset.page === page
    );
  });

  if (page === "maintenance") {
    renderAssetOptions();
  }

  if (page === "knowledge") {
    renderKnowledge();
  }
}

document.querySelectorAll("[data-page]").forEach(button => {
  button.addEventListener("click", () => {
    showPage(button.dataset.page);
  });
});

// LOAD ALL RECORDS

async function loadAll() {
  const results = await Promise.all([
    api("/tickets"),
    api("/assets"),
    api("/maintenance")
  ]);

  [tickets, assets, maintenance] = results;

  renderTickets();
  renderAssets();
  renderMaintenance();
  renderAssetOptions();

  await loadDashboard();
}

// DASHBOARD

async function loadDashboard() {
  const data = await api("/dashboard");

  $("total").textContent = data.total;
  $("open").textContent = data.open;
  $("progress").textContent = data.progress;
  $("resolved").textContent = data.resolved;
  $("assetCount").textContent = data.assets;
  $("maintenanceCount").textContent = data.maintenance;

  const rate = data.total
    ? Math.round(data.resolved / data.total * 100)
    : 0;

  $("resolutionRate").textContent = rate + "%";
  $("resolutionBar").value = rate;
}

// CREATE TICKET

$("ticketForm").addEventListener(
  "submit", async event => {

    event.preventDefault();

    try {
      await api(
        "/tickets", "POST",
        formData(event.target)
      );

      event.target.reset();

      await loadAll();
      notify("Ticket created successfully.");

    } catch (error) {
      notify(error.message);
    }
  }
);

// DISPLAY TICKETS

function renderTickets() {
  const search = $("ticketSearch").value.toLowerCase();
  const status = $("statusFilter").value;

  const filtered = tickets.filter(ticket => {
    const matchesSearch = Object.values(ticket)
      .join(" ")
      .toLowerCase()
      .includes(search);

    const matchesStatus =
      !status || ticket.status === status;

    return matchesSearch && matchesStatus;
  });

  $("ticketTable").innerHTML = filtered.map(ticket => `
    <tr>
      <td>TKT-${ticket.id}</td>
      <td>${escapeHTML(ticket.employee)}</td>
      <td>${escapeHTML(ticket.department)}</td>
      <td>${escapeHTML(ticket.issue)}</td>

      <td class="${escapeHTML(ticket.priority.toLowerCase())}">
        ${escapeHTML(ticket.priority)}
      </td>

      <td>${escapeHTML(ticket.technician)}</td>

      <td>
        <select data-ticket-status="${ticket.id}">
          ${["Open", "In Progress", "Resolved"].map(status => `
            <option ${ticket.status === status ? "selected" : ""}>
              ${status}
            </option>
          `).join("")}
        </select>
      </td>

      <td>${escapeHTML(ticket.resolution)}</td>

      <td>
        <button class="danger"
                data-delete-ticket="${ticket.id}">
          Delete
        </button>
      </td>
    </tr>
  `).join("") || `
    <tr><td colspan="9">No tickets found.</td></tr>
  `;
}

$("ticketSearch").addEventListener("input", renderTickets);
$("statusFilter").addEventListener("change", renderTickets);

// UPDATE TICKET

$("ticketTable").addEventListener(
  "change", async event => {

    const id = event.target.dataset.ticketStatus;

    if (!id) return;

    const ticket = tickets.find(
      item => item.id === Number(id)
    );

    const status = event.target.value;
    let resolution = ticket.resolution || "";

    if (status === "Resolved") {
      resolution = prompt(
        "Enter resolution details:", resolution
      );

      if (!resolution || !resolution.trim()) {
        renderTickets();
        return;
      }
    }

    try {
      await api(
        "/tickets/" + id,
        "PUT",
        { status, resolution }
      );

      await loadAll();
      notify("Ticket status updated.");

    } catch (error) {
      renderTickets();
      notify(error.message);
    }
  }
);

// DELETE TICKET

$("ticketTable").addEventListener(
  "click", async event => {

    const id = event.target.dataset.deleteTicket;

    if (!id || !confirm("Delete this ticket?")) return;

    try {
      await api("/tickets/" + id, "DELETE");
      await loadAll();
      notify("Ticket deleted.");

    } catch (error) {
      notify(error.message);
    }
  }
);

// ADD ASSET

$("assetForm").addEventListener(
  "submit", async event => {

    event.preventDefault();

    try {
      await api(
        "/assets", "POST",
        formData(event.target)
      );

      event.target.reset();

      await loadAll();
      notify("Asset added successfully.");

    } catch (error) {
      notify(error.message);
    }
  }
);

// DISPLAY ASSETS

function renderAssets() {
  $("assetTable").innerHTML = assets.map(asset => `
    <tr>
      <td>AST-${asset.id}</td>
      <td>${escapeHTML(asset.name)}</td>
      <td>${escapeHTML(asset.serial)}</td>
      <td>${escapeHTML(asset.department)}</td>
      <td>${escapeHTML(asset.condition)}</td>
      <td>
        <button class="danger"
                data-delete-asset="${asset.id}">
          Delete
        </button>
      </td>
    </tr>
  `).join("") || `
    <tr><td colspan="6">No assets added.</td></tr>
  `;
}

$("assetTable").addEventListener(
  "click", async event => {

    const id = event.target.dataset.deleteAsset;

    if (!id || !confirm("Delete this asset?")) return;

    try {
      await api("/assets/" + id, "DELETE");
      await loadAll();
      notify("Asset deleted.");

    } catch (error) {
      notify(error.message);
    }
  }
);

// MAINTENANCE ASSET DROPDOWN

function renderAssetOptions() {
  const select = $("assetSelect");
  const previous = select.value;

  select.innerHTML =
    '<option value="">Select Asset</option>' +
    assets.map(asset => `
      <option value="${asset.id}">
        AST-${asset.id} -
        ${escapeHTML(asset.name)}
      </option>
    `).join("");

  if (assets.some(asset => String(asset.id) === previous)) {
    select.value = previous;
  }

  const button = $("maintenanceForm")
    .querySelector("button[type='submit']");

  button.disabled = assets.length === 0;

  button.textContent = assets.length
    ? "Schedule Maintenance"
    : "Add an IT Asset First";
}

// SCHEDULE MAINTENANCE

$("maintenanceForm").addEventListener(
  "submit", async event => {

    event.preventDefault();

    try {
      await api(
        "/maintenance", "POST",
        formData(event.target)
      );

      event.target.reset();

      await loadAll();
      notify("Maintenance scheduled successfully.");

    } catch (error) {
      notify(error.message);
    }
  }
);

// DISPLAY MAINTENANCE

function renderMaintenance() {
  $("maintenanceTable").innerHTML = maintenance.map(item => `
    <tr>
      <td>MNT-${item.id}</td>
      <td>${escapeHTML(item.asset_name)}</td>
      <td>${escapeHTML(item.service_date)}</td>
      <td>${escapeHTML(item.technician)}</td>
      <td>${escapeHTML(item.description)}</td>

      <td>
        <select data-maintenance-status="${item.id}">
          ${["Scheduled", "Completed"].map(status => `
            <option ${item.status === status ? "selected" : ""}>
              ${status}
            </option>
          `).join("")}
        </select>
      </td>

      <td>
        <button class="danger"
                data-delete-maintenance="${item.id}">
          Delete
        </button>
      </td>
    </tr>
  `).join("") || `
    <tr><td colspan="7">No maintenance records.</td></tr>
  `;
}

// UPDATE MAINTENANCE

$("maintenanceTable").addEventListener(
  "change", async event => {

    const id = event.target.dataset.maintenanceStatus;

    if (!id) return;

    try {
      await api(
        "/maintenance/" + id,
        "PUT",
        { status: event.target.value }
      );

      await loadAll();
      notify("Maintenance status updated.");

    } catch (error) {
      renderMaintenance();
      notify(error.message);
    }
  }
);

// DELETE MAINTENANCE

$("maintenanceTable").addEventListener(
  "click", async event => {

    const id = event.target.dataset.deleteMaintenance;

    if (!id || !confirm("Delete maintenance record?")) {
      return;
    }

    try {
      await api("/maintenance/" + id, "DELETE");
      await loadAll();
      notify("Maintenance record deleted.");

    } catch (error) {
      notify(error.message);
    }
  }
);

// KNOWLEDGE BASE

const knowledge = [
  {
    title: "Computer Not Starting",
    category: "Hardware",
    steps: [
      "Check the power socket.",
      "Check the power cable connection.",
      "Check monitor power and display cable.",
      "Escalate to a hardware technician if unresolved."
    ]
  },
  {
    title: "Internet Not Working",
    category: "Networking",
    steps: [
      "Check Wi-Fi or Ethernet connection.",
      "Check whether other devices have internet access.",
      "Run Windows Network Troubleshooter.",
      "Check IP configuration using ipconfig.",
      "Contact the network administrator if unresolved."
    ]
  },
  {
    title: "Printer Not Working",
    category: "Printer",
    steps: [
      "Check printer power and connection.",
      "Check paper and toner levels.",
      "Check the print queue.",
      "Verify the correct printer is selected.",
      "Print a test page."
    ]
  },
  {
    title: "Computer Running Slow",
    category: "Windows",
    steps: [
      "Open Task Manager.",
      "Check CPU, RAM and disk usage.",
      "Check available storage space.",
      "Review unnecessary startup applications.",
      "Contact IT if the issue continues."
    ]
  },
  {
    title: "Login or Password Problem",
    category: "Account",
    steps: [
      "Verify the username.",
      "Check Caps Lock.",
      "Check whether the account is locked.",
      "Follow the approved password reset process.",
      "Never ask the employee to share their password."
    ]
  },
  {
    title: "Software Installation Failed",
    category: "Software",
    steps: [
      "Check system requirements.",
      "Verify available disk space.",
      "Check installation permissions.",
      "Use an approved installation source.",
      "Record the error and escalate if necessary."
    ]
  },
  {
    title: "Outlook Email Not Working",
    category: "Email",
    steps: [
      "Check internet connectivity.",
      "Check Outlook connection status.",
      "Verify account settings with IT.",
      "Check mailbox storage.",
      "Contact the email administrator."
    ]
  },
  {
    title: "Suspicious Email or Malware",
    category: "Security",
    steps: [
      "Do not open suspicious links or attachments.",
      "Report the email to the security team.",
      "Follow the company incident response policy.",
      "Preserve relevant evidence.",
      "Do not share passwords or OTPs."
    ]
  },
  {
    title: "Laptop Overheating",
    category: "Hardware",
    steps: [
      "Place the laptop on a hard flat surface.",
      "Check whether ventilation is blocked.",
      "Review CPU usage in Task Manager.",
      "Shut down safely if overheating continues.",
      "Arrange professional servicing."
    ]
  },
  {
    title: "Windows Update Failed",
    category: "Windows",
    steps: [
      "Check internet connectivity.",
      "Check available disk space.",
      "Restart after saving your work.",
      "Run Windows Update Troubleshooter.",
      "Report the update error code to IT."
    ]
  }
];

function renderKnowledge() {
  const search = $("knowledgeSearch")
    .value.toLowerCase();

  const filtered = knowledge.filter(item =>
    [item.title, item.category, ...item.steps]
      .join(" ")
      .toLowerCase()
      .includes(search)
  );

  $("knowledgeList").innerHTML = filtered.map(item => `
    <details>
      <summary>
        ${escapeHTML(item.title)}
        — ${escapeHTML(item.category)}
      </summary>

      <ol>
        ${item.steps.map(step => `
          <li>${escapeHTML(step)}</li>
        `).join("")}
      </ol>
    </details>
  `).join("") || "<p>No solutions found.</p>";
}

$("knowledgeSearch").addEventListener(
  "input", renderKnowledge
);

// EXPORT CSV

function csvCell(value) {
  let text = String(value ?? "");

  // Prevent spreadsheet formula injection.
  if (/^[\s]*[=+\-@]/.test(text) ||
      /^[\t\r\n]/.test(text)) {
    text = "'" + text;
  }

  return '"' + text.replace(/"/g, '""') + '"';
}

$("exportTickets").addEventListener("click", () => {
  const headers = [
    "ID", "Employee", "Department",
    "Issue", "Priority", "Technician",
    "Status", "Resolution", "Created"
  ];

  const rows = tickets.map(ticket => [
    ticket.id,
    ticket.employee,
    ticket.department,
    ticket.issue,
    ticket.priority,
    ticket.technician,
    ticket.status,
    ticket.resolution,
    ticket.created_at
  ]);

  const csv = [headers, ...rows]
    .map(row => row.map(csvCell).join(","))
    .join("\r\n");

  const blob = new Blob(
    ["\uFEFF", csv],
    { type: "text/csv;charset=utf-8;" }
  );

  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = url;
  link.download = "ticket-report.csv";

  document.body.appendChild(link);
  link.click();
  link.remove();

  setTimeout(() => URL.revokeObjectURL(url), 1000);

  notify("CSV report downloaded.");
});

// INITIALIZE APPLICATION

async function initialize() {
  try {
    await api("/me");
    await showApplication();
  } catch (error) {
    showLogin();
  }
}

initialize();
