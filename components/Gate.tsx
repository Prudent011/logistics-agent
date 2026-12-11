"use client";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";

const HEAD = { fontFamily: '"Bahnschrift", "Segoe UI", system-ui, sans-serif' };

export default function Gate({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<"checking" | "locked" | "open">("checking");
  const [pw, setPw] = useState("");
  const [err, setErr] = useState("");
  const pathname = usePathname();

  useEffect(() => {
    fetch("/api/auth")
      .then((r) => r.json())
      .then((j) => setState(j.ok ? "open" : "locked"))
      .catch(() => setState("locked"));
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr("");
    const res = await fetch("/api/auth", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password: pw }),
    });
    if (res.ok) setState("open");
    else setErr("That password isn't right.");
  }

  if (state === "open") return <>{children}</>;
  if (pathname?.startsWith("/demo")) return <>{children}</>;

  return (
    <div className="grid min-h-screen place-items-center px-6 text-slate-100" style={{ background: "#14122b", fontFamily: '"Segoe UI", system-ui, sans-serif' }}>
      {state === "checking" && <p className="text-slate-400">Loading...</p>}
      {state === "locked" && (
        <form onSubmit={submit} className="w-full max-w-sm">
          <p style={HEAD} className="text-3xl font-semibold">Logistics Agent</p>
          <p className="mt-1 text-sm text-slate-400">Built by Prudential Studio</p>
          <p className="mt-8 text-sm text-slate-300">Enter the demo password to continue.</p>
          <input
            type="password"
            value={pw}
            onChange={(e) => setPw(e.target.value)}
            className="mt-3 w-full rounded-lg border border-white/25 bg-white/5 px-4 py-3 text-white outline-none focus:border-violet-400"
            autoFocus
          />
          {err && <p className="mt-2 text-sm text-red-300">{err}</p>}
          <button className="mt-4 w-full rounded-lg bg-white px-5 py-3 font-semibold text-[#14122b] hover:bg-slate-200">Enter</button>
        </form>
      )}
    </div>
  );
}