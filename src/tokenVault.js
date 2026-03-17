/**
 * TokenVaultClient
 * 
 * Handles all OAuth token resolution via Auth0 for AI Agents Token Vault.
 * The local agent (OpenClaw) NEVER sees these tokens — all credential
 * management is delegated to Auth0 Token Vault.
 * 
 * Docs: https://auth0.com/docs/get-started/auth0-for-ai-agents/token-vault
 */

import axios from "axios";

export class TokenVaultClient {
  constructor() {
    this.domain = process.env.AUTH0_DOMAIN;
    this.clientId = process.env.AUTH0_CLIENT_ID;
    this.clientSecret = process.env.AUTH0_CLIENT_SECRET;
    this.audience = process.env.AUTH0_AUDIENCE || `https://${this.domain}/api/v2/`;
    this.vaultBaseUrl = `https://${this.domain}/api/v2`;
    this._mgmtToken = null;
    this._tokenExpiry = null;
  }

  /**
   * Get a management API token for Token Vault operations
   */
  async _getMgmtToken() {
    if (this._mgmtToken && this._tokenExpiry > Date.now()) {
      return this._mgmtToken;
    }

    const res = await axios.post(`https://${this.domain}/oauth/token`, {
      grant_type: "client_credentials",
      client_id: this.clientId,
      client_secret: this.clientSecret,
      audience: this.audience,
    });

    this._mgmtToken = res.data.access_token;
    this._tokenExpiry = Date.now() + (res.data.expires_in - 60) * 1000;
    return this._mgmtToken;
  }

  /**
   * Resolve an OAuth token for a given service and required scopes.
   * Auth0 Token Vault handles storage, rotation, and scope enforcement.
   * 
   * @param {string} service - "gmail" | "calendar" | "github"
   * @param {string[]} scopes - Required OAuth scopes
   * @returns {string} access_token
   */
  async getToken(service, scopes) {
    const mgmtToken = await this._getMgmtToken();
    const userId = process.env.VAULT_USER_ID;
    const connectionMap = {
      gmail: process.env.AUTH0_GMAIL_CONNECTION || "google-oauth2",
      calendar: process.env.AUTH0_CALENDAR_CONNECTION || "google-oauth2",
      github: process.env.AUTH0_GITHUB_CONNECTION || "github",
    };

    const connection = connectionMap[service];
    if (!connection) throw new Error(`Unknown service: ${service}`);

    try {
      // Fetch token from Token Vault
      const res = await axios.get(
        `${this.vaultBaseUrl}/users/${encodeURIComponent(userId)}/identities`,
        { headers: { Authorization: `Bearer ${mgmtToken}` } }
      );

      const identity = res.data.find((id) => id.provider === connection);
      if (!identity) {
        throw new Error(
          `No Token Vault credential found for service '${service}' (connection: ${connection}). ` +
          `Please connect your ${service} account at http://localhost:3001/connect`
        );
      }

      // Return the access token from Token Vault
      if (!identity.access_token) {
        throw new Error(`Token Vault returned no access_token for ${service}. Token may need refresh.`);
      }

      return identity.access_token;
    } catch (err) {
      if (err.response?.status === 404) {
        throw new Error(`User '${userId}' not found in Auth0 Token Vault. Check VAULT_USER_ID in .env`);
      }
      throw err;
    }
  }

  /**
   * List all active OAuth scopes managed by Token Vault for this user
   */
  async listActiveScopes() {
    const mgmtToken = await this._getMgmtToken();
    const userId = process.env.VAULT_USER_ID;

    const res = await axios.get(
      `${this.vaultBaseUrl}/users/${encodeURIComponent(userId)}/identities`,
      { headers: { Authorization: `Bearer ${mgmtToken}` } }
    );

    const scopes = res.data.map((identity) => ({
      provider: identity.provider,
      connection: identity.connection,
      hasToken: !!identity.access_token,
      profileData: {
        email: identity.profileData?.email,
        name: identity.profileData?.name,
      },
    }));

    return {
      userId,
      activeConnections: scopes,
      summary: `${scopes.filter((s) => s.hasToken).length}/${scopes.length} connections have active tokens`,
    };
  }

  /**
   * Initiate an async auth flow for a service that hasn't been connected yet.
   * Returns a URL the user must visit to grant consent.
   */
  async initiateAsyncAuth(service) {
    const connectionMap = {
      gmail: process.env.AUTH0_GMAIL_CONNECTION || "google-oauth2",
      calendar: process.env.AUTH0_CALENDAR_CONNECTION || "google-oauth2",
      github: process.env.AUTH0_GITHUB_CONNECTION || "github",
    };

    const connection = connectionMap[service];
    const redirectUri = `http://localhost:3001/callback`;

    // Build Auth0 authorization URL with required scopes
    const scopeMap = {
      gmail: "openid profile email https://www.googleapis.com/auth/gmail.readonly https://www.googleapis.com/auth/gmail.send",
      calendar: "openid profile email https://www.googleapis.com/auth/calendar.readonly https://www.googleapis.com/auth/calendar.events",
      github: "openid profile email repo",
    };

    const params = new URLSearchParams({
      response_type: "code",
      client_id: this.clientId,
      redirect_uri: redirectUri,
      scope: scopeMap[service],
      connection,
      access_type: "offline",
      prompt: "consent",
    });

    return `https://${this.domain}/authorize?${params.toString()}`;
  }
}
