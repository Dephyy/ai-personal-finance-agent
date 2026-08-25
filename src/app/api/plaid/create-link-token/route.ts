import { NextResponse } from "next/server";
import { getPlaidClient, Products, CountryCode } from "@/lib/plaid";
import { getCurrentUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

// Returns a Plaid Link token for the frontend Link widget.
export async function POST() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const client = getPlaidClient();
  if (!client) {
    return NextResponse.json({ error: "Plaid not configured" }, { status: 400 });
  }
  const resp = await client.linkTokenCreate({
    user: { client_user_id: "demo-user" },
    client_name: "AI Personal Finance Agent",
    products: [Products.Transactions],
    country_codes: [CountryCode.Us],
    language: "en",
  });
  return NextResponse.json({ link_token: resp.data.link_token });
}
