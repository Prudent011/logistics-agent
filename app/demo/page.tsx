"use client";

import { useState } from "react";

const HEAD = {
  fontFamily: '"Bahnschrift", "Segoe UI", system-ui, sans-serif',
};

const WM =
  'url("data:image/svg+xml;utf8,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="420" height="260"><text x="30" y="150" transform="rotate(-24 210 130)" font-family="Arial" font-size="22" font-weight="700" fill="rgba(150,150,170,0.22)">PRUDENTIAL STUDIOS DEMO</text></svg>'
  ) +
  '")';

const LINKEDIN_URL =
  "https://www.linkedin.com/in/adesola-prudent-043916452";

const EMAIL = "prudent.prudentialstudios@gmail.com";

const EMAIL_URL =
  "mailto:prudent.prudentialstudios@gmail.com?subject=Logistics%20Agent%20pilot";

type Line = {
  item: string;
  qty: number;
  hs: string;
  kg: number;
};

type Doc = {
  type: string;
  file: string;
  number: string;
  tracking: string;
  shipper: string;
  consignee: string;
  weight: number;
  value: string;
  lines: Line[];
};

type Check = {
  label: string;
  result: "ok" | "flag" | "na";
  detail: string;
};

type Shipment = {
  id: string;
  title: string;
  sub: string;
  docs: Doc[];
  issues: string[];
  flagged: string[];
  checks: Check[];
  note: string;
};

const SHIPMENTS: Shipment[] = [
  {
    id: "atlanta",
    title: "Hai Phong to Atlanta",
    sub: "Furniture, via Savannah",
    docs: [
      {
        type: "Bill of Lading",
        file: "BoL_D_Savannah.pdf",
        number: "SAVN-330918",
        tracking: "TCLU8820417",
        shipper: "Hanoi Ridge Furniture JSC",
        consignee: "Peachtree Home Goods LLC",
        weight: 2300,
        value: "-",
        lines: [
          {
            item: "Solid wood dining chairs",
            qty: 200,
            hs: "",
            kg: 1200,
          },
          {
            item: "Solid wood dining tables",
            qty: 60,
            hs: "",
            kg: 1100,
          },
        ],
      },
      {
        type: "Commercial invoice",
        file: "Invoice_D_HanoiRidge.pdf",
        number: "HRF-26-0459",
        tracking: "TCLU8820417",
        shipper: "Hanoi Ridge Furniture JSC",
        consignee: "Peachtree Home Goods LLC",
        weight: 2300,
        value: "USD 16,200.00",
        lines: [
          {
            item: "Solid wood dining chairs",
            qty: 200,
            hs: "9401.61.00",
            kg: 1250,
          },
          {
            item: "Solid wood dining tables",
            qty: 60,
            hs: "9403.60.00",
            kg: 1050,
          },
        ],
      },
    ],
    issues: [
      'Line "Solid wood dining chairs": weight differs (Bill of Lading 1,200 kg vs Invoice 1,250 kg)',
      'Line "Solid wood dining tables": weight differs (Bill of Lading 1,100 kg vs Invoice 1,050 kg)',
    ],
    flagged: [
      "Solid wood dining chairs",
      "Solid wood dining tables",
    ],
    checks: [
      {
        label: "Tracking ID",
        result: "ok",
        detail: "TCLU8820417 on both",
      },
      {
        label: "Shipper",
        result: "ok",
        detail: "Matches",
      },
      {
        label: "Consignee",
        result: "ok",
        detail: "Matches",
      },
      {
        label: "Total gross weight",
        result: "ok",
        detail: "2,300 kg on both",
      },
      {
        label: "Chairs: quantity",
        result: "ok",
        detail: "200 on both",
      },
      {
        label: "Chairs: weight",
        result: "flag",
        detail: "1,200 kg vs 1,250 kg",
      },
      {
        label: "Tables: quantity",
        result: "ok",
        detail: "60 on both",
      },
      {
        label: "Tables: weight",
        result: "flag",
        detail: "1,100 kg vs 1,050 kg",
      },
      {
        label: "HS codes",
        result: "na",
        detail: "Not listed on the Bill of Lading",
      },
    ],
    note:
      "Both documents show 2,300 kg in total, so a check on totals alone would pass this shipment. The problems are in the individual lines.",
  },
  {
    id: "houston",
    title: "Guangzhou to Dallas",
    sub: "Hand tools, via Houston",
    docs: [
      {
        type: "Bill of Lading",
        file: "BoL_C_Houston.pdf",
        number: "GZHU-7710245",
        tracking: "CMAU5538201",
        shipper: "Guangzhou Pearl Tools Co., Ltd.",
        consignee: "Lone Star Hardware Supply Inc.",
        weight: 2340,
        value: "-",
        lines: [
          {
            item: "Cordless drills, 18V",
            qty: 150,
            hs: "",
            kg: 1500,
          },
          {
            item: "Drill bit sets, 50 pc",
            qty: 500,
            hs: "",
            kg: 840,
          },
        ],
      },
      {
        type: "Commercial invoice",
        file: "Invoice_C_GuangzhouPearl.pdf",
        number: "GPT-26-1183",
        tracking: "CMAU5538201",
        shipper: "Guangzhou Pearl Tools Co., Ltd.",
        consignee: "Lone Star Hardware Supply Inc.",
        weight: 2340,
        value: "USD 7,800.00",
        lines: [
          {
            item: "Cordless drills, 18V",
            qty: 150,
            hs: "8467.21.00",
            kg: 1500,
          },
          {
            item: "Drill bit sets, 50 pc",
            qty: 500,
            hs: "8207.50.00",
            kg: 840,
          },
        ],
      },
    ],
    issues: [],
    flagged: [],
    checks: [
      {
        label: "Tracking ID",
        result: "ok",
        detail: "CMAU5538201 on both",
      },
      {
        label: "Shipper",
        result: "ok",
        detail: "Matches",
      },
      {
        label: "Consignee",
        result: "ok",
        detail: "Matches",
      },
      {
        label: "Total gross weight",
        result: "ok",
        detail: "2,340 kg on both",
      },
      {
        label: "Drills: quantity and weight",
        result: "ok",
        detail: "150 units, 1,500 kg on both",
      },
      {
        label: "Bit sets: quantity and weight",
        result: "ok",
        detail: "500 units, 840 kg on both",
      },
      {
        label: "HS codes",
        result: "na",
        detail: "Not listed on the Bill of Lading",
      },
    ],
    note:
      "A clean shipment, so the tool doesn't flag everything it sees.",
  },
];

