import type { ExtractedDoc } from "./schema";
import type { AuditData, AuditDoc } from "./exportCsv";
import { matchLines, weightDiffers, compareQuantities } from "./validate";

type Line = ExtractedDoc["line_items"][number];
type RGB = [number, number, number];

const NAMES: Record<string, string> = {
  BILL_OF_LADING: "Bill of Lading",
  COMMERCIAL_INVOICE: "Commercial invoice",
  CUSTOMS_MANIFEST: "Customs manifest",
};

const FLAGS: Record<string, string[]> = {
  "Tracking ID": ["tracking ID mismatch"],
  Shipper: ["shipper differs"],
  Consignee: ["consignee differs"],
  "Port of Loading": ["Port of Loading"],
  "Port of Discharge": ["Port of Discharge"],
  "Container Number": ["container number differs"],
  "Seal Number": ["seal number differs"],
  "Export References": ["export references"],
  Incoterms: ["freight terms conflict"],
  "Freight Terms": ["freight terms conflict"],
  "Gross weight (kg)": ["weight mismatch"],
};

const INK: RGB = [20, 18, 43];
const ORANGE_BG: RGB = [253, 228, 205];

const dash = (v: unknown) =>
  v === null || v === undefined || v === "" ? "-" : String(v);

const num = (v: number | null | undefined) =>
  v === null || v === undefined ? "-" : v.toLocaleString("en-US");

const digits = (s: string | null | undefined) =>
  (s ?? "").replace(/\D/g, "");

const cmp = (
  x: number | null | undefined,
  y: number | null | undefined,
  weight = false,
) =>
  x == null || y == null
    ? "n/a"
    : (weight ? !weightDiffers(x, y) : x === y)
      ? "OK"
      : "DIFFERENT";

