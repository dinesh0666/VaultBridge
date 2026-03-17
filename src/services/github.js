import { Octokit } from "@octokit/rest";

export class GitHubService {
  constructor(accessToken) {
    this.octokit = new Octokit({ auth: accessToken });
  }

  async listIssues(owner, repo, limit = 10) {
    const res = await this.octokit.issues.listForRepo({
      owner,
      repo,
      state: "open",
      per_page: limit,
    });

    if (res.data.length === 0) return "No open issues found.";

    return res.data.map((issue) => ({
      number: issue.number,
      title: issue.title,
      url: issue.html_url,
      author: issue.user.login,
      labels: issue.labels.map((l) => l.name),
      created_at: issue.created_at,
    }));
  }

  async openIssue(owner, repo, title, body = "", labels = []) {
    const res = await this.octokit.issues.create({
      owner,
      repo,
      title,
      body,
      labels,
    });

    return {
      success: true,
      number: res.data.number,
      url: res.data.html_url,
      title,
    };
  }
}
