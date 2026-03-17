import { google } from "googleapis";

export class CalendarService {
  constructor(accessToken) {
    const auth = new google.auth.OAuth2();
    auth.setCredentials({ access_token: accessToken });
    this.calendar = google.calendar({ version: "v3", auth });
  }

  async getEvents(daysAhead = 7) {
    const now = new Date();
    const end = new Date(now);
    end.setDate(end.getDate() + daysAhead);

    const res = await this.calendar.events.list({
      calendarId: "primary",
      timeMin: now.toISOString(),
      timeMax: end.toISOString(),
      singleEvents: true,
      orderBy: "startTime",
      maxResults: 20,
    });

    const events = res.data.items || [];
    if (events.length === 0) return "No upcoming events found.";

    return events.map((e) => ({
      id: e.id,
      title: e.summary,
      start: e.start.dateTime || e.start.date,
      end: e.end.dateTime || e.end.date,
      location: e.location || null,
      attendees: e.attendees?.map((a) => a.email) || [],
    }));
  }

  async createEvent(title, startTime, endTime, description = "", attendees = []) {
    const event = {
      summary: title,
      description,
      start: { dateTime: startTime, timeZone: process.env.TIMEZONE || "UTC" },
      end: { dateTime: endTime, timeZone: process.env.TIMEZONE || "UTC" },
      attendees: attendees.map((email) => ({ email })),
    };

    const res = await this.calendar.events.insert({
      calendarId: "primary",
      requestBody: event,
      sendUpdates: attendees.length > 0 ? "all" : "none",
    });

    return { success: true, eventId: res.data.id, htmlLink: res.data.htmlLink, title };
  }
}
