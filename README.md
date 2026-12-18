# Ticket Management System

A full-stack web application designed to manage
IT support tickets, assets, maintenance schedules
and technical troubleshooting.

## Live Demo

**Website:** https://ticket-management-system-zi8q.onrender.com

Hosted on Render (free plan). The first load may take
30-60 seconds because the service sleeps after inactivity.

Login username: `admin`

## Technologies

- HTML5
- CSS3
- JavaScript
- Node.js
- Express.js
- SQLite
- REST API

## Features

- Administrator authentication
- Password hashing
- Session management
- Dashboard and analytics
- Ticket creation and tracking
- Technician assignment
- Priority management
- IT asset inventory
- Maintenance scheduling
- Searchable knowledge base
- CSV report generation
- Database persistence
- Responsive user interface

## Installation

Requires Node.js 22.13 or newer.

Install dependencies:

    npm install

Set an administrator password in PowerShell:

    $env:ADMIN_PASSWORD="YourStrongPassword123"

Start the application:

    npm start

Open http://localhost:3000

Username: admin

Password: The password configured during
first-time database initialization.

## Deployment (Render)

- Build Command: `npm install`
- Start Command: `npm start`

Environment variables:

| Key | Description |
|---|---|
| `NODE_VERSION` | `22.13.0` |
| `SESSION_SECRET` | Long random string |
| `ADMIN_PASSWORD` | Admin password (minimum 10 characters) |

## Limitations

This is a learning project.
It currently supports administrator access only.

On the free hosting plan the SQLite database may reset
after a restart or redeploy.

Production use requires additional security controls,
persistent sessions, rate limiting and role-based
authorization.

## Future Enhancements

- Employee and technician accounts
- Role-based access control
- Email notifications
- Ticket attachments
- SLA tracking
- Activity logs
- Database backup and restore

## Author

Developed as a practical full-stack web
development and IT support learning project.
