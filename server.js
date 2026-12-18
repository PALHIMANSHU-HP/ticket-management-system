const express = require("express");
const session = require("express-session");
const { DatabaseSync } = require("node:sqlite");
const crypto = require("node:crypto");
const path = require("node:path");

const app = express();
const PORT = process.env.PORT || 3000;
const db = new DatabaseSync(
  path.join(__dirname, "tickets.db")
);

app.use(express.json({ limit: "100kb" }));

app.use(session({
  secret: process.env.SESSION_SECRET ||
    crypto.randomBytes(32).toString("hex"),
  resave: false,
  saveUninitialized: false,
  cookie: {
    httpOnly: true,
    sameSite: "strict",
    secure: false,
    maxAge: 8 * 60 * 60 * 1000
  }
}));

app.use(express.static(
  path.join(__dirname, "public")
));

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT UNIQUE NOT NULL,
    password TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS tickets (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    employee TEXT NOT NULL,
    department TEXT NOT NULL,
    issue TEXT NOT NULL,
    priority TEXT NOT NULL,
    technician TEXT DEFAULT '',
    status TEXT DEFAULT 'Open',
    resolution TEXT DEFAULT '',
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS assets (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    serial TEXT NOT NULL,
    department TEXT NOT NULL,
    condition TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS maintenance (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    asset_id INTEGER NOT NULL,
    service_date TEXT NOT NULL,
    technician TEXT NOT NULL,
    description TEXT NOT NULL,
    status TEXT DEFAULT 'Scheduled',
    FOREIGN KEY(asset_id) REFERENCES assets(id)
      ON DELETE RESTRICT
  );
`);

db.exec("PRAGMA foreign_keys = ON");

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(
    password, salt, 64
  ).toString("hex");

  return salt + ":" + hash;
}

function verifyPassword(password, stored) {
  const [salt, hash] = stored.split(":");

  const calculated = crypto.scryptSync(
    password, salt, 64
  );

  return crypto.timingSafeEqual(
    Buffer.from(hash, "hex"),
    calculated
  );
}

const admin = db.prepare(
  "SELECT id FROM users WHERE username = ?"
).get("admin");

if (!admin) {
  const password = process.env.ADMIN_PASSWORD;

  if (!password || password.length < 10) {
    console.error(
      "Set ADMIN_PASSWORD with at least 10 characters."
    );
    process.exit(1);
  }

  db.prepare(`
    INSERT INTO users (username, password)
    VALUES (?, ?)
  `).run("admin", hashPassword(password));
}

function requireLogin(req, res, next) {
  if (!req.session.user) {
    return res.status(401).json({
      error: "Please login first"
    });
  }

  next();
}

function validText(value) {
  return typeof value === "string" &&
    value.trim().length > 0 &&
    value.length <= 2000;
}

// LOGIN API

app.post("/api/login", (req, res) => {
  const { username, password } = req.body;

  if (!validText(username) || !validText(password)) {
    return res.status(400).json({
      error: "Username and password are required"
    });
  }

  const user = db.prepare(
    "SELECT * FROM users WHERE username = ?"
  ).get(username);

  if (!user || !verifyPassword(password, user.password)) {
    return res.status(401).json({
      error: "Invalid username or password"
    });
  }

  req.session.regenerate(error => {
    if (error) {
      return res.status(500).json({
        error: "Login failed"
      });
    }

    req.session.user = {
      id: user.id,
      username: user.username
    };

    res.json({
      message: "Login successful"
    });
  });
});

app.post("/api/logout", (req, res) => {
  req.session.destroy(() => {
    res.clearCookie("connect.sid");
    res.json({ message: "Logged out" });
  });
});

app.get("/api/me", requireLogin, (req, res) => {
  res.json(req.session.user);
});

// Protect all remaining APIs

app.use("/api", requireLogin);

// DASHBOARD API

app.get("/api/dashboard", (req, res) => {
  const count = sql => db.prepare(sql).get().total;

  res.json({
    total: count("SELECT COUNT(*) AS total FROM tickets"),
    open: count(`
      SELECT COUNT(*) AS total FROM tickets
      WHERE status = 'Open'
    `),
    progress: count(`
      SELECT COUNT(*) AS total FROM tickets
      WHERE status = 'In Progress'
    `),
    resolved: count(`
      SELECT COUNT(*) AS total FROM tickets
      WHERE status = 'Resolved'
    `),
    assets: count("SELECT COUNT(*) AS total FROM assets"),
    maintenance: count(`
      SELECT COUNT(*) AS total FROM maintenance
      WHERE status = 'Scheduled'
    `)
  });
});

// TICKET MANAGEMENT

app.get("/api/tickets", (req, res) => {
  res.json(db.prepare(
    "SELECT * FROM tickets ORDER BY id DESC"
  ).all());
});

app.post("/api/tickets", (req, res) => {
  const {
    employee, department, issue,
    priority, technician = ""
  } = req.body;

  if (![employee, department, issue].every(validText) ||
      !["High", "Medium", "Low"].includes(priority) ||
      typeof technician !== "string") {
    return res.status(400).json({
      error: "Invalid ticket details"
    });
  }

  const result = db.prepare(`
    INSERT INTO tickets
    (employee, department, issue, priority, technician)
    VALUES (?, ?, ?, ?, ?)
  `).run(
    employee, department, issue, priority, technician
  );

  res.status(201).json({
    id: Number(result.lastInsertRowid),
    message: "Ticket created"
  });
});

app.put("/api/tickets/:id", (req, res) => {
  const { status, resolution = "" } = req.body;

  if (!["Open", "In Progress", "Resolved"].includes(status) ||
      typeof resolution !== "string" ||
      (status === "Resolved" && !validText(resolution))) {
    return res.status(400).json({
      error: "Invalid status or missing resolution"
    });
  }

  const result = db.prepare(`
    UPDATE tickets
    SET status = ?, resolution = ?
    WHERE id = ?
  `).run(status, resolution, req.params.id);

  if (!result.changes) {
    return res.status(404).json({
      error: "Ticket not found"
    });
  }

  res.json({ message: "Ticket updated" });
});

app.delete("/api/tickets/:id", (req, res) => {
  db.prepare(
    "DELETE FROM tickets WHERE id = ?"
  ).run(req.params.id);

  res.json({ message: "Ticket deleted" });
});

// ASSET MANAGEMENT

app.get("/api/assets", (req, res) => {
  res.json(db.prepare(
    "SELECT * FROM assets ORDER BY id DESC"
  ).all());
});

app.post("/api/assets", (req, res) => {
  const {
    name, serial, department, condition
  } = req.body;

  if (![name, serial, department].every(validText) ||
      !["Working", "Under Repair", "Retired"].includes(condition)) {
    return res.status(400).json({
      error: "Invalid asset details"
    });
  }

  db.prepare(`
    INSERT INTO assets
    (name, serial, department, condition)
    VALUES (?, ?, ?, ?)
  `).run(name, serial, department, condition);

  res.status(201).json({
    message: "Asset added"
  });
});

app.delete("/api/assets/:id", (req, res) => {
  const linked = db.prepare(`
    SELECT id FROM maintenance
    WHERE asset_id = ?
  `).get(req.params.id);

  if (linked) {
    return res.status(409).json({
      error: "Asset has maintenance records"
    });
  }

  db.prepare(
    "DELETE FROM assets WHERE id = ?"
  ).run(req.params.id);

  res.json({ message: "Asset deleted" });
});

// MAINTENANCE MANAGEMENT

app.get("/api/maintenance", (req, res) => {
  res.json(db.prepare(`
    SELECT maintenance.*, assets.name AS asset_name
    FROM maintenance
    JOIN assets ON maintenance.asset_id = assets.id
    ORDER BY maintenance.id DESC
  `).all());
});

app.post("/api/maintenance", (req, res) => {
  const {
    asset_id, service_date,
    technician, description
  } = req.body;

  if (![service_date, technician, description]
      .every(validText) ||
      !/^\d{4}-\d{2}-\d{2}$/.test(service_date)) {
    return res.status(400).json({
      error: "Invalid maintenance details"
    });
  }

  const asset = db.prepare(
    "SELECT id FROM assets WHERE id = ?"
  ).get(Number(asset_id));

  if (!asset) {
    return res.status(400).json({
      error: "Select a valid asset"
    });
  }

  db.prepare(`
    INSERT INTO maintenance
    (asset_id, service_date, technician, description)
    VALUES (?, ?, ?, ?)
  `).run(
    Number(asset_id), service_date,
    technician, description
  );

  res.status(201).json({
    message: "Maintenance scheduled"
  });
});

app.put("/api/maintenance/:id", (req, res) => {
  const { status } = req.body;

  if (!["Scheduled", "Completed"].includes(status)) {
    return res.status(400).json({
      error: "Invalid maintenance status"
    });
  }

  db.prepare(`
    UPDATE maintenance SET status = ?
    WHERE id = ?
  `).run(status, req.params.id);

  res.json({
    message: "Maintenance updated"
  });
});

app.delete("/api/maintenance/:id", (req, res) => {
  db.prepare(
    "DELETE FROM maintenance WHERE id = ?"
  ).run(req.params.id);

  res.json({
    message: "Maintenance deleted"
  });
});

// ERROR HANDLING

app.use((err, req, res, next) => {
  console.error(err.message);

  res.status(500).json({
    error: "Server error. Check terminal."
  });
});

app.listen(PORT, "127.0.0.1", () => {
  console.log("Ticket Management System is running");
  console.log(`http://localhost:${PORT}`);
});
