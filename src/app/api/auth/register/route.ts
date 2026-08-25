import { NextResponse } from "next/server";
import { z } from "zod";
import {
  createUser,
  findUserByEmail,
  verifyPassword,
  setSessionCookie,
} from "@/lib/auth";

export const dynamic = "force-dynamic";

const schema = z.object({
  email: z.string().email(),
  password: z.string().min(8).max(200),
});

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Email must be valid and password >= 8 characters." },
      { status: 400 }
    );
  }
  const { email, password } = parsed.data;
  const existing = await findUserByEmail(email);
  if (existing) {
    return NextResponse.json({ error: "Email already registered." }, { status: 409 });
  }
  const user = await createUser(email, password);
  await setSessionCookie({ id: user.id, email: user.email });
  return NextResponse.json({ ok: true, user: { id: user.id, email: user.email } });
}
