import React, { useState, useEffect, useCallback } from "react";

const API = "http://localhost:3001/api";

const serviceColors = {
  gmail: "#ef4444",
  "google-oauth2": "#ef4444",
  calendar: "#3b82f6",
  github: "#9ca3af",
};

const toolEmoji = {
  send_email: "✉️",
  create_calendar_event: "📅",
  open_github_issue: "🐛",
};

function Badge({ color, children }) {
  return (
    <span style={{
      background: color + "22",
      color,
      border: `1px solid ${color}44`,
      borderRadius: 4,
      padding: "2px 8px",
      fontSize: 11,
      fontWeight: 600,
      letterSpacing: 1,
    }}>{children}</span>
  );
}

function PendingCard({ req, onApprove, onDeny }) {
  const [loading, setLoading] = useState(false);

  const handle = async (action) => {
    setLoading(true);
    await action();
    setLoading(false);
  };

  return (
    <div style={{
      background: "#0f0820",
      border: "1px solid #f59e0b",
      borderRadius: 8,
      padding: 20,
      marginBottom: 12,
      boxShadow: "0 0 20px #f59e0b22",
    }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 10 }}>
        <span style={{ fontSize: 22 }}>{toolEmoji[req.tool] || "⚡"}</span>
        <div>
          <div style={{ color: "#f59e0b", fontWeight: 700, fontSize: 14, letterSpacing: 1 }}>
            ⚡ STEP-UP AUTH REQUIRED
          </div>
          <div style={{ color: "#e2e8f0", fontFamily: "monospace", fontSize: 13 }}>{req.tool}()</div>
        </div>
        <div style={{ marginLeft: "auto", color: "#64748b", fontSize: 11 }}>
          {new Date(req.timestamp).toLocaleTimeString()}
        </div>
      </div>

      <div style={{
        background: "#0a0614",
        borderRadius: 6,
        padding: 12,
        marginBottom: 14,
        fontFamily: "monospace",
        fontSize: 12,
        color: "#c084fc",
      }}>
        {Object.entries(req.args || {}).map(([k, v]) => (
          <div key={k}><span style={{ color: "#64748b" }}>{k}: </span>{JSON.stringify(v)}</div>
        ))}
      </div>

      <div style={{ display: "flex", gap: 10 }}>
        <button
          disabled={loading}
          onClick={() => handle(onApprove)}
          style={{
            flex: 1, padding: "10px 0", background: "#14532d", color: "#22c55e",
            border: "1px solid #22c55e", borderRadius: 6, cursor: "pointer",
            fontWeight: 700, fontSize: 13, letterSpacing: 1,
          }}
        >
          ✓ APPROVE
        </button>
        <button
          disabled={loading}
          onClick={() => handle(onDeny)}
          style={{
            flex: 1, padding: "10px 0", background: "#450a0a", color: "#ef4444",
            border: "1px solid #ef4444", borderRadius: 6, cursor: "pointer",
            fontWeight: 700, fontSize: 13, letterSpacing: 1,
          }}
        >
          ✕ DENY
        </button>
      </div>
    </div>
  );
}

