import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";
import dotenv from "dotenv";
import { TokenVaultClient } from "./tokenVault.js";
import { GmailService } from "./services/gmail.js";
import { CalendarService } from "./services/calendar.js";
import { GitHubService } from "./services/github.js";
import { AuditLogger } from "./audit.js";
import { StepUpAuthQueue } from "./stepUpAuth.js";

dotenv.config();

const vault = new TokenVaultClient();
const audit = new AuditLogger();
const stepUp = new StepUpAuthQueue();

const server = new Server(
  { name: "vaultbridge", version: "1.0.0" },
  { capabilities: { tools: {} } }
);

// ─── Tool definitions ───────────────────────────────────────────────────────

server.setRequestHandler(ListToolsRequestSchema, async () => ({
  tools: [
    // Gmail tools
    {
      name: "list_emails",
      description: "List recent emails from Gmail inbox. Read-only, no step-up required.",
      inputSchema: {
        type: "object",
        properties: {
          query: { type: "string", description: "Gmail search query (e.g. 'from:someone@example.com')" },
          limit: { type: "number", description: "Max number of emails to return (default: 10)" },
        },
      },
    },
    {
      name: "send_email",
      description: "Send an email via Gmail. WRITE ACTION — requires step-up authentication.",
      inputSchema: {
        type: "object",
        required: ["to", "subject", "body"],
        properties: {
          to: { type: "string", description: "Recipient email address" },
          subject: { type: "string", description: "Email subject line" },
          body: { type: "string", description: "Email body (plain text)" },
        },
      },
    },
    // Calendar tools
    {
      name: "get_calendar_events",
      description: "List upcoming calendar events. Read-only, no step-up required.",
      inputSchema: {
        type: "object",
        properties: {
          days_ahead: { type: "number", description: "How many days ahead to look (default: 7)" },
        },
      },
    },
    {
      name: "create_calendar_event",
      description: "Create a Google Calendar event. WRITE ACTION — requires step-up authentication.",
      inputSchema: {
        type: "object",
        required: ["title", "start_time", "end_time"],
        properties: {
          title: { type: "string", description: "Event title" },
          start_time: { type: "string", description: "Start time in ISO 8601 format" },
          end_time: { type: "string", description: "End time in ISO 8601 format" },
          description: { type: "string", description: "Event description (optional)" },
          attendees: { type: "array", items: { type: "string" }, description: "List of attendee emails (optional)" },
        },
      },
    },
    // GitHub tools
    {
      name: "list_github_issues",
      description: "List open issues from a GitHub repository. Read-only, no step-up required.",
      inputSchema: {
        type: "object",
        required: ["owner", "repo"],
        properties: {
          owner: { type: "string", description: "Repository owner (username or org)" },
          repo: { type: "string", description: "Repository name" },
          limit: { type: "number", description: "Max issues to return (default: 10)" },
        },
      },
    },
    {
      name: "open_github_issue",
      description: "Open a new GitHub issue. WRITE ACTION — requires step-up authentication.",
      inputSchema: {
        type: "object",
        required: ["owner", "repo", "title"],
        properties: {
          owner: { type: "string", description: "Repository owner" },
          repo: { type: "string", description: "Repository name" },
          title: { type: "string", description: "Issue title" },
          body: { type: "string", description: "Issue body (optional)" },
          labels: { type: "array", items: { type: "string" }, description: "Labels to apply (optional)" },
        },
      },
    },
    // Vault inspection tool
    {
      name: "list_active_scopes",
      description: "List all active OAuth scopes and connected services managed by Token Vault.",
      inputSchema: { type: "object", properties: {} },
    },
  ],
}));

// ─── Tool handlers ───────────────────────────────────────────────────────────

server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: args } = request.params;
  const isWriteAction = ["send_email", "create_calendar_event", "open_github_issue"].includes(name);

  // Step-up auth gate for write actions
  if (isWriteAction) {
    const approved = await stepUp.requestApproval(name, args);
    if (!approved) {
      return {
        content: [{ type: "text", text: `⚡ Step-up auth required for '${name}'. Approval request sent — check the VaultBridge dashboard to approve or deny.` }],
      };
    }
  }

  try {
    let result;

    switch (name) {
      case "list_emails": {
        const token = await vault.getToken("gmail", ["gmail.readonly"]);
        const gmail = new GmailService(token);
        result = await gmail.listEmails(args.query || "", args.limit || 10);
        break;
      }
      case "send_email": {
        const token = await vault.getToken("gmail", ["gmail.send"]);
        const gmail = new GmailService(token);
        result = await gmail.sendEmail(args.to, args.subject, args.body);
        break;
      }
      case "get_calendar_events": {
        const token = await vault.getToken("calendar", ["https://www.googleapis.com/auth/calendar.readonly"]);
        const cal = new CalendarService(token);
        result = await cal.getEvents(args.days_ahead || 7);
        break;
      }
      case "create_calendar_event": {
        const token = await vault.getToken("calendar", ["https://www.googleapis.com/auth/calendar.events"]);
        const cal = new CalendarService(token);
        result = await cal.createEvent(args.title, args.start_time, args.end_time, args.description, args.attendees);
        break;
      }
      case "list_github_issues": {
        const token = await vault.getToken("github", ["repo"]);
        const gh = new GitHubService(token);
        result = await gh.listIssues(args.owner, args.repo, args.limit || 10);
        break;
      }
      case "open_github_issue": {
        const token = await vault.getToken("github", ["repo"]);
        const gh = new GitHubService(token);
        result = await gh.openIssue(args.owner, args.repo, args.title, args.body, args.labels);
        break;
      }
      case "list_active_scopes": {
        result = await vault.listActiveScopes();
        break;
      }
      default:
        throw new Error(`Unknown tool: ${name}`);
    }

    await audit.log({ tool: name, args, result: "success", isWriteAction, timestamp: new Date().toISOString() });
    return { content: [{ type: "text", text: typeof result === "string" ? result : JSON.stringify(result, null, 2) }] };
  } catch (err) {
    await audit.log({ tool: name, args, result: "error", error: err.message, timestamp: new Date().toISOString() });
    return { content: [{ type: "text", text: `Error: ${err.message}` }], isError: true };
  }
});

// ─── Start server ─────────────────────────────────────────────────────────

const transport = new StdioServerTransport();
await server.connect(transport);
console.error("VaultBridge MCP server running on stdio");
