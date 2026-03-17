/**
 * StepUpAuthQueue
 * 
 * Manages pending approval requests for write actions.
 * When a write tool is called, it enters a pending queue.
 * The user approves/denies via the VaultBridge dashboard (Express API).
 * 
 * The agent execution loop polls until approved or denied.
 */

import EventEmitter from "events";

export class StepUpAuthQueue extends EventEmitter {
  constructor() {
    super();
    this.pending = new Map(); // id → { tool, args, resolve, reject, timestamp }
    this.timeout = parseInt(process.env.STEPUP_TIMEOUT_MS || "120000"); // 2 min default
  }

  /**
   * Request human approval for a write action.
   * Returns true if approved, false if denied/timeout.
   */
  async requestApproval(tool, args) {
    const id = `${tool}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        if (this.pending.has(id)) {
          this.pending.delete(id);
          console.error(`[StepUp] Request ${id} timed out after ${this.timeout}ms`);
          resolve(false);
        }
      }, this.timeout);

      this.pending.set(id, {
        id,
        tool,
        args,
        timestamp: new Date().toISOString(),
        status: "pending",
        resolve: (approved) => {
          clearTimeout(timer);
          this.pending.delete(id);
          resolve(approved);
        },
      });

      this.emit("pending", { id, tool, args });
      console.error(`[StepUp] Approval required for '${tool}' (id: ${id})`);
    });
  }

  /**
   * Approve a pending request (called by dashboard API)
   */
  approve(id) {
    const req = this.pending.get(id);
    if (!req) return false;
    req.status = "approved";
    req.resolve(true);
    this.emit("approved", { id, tool: req.tool });
    return true;
  }

  /**
   * Deny a pending request (called by dashboard API)
   */
  deny(id) {
    const req = this.pending.get(id);
    if (!req) return false;
    req.status = "denied";
    req.resolve(false);
    this.emit("denied", { id, tool: req.tool });
    return true;
  }

  /**
   * Get all pending requests (for dashboard polling)
   */
  getPending() {
    return Array.from(this.pending.values()).map(({ id, tool, args, timestamp, status }) => ({
      id, tool, args, timestamp, status,
    }));
  }
}
