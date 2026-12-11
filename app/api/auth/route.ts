import { NextResponse } from "next/server";
import { checkAuth, token } from "@/lib/auth";

export async function GET(req: Request) {
  return NextResponse.json({ ok: checkAuth(req) });
}

export async function POST(req: Request) {
  const { password } = await req.json();
  if (!process.env.DEMO_PASSWORD || password !== process.env.DEMO_PASSWORD) {
    return NextResponse.json({ ok: false }, { status: 401 });
  }
  const res = NextResponse.json({ ok: true });
  res.cookies.set("demo_auth", token(), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 12,
  });
  return res;
}