import type { ExtractedDoc } from "./schema";
import { matchLines, weightDiffers, compareQuantities } from "./validate";

type Line = ExtractedDoc["line_items"][number];

export type AuditDoc = { fileName: string; doc: ExtractedDoc };
export type AuditIssue = { severity: string; message: string };
export type AuditData = {
  generatedAt: Date;
  trackingId: string;
  status: "Flagged" | "Matched";
  docs: AuditDoc[];
  discrepancies: AuditIssue[];
};

const NAMES: Record<string, string> = {
  BILL_OF_LADING: "Bill of Lading",
  COMMERCIAL_INVOICE: "Commercial invoice",
  CUSTOMS_MANIFEST: "Customs manifest",
};

export function makeAudit(docs: AuditDoc[], discrepancies: AuditIssue[]): AuditData {
  const trackingId = docs.map((d) => d.doc.tracking_id).find(Boolean) ?? "UNKNOWN";
  const status = discrepancies.some((d) => d.severity === "error") ? "Flagged" : "Matched";
  return { generatedAt: new Date(), trackingId, status, docs, discrepancies };
}

const esc = (v: unknown) => {
  if (v === null || v === undefined) return "";
  let s = String(v);
  if (typeof v === "string" && /^([=+@\t\r]|-(?!\d))/.test(s)) s = "'" + s;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

const id = (v: unknown) => {
  if (v === null || v === undefined || v === "") return "";
  return `"=""${String(v).replace(/"/g, '""""')}"""`;
};

const line = (cells: string[]) => cells.join(",");
const digits = (s: string | null | undefined) => (s ?? "").replace(/\D/g, "");

const same = (a: number | null | undefined, b: number | null | undefined, weight = false) =>
  a == null || b == null
    ? "n/a"
    : (weight ? !weightDiffers(a, b) : a === b)
      ? "Match"
      : "DIFFERENT";

const hsSame = (a: string | null | undefined, b: string | null | undefined) => {
  const x = digits(a);
  const y = digits(b);
  if (!x || !y) return "n/a";
  const n = Math.min(x.length, y.length);
  return x.slice(0, n) === y.slice(0, n) ? "Match" : "DIFFERENT";
};

export function buildAuditCsv(a: AuditData): string {
  const rows: string[] = [];
  const d1 = a.docs[0]?.doc;
  const d2 = a.docs[1]?.doc;

  rows.push(line([esc("LOGISTICS AGENT AUDIT REPORT")]));
  rows.push(line([esc("Built by Prudential Studio")]));
  rows.push(line([esc("Generated"), esc(a.generatedAt.toLocaleString("en-GB"))]));
  rows.push(line([esc("Tracking ID"), id(a.trackingId)]));
  rows.push(line([esc("Status"), esc(a.status)]));
  rows.push(line([esc("Discrepancies found"), esc(a.discrepancies.length)]));
  rows.push("");

  rows.push(line([esc("DOCUMENTS")]));
  rows.push(line([esc("Field"), esc("Document 1"), esc("Document 2")]));

  const field = (label: string, get: (d: AuditDoc) => unknown, asId = false) =>
    rows.push(
      line([
        esc(label),
        ...[0, 1].map((i) =>
          a.docs[i]
            ? asId
              ? id(get(a.docs[i]))
              : esc(get(a.docs[i]))
            : ""
        ),
      ])
    );

  field("Document type", (d) => NAMES[d.doc.doc_type] ?? d.doc.doc_type);
  field("File", (d) => d.fileName);
  field("Document no.", (d) => d.doc.doc_number, true);
  field("Tracking ID", (d) => d.doc.tracking_id, true);
  field("Shipper", (d) => d.doc.shipper);
  field("Consignee", (d) => d.doc.consignee);
  field("Buyer", (d) => d.doc.buyer);
  field("Notify Party", (d) => d.doc.notify_party);
  field("Port of Loading", (d) => d.doc.port_of_loading);
  field("Port of Discharge", (d) => d.doc.port_of_discharge);
  field("Container Number", (d) => d.doc.container_number, true);
  field("Seal Number", (d) => d.doc.seal_number, true);
  field("Export References", (d) => d.doc.export_references, true);
  field("Incoterms", (d) => d.doc.incoterms);
  field("Freight Terms", (d) => d.doc.freight_terms);
  field("Gross weight (kg)", (d) => d.doc.total_gross_weight_kg);
  field("Total value", (d) => d.doc.total_value);
  field("Currency", (d) => d.doc.currency);
  field("Needs human review", (d) => d.doc.low_confidence_fields.join("; "));
  rows.push("");

  rows.push(line([esc("DISCREPANCIES")]));

  if (a.discrepancies.length === 0) {
    rows.push(line([esc("None found")]));
  } else {
    rows.push(line([esc("#"), esc("Type"), esc("Message")]));
    a.discrepancies.forEach((x, i) =>
      rows.push(
        line([
          esc(i + 1),
          esc(x.severity === "error" ? "Discrepancy" : "Note"),
          esc(x.message),
        ])
      )
    );
  }

  if (d1 && d2) {
    rows.push("");
    rows.push(line([esc("LINE ITEM COMPARISON")]));

    rows.push(
      line(
        [
          "Item",
          "Doc 1 packages",
          "Doc 1 package unit",
          "Doc 2 packages",
          "Doc 2 package unit",
          "Package comparison",
          "Doc 1 pieces",
          "Doc 1 piece unit",
          "Doc 2 pieces",
          "Doc 2 piece unit",
          "Piece comparison",
          "Quantity audit result",
          "Doc 1 legacy qty",
          "Doc 2 legacy qty",
          "Doc 1 kg",
          "Doc 2 kg",
          "Weight",
          "Doc 1 HS code",
          "Doc 2 HS code",
          "HS code",
          "Result",
        ].map(esc)
      )
    );

    const { pairs, unmatchedB } = matchLines(d1, d2);

    const all: [Line | null, Line | null][] = [
      ...pairs,
      ...unmatchedB.map((lb) => [null, lb] as [null, Line]),
    ];

    for (const [la, lb] of all) {
      const quantity = la && lb ? compareQuantities(la, lb) : null;

      const packageStatus = !la || !lb
        ? "n/a"
        : la.package_quantity == null || lb.package_quantity == null
          ? "n/a"
          : quantity?.packageComparable
            ? quantity.packageMismatch ? "DIFFERENT" : "Match"
            : "Unit unavailable/incompatible";

      const pieceStatus = !la || !lb
        ? "n/a"
        : la.piece_quantity == null || lb.piece_quantity == null
          ? "n/a"
          : quantity?.pieceComparable
            ? quantity.pieceMismatch ? "DIFFERENT" : "Match"
            : "Unit unavailable/incompatible";

      const quantityResult = !la || !lb
        ? "n/a"
        : quantity?.shouldFlag
          ? "DIFFERENT - package and/or piece quantity"
          : "No quantity discrepancy flagged";

      const w = same(la?.weight_kg, lb?.weight_kg, true);
      const h = hsSame(la?.hs_code, lb?.hs_code);
      const missing = !la
        ? "Only on Document 2"
        : !lb
          ? "Only on Document 1"
          : "";

      const result = missing ||
        ([
          packageStatus,
          pieceStatus,
          w,
          h,
        ].includes("DIFFERENT") && quantity?.shouldFlag)
          ? "DIFFERENT"
          : (w === "DIFFERENT" || h === "DIFFERENT")
            ? "DIFFERENT"
            : "OK";

      rows.push(
        line([
          esc(la?.description ?? lb?.description),
          esc(la?.package_quantity),
          esc(la?.package_unit),
          esc(lb?.package_quantity),
          esc(lb?.package_unit),
          esc(packageStatus),
          esc(la?.piece_quantity),
          esc(la?.piece_unit),
          esc(lb?.piece_quantity),
          esc(lb?.piece_unit),
          esc(pieceStatus),
          esc(quantityResult),
          esc(la?.quantity),
          esc(lb?.quantity),
          esc(la?.weight_kg),
          esc(lb?.weight_kg),
          esc(w),
          id(la?.hs_code),
          id(lb?.hs_code),
          esc(h),
          esc(result),
        ])
      );
    }
  }

  return rows.join("\r\n");
}

export function downloadCsv(a: AuditData) {
  const csv = "\uFEFF" + buildAuditCsv(a);
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const el = document.createElement("a");
  const day = a.generatedAt.toISOString().slice(0, 10);

  el.href = url;
  el.download = `audit-${a.trackingId.replace(/[^A-Za-z0-9_-]/g, "")}-${day}.csv`;

  document.body.appendChild(el);
  el.click();
  el.remove();
  URL.revokeObjectURL(url);
}