const hsCmp = (
  x: string | null | undefined,
  y: string | null | undefined,
) => {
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
  doc.text(a.generatedAt.toLocaleString("en-GB"), W - M, 34, {
    align: "right",
  });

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

  const tableStyles = {
    fontSize: 8.5,
    cellPadding: 4,
    lineColor: [210, 214, 224] as RGB,
    lineWidth: 0.5,
  };

  const headStyles = {
    fillColor: INK,
    textColor: 255,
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
      field("Buyer", (d) => d.doc.buyer),
      field("Notify Party", (d) => d.doc.notify_party),
      field("Port of Loading", (d) => d.doc.port_of_loading),
      field("Port of Discharge", (d) => d.doc.port_of_discharge),
      field("Container Number", (d) => d.doc.container_number),
      field("Seal Number", (d) => d.doc.seal_number),
      field("Export References", (d) => d.doc.export_references),
      field("Incoterms", (d) => d.doc.incoterms),
      field("Freight Terms", (d) => d.doc.freight_terms),
      field("Gross weight (kg)", (d) => num(d.doc.total_gross_weight_kg)),
      field("Total value", (d) =>
        d.doc.total_value == null
          ? "-"
          : `${num(d.doc.total_value)} ${d.doc.currency ?? ""}`),
      field("Needs human review", (d) =>
        d.doc.low_confidence_fields.join("; ")),
    ],
    theme: "grid",
    styles: tableStyles,
    headStyles,
    columnStyles: {
      0: { cellWidth: 110, fontStyle: "bold" },
    },
    margin: { left: M, right: M },
    didParseCell: (h) => {
      if (h.section !== "body") return;

      const key = (h.row.raw as unknown as string[])[0];
      const keywords = FLAGS[key];

      if (
        keywords &&
        a.discrepancies.some((issue) =>
          keywords.some((keyword) => issue.message.includes(keyword))
        )
      ) {
        h.cell.styles.fillColor = ORANGE_BG;
      }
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
      body: a.discrepancies.map((x, i) => [
        String(i + 1),
        x.severity === "error" ? "Discrepancy" : "Note",
        x.message,
      ]),
      theme: "grid",
      styles: tableStyles,
      headStyles,
      columnStyles: {
        0: { cellWidth: 26 },
        1: { cellWidth: 70 },
      },
      margin: { left: M, right: M },
    });

    after();
  }

  // Line item comparisons
  if (d1 && d2) {
    title("Line item comparison");

    const { pairs, unmatchedB } = matchLines(d1, d2);

    const all: [Line | null, Line | null][] = [
      ...pairs,
      ...unmatchedB.map((lb) => [null, lb] as [null, Line]),
    ];

    const quantityData = all.map(([la, lb]) => {
      const quantity =
        la && lb ? compareQuantities(la, lb) : null;

      const packageStatus =
        !la || !lb
          ? "n/a"
          : la.package_quantity == null || lb.package_quantity == null
            ? "n/a"
            : quantity?.packageComparable
              ? quantity.packageMismatch
                ? "DIFFERENT"
                : "OK"
              : "Unit unavailable";

      const pieceStatus =
        !la || !lb
          ? "n/a"
          : la.piece_quantity == null || lb.piece_quantity == null
            ? "n/a"
            : quantity?.pieceComparable
              ? quantity.pieceMismatch
                ? "DIFFERENT"
                : "OK"
              : "Unit unavailable";

      const quantityResult =
        !la || !lb
          ? "n/a"
          : quantity?.shouldFlag
            ? "DIFFERENT - package and/or piece quantity"
            : "No quantity discrepancy flagged";

      return {
        item: dash(la?.description ?? lb?.description),
        package1: dash(la?.package_quantity),
        packageUnit1: dash(la?.package_unit),
        package2: dash(lb?.package_quantity),
        packageUnit2: dash(lb?.package_unit),
        packageStatus,
        piece1: dash(la?.piece_quantity),
        pieceUnit1: dash(la?.piece_unit),
        piece2: dash(lb?.piece_quantity),
        pieceUnit2: dash(lb?.piece_unit),
        pieceStatus,
        quantityResult,
      };
    });

    // Package quantities
    title("Package quantity comparison");

    autoTable(doc, {
      startY: y,
      head: [[
        "Item",
        "Doc 1 packages",
        "Doc 1 unit",
        "Doc 2 packages",
        "Doc 2 unit",
        "Comparison",
      ]],
      body: quantityData.map((r) => [
        r.item,
        r.package1,
        r.packageUnit1,
        r.package2,
        r.packageUnit2,
        r.packageStatus,
      ]),
      theme: "grid",
      styles: tableStyles,
      headStyles,
      margin: { left: M, right: M },
      didParseCell: (h) => {
        if (h.section !== "body") return;
        const value = (h.row.raw as unknown as string[])[5];
        if (value === "DIFFERENT") {
          h.cell.styles.fillColor = ORANGE_BG;
        }
      },
    });

    after();

    // Piece quantities
    title("Piece quantity comparison");

    autoTable(doc, {
      startY: y,
      head: [[
        "Item",
        "Doc 1 pieces",
        "Doc 1 unit",
        "Doc 2 pieces",
        "Doc 2 unit",
        "Comparison",
      ]],
      body: quantityData.map((r) => [
        r.item,
        r.piece1,
        r.pieceUnit1,
        r.piece2,
        r.pieceUnit2,
        r.pieceStatus,
      ]),
      theme: "grid",
      styles: tableStyles,
      headStyles,
      margin: { left: M, right: M },
      didParseCell: (h) => {
        if (h.section !== "body") return;
        const value = (h.row.raw as unknown as string[])[5];
        if (value === "DIFFERENT") {
          h.cell.styles.fillColor = ORANGE_BG;
        }
      },
    });

    after();

    // Overall quantity decision
    title("Quantity audit decision");

    autoTable(doc, {
      startY: y,
      head: [["Item", "Quantity audit result"]],
      body: quantityData.map((r) => [
        r.item,
        r.quantityResult,
      ]),
      theme: "grid",
      styles: tableStyles,
      headStyles,
      margin: { left: M, right: M },
      didParseCell: (h) => {
        if (h.section !== "body") return;
        const value = (h.row.raw as unknown as string[])[1];
        if (value.startsWith("DIFFERENT")) {
          h.cell.styles.fillColor = ORANGE_BG;
          h.cell.styles.fontStyle = "bold";
        }
      },
    });

    after();

    // Weight and HS code comparison
    title("Weight and HS code comparison");

    const detailData = all.map(([la, lb]) => {
      const w = cmp(la?.weight_kg, lb?.weight_kg, true);
      const h = hsCmp(la?.hs_code, lb?.hs_code);

      const result = !la
        ? "Only on Doc 2"
        : !lb
          ? "Only on Doc 1"
          : w === "DIFFERENT" || h === "DIFFERENT"
            ? "DIFFERENT"
            : "OK";

      return [
        dash(la?.description ?? lb?.description),
        dash(la?.weight_kg),
        dash(lb?.weight_kg),
        w,
        dash(la?.hs_code),
        dash(lb?.hs_code),
        h,
        result,
      ];
    });

    autoTable(doc, {
      startY: y,
      head: [[
        "Item",
        "Kg 1",
        "Kg 2",
        "Weight",
        "HS code 1",
        "HS code 2",
        "HS comparison",
        "Result",
      ]],
      body: detailData,
      theme: "grid",
      styles: {
        fontSize: 7.5,
        cellPadding: 3,
        lineColor: [210, 214, 224],
        lineWidth: 0.5,
      },
      headStyles,
      margin: { left: M, right: M },
      didParseCell: (h) => {
        if (h.section !== "body") return;

        const row = h.row.raw as unknown as string[];
        if (row[7] !== "OK") {
          h.cell.styles.fillColor = ORANGE_BG;
          if (h.column.index === 7) {
            h.cell.styles.fontStyle = "bold";
          }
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

    doc.text(
      "Automated check. A person should confirm every flag before action is taken.",
      M,
      H - 28,
    );

    doc.text(`Page ${i} of ${pages}`, W - M, H - 28, {
      align: "right",
    });
  }

  const day = a.generatedAt.toISOString().slice(0, 10);

  doc.save(
    `audit-${a.trackingId.replace(/[^A-Za-z0-9_-]/g, "")}-${day}.pdf`,
  );
}
