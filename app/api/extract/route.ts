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
Rules: copy values exactly as printed. Use null when a field is absent. Never invent HS codes.
Convert weights to kg. List any uncertain fields in low_confidence_fields.

Return ONLY a JSON object with EXACTLY these keys and no others:
{
  "doc_type": "BILL_OF_LADING" or "COMMERCIAL_INVOICE" or "CUSTOMS_MANIFEST",
  "doc_number": string or null,
  "tracking_id": string or null (container, B/L or tracking number),
  "shipper": string or null,
  "consignee": string or null,
  "total_gross_weight_kg": number or null,
  "total_value": number or null,
  "currency": string or null,
  "line_items": [ { "description": string, "quantity": number or null, "hs_code": string or null, "weight_kg": number or null, "unit_price": number or null } ],
  "low_confidence_fields": [ names of fields you are unsure about ]
}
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
        if (msg.includes("503") || msg.includes("UNAVAILABLE") || msg.includes("429")) {
          await new Promise((r) => setTimeout(r, 3000 * attempt));
          continue;
        }
        break;
      }
    }
  }
  throw lastErr;
}

export async function POST(req: Request) {
  if (!checkAuth(req)) return NextResponse.json({ error: "Not authorised" }, { status: 401 });
  try {
    const form = await req.formData();
    const file = form.get("file");
    if (!(file instanceof File)) return NextResponse.json({ error: "No file uploaded" }, { status: 400 });
        if (!["application/pdf", "image/jpeg", "image/png", "image/webp"].includes(file.type)) return NextResponse.json({ error: "Please upload a PDF, JPG, PNG or WebP file" }, { status: 400 });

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
      return NextResponse.json({ error: "Model did not return valid JSON" }, { status: 502 });
    }

    const parsed = DocumentSchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json({ error: "Schema validation failed", raw: response.text }, { status: 422 });
    }

    return NextResponse.json({ document: parsed.data, issues: validateDoc(parsed.data) });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message ?? "Extraction failed" }, { status: 500 });
  }
}