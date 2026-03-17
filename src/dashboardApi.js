/**
 * VaultBridge Dashboard API
 * 
 * Express server that exposes:
 * - GET  /api/pending     — list pending step-up auth requests
 * - POST /api/approve/:id — approve a pending request
 * - POST /api/deny/:id    — deny a pending request
 * - GET  /api/scopes      — list active Token Vault OAuth connections
 * - GET  /api/audit       — recent audit log entries
 * - GET  /api/connect/:service — initiate async auth for a service
 * 
 * The React dashboard connects to this API.
 */

import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import { TokenVaultClient } from "./tokenVault.js";
import { AuditLogger } from "./audit.js";
import { StepUpAuthQueue } from "./stepUpAuth.js";

dotenv.config();

const app = express();
app.use(cors());
app.use(express.json());

// These are shared with the MCP server in a real deployment
// For demo: instantiate independently (stateless reads)
const vault = new TokenVaultClient();
const audit = new AuditLogger();

// In production, this would be a shared singleton with the MCP server
// For the demo, we expose a mock queue that can be seeded via POST
const mockQueue = new StepUpAuthQueue();

// ─── Step-up auth endpoints ──────────────────────────────────────────────────

app.get("/api/pending", (req, res) => {
  res.json(mockQueue.getPending());
});

app.post("/api/approve/:id", (req, res) => {
  const ok = mockQueue.approve(req.params.id);
  res.json({ success: ok, message: ok ? "Action approved" : "Request not found or already resolved" });
});

app.post("/api/deny/:id", (req, res) => {
  const ok = mockQueue.deny(req.params.id);
  res.json({ success: ok, message: ok ? "Action denied" : "Request not found or already resolved" });
});

// Demo: seed a mock pending request (for demo video purposes)
app.post("/api/demo/pending", (req, res) => {
  const { tool, args } = req.body;
  mockQueue.requestApproval(tool || "send_email", args || { to: "demo@example.com", subject: "Test", body: "Hello" });
  res.json({ success: true, message: "Demo pending request created" });
});

// ─── Token Vault scopes ───────────────────────────────────────────────────────

app.get("/api/scopes", async (req, res) => {
  try {
    const scopes = await vault.listActiveScopes();
    res.json(scopes);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── Async auth / connect flow ────────────────────────────────────────────────

app.get("/api/connect/:service", async (req, res) => {
  try {
    const url = await vault.initiateAsyncAuth(req.params.service);
    res.redirect(url);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// ─── Audit log ────────────────────────────────────────────────────────────────

app.get("/api/audit", async (req, res) => {
  const entries = await audit.getRecent(parseInt(req.query.limit || "50"));
  res.json(entries);
});

// ─── Health ───────────────────────────────────────────────────────────────────

app.get("/api/health", (req, res) => {
  res.json({ status: "ok", version: "1.0.0", timestamp: new Date().toISOString() });
});

const PORT = process.env.DASHBOARD_API_PORT || 3001;
app.listen(PORT, () => {
  console.log(`VaultBridge Dashboard API running on http://localhost:${PORT}`);
});

export default app;
