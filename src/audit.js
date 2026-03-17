import fs from "fs/promises";
import path from "path";

export class AuditLogger {
  constructor() {
    this.logPath = process.env.AUDIT_LOG_PATH || "./audit.log";
  }

  async log(entry) {
    const line = JSON.stringify(entry) + "\n";
    try {
      await fs.appendFile(this.logPath, line, "utf8");
    } catch {
      console.error("[Audit] Failed to write log:", entry);
    }
  }

  async getRecent(limit = 50) {
    try {
      const content = await fs.readFile(this.logPath, "utf8");
      const lines = content.trim().split("\n").filter(Boolean);
      return lines.slice(-limit).map((l) => JSON.parse(l)).reverse();
    } catch {
      return [];
    }
  }
}
