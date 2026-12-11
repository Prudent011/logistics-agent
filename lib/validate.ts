import type { ExtractedDoc } from "./schema";

export type Issue = { severity: "error" | "warn"; message: string; refs?: string[] };
type Line = ExtractedDoc["line_items"][number];

const HS_REGEX = /^\d{4}(\.?\d{2}){0,3}$/;
const WEIGHT_TOLERANCE = 0.01; // 1%

const NAMES: Record<string, string> = {
  BILL_OF_LADING: "Bill of Lading",
  COMMERCIAL_INVOICE: "Invoice",
  CUSTOMS_MANIFEST: "Manifest",
};

export function validateDoc(doc: ExtractedDoc): Issue[] {
  const issues: Issue[] = [];

  doc.line_items.forEach((item, i) => {
    if (item.hs_code && !HS_REGEX.test(item.hs_code.trim())) {
      issues.push({ severity: "error", message: `Line ${i + 1}: invalid HS code "${item.hs_code}"` });
    }
    if (!item.hs_code) {
      issues.push({ severity: "warn", message: `Line ${i + 1}: missing HS code` });
    }
  });

  if (doc.total_value != null) {
    const sum = doc.line_items.reduce((s, it) => s + (it.quantity ?? 0) * (it.unit_price ?? 0), 0);
    if (sum > 0 && Math.abs(sum - doc.total_value) / doc.total_value > 0.005) {
      issues.push({ severity: "error", message: `Line items sum to ${sum.toFixed(2)} but total says ${doc.total_value}` });
    }
  }

  for (const f of doc.low_confidence_fields) {
    issues.push({ severity: "warn", message: `Needs human review: ${f}` });
  }
  return issues;
}

const norm = (s: string | null | undefined) =>
  (s ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, " ")
    .replace(/\b(inc|llc|ltd|co|corp|corporation|company|limited|jsc|bv|gmbh|sa)\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();

const digits = (s: string | null | undefined) => (s ?? "").replace(/\D/g, "");
export const weightDiffers = (a: number, b: number) => Math.abs(a - b) / Math.max(Math.abs(a), Math.abs(b)) > WEIGHT_TOLERANCE;

function partiesDiffer(a: string | null, b: string | null) {
  const x = norm(a);
  const y = norm(b);
  return !!x && !!y && x !== y && !x.includes(y) && !y.includes(x);
}

export function matchLines(a: ExtractedDoc, b: ExtractedDoc) {
  const used = new Set<number>();
  const pairs: [Line, Line | null][] = [];

  for (const la of a.line_items) {
    const key = norm(la.description);
    let j = b.line_items.findIndex((lb, idx) => !used.has(idx) && norm(lb.description) === key);
    if (j === -1 && la.hs_code) {
      j = b.line_items.findIndex((lb, idx) => !used.has(idx) && !!lb.hs_code && digits(lb.hs_code) === digits(la.hs_code));
    }
    if (j === -1 && key.length > 3) {
      j = b.line_items.findIndex((lb, idx) => {
        const k2 = norm(lb.description);
        return !used.has(idx) && k2.length > 3 && (k2.includes(key) || key.includes(k2));
      });
    }
    if (j >= 0) used.add(j);
    pairs.push([la, j >= 0 ? b.line_items[j] : null]);
  }
  const unmatchedB = b.line_items.filter((_, idx) => !used.has(idx));
  return { pairs, unmatchedB };
}

// Compare two documents of the same shipment (e.g. BoL vs invoice)
export function crossCheck(a: ExtractedDoc, b: ExtractedDoc): Issue[] {
  const issues: Issue[] = [];
  let na = NAMES[a.doc_type] ?? "Document 1";
  let nb = NAMES[b.doc_type] ?? "Document 2";
  if (na === nb) { na = "Document 1"; nb = "Document 2"; }
  const label = `${na} vs ${nb}`;

  // ---- Header fields ----
  const ta = (a.tracking_id ?? "").replace(/\s/g, "").toUpperCase();
  const tb = (b.tracking_id ?? "").replace(/\s/g, "").toUpperCase();
  if (ta && tb && ta !== tb) {
    issues.push({ severity: "error", message: `${label}: tracking ID mismatch (${a.tracking_id} vs ${b.tracking_id})` });
  }
  if (partiesDiffer(a.shipper, b.shipper)) {
    issues.push({ severity: "error", message: `${label}: shipper differs (${a.shipper} vs ${b.shipper})` });
  }
  if (partiesDiffer(a.consignee, b.consignee)) {
    issues.push({ severity: "error", message: `${label}: consignee differs (${a.consignee} vs ${b.consignee})` });
  }
  const wa = a.total_gross_weight_kg;
  const wb = b.total_gross_weight_kg;
  if (wa != null && wb != null && weightDiffers(wa, wb)) {
    issues.push({ severity: "error", message: `${label}: weight mismatch (${wa} kg vs ${wb} kg)` });
  }

  // ---- Line items ----
  const { pairs, unmatchedB } = matchLines(a, b);
  for (const [la, lb] of pairs) {
    if (!lb) {
      issues.push({ severity: "error", message: `Line "${la.description}" is on the ${na} but not on the ${nb}`, refs: [la.description] });
      continue;
    }
    const refs = [la.description, lb.description];
    if (la.quantity != null && lb.quantity != null && la.quantity !== lb.quantity) {
      issues.push({ severity: "error", message: `Line "${la.description}": quantity differs (${na} ${la.quantity} vs ${nb} ${lb.quantity})`, refs });
    }
    if (la.weight_kg != null && lb.weight_kg != null && weightDiffers(la.weight_kg, lb.weight_kg)) {
      issues.push({ severity: "error", message: `Line "${la.description}": weight differs (${na} ${la.weight_kg} kg vs ${nb} ${lb.weight_kg} kg)`, refs });
    }
    if (la.hs_code && lb.hs_code) {
      const da = digits(la.hs_code);
      const db = digits(lb.hs_code);
      const n = Math.min(da.length, db.length);
      if (n >= 4 && da.slice(0, n) !== db.slice(0, n)) {
        issues.push({ severity: "error", message: `Line "${la.description}": HS code differs (${la.hs_code} vs ${lb.hs_code})`, refs });
      }
    }
  }
  for (const lb of unmatchedB) {
    issues.push({ severity: "error", message: `Line "${lb.description}" is on the ${nb} but not on the ${na}`, refs: [lb.description] });
  }

  return issues;
}