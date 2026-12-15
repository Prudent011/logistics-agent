"use client";

import { useState } from "react";
import type { ExtractedDoc } from "@/lib/schema";
import { reconcileDocuments, type Issue } from "@/lib/validate";
import SaveBar from "@/components/SaveBar";
import AiReview, { type Finding } from "@/components/AiReview";

type Result = {
  name: string;
  document: ExtractedDoc;
  issues: Issue[];
};

const HEAD = {
  fontFamily: '"Bahnschrift", "Segoe UI", system-ui, sans-serif',
};

const DOC: Record<string, string> = {
  BILL_OF_LADING: "Bill of Lading",
  COMMERCIAL_INVOICE: "Commercial invoice",
  CUSTOMS_MANIFEST: "Customs manifest",
  PACKING_LIST: "Packing List",
};

const kg = (n: number | null | undefined) =>
  n == null ? "-" : n.toLocaleString("en-US");

const display = (v: string | null | undefined) =>
  v?.trim() || "Not available";

const quantity = (v: number | null | undefined) =>
  v == null ? "Not available" : v.toLocaleString("en-US");

async function extract(file: File): Promise<Result> {
  const fd = new FormData();
  fd.append("file", file);

  const res = await fetch("/api/extract", {
    method: "POST",
    body: fd,
  });

  const json = await res.json();

  if (!res.ok) {
    throw new Error(json.error ?? "Extraction failed");
  }

  return {
    name: file.name,
    ...json,
  };
}

function Figure({
  label,
  value,
  hot,
}: {
  label: string;
  value: string;
  hot?: boolean;
}) {
  return (
    <div>
      <p className="text-sm text-slate-400">{label}</p>
      <p
        style={HEAD}
        className={
          "text-5xl font-semibold tabular-nums md:text-6xl " +
          (hot ? "text-orange-400" : "text-white")
        }
      >
        {value}
        <span className="ml-1 text-lg font-normal text-slate-400">
          kg
        </span>
      </p>
    </div>
  );
}

function Row({
  label,
  value,
  flag,
}: {
  label: string;
  value: string;
  flag?: boolean;
}) {
  return (
    <div
      className={
        "flex justify-between gap-4 border-b border-slate-300/70 py-2 text-sm " +
        (flag
          ? "border-l-4 border-l-orange-500 bg-orange-100/70 pl-2"
          : "")
      }
    >
      <dt className="text-slate-500">{label}</dt>
      <dd className="max-w-[65%] break-words text-right font-medium">
        {value}
      </dd>
    </div>
  );
}

