import type { AuditData, AuditDoc } from "./exportCsv";

type RGB = [number, number, number];

const NAMES: Record<string, string> = {
  BILL_OF_LADING: "Bill of Lading",
  COMMERCIAL_INVOICE: "Commercial invoice",
  CUSTOMS_MANIFEST: "Customs manifest",
  PACKING_LIST: "Packing List",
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


export async function downloadPdf(a: AuditData) {
  const { jsPDF } = await import("jspdf");
  const autoTable = (await import("jspdf-autotable")).default;

  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const W = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();
  const M = 40;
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
    ...a.docs.map((entry) => dash(get(entry))),
  ];

  autoTable(doc, {
    startY: y,
    head: [["Field", ...a.docs.map((_, i) => `Document ${i + 1}`)]],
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
      0: { cellWidth: 105, fontStyle: "bold" },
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

  // AI Review findings (suggestions requiring human confirmation)
  title("AI Review findings");

  if (a.aiFindings.length === 0) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(10);
    doc.setTextColor(110, 110, 120);
    doc.text("No AI review findings recorded.", M, y + 14);
    y += 40;
  } else {
    autoTable(doc, {
      startY: y,
      head: [["#", "Field", "Confidence", "Documents and values", "Explanation"]],
      body: a.aiFindings.map((finding, i) => [
        String(i + 1),
        finding.field,
        finding.confidence,
        (finding.documents ?? [])
          .map((entry) => `${entry.name}: ${entry.value}`)
          .join("\n"),
        finding.note,
      ]),
      theme: "grid",
      styles: {
        ...tableStyles,
        overflow: "linebreak",
        cellWidth: "wrap",
      },
      headStyles,
      columnStyles: {
        0: { cellWidth: 22 },
        1: { cellWidth: 65 },
        2: { cellWidth: 58 },
      },
      margin: { left: M, right: M },
    });

    after();
  }

  // Line items grouped by document
  title("Line items by document");

  a.docs.forEach((entry, index) => {
    title(`Document ${index + 1}: ${entry.fileName}`);

    const body = entry.doc.line_items.length === 0
      ? [["No line items extracted", "-", "-", "-", "-", "-", "-", "-"]]
      : entry.doc.line_items.map((item) => [
          dash(item.description),
          num(item.package_quantity),
          dash(item.package_unit),
          num(item.piece_quantity),
          dash(item.piece_unit),
          num(item.quantity),
          num(item.weight_kg),
          dash(item.hs_code),
        ]);

    autoTable(doc, {
      startY: y,
      head: [[
        "Item",
        "Packages",
        "Package unit",
        "Pieces",
        "Piece unit",
        "Qty",
        "Kg",
        "HS code",
      ]],
      body,
      theme: "grid",
      styles: {
        fontSize: 7.5,
        cellPadding: 3,
        lineColor: [210, 214, 224],
        lineWidth: 0.5,
        overflow: "linebreak",
      },
      headStyles,
      margin: { left: M, right: M },
      columnStyles: {
        0: { cellWidth: 125 },
      },
    });

    after();
  });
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





