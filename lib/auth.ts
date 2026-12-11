import { createHash } from "crypto";

export function token() {
  return createHash("sha256")
    .update("demo:" + (process.env.DEMO_PASSWORD ?? ""))
    .digest("hex");
}

export function checkAuth(req: Request) {
  if (!process.env.DEMO_PASSWORD) return false;
  const cookie = req.headers.get("cookie") ?? "";
  return cookie.split(";").some((c) => c.trim() === "demo_auth=" + token());
}