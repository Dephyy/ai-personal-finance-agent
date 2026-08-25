import { Configuration, PlaidApi, PlaidEnvironments, Products, CountryCode } from "plaid";

// Configured Plaid client. Uses Sandbox by default (free, no real bank).
// Returns null if credentials are not configured so the app can run on seed data only.

export function getPlaidClient(): PlaidApi | null {
  const clientId = process.env.PLAID_CLIENT_ID;
  const secret = process.env.PLAID_SECRET;
  const env = (process.env.PLAID_ENV || "sandbox") as keyof typeof PlaidEnvironments;
  if (!clientId || !secret) return null;
  const cfg = new Configuration({
    basePath: PlaidEnvironments[env] || PlaidEnvironments.sandbox,
    baseOptions: { headers: { "PLAID-CLIENT-ID": clientId, "PLAID-SECRET": secret } },
  });
  return new PlaidApi(cfg);
}

export function plaidConfigured(): boolean {
  return Boolean(process.env.PLAID_CLIENT_ID && process.env.PLAID_SECRET);
}

export { Products, CountryCode };
