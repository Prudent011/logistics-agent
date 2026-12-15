import type { ExtractedDoc } from "./schema";
import type { Finding } from "@/components/AiReview";


export type AuditDoc = { fileName: string; doc: ExtractedDoc };
export type AuditIssue = { severity: string; message: string };
export type AuditData = {
  generatedAt: Date;
  trackingId: string;
  status: "Flagged" | "Matched";
  docs: AuditDoc[];
  discrepancies: AuditIssue[];
  aiFindings: Finding[];
};

const NAMES: Record<string, string> = {
  BILL_OF_LADING: "Bill of Lading",
  COMMERCIAL_INVOICE: "Commercial invoice",
  CUSTOMS_MANIFEST: "Customs manifest",
  PACKING_LIST: "Packing List",
};

export function makeAudit(docs: AuditDoc[], discrepancies: AuditIssue[], aiFindings: Finding[] = []): AuditData {
  const trackingId = docs.map((d) => d.doc.tracking_id).find(Boolean) ?? "UNKNOWN";
  const status = discrepancies.some((d) => d.severity === "error") ? "Flagged" : "Matched";
  return { generatedAt: new Date(), trackingId, status, docs, discrepancies, aiFindings };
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

export function buildAuditCsv(a: AuditData): string {
  const rows: string[] = [];

  rows.push(line([esc("LOGISTICS AGENT AUDIT REPORT")]));
  rows.push(line([esc("Built by Prudential Studio")]));
  rows.push(line([esc("Generated"), esc(a.generatedAt.toLocaleString("en-GB"))]));
  rows.push(line([esc("Tracking ID"), id(a.trackingId)]));
  rows.push(line([esc("Status"), esc(a.status)]));
  rows.push(line([esc("Discrepancies found"), esc(a.discrepancies.length)]));
  rows.push("");

  rows.push(line([esc("DOCUMENTS")]));
  rows.push(line([esc("Field"), ...a.docs.map((_, i) => esc(`Document ${i + 1}`))]));

  const field = (label: string, get: (d: AuditDoc) => unknown, asId = false) =>
    rows.push(
      line([
        esc(label),
        ...a.docs.map((doc) =>
          asId
            ? id(get(doc))
            : esc(get(doc))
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

  rows.push("");
  rows.push(line([esc("AI REVIEW FINDINGS")]));

  if (a.aiFindings.length === 0) {
    rows.push(line([esc("No AI review findings recorded")]));
  } else {
    rows.push(line([
      esc("#"),
      esc("Field"),
      esc("Confidence"),
      esc("Documents and values"),
      esc("Explanation"),
    ]));

    a.aiFindings.forEach((finding, i) =>
      rows.push(line([
        esc(i + 1),
        esc(finding.field),
        esc(finding.confidence),
        esc((finding.documents ?? []).map((d) => `${d.name}: ${d.value}`).join(" | ")),
        esc(finding.note),
      ]))
    );
  }

  if (a.docs.length > 0) {
    rows.push("");
    rows.push(line([esc("LINE ITEMS BY DOCUMENT")]));

    rows.push(
      line([
        "Document",
        "Document type",
        "Item description",
        "Package quantity",
        "Package unit",
        "Piece quantity",
        "Piece unit",
        "Legacy quantity",
        "Weight (kg)",
        "HS code",
      ].map(esc))
    );

    a.docs.forEach((entry) => {
      const doc = entry.doc;

      if (doc.line_items.length === 0) {
        rows.push(
          line([
            esc(entry.fileName),
            esc(NAMES[doc.doc_type] ?? doc.doc_type),
            esc("No line items extracted"),
            "", "", "", "", "", "", "",
          ])
        );
        return;
      }

      doc.line_items.forEach((item) => {
        rows.push(
          line([
            esc(entry.fileName),
            esc(NAMES[doc.doc_type] ?? doc.doc_type),
            esc(item.description),
            esc(item.package_quantity),
            esc(item.package_unit),
            esc(item.piece_quantity),
            esc(item.piece_unit),
            esc(item.quantity),
            esc(item.weight_kg),
            id(item.hs_code),
          ])
        );
      });
    });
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