export default function Home() {
  const [files, setFiles] = useState<File[]>([]);
  const [results, setResults] = useState<Result[]>([]);
  const [cross, setCross] = useState<Issue[]>([]);
  const [aiFindings, setAiFindings] = useState<Finding[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [dragging, setDragging] = useState(false);

  function addFiles(list: FileList | null) {
    if (!list) return;

    const selected = Array.from(list).filter((f) =>
      [
        "application/pdf",
        "image/jpeg",
        "image/png",
        "image/webp",
      ].includes(f.type),
    );

    setResults([]);
    setCross([]);
    setAiFindings([]);

    if (selected.length > 5) {
      setFiles([]);
      setError("Please select no more than 5 documents per audit.");
      return;
    }

    setFiles(selected);
    setError(
      selected.length < 2
        ? "Select at least 2 supported documents to run an audit."
        : "",
    );
  }

  async function run() {
    if (files.length < 2 || files.length > 5) {
      setError("Select between 2 and 5 documents before running an audit.");
      return;
    }

    setLoading(true);
    setError("");

    try {
      const out = await Promise.all(files.map((f) => extract(f)));

      setResults(out);

      setCross([
        ...reconcileDocuments(out.map((r) => r.document)),
        ...out.flatMap((r) =>
          r.issues.filter((i) => i.severity === "error"),
        ),
      ]);
    } catch (e: any) {
      setError(e.message);
    }

    setLoading(false);
  }

  const weightBad = cross.some((i) =>
    i.message.includes("weight mismatch"),
  );

  const trackingBad = cross.some((i) =>
    i.message.includes("tracking ID mismatch"),
  );

  const hasIssue = (...terms: string[]) =>
    cross.some((issue) =>
      terms.some((term) =>
        issue.message.toLowerCase().includes(term.toLowerCase()),
      ),
    );

  const weightAnchorIndex = Math.max(
    results.findIndex((r) => r.document.doc_type === "BILL_OF_LADING"),
    0,
  );

  const weightAnchor = results[weightAnchorIndex]?.document;

  const weightSummary = results.map((r, index) => ({
    name: r.name,
    label: DOC[r.document.doc_type] ?? r.document.doc_type,
    weight: r.document.total_gross_weight_kg,
    difference:
      index !== weightAnchorIndex &&
      weightAnchor?.total_gross_weight_kg != null &&
      r.document.total_gross_weight_kg != null
        ? Math.abs(
            weightAnchor.total_gross_weight_kg -
              r.document.total_gross_weight_kg,
          )
        : null,
    isAnchor: index === weightAnchorIndex,
  }));

  return (
    <div
      className="min-h-screen text-slate-100"
      style={{
        background: "#14122b",
        fontFamily: '"Segoe UI", system-ui, sans-serif',
      }}
    >
      <header className="mx-auto flex max-w-6xl items-center justify-between px-6 py-5">
        <div>
          <p style={HEAD} className="text-lg font-semibold leading-none">
            Logistics Agent
          </p>
          <p className="mt-1 text-xs text-slate-400">
            by Prudential Studio
          </p>
        </div>

        <span className="rounded-full border border-white/15 px-3 py-1 text-xs text-slate-300">
          Demo with synthetic documents
        </span>
      </header>

      <main className="mx-auto max-w-6xl px-6 pb-20">
        <h1
          style={HEAD}
          className="mt-8 max-w-2xl text-4xl font-semibold leading-tight tracking-tight md:text-5xl"
        >
          Catch paperwork errors before customs does.
        </h1>

        <p className="mt-4 max-w-xl text-slate-400">
          Upload 2-5 shipping documents. The agent cross-checks all supplied document types, identifies discrepancies, and highlights anything that needs human review.
        </p>

        <label
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            addFiles(e.dataTransfer.files);
          }}
          className={
            "mt-8 block cursor-pointer rounded-xl border border-dashed p-10 text-center transition " +
            (dragging
              ? "border-violet-400 bg-white/10"
              : "border-white/25 bg-white/[0.03] hover:border-white/50")
          }
        >
          <input
            type="file"
            accept="application/pdf,image/jpeg,image/png,image/webp"
            multiple
            className="hidden"
            onChange={(e) => addFiles(e.target.files)}
          />

          {files.length ? (
            <div>
              <p
                style={HEAD}
                className="text-lg font-medium"
              >
                {files.map((f) => f.name).join("   +   ")}
              </p>
              <p className="mt-1 text-sm text-slate-400">
                Ready to check
              </p>
            </div>
          ) : (
            <div>
              <p style={HEAD} className="text-lg font-medium">
                Drop 2-5 shipping documents here
              </p>
              <p className="mt-1 text-sm text-slate-400">
                or click to choose them
              </p>
            </div>
          )}
        </label>

        <button
          onClick={run}
          disabled={!files.length || loading}
          className="mt-5 inline-flex items-center gap-3 rounded-lg bg-white px-6 py-3 font-semibold text-[#14122b] hover:bg-slate-200 disabled:opacity-40"
        >
          {loading && (
            <span className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-slate-400 border-t-[#14122b]" />
          )}

          {loading ? "Reading documents..." : "Check documents"}
        </button>

        {error && (
          <p className="mt-5 rounded-lg border border-red-400/40 bg-red-500/10 p-3 text-red-200">
            {error}
          </p>
        )}

        {results.length >= 2 && cross.length > 0 && (
          <section
            className="mt-10 rounded-2xl border border-orange-400/40 p-6 md:p-8"
            style={{ background: "#1e1b3a" }}
          >
            <p
              style={HEAD}
              className="text-xl font-semibold text-orange-300"
            >
              {`Discrepancies found (${cross.length})`}
            </p>

            {weightBad && (
              <div className="mt-6 grid gap-6 md:grid-cols-3">
                {weightSummary.map((item, index) => (
                  <div key={`${item.name}-${index}`}>
                    <Figure
                      label={item.isAnchor ? `${item.label} (reference)` : item.label}
                      value={kg(item.weight)}
                    />
                    {item.difference != null && (
                      <div className="mt-3">
                        <Figure
                          label="Difference vs reference"
                          value={kg(item.difference)}
                          hot
                        />
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}

            <ul className="mt-6 space-y-2 text-sm text-slate-300">
              {cross.map((i, k) => (
                <li key={k}>{i.message}</li>
              ))}
            </ul>
          </section>
        )}

        {results.length >= 2 && cross.length === 0 && (
          <section className="mt-10 rounded-2xl border border-emerald-400/40 bg-emerald-500/10 p-6 md:p-8">
            <p
              style={HEAD}
              className="text-xl font-semibold text-emerald-300"
            >
              No discrepancies detected
            </p>

            <p className="mt-1 text-sm text-slate-300">
              No mismatches were identified in the available information.
              Missing fields are treated as unavailable, not automatic
              discrepancies.
            </p>
          </section>
        )}

        {results.length === 1 && (
          <p className="mt-8 text-slate-400">
            Add at least one more document to run the audit.
          </p>
        )}

        <SaveBar results={results} cross={cross} aiFindings={aiFindings} />

        {results.length >= 2 && (
          <AiReview
            key={files.map((f) => f.name).join("|")}
            files={files}
            onFindingsChange={setAiFindings}
          />
        )}

        <div className="mt-8 grid gap-6 md:grid-cols-2">
          {results.map((r) => {
            const review = r.document.low_confidence_fields ?? [];
            const needsHumanReview =
              r.document.needs_human_review || review.length > 0;

            const noHs = r.issues.some((i) =>
              i.message.includes("missing HS"),
            );

            return (
              <article
                key={r.name}
                className="rounded-sm bg-[#f4f6fa] p-6 text-slate-900 shadow-2xl shadow-black/40"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3
                      style={HEAD}
                      className="text-xl font-semibold"
                    >
                      {DOC[r.document.doc_type] ??
                        r.document.doc_type}
                    </h3>

                    <p className="text-xs text-slate-500">
                      {r.name}
                    </p>
                  </div>

                  {needsHumanReview && (
                    <span className="rounded-full bg-amber-200 px-3 py-1 text-xs font-semibold text-amber-900">
                      Needs human review
                    </span>
                  )}
                </div>

                <dl className="mt-4">
                  <Row
                    label="Document no."
                    value={display(r.document.doc_number)}
                  />

                  <Row
                    label="Tracking ID"
                    value={display(r.document.tracking_id)}
                    flag={trackingBad}
                  />

                  <Row
                    label="Shipper"
                    value={display(r.document.shipper)}
                    flag={hasIssue("shipper differs")}
                  />

                  <Row
                    label="Consignee"
                    value={display(r.document.consignee)}
                    flag={hasIssue("consignee differs", "notify party")}
                  />

                  <Row
                    label="Buyer"
                    value={display(r.document.buyer)}
                  />

                  <Row
                    label="Notify Party"
                    value={display(r.document.notify_party)}
                    flag={hasIssue("notify party")}
                  />

                  <Row
                    label="Port of Loading"
                    value={display(r.document.port_of_loading)}
                    flag={hasIssue("port of loading")}
                  />

                  <Row
                    label="Port of Discharge"
                    value={display(r.document.port_of_discharge)}
                    flag={hasIssue("port of discharge")}
                  />

                  <Row
                    label="Container Number"
                    value={display(r.document.container_number)}
                    flag={hasIssue("container number differs")}
                  />

                  <Row
                    label="Seal Number"
                    value={display(r.document.seal_number)}
                    flag={hasIssue("seal number differs")}
                  />

                  <Row
                    label="Export References"
                    value={display(r.document.export_references)}
                    flag={hasIssue("export references")}
                  />

                  <Row
                    label="Incoterms"
                    value={display(r.document.incoterms)}
                    flag={hasIssue("freight terms conflict")}
                  />

                  <Row
                    label="Freight Terms"
                    value={display(r.document.freight_terms)}
                    flag={hasIssue("freight terms conflict")}
                  />

                  <Row
                    label="Gross weight"
                    value={`${kg(r.document.total_gross_weight_kg)} kg`}
                    flag={weightBad}
                  />

                  <Row
                    label="Total value"
                    value={`${r.document.total_value ?? "Not available"} ${r.document.currency ?? ""}`}
                  />
                </dl>

                <div className="mt-5 overflow-x-auto">
                  <p
                    style={HEAD}
                    className="mb-2 text-sm font-semibold"
                  >
                    Line item quantities
                  </p>

                  <table className="w-full min-w-[650px] text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-400 text-slate-500">
                        <th className="py-2 pr-3 font-medium">Item</th>
                        <th className="pr-3 font-medium">Packages</th>
                        <th className="pr-3 font-medium">Package unit</th>
                        <th className="pr-3 font-medium">Pieces</th>
                        <th className="pr-3 font-medium">Piece unit</th>
                        <th className="pr-3 font-medium">Legacy qty</th>
                      </tr>
                    </thead>

                    <tbody>
                      {r.document.line_items.map((it, k) => (
                        <tr
                          key={k}
                          className={
                            "border-b border-slate-300/70 " +
                            (cross.some((i) =>
                              i.refs?.includes(it.description),
                            )
                              ? "bg-orange-100/80 font-medium"
                              : "")
                          }
                        >
                          <td className="py-2 pr-3">
                            {it.description}
                          </td>

                          <td className="pr-3">
                            {quantity(it.package_quantity)}
                          </td>

                          <td className="pr-3">
                            {display(it.package_unit)}
                          </td>

                          <td className="pr-3">
                            {quantity(it.piece_quantity)}
                          </td>

                          <td className="pr-3">
                            {display(it.piece_unit)}
                          </td>

                          <td className="pr-3">
                            {quantity(it.quantity)}
                          </td>
                        </tr>
                      ))}

                      {r.document.line_items.length === 0 && (
                        <tr>
                          <td
                            colSpan={6}
                            className="py-3 text-slate-500"
                          >
                            No line items extracted.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>

                <div className="mt-5 overflow-x-auto">
                  <p
                    style={HEAD}
                    className="mb-2 text-sm font-semibold"
                  >
                    Weight and classification
                  </p>

                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-400 text-slate-500">
                        <th className="py-2 pr-3 font-medium">Item</th>
                        <th className="pr-3 font-medium">HS code</th>
                        <th className="pr-3 font-medium">Weight (kg)</th>
                      </tr>
                    </thead>

                    <tbody>
                      {r.document.line_items.map((it, k) => (
                        <tr
                          key={k}
                          className="border-b border-slate-300/70"
                        >
                          <td className="py-2 pr-3">
                            {it.description}
                          </td>
                          <td className="pr-3">
                            {display(it.hs_code)}
                          </td>
                          <td className="pr-3">
                            {quantity(it.weight_kg)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {(needsHumanReview || noHs) && (
                  <div className="mt-4 flex flex-wrap gap-2">
                    {review.map((f) => (
                      <span
                        key={f}
                        className="rounded-full bg-amber-100 px-2.5 py-1 text-xs text-amber-900"
                      >
                        Check: {f}
                      </span>
                    ))}

                    {needsHumanReview && review.length === 0 && (
                      <span className="rounded-full bg-amber-100 px-2.5 py-1 text-xs text-amber-900">
                        Visual quality requires manual review
                      </span>
                    )}

                    {noHs && (
                      <span className="rounded-full bg-slate-200 px-2.5 py-1 text-xs text-slate-600">
                        No HS codes on this document
                      </span>
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      </main>
    </div>
  );
}







