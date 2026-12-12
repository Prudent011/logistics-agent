import { GoogleGenAI } from "@google/genai";
import { NextResponse } from "next/server";
import { DocumentSchema } from "@/lib/schema";
import { validateDoc } from "@/lib/validate";
import { checkAuth } from "@/lib/auth";

export const maxDuration = 300;

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
const MODEL = process.env.GEMINI_MODEL || "gemini-3.8-flash";
const FALLBACK_MODEL = "gemini-3.8-flash";

const PROMPT = `Extract the shipping data from this document.

GENERAL RULES:
- Copy values exactly as printed.
- Use null when a field is absent.
- Never invent values or HS codes.
- Convert weights to kg.
- Distinguish between package quantities and individual piece quantities.
- Do not treat cartons, boxes or pallets as individual pieces.
- Do not assume a quantity's unit if the document does not state or clearly establish it.

VISUAL QUALITY AND HUMAN REVIEW:
- Carefully inspect the visual clarity of every field before extracting it, especially handwritten or printed numbers and package counts.
- Watch for text partially covered by ink stamps, seals, signatures, creases, folds, glare, shadows, blur, cropping, low contrast or overlapping marks.
- If any field is partially obscured or its exact value cannot be read confidently, set needs_human_review to true.
- Add the exact affected field name to low_confidence_fields.
- For line items, use indexed names such as "line_items[0].package_quantity", "line_items[1].piece_quantity" or "line_items[0].weight_kg".
- For header fields, use their exact JSON field names, such as "container_number" or "total_gross_weight_kg".
- Never silently guess or turn an uncertain digit into a confident reading.
- If a value is partly readable, preserve it only as a tentative extraction and flag its field for human review. If it cannot be read reliably, use null.
- Set needs_human_review to false only when no extracted field requires visual or ambiguity review.
- Whenever low_confidence_fields contains one or more entries, needs_human_review must be true.

DOCUMENT HEADER FIELDS:
- doc_type: BILL_OF_LADING, COMMERCIAL_INVOICE, CUSTOMS_MANIFEST or PACKING_LIST.
- PACKING_LIST is a distinct document type describing package contents, package counts, item quantities and weights. Do not classify a Packing List as a Customs Manifest.
- doc_number: document number. For a commercial invoice, this is the Invoice Number.
- tracking_id: B/L, container or shipment tracking reference, only when clearly identified.
- shipper: shipper/exporter name.
- consignee: consignee name exactly as printed.
- buyer: buyer or purchaser name, especially on commercial invoices.
- notify_party: Notify Party on a Bill of Lading.
- port_of_loading: Port of Loading.
- port_of_discharge: Port of Discharge.
- container_number: container number, separate from tracking_id.
- seal_number: seal number.
- export_references: export reference numbers printed on the Bill of Lading. Preserve all visible references in one string.
- incoterms: stated Incoterm, including its version or named location if printed.
- freight_terms: freight payment wording, such as Freight Prepaid or Freight Collect.
- total_gross_weight_kg: total gross weight converted to kg.
- total_value: total invoice/document value as a number.
- currency: currency code or name as printed.

LINE ITEM RULES:
For every line item, extract:
- description: goods description.
- quantity: legacy general quantity field. Preserve the printed numeric quantity when identifiable; use null otherwise.
- package_quantity: number of cartons, boxes, pallets, bundles or other packages, only when identifiable.
- package_unit: the corresponding package unit, such as cartons, boxes or pallets.
- piece_quantity: number of individual pieces or units, only when identifiable.
- piece_unit: the corresponding piece unit, such as pcs or units.
- hs_code: HS code exactly as printed, or null.
- weight_kg: line item weight converted to kg, or null.
- unit_price: unit price as a number, or null.

IMPORTANT QUANTITY EXAMPLES:
- "400 cartons containing 10 pieces each" means package_quantity 400, package_unit "cartons", piece_quantity 4000, piece_unit "pieces".
- "4,000 pcs" means piece_quantity 4000 and piece_unit "pcs". Do not assume 4,000 cartons.
- "400 cartons" means package_quantity 400 and package_unit "cartons". Do not invent a piece quantity.
- If the document only gives one quantity dimension, extract only that dimension and leave the other quantity fields null.
- Never copy a package count into piece_quantity or a piece count into package_quantity.

TO ORDER BILL OF LADING:
- If the consignee says "To Order" or "To the Order", preserve that wording in consignee.
- Extract the separately printed Notify Party into notify_party.
- Do not replace the named consignee with the Notify Party.

Return ONLY a valid JSON object with EXACTLY these keys:
{
  "doc_type": "BILL_OF_LADING",
  "doc_number": null,
  "tracking_id": null,
  "shipper": null,
  "consignee": null,
  "buyer": null,
  "notify_party": null,
  "port_of_loading": null,
  "port_of_discharge": null,
  "container_number": null,
  "seal_number": null,
  "export_references": null,
  "incoterms": null,
  "freight_terms": null,
  "total_gross_weight_kg": null,
  "total_value": null,
  "currency": null,
  "line_items": [
    {
      "description": "",
      "quantity": null,
      "package_quantity": null,
      "package_unit": null,
      "piece_quantity": null,
      "piece_unit": null,
      "hs_code": null,
      "weight_kg": null,
      "unit_price": null
    }
  ],
  "needs_human_review": false,
  "low_confidence_fields": []
}

Use the appropriate doc_type value for the actual document.
Use null for absent values.
line_items must be an array of objects, never strings.`;

async function generateWithRetry(params: any) {
  const models = [MODEL, FALLBACK_MODEL];
  let lastErr: any;

  for (const model of models) {
    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        return await ai.models.generateContent({ ...params, model });
      } catch (err: any) {
        lastErr = err;
        const msg = String(err?.message ?? err);

        if (
          msg.includes("503") ||
          msg.includes("UNAVAILABLE") ||
          msg.includes("429")
        ) {
          await new Promise((resolve) =>
            setTimeout(resolve, 3000 * attempt),
          );
          continue;
        }

        break;
      }
    }
  }

  throw lastErr;
}

export async function POST(req: Request) {
  if (!checkAuth(req)) {
    return NextResponse.json(
      { error: "Not authorised" },
      { status: 401 },
    );
  }

  try {
    const form = await req.formData();
    const file = form.get("file");

    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: "No file uploaded" },
        { status: 400 },
      );
    }

    if (
      ![
        "application/pdf",
        "image/jpeg",
        "image/png",
        "image/webp",
      ].includes(file.type)
    ) {
      return NextResponse.json(
        { error: "Please upload a PDF, JPG, PNG or WebP file" },
        { status: 400 },
      );
    }

    const data = Buffer.from(await file.arrayBuffer()).toString("base64");

    const response = await generateWithRetry({
      contents: [
        {
          role: "user",
          parts: [
            { inlineData: { mimeType: file.type, data } },
            { text: PROMPT },
          ],
        },
      ],
      config: {
        responseMimeType: "application/json",
      },
    });

    let json: unknown;

    try {
      json = JSON.parse(response.text ?? "");
    } catch {
      return NextResponse.json(
        { error: "Model did not return valid JSON" },
        { status: 502 },
      );
    }

    const parsed = DocumentSchema.safeParse(json);

    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "Schema validation failed",
          raw: response.text,
        },
        { status: 422 },
      );
    }

    return NextResponse.json({
      document: parsed.data,
      issues: validateDoc(parsed.data),
    });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message ?? "Extraction failed" },
      { status: 500 },
    );
  }
}


