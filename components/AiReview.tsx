
"use client";

import { useState } from "react";

export type Finding = {
  field: string;
  documents: { name: string; value: string }[];
  confidence: string;
  note: string;
};

const HEAD = {
  fontFamily: '"Bahnschrift", "Segoe UI", system-ui, sans-serif',
};

export default function AiReview({
  files,
  onFindingsChange,
}: {
  files: File[];
  onFindingsChange: (findings: Finding[]) => void;
}) {
  const [state, setState] = useState<"idle" | "loading" | "done" | "error">("idle");
  const [findings, setFindings] = useState<Finding[]>([]);
  const [msg, setMsg] = useState("");

  if (files.length < 2 || files.length > 5) return null;

  async function run() {
    setState("loading");
    setMsg("");
    setFindings([]);
    onFindingsChange([]);

    try {
      const fd = new FormData();

      files.forEach((file) => {
        fd.append("files", file);
      });

      const res = await fetch("/api/review", {
        method: "POST",
        body: fd,
      });

      const json = await res.json();

      if (!res.ok) throw new Error(json.error ?? "Review failed");

      const nextFindings: Finding[] = Array.isArray(json.findings)
        ? json.findings
        : [];

      setFindings(nextFindings);
      onFindingsChange(nextFindings);
      setState("done");
    } catch (e: unknown) {
      setFindings([]);
      onFindingsChange([]);
      setMsg(e instanceof Error ? e.message : "Review failed");
      setState("error");
    }
  }

  return (
    <section className="mt-8 rounded-xl border border-white/15 p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p style={HEAD} className="text-lg font-semibold">
            AI full review
          </p>
          <p className="text-sm text-slate-400">
            A second AI pass over all {files.length} documents.
            Suggestions only, please confirm.
          </p>
        </div>

        <button
          onClick={run}
          disabled={state === "loading"}
          className="inline-flex items-center gap-2 rounded-lg border border-white/30 px-5 py-2.5 font-semibold text-white hover:bg-white/10 disabled:opacity-40"
        >
          {state === "loading" && (
            <span className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />
          )}
          {state === "loading"
            ? "Reviewing..."
            : state === "done"
              ? "Run again"
              : "Run AI review"}
        </button>
      </div>

      {state === "error" && (
        <p className="mt-4 text-sm text-red-300">{msg}</p>
      )}

      {state === "done" && findings.length === 0 && (
        <p className="mt-4 text-sm text-emerald-300">
          The AI found nothing else to flag.
        </p>
      )}

      {state === "done" && findings.length > 0 && (
        <ul className="mt-4 divide-y divide-white/10">
          {findings.map((f, k) => (
            <li key={k} className="py-3">
              <div className="flex items-center gap-3">
                <p style={HEAD} className="font-semibold">
                  {f.field}
                </p>
                <span
                  className={
                    "rounded-full px-2.5 py-0.5 text-xs " +
                    (f.confidence === "likely"
                      ? "bg-orange-500/20 text-orange-300"
                      : "bg-amber-500/15 text-amber-200")
                  }
                >
                  {f.confidence === "likely"
                    ? "Likely issue"
                    : "Worth checking"}
                </span>
              </div>

              <div className="mt-2 space-y-1">
                {(f.documents ?? []).map((doc, index) => (
                  <p key={index} className="text-sm text-slate-300">
                    <span className="text-slate-400">
                      {doc.name}:
                    </span>{" "}
                    {doc.value}
                  </p>
                ))}
              </div>

              <p className="mt-2 text-sm text-slate-400">
                {f.note}
              </p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}