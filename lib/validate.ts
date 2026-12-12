import type { ExtractedDoc } from "./schema";

export type Issue = {
  severity: "error" | "warn";
  message: string;
  refs?: string[];
};

type Line = ExtractedDoc["line_items"][number];

const HS_REGEX = /^\d{4}(\.?\d{2}){0,3}$/;
const WEIGHT_TOLERANCE = 0.01;

const NAMES: Record<string, string> = {
  BILL_OF_LADING: "Bill of Lading",
  COMMERCIAL_INVOICE: "Invoice",
  CUSTOMS_MANIFEST: "Manifest",
  PACKING_LIST: "Packing List",
};

export function validateDoc(doc: ExtractedDoc): Issue[] {
  const issues: Issue[] = [];

  doc.line_items.forEach((item, i) => {
    if (item.hs_code && !HS_REGEX.test(item.hs_code.trim())) {
      issues.push({
        severity: "error",
        message: `Line ${i + 1}: invalid HS code "${item.hs_code}"`,
      });
    }

    if (!item.hs_code) {
      issues.push({
        severity: "warn",
        message: `Line ${i + 1}: missing HS code`,
      });
    }
  });

  if (doc.total_value != null && doc.total_value > 0) {
    const sum = doc.line_items.reduce((total, item) => {
      const quantity = item.piece_quantity ?? item.quantity ?? 0;
      return total + quantity * (item.unit_price ?? 0);
    }, 0);

    if (sum > 0 && Math.abs(sum - doc.total_value) / doc.total_value > 0.005) {
      issues.push({
        severity: "error",
        message: `Line items sum to ${sum.toFixed(2)} but total says ${doc.total_value}`,
      });
    }
  }

  for (const field of doc.low_confidence_fields) {
    issues.push({
      severity: "warn",
      message: `Needs human review: ${field}`,
    });
  }

  const quantityIssues = issues.filter((issue) =>
    issue.message.startsWith('Line "') &&
    (issue.message.includes("package quantity (") ||
      issue.message.includes("piece quantity ("))
  );

  const otherIssues = issues.filter((issue) => !quantityIssues.includes(issue));

  return [...quantityIssues, ...otherIssues];
}

