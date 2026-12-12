
"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import type { ExtractedDoc } from "@/lib/schema";
import { downloadCsv, makeAudit } from "@/lib/exportCsv";
import { downloadPdf } from "@/lib/exportPdf";

type Row = {
  id: number;
  tracking_id: string;
  status: string;
  created_at: string;
  documents: { file_name: string; doc_type: string; data?: ExtractedDoc }[] | null;
  discrepancies: { severity: string; message: string; status: string }[] | null;
};

const HEAD = { fontFamily: '"Bahnschrift", "Segoe UI", system-ui, sans-serif' };

function exportRow(s: Row) {
  const docs = (s.documents ?? [])
    .filter((d) => d.data)
    .map((d) => ({ fileName: d.file_name, doc: d.data as ExtractedDoc }));
  downloadCsv(makeAudit(docs, s.discrepancies ?? []));
} function exportRowPdf(s: Row) {
  const docs = (s.documents ?? [])
    .filter((d) => d.data)
    .map((d) => ({ fileName: d.file_name, doc: d.data as ExtractedDoc }));
  downloadPdf(makeAudit(docs, s.discrepancies ?? []));
}

export default function History() {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    fetch("/api/shipments")
      .then((r) => r.json())
      .then((j) => (j.error ? setError(j.error) : setRows(j.shipments)))
      .catch((e) => setError(String(e)));
  }, []);

  return (
    <div className="min-h-screen text-slate-100" style={{ background: "#14122b", fontFamily: '"Segoe UI", system-ui, sans-serif' }}>
      <header className="mx-auto flex max-w-4xl items-center justify-between px-6 py-5">
        <div>
          <p style={HEAD} className="text-lg font-semibold leading-none">Shipment history</p>
          <p className="mt-1 text-xs text-slate-400">Logistics Agent, built by Prudential Studio</p>
        </div>
        <Link href="/" className="text-sm text-slate-300 underline underline-offset-4 hover:text-white">Back to checker</Link>
      </header>
      <main className="mx-auto max-w-4xl px-6 pb-20">
        {error && <p className="rounded-lg border border-red-400/40 bg-red-500/10 p-3 text-red-200">{error}</p>}
        {!rows && !error && <p className="text-slate-400">Loading...</p>}
        {rows && rows.length === 0 && <p className="text-slate-400">Nothing saved yet. Check 2-5 shipping documents and save the shipment.</p>}
        <div>
          {rows?.map((s) => (
            <section key={s.id} className="border-t border-white/10 py-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 style={HEAD} className="text-2xl font-semibold tabular-nums">{s.tracking_id}</h2>
                <div className="flex items-center gap-3">
                  <button
                    onClick={() => exportRow(s)}
                    className="rounded-lg border border-white/30 px-4 py-1.5 text-sm font-semibold text-white hover:bg-white/10"
                  >
                    Export CSV
                  </button>
                  <button onClick={() => exportRowPdf(s)} className="rounded-lg border border-white/30 px-4 py-1.5 text-sm font-semibold text-white hover:bg-white/10">Export PDF</button>
                  <span className={"rounded-full px-3 py-1 text-xs font-semibold " + (s.status === "flagged" ? "bg-orange-500/20 text-orange-300" : "bg-emerald-500/20 text-emerald-300")}>
                    {s.status === "flagged" ? "Flagged" : "Matched"}
                  </span>
                </div>
              </div>
              <p className="mt-1 text-xs text-slate-500">{new Date(s.created_at).toLocaleString()}</p>
              <ul className="mt-3 text-sm text-slate-300">
                {(s.documents ?? []).map((d, k) => (
                  <li key={k}>{d.doc_type.replaceAll("_", " ").toLowerCase()}: {d.file_name}</li>
                ))}
              </ul>
              {(s.discrepancies ?? []).map((x, k) => (
                <p key={k} className="mt-3 border-l-2 border-orange-400 pl-3 text-sm text-orange-200">{x.message}</p>
              ))}
            </section>
          ))}
        </div>
      </main>
    </div>
  );
}
