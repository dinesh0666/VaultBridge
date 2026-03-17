# VaultBridge 🔐

> A secure MCP gateway that lets locally-run AI agents (OpenClaw) interact with Gmail, Google Calendar, and GitHub — via Auth0 Token Vault — **without ever seeing a single OAuth credential**.

Built for the [Authorized to Act Hackathon](https://authorizedtoact.devpost.com/) by Auth0 for AI Agents.

---

## The Problem

Sovereign AI is real. OpenClaw runs locally. But the moment your local agent needs to *do* anything useful — read email, book a meeting, open a GitHub issue — it needs OAuth tokens. Most setups dump these in `.env` files. That's not sovereign AI. That's a credential leak waiting to happen.

## The Solution

VaultBridge intercepts every MCP tool call, resolves the OAuth token via **Auth0 Token Vault**, makes the API call, and returns only the result. The local model is permanently credential-blind.

```
[OpenClaw — local / restricted mode]
        ↓  MCP tool call
[VaultBridge — Node.js MCP Server]
        ↓  Token Vault OAuth resolution
        ↓  Step-up auth (for write actions)
[Gmail API / Google Calendar API / GitHub API]
```

---

## Features

- 🔐 **Zero credential exposure** — local model never sees an OAuth token
- ⚡ **Step-up authentication** — write actions require explicit human approval
- 🔑 **Least-privilege scoping** — read and write scopes separated per tool
- ⟳ **Async auth** — Token Vault holds delegated tokens safely
- 📋 **Full audit trail** — every tool call logged with timestamps
- 🖥️ **React dashboard** — approve/deny actions, view active scopes, audit log

---

## Quick Start

### 1. Clone & install

```bash
git clone https://github.com/YOUR_USERNAME/vaultbridge.git
cd vaultbridge
npm install
```

### 2. Configure Auth0 Token Vault

1. Create an [Auth0 account](https://auth0.com/) and a new application
2. Enable **Auth0 for AI Agents** and **Token Vault** in your tenant
3. Set up social connections: Google (for Gmail + Calendar) and GitHub
4. Copy `.env.example` to `.env` and fill in your credentials:

```bash
cp .env.example .env
# Edit .env with your Auth0 credentials
```

### 3. Connect your accounts

Start the dashboard API and connect your OAuth accounts:

```bash
node src/dashboardApi.js
# Open http://localhost:3001/api/connect/gmail
# Open http://localhost:3001/api/connect/calendar
# Open http://localhost:3001/api/connect/github
```

### 4. Connect to OpenClaw

Add VaultBridge to your OpenClaw MCP config (`~/.openclaw/config.json` or equivalent):

```json
{
  "mcpServers": {
    "vaultbridge": {
      "command": "node",
      "args": ["src/index.js"],
      "cwd": "/path/to/vaultbridge"
    }
  }
}
```

### 5. Start the dashboard

```bash
cd dashboard
npm install
npm start
# Open http://localhost:3000
```

### 6. Test it

In OpenClaw, try:
```
List my last 5 emails
```
→ VaultBridge fetches token from Token Vault, calls Gmail API, returns results. OpenClaw never sees the token.

```
Send an email to test@example.com with subject "Hello" and body "Test"
```
→ Step-up auth triggered. Check dashboard at http://localhost:3000 to approve.

---

## Available MCP Tools

| Tool | Scope | Step-up? |
|------|-------|----------|
| `list_emails` | `gmail.readonly` | No |
| `send_email` | `gmail.send` | ✅ Yes |
| `get_calendar_events` | `calendar.readonly` | No |
| `create_calendar_event` | `calendar.events` | ✅ Yes |
| `list_github_issues` | `repo` | No |
| `open_github_issue` | `repo` | ✅ Yes |
| `list_active_scopes` | — | No |

---

## Architecture

![VaultBridge Architecture](./vaultbridge-arch.png)

**Three zones:**

1. **Sovereign Zone** — OpenClaw runs locally in restricted network mode. Zero external API access. Zero credentials.

2. **Trust Boundary** — VaultBridge (this MCP server) is the only component allowed to resolve tokens. All tool calls pass through here. Step-up auth queue lives here.

3. **Cloud Services** — Gmail, Calendar, GitHub. Reached only by VaultBridge, only after Token Vault credential resolution, only with user-approved scopes.

---

## Security Model

- **No credentials in local agent context** — Token Vault is the only credential store
- **Principle of least privilege** — each tool requests only the minimum required scope
- **Step-up auth** — any action that creates, modifies, or sends data requires explicit human approval before execution
- **Async auth** — Token Vault holds delegated grants; no long-lived secrets in `.env`
- **Full audit trail** — every tool call (success or error) logged with timestamp, args, and result
- **Instant revocation** — user can cut off any OAuth grant from the dashboard without touching the local agent

---

## Tech Stack

- **Node.js** + **MCP SDK** (`@modelcontextprotocol/sdk`)
- **Auth0 for AI Agents** — Token Vault, OAuth lifecycle management
- **Express.js** — Dashboard API server
- **React** — Approval dashboard
- **Google APIs** (`googleapis`) — Gmail + Calendar
- **Octokit** — GitHub API

---

## License

MIT
