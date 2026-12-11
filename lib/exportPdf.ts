import type { ExtractedDoc } from "./schema";
import type { AuditData, AuditDoc } from "./exportCsv";
import { matchLines, weightDiffers } from "./validate";

type Line = ExtractedDoc["line_items"][number];
type RGB = [number, number, number];

const NAMES: Record<string, string> = {
  BILL_OF_LADING: "Bill of Lading",
  COMMERCIAL_INVOICE: "Commercial invoice",
  CUSTOMS_MANIFEST: "Customs manifest",
};
const FLAGS: Record<string, string> = {
  "Tracking ID": "tracking ID mismatch",
  Shipper: "shipper differs",
  Consignee: "consignee differs",
  "Gross weight (kg)": "weight mismatch",
};

const INK: RGB = [20, 18, 43];
const ORANGE_BG: RGB = [253, 228, 205];

const dash = (v: unknown) => (v === null || v === undefined || v === "" ? "-" : String(v));
const num = (v: number | null | undefined) => (v === null || v === undefined ? "-" : v.toLocaleString("en-US"));
const digits = (s: string | null) => (s ?? "").replace(/\D/g, "");

const cmp = (x: number | null, y: number | null, weight = false) =>
  x == null || y == null ? "n/a" : (weight ? !weightDiffers(x, y) : x === y) ? "OK" : "DIFFERENT";

const hsCmp = (x: string | null, y: string | null) => {
  const p = digits(x);
  const q = digits(y);
  if (!p || !q) return "n/a";
  const n = Math.min(p.length, q.length);
  return p.slice(0, n) === q.slice(0, n) ? "OK" : "DIFFERENT";
};

