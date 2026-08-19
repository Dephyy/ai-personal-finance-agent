import { prisma } from "./db";

// MVP demo auth: a single hard-coded demo user (no password).
// Replace with real auth (NextAuth/Clerk) before any real deployment.
export async function getDemoUser() {
  const email = process.env.DEMO_USER_EMAIL || "demo@finance.local";
  return prisma.user.upsert({
    where: { email },
    update: {},
    create: { email },
  });
}
