import { NextResponse } from "next/server";
import { z } from "zod";
import {
  findUserByEmail,
  verifyPassword,
  setSessionCookie,
} from "@/lib/auth";

export const dynamic = "force-dynamic";

const schema = z.object({
  email: z.string().email(),
  password: z.string().min(1).max(200),
});

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid credentials." }, { status: 400 });
  }
  const { email, password } = parsed.data;
  const user = await findUserByEmail(email);
  if (!user || !user.passwordHash || !(await verifyPassword(password, user.passwordHash))) {
    return NextResponse.json({ error: "Invalid email or password." }, { status: 401 });
  }
  await setSessionCookie({ id: user.id, email: user.email });
  return NextResponse.json({ ok: true, user: { id: user.id, email: user.email } });
}