export async function downloadPdf(a: AuditData) {
  const { jsPDF } = await import("jspdf");
  const autoTable = (await import("jspdf-autotable")).default;

  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const W = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();
  const M = 40;
  const d1 = a.docs[0]?.doc;
  const d2 = a.docs[1]?.doc;
  const flagged = a.status === "Flagged";

  // Header band
  doc.setFillColor(INK[0], INK[1], INK[2]);
  doc.rect(0, 0, W, 72, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(20);
  doc.text("Audit report", M, 34);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.text("Logistics Agent, built by Prudential Studio", M, 54);
  doc.text(a.generatedAt.toLocaleString("en-GB"), W - M, 34, { align: "right" });

  // Summary
  let y = 104;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(110, 110, 120);
  doc.text("Tracking ID", M, y);
  doc.text("Status", M + 250, y);
  doc.text("Discrepancies", M + 380, y);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(15);
  doc.setTextColor(INK[0], INK[1], INK[2]);
  doc.text(a.trackingId, M, y + 22);
  if (flagged) doc.setTextColor(200, 90, 10);
  else doc.setTextColor(20, 120, 70);
  doc.text(a.status, M + 250, y + 22);
  doc.setTextColor(INK[0], INK[1], INK[2]);
  doc.text(String(a.discrepancies.length), M + 380, y + 22);
  y += 56;

  const ensure = (space: number) => {
    if (y > H - 70 - space) {
      doc.addPage();
      y = 50;
    }
  };
  const title = (t: string) => {
    ensure(60);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(12);
    doc.setTextColor(INK[0], INK[1], INK[2]);
    doc.text(t, M, y);
    y += 10;
  };
  const after = () => {
    y = (doc as any).lastAutoTable.finalY + 26;
  };

  // Documents
  title("Documents");
  const field = (label: string, get: (d: AuditDoc) => unknown) => [
    label,
    a.docs[0] ? dash(get(a.docs[0])) : "-",
    a.docs[1] ? dash(get(a.docs[1])) : "-",
  ];
  autoTable(doc, {
    startY: y,
    head: [["Field", "Document 1", "Document 2"]],
    body: [
      field("Document type", (d) => NAMES[d.doc.doc_type] ?? d.doc.doc_type),
      field("File", (d) => d.fileName),
      field("Document no.", (d) => d.doc.doc_number),
      field("Tracking ID", (d) => d.doc.tracking_id),
      field("Shipper", (d) => d.doc.shipper),
      field("Consignee", (d) => d.doc.consignee),
      field("Gross weight (kg)", (d) => num(d.doc.total_gross_weight_kg)),
      field("Total value", (d) => (d.doc.total_value == null ? "-" : `${num(d.doc.total_value)} ${d.doc.currency ?? ""}`)),
      field("Needs human review", (d) => d.doc.low_confidence_fields.join("; ")),
    ],
    theme: "grid",
    styles: { fontSize: 9, cellPadding: 5, lineColor: [210, 214, 224], lineWidth: 0.5 },
    headStyles: { fillColor: INK, textColor: 255 },
    columnStyles: { 0: { cellWidth: 110, fontStyle: "bold" } },
    margin: { left: M, right: M },
    didParseCell: (h) => {
      if (h.section !== "body") return;
      const key = (h.row.raw as unknown as string[])[0];
      const kw = FLAGS[key];
      if (kw && a.discrepancies.some((x) => x.message.includes(kw))) h.cell.styles.fillColor = ORANGE_BG;
    },
  });
  after();

  // Discrepancies
  title("Discrepancies");
  if (a.discrepancies.length === 0) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(10);
    doc.setTextColor(20, 120, 70);
    doc.text("No discrepancies found.", M, y + 14);
    y += 40;
  } else {
    autoTable(doc, {
      startY: y,
      head: [["#", "Type", "Message"]],
      body: a.discrepancies.map((x, i) => [String(i + 1), x.severity === "error" ? "Discrepancy" : "Note", x.message]),
      theme: "grid",
      styles: { fontSize: 9, cellPadding: 5, lineColor: [210, 214, 224], lineWidth: 0.5 },
      headStyles: { fillColor: INK, textColor: 255 },
      columnStyles: { 0: { cellWidth: 26 }, 1: { cellWidth: 70 } },
      margin: { left: M, right: M },
    });
    after();
  }

  // Line items
  if (d1 && d2) {
    title("Line item comparison");
    const { pairs, unmatchedB } = matchLines(d1, d2);
    const all: [Line | null, Line | null][] = [...pairs, ...unmatchedB.map((lb) => [null, lb] as [null, Line])];
    const body = all.map(([la, lb]) => {
      const q = cmp(la?.quantity ?? null, lb?.quantity ?? null);
      const w = cmp(la?.weight_kg ?? null, lb?.weight_kg ?? null, true);
      const h = hsCmp(la?.hs_code ?? null, lb?.hs_code ?? null);
      const result = !la ? "Only on Doc 2" : !lb ? "Only on Doc 1" : [q, w, h].includes("DIFFERENT") ? "DIFFERENT" : "OK";
      return [
        dash(la?.description ?? lb?.description),
        dash(la?.quantity),
        dash(lb?.quantity),
        dash(la?.weight_kg),
        dash(lb?.weight_kg),
        dash(la?.hs_code),
        dash(lb?.hs_code),
        result,
      ];
    });
    autoTable(doc, {
      startY: y,
      head: [["Item", "Qty 1", "Qty 2", "Kg 1", "Kg 2", "HS 1", "HS 2", "Result"]],
      body,
      theme: "grid",
      styles: { fontSize: 8.5, cellPadding: 4, lineColor: [210, 214, 224], lineWidth: 0.5 },
      headStyles: { fillColor: INK, textColor: 255 },
      margin: { left: M, right: M },
      didParseCell: (h) => {
        if (h.section !== "body") return;
        const res = (h.row.raw as unknown as string[])[7];
        if (res !== "OK") {
          h.cell.styles.fillColor = ORANGE_BG;
          if (h.column.index === 7) h.cell.styles.fontStyle = "bold";
        }
      },
    });
    after();
  }

  // Footer on every page
  const pages = doc.getNumberOfPages();
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(120, 120, 130);
    doc.text("Automated check. A person should confirm every flag before action is taken.", M, H - 28);
    doc.text(`Page ${i} of ${pages}`, W - M, H - 28, { align: "right" });
  }

  const day = a.generatedAt.toISOString().slice(0, 10);
  doc.save(`audit-${a.trackingId.replace(/[^A-Za-z0-9_-]/g, "")}-${day}.pdf`);
}