const dash = (v: string) => (v ? v : "-");

function ContactLinks() {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <a
        href={LINKEDIN_URL}
        target="_blank"
        rel="noopener noreferrer"
        className="rounded-lg border border-white/25 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-white/10"
      >
        Connect on LinkedIn
      </a>

      <a
        href={EMAIL_URL}
        className="rounded-lg bg-white px-5 py-2.5 text-sm font-semibold text-[#14122b] transition hover:bg-slate-200"
      >
        Request a pilot
      </a>
    </div>
  );
}

function Sheet({
  d,
  flagged,
}: {
  d: Doc;
  flagged: string[];
}) {
  return (
    <article className="rounded-sm bg-[#f4f6fa] p-5 text-slate-900 shadow-2xl shadow-black/40">
      <h3 style={HEAD} className="text-lg font-semibold">
        {d.type}
      </h3>

      <p className="text-xs text-slate-500">{d.file}</p>

      <dl className="mt-3 text-sm">
        {[
          ["Document no.", d.number],
          ["Tracking ID", d.tracking],
          ["Shipper", d.shipper],
          ["Consignee", d.consignee],
          [
            "Gross weight",
            d.weight.toLocaleString("en-US") + " kg",
          ],
          ["Total value", d.value],
        ].map(([k, v]) => (
          <div
            key={k}
            className="flex justify-between gap-4 border-b border-slate-300/70 py-1.5"
          >
            <dt className="text-slate-500">{k}</dt>
            <dd className="text-right font-medium">{v}</dd>
          </div>
        ))}
      </dl>

      <table className="mt-4 w-full text-left text-xs">
        <thead>
          <tr className="border-b border-slate-400 text-slate-500">
            <th className="py-1 font-medium">Item</th>
            <th className="font-medium">Qty</th>
            <th className="font-medium">HS code</th>
            <th className="font-medium">Kg</th>
          </tr>
        </thead>

        <tbody>
          {d.lines.map((l) => (
            <tr
              key={l.item}
              className={
                "border-b border-slate-300/70 " +
                (flagged.includes(l.item)
                  ? "bg-orange-100/80 font-medium"
                  : "")
              }
            >
              <td className="py-2 pr-2">{l.item}</td>
              <td>{l.qty}</td>
              <td>{dash(l.hs)}</td>
              <td>{l.kg.toLocaleString("en-US")}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </article>
  );
}

export default function Demo() {
  const [active, setActive] = useState("atlanta");

  const s = SHIPMENTS.find((x) => x.id === active) as Shipment;
  const flagged = s.issues.length > 0;

  return (
    <div
      className="min-h-screen select-none text-slate-100"
      style={{
        background: "#14122b",
        fontFamily: '"Segoe UI", system-ui, sans-serif',
      }}
      onContextMenu={(e) => e.preventDefault()}
    >
      <style>
        {`
          @media print {
            body {
              display: none !important;
            }
          }
        `}
      </style>

      <div
        className="pointer-events-none fixed inset-0 z-50"
        style={{ backgroundImage: WM }}
      />

      {/* HEADER */}
      <header className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-4 px-6 py-5">
        <div>
          <p
            style={HEAD}
            className="text-lg font-semibold leading-none"
          >
            Logistics Agent demo
          </p>

          <p className="mt-1 text-xs text-slate-400">
            Built by Prudential Studios
          </p>
        </div>

        <ContactLinks />
      </header>

      <main className="mx-auto max-w-5xl px-6 pb-20">
        {/* INTRO */}
        <section className="pt-8">
          <p className="text-xs font-semibold uppercase tracking-[0.25em] text-indigo-300">
            Document intelligence
          </p>

          <h1
            style={HEAD}
            className="mt-4 max-w-3xl text-4xl font-bold leading-tight md:text-5xl"
          >
            Catch shipment discrepancies before they become costly problems.
          </h1>

          <p className="mt-5 max-w-2xl leading-7 text-slate-400">
            Logistics Agent helps freight forwarders and logistics
            teams compare shipping documents, identify inconsistencies,
            and review potential discrepancies in one place.
          </p>

          <div className="mt-6">
            <ContactLinks />
          </div>
        </section>

        {/* HOW IT WORKS */}
        <section className="mt-20">
          <p
            style={HEAD}
            className="text-xs font-semibold uppercase tracking-[0.2em] text-indigo-300"
          >
            The workflow
          </p>

          <h2
            style={HEAD}
            className="mt-3 text-2xl font-semibold"
          >
            How it works
          </h2>

          <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-400">
            The agent turns information across shipping documents
            into a structured comparison for review.
          </p>

          <div className="mt-7 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              {
                number: "01",
                title: "Document extraction",
                description:
                  "Extracts relevant shipment information from Bills of Lading, invoices, and other documents.",
              },
              {
                number: "02",
                title: "Data comparison",
                description:
                  "Compares tracking references, weights, quantities, parties, and other available fields.",
              },
              {
                number: "03",
                title: "Discrepancy detection",
                description:
                  "Highlights differences and inconsistencies that may need further attention.",
              },
              {
                number: "04",
                title: "Human verification",
                description:
                  "Presents findings for a person to review and confirm before any decision is made.",
              },
            ].map((step) => (
              <div
                key={step.number}
                className="rounded-xl border border-white/10 p-5"
                style={{ background: "#1e1b3a" }}
              >
                <p
                  style={HEAD}
                  className="text-sm font-bold text-indigo-300"
                >
                  {step.number}
                </p>

                <h3
                  style={HEAD}
                  className="mt-4 font-semibold"
                >
                  {step.title}
                </h3>

                <p className="mt-2 text-sm leading-6 text-slate-400">
                  {step.description}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* LIVE DEMO */}
        <section className="mt-20">
          <p
            style={HEAD}
            className="text-xs font-semibold uppercase tracking-[0.2em] text-indigo-300"
          >
            Interactive preview
          </p>

          <h2
            style={HEAD}
            className="mt-3 text-2xl font-semibold"
          >
            Explore the demo
          </h2>

          <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-400">
            A read-only demo with two sample shipments. Uploads and
            downloads are switched off. To check your own documents,
            request a pilot.
          </p>

          <div className="mt-6 flex flex-wrap gap-3">
            {SHIPMENTS.map((x) => (
              <button
                key={x.id}
                onClick={() => setActive(x.id)}
                className={
                  "rounded-lg border px-4 py-2 text-left transition " +
                  (active === x.id
                    ? "border-white bg-white/10"
                    : "border-white/20 hover:bg-white/5")
                }
              >
                <span
                  style={HEAD}
                  className="block font-semibold"
                >
                  {x.title}
                </span>

                <span className="text-xs text-slate-400">
                  {x.sub}
                </span>
              </button>
            ))}
          </div>

          {/* RESULTS */}
          {flagged ? (
            <section
              className="mt-8 rounded-2xl border border-orange-400/40 p-6"
              style={{ background: "#1e1b3a" }}
            >
              <p
                style={HEAD}
                className="text-xl font-semibold text-orange-300"
              >
                {`Discrepancies found (${s.issues.length})`}
              </p>

              <ul className="mt-3 space-y-2 text-sm text-slate-300">
                {s.issues.map((i) => (
                  <li key={i}>{i}</li>
                ))}
              </ul>
            </section>
          ) : (
            <section className="mt-8 rounded-2xl border border-emerald-400/40 bg-emerald-500/10 p-6">
              <p
                style={HEAD}
                className="text-xl font-semibold text-emerald-300"
              >
                Documents match
              </p>

              <p className="mt-1 text-sm text-slate-300">
                No discrepancies found between these two documents.
              </p>
            </section>
          )}

          <p className="mt-3 text-sm leading-6 text-slate-400">
            {s.note}
          </p>

          {/* CHECKLIST */}
          <section className="mt-8">
            <p
              style={HEAD}
              className="text-lg font-semibold"
            >
              What the agent checked
            </p>

            <div className="mt-3 divide-y divide-white/10 rounded-xl border border-white/10">
              {s.checks.map((c) => (
                <div
                  key={c.label}
                  className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm"
                >
                  <span>{c.label}</span>

                  <span
                    className={
                      c.result === "flag"
                        ? "font-semibold text-orange-300"
                        : c.result === "ok"
                          ? "text-emerald-300"
                          : "text-slate-400"
                    }
                  >
                    {c.detail}
                  </span>
                </div>
              ))}
            </div>
          </section>

          {/* DOCUMENTS */}
          <div className="mt-8 grid gap-6 md:grid-cols-2">
            {s.docs.map((d) => (
              <Sheet
                key={d.file}
                d={d}
                flagged={s.flagged}
              />
            ))}
          </div>

          <p className="mt-8 text-xs text-slate-500">
            Sample documents only. Every flag is for a person to confirm.
          </p>
        </section>

        {/* PILOT SECTION */}
        <section
          className="mt-20 rounded-2xl border border-indigo-300/20 p-7 md:p-10"
          style={{ background: "#1e1b3a" }}
        >
          <p
            style={HEAD}
            className="text-xs font-semibold uppercase tracking-[0.2em] text-indigo-300"
          >
            Work with us
          </p>

          <h2
            style={HEAD}
            className="mt-3 text-2xl font-semibold md:text-3xl"
          >
            Put Logistics Agent to work on your documents.
          </h2>

          <p className="mt-4 max-w-2xl text-sm leading-7 text-slate-400">
            We are opening the tool to a limited number of logistics
            teams for pilot testing. Bring a small set of shipment
            documents and see how the agent handles your workflow.
          </p>

          <div className="mt-8 grid gap-6 md:grid-cols-3">
            {[
              {
                title: "01. Share documents",
                description:
                  "Provide 3–5 document sets for an initial evaluation.",
              },
              {
                title: "02. Review the results",
                description:
                  "See extracted information, comparisons, and flagged differences.",
              },
              {
                title: "03. Discuss the pilot",
                description:
                  "Review the results, requirements, scope, and pricing.",
              },
            ].map((step) => (
              <div key={step.title}>
                <h3
                  style={HEAD}
                  className="font-semibold"
                >
                  {step.title}
                </h3>

                <p className="mt-2 text-sm leading-6 text-slate-400">
                  {step.description}
                </p>
              </div>
            ))}
          </div>

          <div className="mt-8">
            <ContactLinks />
          </div>
        </section>

        {/* FINAL CTA */}
        <section className="py-20 text-center">
          <h2
            style={HEAD}
            className="text-2xl font-semibold md:text-3xl"
          >
            Let's make document checking less manual.
          </h2>

          <p className="mx-auto mt-3 max-w-xl text-sm leading-6 text-slate-400">
            Interested in testing Logistics Agent with your shipment
            documents? Get in touch to discuss a pilot.
          </p>

          <div className="mt-7 flex justify-center">
            <ContactLinks />
          </div>

          <p className="mt-5 text-xs text-slate-500">
            {EMAIL}
          </p>
        </section>
      </main>

      {/* FOOTER */}
      <footer className="border-t border-white/10 px-6 py-6">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 text-xs text-slate-500">
          <p>
            © 2026 Prudential Studios
          </p>

          <a
            href={LINKEDIN_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="transition hover:text-white"
          >
            LinkedIn
          </a>
        </div>
      </footer>
    </div>
  );
}