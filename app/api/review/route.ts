import { GoogleGenAI } from "@google/genai";
import { NextResponse } from "next/server";
import { checkAuth } from "@/lib/auth";
export const maxDuration = 300;

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
const MODEL = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
const FALLBACK_MODEL = "gemini-3.8-flash";

const PROMPT = `You are reviewing two shipping documents that should belong to the same shipment (Document 1 and Document 2).
Compare them carefully, field by field: document numbers, dates, parties and addresses, ports, vessel and voyage, container and tracking numbers, currency, incoterms and payment terms, goods descriptions, quantities and units, weights (gross vs net), HS codes, totals, and anything else you notice.
List ONLY real inconsistencies or things a customs broker should double-check.
Do not list items that normally appear on only one kind of document (for example prices and HS codes are usually on invoices, not on bills of lading).
If a difference could be explained by different units (cartons vs pieces) or gross vs net weight, say so in the note and mark it "possible".
Never invent values. Quote values exactly as printed.
Return ONLY JSON in this shape:
{"findings":[{"field": string, "document_1": string, "document_2": string, "confidence": "likely" or "possible", "note": string}]}
If you find nothing, return {"findings":[]}.`;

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
    const f1 = form.get("file1");
    const f2 = form.get("file2");
    if (!(f1 instanceof File) || !(f2 instanceof File)) {
      return NextResponse.json({ error: "Two PDF files are required" }, { status: 400 });
    }
    const b64 = async (f: File) => Buffer.from(await f.arrayBuffer()).toString("base64");

    const response = await generateWithRetry({
      contents: [
        {
          role: "user",
          parts: [
            { text: "Document 1:" },
                        { inlineData: { mimeType: f1.type, data: await b64(f1) } },
            { text: "Document 2:" },
                        { inlineData: { mimeType: f2.type, data: await b64(f2) } },
            { text: PROMPT },
          ],
        },
      ],
      config: { responseMimeType: "application/json" },
    });

    let json: any;
    try {
      json = JSON.parse(response.text ?? "");
    } catch {
      return NextResponse.json({ error: "The review did not return valid data. Try again." }, { status: 502 });
    }
    const findings = Array.isArray(json?.findings) ? json.findings.slice(0, 15) : [];
    return NextResponse.json({ findings });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message ?? "Review failed" }, { status: 500 });
  }
}