const norm = (value: string | null | undefined) =>
  (value ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, " ")
    .replace(/\b(inc|llc|ltd|co|corp|corporation|company|limited|jsc|bv|gmbh|sa)\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();

const digits = (value: string | null | undefined) =>
  (value ?? "").replace(/\D/g, "");

const compact = (value: string | null | undefined) =>
  (value ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");

export const weightDiffers = (a: number, b: number) =>
  Math.abs(a - b) / Math.max(Math.abs(a), Math.abs(b), 0.000001) > WEIGHT_TOLERANCE;

function partiesDiffer(
  a: string | null | undefined,
  b: string | null | undefined,
) {
  const x = norm(a);
  const y = norm(b);

  return !!x && !!y && x !== y && !x.includes(y) && !y.includes(x);
}

function valuesDiffer(
  a: string | null | undefined,
  b: string | null | undefined,
) {
  const x = norm(a);
  const y = norm(b);

  return !!x && !!y && x !== y;
}

function sameIdentifier(
  a: string | null | undefined,
  b: string | null | undefined,
) {
  const x = compact(a);
  const y = compact(b);

  return !!x && !!y && x === y;
}

function isToOrder(value: string | null | undefined) {
  return /\bto\s+the\s+order\b|\bto\s+order\b/i.test(value ?? "");
}

function comparableUnit(
  a: string | null | undefined,
  b: string | null | undefined,
) {
  const normalizeUnit = (value: string | null | undefined) => {
    const unit = norm(value).replace(/\s+/g, "");

    const aliases: Record<string, string> = {
      carton: "carton",
      cartons: "carton",
      ctn: "carton",
      ctns: "carton",
      box: "box",
      boxes: "box",
      pallet: "pallet",
      pallets: "pallet",
      piece: "piece",
      pieces: "piece",
      pc: "piece",
      pcs: "piece",
      unit: "unit",
      units: "unit",
      item: "item",
      items: "item",
    };

    return aliases[unit] ?? unit;
  };

  const x = normalizeUnit(a);
  const y = normalizeUnit(b);

  // If both units are absent, the structured quantity fields
  // are treated as the same dimension.
  if (!x && !y) return true;

  return !!x && !!y && x === y;
}

export type QuantityComparison = {
  packageComparable: boolean;
  pieceComparable: boolean;
  packageMismatch: boolean;
  pieceMismatch: boolean;
  shouldFlag: boolean;
};

export function compareQuantities(
  a: Line,
  b: Line,
): QuantityComparison {
  const packageComparable =
    a.package_quantity != null &&
    b.package_quantity != null &&
    comparableUnit(a.package_unit, b.package_unit);

  const pieceComparable =
    a.piece_quantity != null &&
    b.piece_quantity != null &&
    comparableUnit(a.piece_unit, b.piece_unit);

  const packageMismatch =
    packageComparable && a.package_quantity !== b.package_quantity;

  const pieceMismatch =
    pieceComparable && a.piece_quantity !== b.piece_quantity;

  return {
    packageComparable,
    pieceComparable,
    packageMismatch,
    pieceMismatch,
    shouldFlag: packageMismatch || pieceMismatch,
  };
}

export function matchLines(a: ExtractedDoc, b: ExtractedDoc) {
  const used = new Set<number>();
  const pairs: [Line, Line | null][] = [];

  for (const lineA of a.line_items) {
    const key = norm(lineA.description);

    let index = b.line_items.findIndex(
      (lineB, i) => !used.has(i) && norm(lineB.description) === key,
    );

    if (index === -1 && lineA.hs_code) {
      index = b.line_items.findIndex(
        (lineB, i) =>
          !used.has(i) &&
          !!lineB.hs_code &&
          digits(lineB.hs_code) === digits(lineA.hs_code),
      );
    }

    if (index === -1 && key.length > 3) {
      index = b.line_items.findIndex((lineB, i) => {
        const otherKey = norm(lineB.description);

        return (
          !used.has(i) &&
          otherKey.length > 3 &&
          (otherKey.includes(key) || key.includes(otherKey))
        );
      });
    }

    if (index >= 0) used.add(index);

    pairs.push([lineA, index >= 0 ? b.line_items[index] : null]);
  }

  const unmatchedB = b.line_items.filter((_, i) => !used.has(i));

  return { pairs, unmatchedB };
}

function addHeaderMismatch(
  issues: Issue[],
  label: string,
  field: string,
  valueA: string | null | undefined,
  valueB: string | null | undefined,
) {
  if (valuesDiffer(valueA, valueB)) {
    issues.push({
      severity: "error",
      message: `${label}: ${field} differs (${valueA} vs ${valueB})`,
    });
  }
}

function exportReferenceMatches(
  references: string | null | undefined,
  invoiceNumber: string | null | undefined,
) {
  const reference = (references ?? "").toUpperCase();
  const invoice = compact(invoiceNumber);

  if (!reference.trim() || !invoice) return true;

  // Match the complete invoice identifier, allowing separators between characters.
  const pattern = invoice.split("").join("[^A-Z0-9]*");
  return new RegExp(`(^|[^A-Z0-9])${pattern}($|[^A-Z0-9])`).test(reference);
}
function freightConflict(
  incoterms: string | null | undefined,
  freightTerms: string | null | undefined,
) {
  const incoterm = compact(incoterms);
  const freight = norm(freightTerms);

  if (!incoterm || !freight) return false;

  const isCollect = /\bcollect\b/.test(freight);
  const isPrepaid = /\bprepaid\b|\bpre paid\b/.test(freight);

  // CIF and CFR require the seller to arrange and pay for
  // the main carriage. Freight Collect may therefore conflict.
  if ((incoterm === "CIF" || incoterm === "CFR") && isCollect) {
    return true;
  }

  // Do not infer a conflict for other Incoterms without
  // enough information about the agreed freight arrangement.
  void isPrepaid;
  return false;
}

// Compare two documents belonging to the same shipment.
export function crossCheck(
  a: ExtractedDoc,
  b: ExtractedDoc,
): Issue[] {
  const issues: Issue[] = [];

  let nameA = NAMES[a.doc_type] ?? "Document 1";
  let nameB = NAMES[b.doc_type] ?? "Document 2";

  if (nameA === nameB) {
    nameA = "Document 1";
    nameB = "Document 2";
  }

  const label = `${nameA} vs ${nameB}`;

  // ---- Tracking ID ----
  const trackingA = compact(a.tracking_id);
  const trackingB = compact(b.tracking_id);

  if (trackingA && trackingB && trackingA !== trackingB) {
    issues.push({
      severity: "error",
      message: `${label}: tracking ID mismatch (${a.tracking_id} vs ${b.tracking_id})`,
    });
  }

  // ---- Parties ----
  if (partiesDiffer(a.shipper, b.shipper)) {
    issues.push({
      severity: "error",
      message: `${label}: shipper differs (${a.shipper} vs ${b.shipper})`,
    });
  }

  const bol =
    a.doc_type === "BILL_OF_LADING"
      ? a
      : b.doc_type === "BILL_OF_LADING"
        ? b
        : null;

  const other =
    bol === a ? b : bol === b ? a : null;

  if (bol && other && isToOrder(bol.consignee) && other.doc_type === "COMMERCIAL_INVOICE") {
    const invoiceParty =
      other.buyer ?? other.consignee;

    if (partiesDiffer(invoiceParty, bol.notify_party)) {
      issues.push({
        severity: "error",
        message: `To Order shipment: invoice buyer/consignee differs from Bill of Lading Notify Party (${invoiceParty} vs ${bol.notify_party})`,
      });
    }
  } else if (!(bol && other && isToOrder(bol.consignee) && other.doc_type === "COMMERCIAL_INVOICE") && partiesDiffer(a.consignee, b.consignee)) {
    issues.push({
      severity: "error",
      message: `${label}: consignee differs (${a.consignee} vs ${b.consignee})`,
    });
  }

  // ---- Ports ----
  addHeaderMismatch(
    issues,
    label,
    "Port of Loading",
    a.port_of_loading,
    b.port_of_loading,
  );

  addHeaderMismatch(
    issues,
    label,
    "Port of Discharge",
    a.port_of_discharge,
    b.port_of_discharge,
  );

  // ---- Container and seal identifiers ----
  if (
    a.container_number &&
    b.container_number &&
    !sameIdentifier(a.container_number, b.container_number)
  ) {
    issues.push({
      severity: "error",
      message: `${label}: container number differs (${a.container_number} vs ${b.container_number})`,
    });
  }

  if (
    a.seal_number &&
    b.seal_number &&
    !sameIdentifier(a.seal_number, b.seal_number)
  ) {
    issues.push({
      severity: "error",
      message: `${label}: seal number differs (${a.seal_number} vs ${b.seal_number})`,
    });
  }

  // ---- BOL export references vs invoice number ----
  if (bol && other?.doc_type === "COMMERCIAL_INVOICE" && bol.export_references && other.doc_number) {
    if (!exportReferenceMatches(bol.export_references, other.doc_number)) {
      issues.push({
        severity: "error",
        message: `Bill of Lading export references do not contain the Invoice number (${bol.export_references} vs ${other.doc_number})`,
      });
    }
  }

  // ---- Incoterms and freight terms ----
  const incotermDoc =
    a.incoterms ? a : b.incoterms ? b : null;

  const freightDoc =
    a.freight_terms ? a : b.freight_terms ? b : null;

  if (
    incotermDoc &&
    freightDoc &&
    freightConflict(incotermDoc.incoterms, freightDoc.freight_terms)
  ) {
    issues.push({
      severity: "error",
      message: `Possible freight terms conflict: ${incotermDoc.incoterms} Incoterms paired with ${freightDoc.freight_terms}`,
    });
  }

  // ---- Gross weight ----
  const weightA = a.total_gross_weight_kg;
  const weightB = b.total_gross_weight_kg;

  if (
    weightA != null &&
    weightB != null &&
    weightDiffers(weightA, weightB)
  ) {
    issues.push({
      severity: "error",
      message: `${label}: weight mismatch (${weightA} kg vs ${weightB} kg)`,
    });
  }

  // ---- Line items ----
  const { pairs, unmatchedB } = matchLines(a, b);

  for (const [lineA, lineB] of pairs) {
    if (!lineB) {
      issues.push({
        severity: "warn",
        message: `Line "${lineA.description}" is on the ${nameA} but not on the ${nameB}`,
        refs: [lineA.description],
      });
      continue;
    }

    const refs = [lineA.description, lineB.description];

    const quantityResult = compareQuantities(lineA, lineB);

    if (quantityResult.shouldFlag) {
      const quantityDetails: string[] = [];

      if (quantityResult.packageMismatch) {
        quantityDetails.push(
          `package quantity (${nameA}: ${lineA.package_quantity} ${lineA.package_unit ?? "packages"} vs ${nameB}: ${lineB.package_quantity} ${lineB.package_unit ?? "packages"})`,
        );
      }

      if (quantityResult.pieceMismatch) {
        quantityDetails.push(
          `piece quantity (${nameA}: ${lineA.piece_quantity} ${lineA.piece_unit ?? "pieces"} vs ${nameB}: ${lineB.piece_quantity} ${lineB.piece_unit ?? "pieces"})`,
        );
      }

      issues.push({
        severity: "error",
        message: `Line "${lineA.description}": ${quantityDetails.join("; ")}`,
        refs,
      });
    }

    if (
      lineA.weight_kg != null &&
      lineB.weight_kg != null &&
      weightDiffers(lineA.weight_kg, lineB.weight_kg)
    ) {
      issues.push({
        severity: "error",
        message: `Line "${lineA.description}": weight differs (${nameA} ${lineA.weight_kg} kg vs ${nameB} ${lineB.weight_kg} kg)`,
        refs,
      });
    }

    if (lineA.hs_code && lineB.hs_code) {
      const codeA = digits(lineA.hs_code);
      const codeB = digits(lineB.hs_code);
      const length = Math.min(codeA.length, codeB.length);

      if (length >= 4 && codeA.slice(0, length) !== codeB.slice(0, length)) {
        issues.push({
          severity: "error",
          message: `Line "${lineA.description}": HS code differs (${lineA.hs_code} vs ${lineB.hs_code})`,
          refs,
        });
      }
    }
  }

  for (const lineB of unmatchedB) {
    issues.push({
      severity: "warn",
      message: `Line "${lineB.description}" is on the ${nameB} but not on the ${nameA}`,
      refs: [lineB.description],
    });
  }

  const quantityIssues = issues.filter((issue) =>
    issue.message.startsWith('Line "') &&
    (issue.message.includes("package quantity (") ||
      issue.message.includes("piece quantity ("))
  );

  const otherIssues = issues.filter((issue) => !quantityIssues.includes(issue));

  return [...quantityIssues, ...otherIssues];
}



export function reconcileDocuments(documents: ExtractedDoc[]): Issue[] {
  if (documents.length < 2) return [];

  const ordered = [...documents];
  const bolIndex = ordered.findIndex(
    (doc) => doc.doc_type === "BILL_OF_LADING",
  );

  if (bolIndex > 0) {
    const [bol] = ordered.splice(bolIndex, 1);
    ordered.unshift(bol);
  }

  const issues: Issue[] = [];

  for (let i = 0; i < ordered.length; i++) {
    for (let j = i + 1; j < ordered.length; j++) {
      const docA = ordered[i];
      const docB = ordered[j];

      const pairIssues = crossCheck(docA, docB);

      // Tracking references can mean different things across
      // document types, so do not automatically flag them.
      const filtered = pairIssues.filter(
        (issue) => !issue.message.includes(": tracking ID mismatch"),
      );

      // Do not compare line items when either document has
      // no extracted line items.
      const hasBothLineItemLists =
        docA.line_items.length > 0 && docB.line_items.length > 0;

      const safeIssues = hasBothLineItemLists
        ? filtered
        : filtered.filter(
            (issue) =>
              !issue.message.startsWith('Line "') &&
              !issue.message.startsWith("Line "),
          );

      issues.push(...safeIssues);
    }
  }

  const quantityIssues = issues.filter(
    (issue) =>
      issue.message.startsWith('Line "') &&
      (issue.message.includes("package quantity (") ||
        issue.message.includes("piece quantity (")),
  );

  const otherIssues = issues.filter(
    (issue) => !quantityIssues.includes(issue),
  );

  return [...quantityIssues, ...otherIssues];
}

