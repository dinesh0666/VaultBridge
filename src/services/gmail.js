import { google } from "googleapis";

export class GmailService {
  constructor(accessToken) {
    const auth = new google.auth.OAuth2();
    auth.setCredentials({ access_token: accessToken });
    this.gmail = google.gmail({ version: "v1", auth });
  }

  async listEmails(query = "", limit = 10) {
    const res = await this.gmail.users.messages.list({
      userId: "me",
      q: query,
      maxResults: limit,
    });

    const messages = res.data.messages || [];
    if (messages.length === 0) return "No emails found.";

    const details = await Promise.all(
      messages.slice(0, limit).map(async (m) => {
        const msg = await this.gmail.users.messages.get({
          userId: "me",
          id: m.id,
          format: "metadata",
          metadataHeaders: ["From", "Subject", "Date"],
        });
        const headers = msg.data.payload.headers;
        const get = (name) => headers.find((h) => h.name === name)?.value || "";
        return {
          id: m.id,
          from: get("From"),
          subject: get("Subject"),
          date: get("Date"),
          snippet: msg.data.snippet,
        };
      })
    );

    return details;
  }

  async sendEmail(to, subject, body) {
    const raw = btoa(
      `To: ${to}\r\nSubject: ${subject}\r\nContent-Type: text/plain; charset=utf-8\r\n\r\n${body}`
    ).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

    const res = await this.gmail.users.messages.send({
      userId: "me",
      requestBody: { raw },
    });

    return { success: true, messageId: res.data.id, to, subject };
  }
}