function ScopeCard({ connection }) {
  const color = serviceColors[connection.provider] || "#a855f7";
  return (
    <div style={{
      background: "#0a0e1a",
      border: `1px solid ${color}44`,
      borderRadius: 8,
      padding: 16,
      marginBottom: 8,
    }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <div>
          <div style={{ color, fontWeight: 700, fontSize: 13, letterSpacing: 1 }}>
            {connection.provider.toUpperCase()}
          </div>
          {connection.profileData?.email && (
            <div style={{ color: "#64748b", fontSize: 11, marginTop: 2 }}>{connection.profileData.email}</div>
          )}
        </div>
        <Badge color={connection.hasToken ? "#22c55e" : "#ef4444"}>
          {connection.hasToken ? "ACTIVE" : "NO TOKEN"}
        </Badge>
      </div>
    </div>
  );
}

export default function App() {
  const [pending, setPending] = useState([]);
  const [scopes, setScopes] = useState(null);
  const [audit, setAudit] = useState([]);
  const [tab, setTab] = useState("approvals");
  const [lastRefresh, setLastRefresh] = useState(null);

  const refresh = useCallback(async () => {
    try {
      const [pRes, aRes] = await Promise.all([
        fetch(`${API}/pending`),
        fetch(`${API}/audit?limit=20`),
      ]);
      setPending(await pRes.json());
      setAudit(await aRes.json());
      setLastRefresh(new Date());
    } catch { /* API not running yet */ }
  }, []);

  const loadScopes = useCallback(async () => {
    try {
      const res = await fetch(`${API}/scopes`);
      setScopes(await res.json());
    } catch { }
  }, []);

  useEffect(() => {
    refresh();
    const interval = setInterval(refresh, 3000);
    return () => clearInterval(interval);
  }, [refresh]);

  useEffect(() => {
    if (tab === "scopes") loadScopes();
  }, [tab, loadScopes]);

  const approve = async (id) => {
    await fetch(`${API}/approve/${id}`, { method: "POST" });
    refresh();
  };

  const deny = async (id) => {
    await fetch(`${API}/deny/${id}`, { method: "POST" });
    refresh();
  };

  const tabs = [
    { id: "approvals", label: `⚡ Approvals ${pending.length > 0 ? `(${pending.length})` : ""}` },
    { id: "scopes", label: "🔑 Active Scopes" },
    { id: "audit", label: "📋 Audit Log" },
  ];

  return (
    <div style={{
      minHeight: "100vh",
      background: "#080c18",
      color: "#e2e8f0",
      fontFamily: "'Courier New', monospace",
    }}>
      {/* Header */}
      <div style={{
        background: "#0a0e1a",
        borderBottom: "1px solid #1e2a44",
        padding: "16px 32px",
        display: "flex",
        alignItems: "center",
        gap: 16,
      }}>
        <div>
          <div style={{ fontSize: 18, fontWeight: 700, letterSpacing: 4, color: "#a855f7" }}>VAULTBRIDGE</div>
          <div style={{ fontSize: 10, color: "#4a9eff", letterSpacing: 2 }}>SECURE MCP GATEWAY · DASHBOARD</div>
        </div>
        <div style={{ marginLeft: "auto", display: "flex", gap: 12, alignItems: "center" }}>
          {pending.length > 0 && (
            <div style={{
              background: "#f59e0b22",
              border: "1px solid #f59e0b",
              color: "#f59e0b",
              borderRadius: 20,
              padding: "4px 12px",
              fontSize: 11,
              fontWeight: 700,
              animation: "pulse 1s infinite",
            }}>
              {pending.length} PENDING APPROVAL{pending.length > 1 ? "S" : ""}
            </div>
          )}
          <div style={{ color: "#334155", fontSize: 10 }}>
            {lastRefresh ? `Refreshed ${lastRefresh.toLocaleTimeString()}` : "Connecting..."}
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div style={{ borderBottom: "1px solid #1e2a44", display: "flex", padding: "0 32px" }}>
        {tabs.map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            style={{
              background: "none",
              border: "none",
              borderBottom: tab === t.id ? "2px solid #a855f7" : "2px solid transparent",
              color: tab === t.id ? "#a855f7" : "#64748b",
              padding: "12px 20px",
              cursor: "pointer",
              fontFamily: "inherit",
              fontSize: 12,
              fontWeight: 600,
              letterSpacing: 1,
            }}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Content */}
      <div style={{ padding: 32, maxWidth: 760, margin: "0 auto" }}>

        {tab === "approvals" && (
          <div>
            <div style={{ color: "#64748b", fontSize: 11, letterSpacing: 2, marginBottom: 20 }}>
              WRITE ACTIONS REQUIRE EXPLICIT APPROVAL · AGENT IS WAITING
            </div>
            {pending.length === 0 ? (
              <div style={{
                border: "1px dashed #1e2a44",
                borderRadius: 8,
                padding: 40,
                textAlign: "center",
                color: "#334155",
              }}>
                <div style={{ fontSize: 32, marginBottom: 10 }}>✓</div>
                <div style={{ fontSize: 13 }}>No pending approvals</div>
                <div style={{ fontSize: 11, marginTop: 6 }}>Agent is operating within read-only bounds</div>
              </div>
            ) : (
              pending.map((req) => (
                <PendingCard
                  key={req.id}
                  req={req}
                  onApprove={() => approve(req.id)}
                  onDeny={() => deny(req.id)}
                />
              ))
            )}
          </div>
        )}

        {tab === "scopes" && (
          <div>
            <div style={{ color: "#64748b", fontSize: 11, letterSpacing: 2, marginBottom: 20 }}>
              OAUTH CONNECTIONS MANAGED BY AUTH0 TOKEN VAULT
            </div>
            {!scopes ? (
              <div style={{ color: "#334155", textAlign: "center", padding: 40 }}>Loading scopes...</div>
            ) : (
              <>
                <div style={{ color: "#22c55e", marginBottom: 16, fontSize: 12 }}>{scopes.summary}</div>
                {scopes.activeConnections?.map((conn, i) => (
                  <ScopeCard key={i} connection={conn} />
                ))}
                <div style={{ marginTop: 24, display: "flex", gap: 10 }}>
                  {["gmail", "calendar", "github"].map((s) => (
                    <a
                      key={s}
                      href={`${API}/connect/${s}`}
                      style={{
                        padding: "8px 16px",
                        background: "#0a0e1a",
                        border: "1px solid #1e2a44",
                        borderRadius: 6,
                        color: "#4a9eff",
                        textDecoration: "none",
                        fontSize: 11,
                        letterSpacing: 1,
                      }}
                    >
                      + CONNECT {s.toUpperCase()}
                    </a>
                  ))}
                </div>
              </>
            )}
          </div>
        )}

        {tab === "audit" && (
          <div>
            <div style={{ color: "#64748b", fontSize: 11, letterSpacing: 2, marginBottom: 20 }}>
              COMPLETE AUDIT TRAIL · ALL TOOL CALLS LOGGED
            </div>
            {audit.length === 0 ? (
              <div style={{ color: "#334155", textAlign: "center", padding: 40 }}>No audit entries yet</div>
            ) : (
              audit.map((entry, i) => (
                <div key={i} style={{
                  background: "#0a0e1a",
                  border: `1px solid ${entry.result === "error" ? "#ef444433" : "#1e2a44"}`,
                  borderRadius: 6,
                  padding: 12,
                  marginBottom: 8,
                  display: "flex",
                  alignItems: "center",
                  gap: 12,
                  fontSize: 12,
                }}>
                  <span>{entry.isWriteAction ? "⚡" : "→"}</span>
                  <span style={{ color: "#a855f7", fontWeight: 600 }}>{entry.tool}</span>
                  <Badge color={entry.result === "success" ? "#22c55e" : "#ef4444"}>
                    {entry.result}
                  </Badge>
                  <span style={{ marginLeft: "auto", color: "#334155", fontSize: 10 }}>
                    {new Date(entry.timestamp).toLocaleTimeString()}
                  </span>
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </div>
  );
}
