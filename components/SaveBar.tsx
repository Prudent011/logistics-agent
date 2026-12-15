
"use client";
import { useState } from "react";
import Link from "next/link";
import { downloadCsv, makeAudit } from "@/lib/exportCsv";
import { downloadPdf } from "@/lib/exportPdf";
import type { Finding } from "@/components/AiReview";

type Issue = { severity: string; message: string };

type Result = {
  name: string;
  document: any;
};

const BTN = "rounded-lg border border-white/30 px-5 py-2.5 font-semibold text-white hover:bg-white/10 disabled:opacity-40";

export default function SaveBar({ results, cross, aiFindings }: { results: Result[]; cross: Issue[]; aiFindings: Finding[] }) {
  const [state, setState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [msg, setMsg] = useState("");

  if (results.length < 2) return null;

  async function save() {
    setState("saving");
    const res = await fetch("/api/shipments", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        documents: results.map((r) => ({ name: r.name, document: r.document })),
        discrepancies: cross,
        aiFindings,
      }),
    });
    const json = await res.json();
    if (res.ok) {
      setState("saved");
      setMsg(`Saved shipment ${json.trackingId}`);
    } else {
      setState("error");
      setMsg(json.error ?? "Save failed");
    }
  }

  function exportCsv() {
    downloadCsv(makeAudit(results.map((r) => ({ fileName: r.name, doc: r.document })), cross, aiFindings));
  }

  function exportPdf() {
    downloadPdf(makeAudit(results.map((r) => ({ fileName: r.name, doc: r.document })), cross, aiFindings));
  }

  return (
    <div className="mt-6 flex flex-wrap items-center gap-4">
      <button onClick={save} disabled={state === "saving"} className={BTN}>
        {state === "saving" ? "Saving..." : "Save shipment"}
      </button>
      <button onClick={exportCsv} className={BTN}>Export CSV</button>
      <button onClick={exportPdf} className={BTN}>Export PDF</button>
      <Link href="/history" className="text-sm text-slate-300 underline underline-offset-4 hover:text-white">
        Shipment history
      </Link>
      {state === "saved" && <span className="text-sm text-emerald-300">{msg}</span>}
      {state === "error" && <span className="text-sm text-red-300">{msg}</span>}
    </div>
  );
}
