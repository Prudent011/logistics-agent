import { GoogleGenAI } from "@google/genai";
import { NextResponse } from "next/server";
import { checkAuth } from "@/lib/auth";

export const maxDuration = 300;

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
const MODEL = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
const FALLBACK_MODEL = "gemini-3.8-flash";

const PROMPT = `You are reviewing 2–5 shipping documents belonging to the same shipment. Review every supplied document and compare relevant fields across all documents.

Act as a careful document auditor. Identify genuine inconsistencies that a customs broker should investigate. Do not manufacture discrepancies.

GENERAL RULES:
- Quote values exactly as printed.
- Never invent missing values.
- If a field is missing from either document, do not report it as a mismatch.
- Use "Not available" when a value is absent.
- Distinguish between a genuine conflict and a difference that needs human review.
- Do not compare fields that normally belong to only one document type.

QUANTITY RULES:
- Distinguish package quantities from individual piece quantities.
- Cartons must only be compared with cartons or equivalent package units.
- Pieces must only be compared with pieces or equivalent individual units.
- Never compare 400 cartons directly with 4,000 pieces.
- A confirmed mismatch in either comparable package quantities OR comparable piece quantities is sufficient to report a quantity discrepancy.
- Do not require both package and piece quantities to be available or different.
- If package quantities differ, report the package quantity discrepancy even when piece quantities are unavailable.
- If piece quantities differ, report the piece quantity discrepancy even when package quantities are unavailable.
- If a quantity dimension is missing from either document, treat that dimension as unavailable, not as a mismatch.
- If the units are unclear or incompatible, do not report a definite mismatch for that dimension.
- Do not assume that a generic quantity represents cartons or pieces.

TO ORDER BILL OF LADING:
- If the Bill of Lading consignee says "To Order" or "To the Order", do not compare that wording directly with the invoice buyer.
- Compare the invoice Buyer or Consignee with the Bill of Lading Notify Party instead.
- If the Notify Party is unavailable, do not report a consignee mismatch.

HEADER CHECKS:
Compare these fields when both documents contain them:
- Port of Loading against Port of Loading.
- Port of Discharge against Port of Discharge.
- Container Number against Container Number.
- Seal Number against Seal Number.
- Tracking or shipment identifiers when they represent the same identifier.

EXPORT REFERENCES:
- Compare Bill of Lading Export References with the Commercial Invoice Number.
- If the invoice number is clearly included among multiple export references, treat it as a match.
- Do not report a mismatch if either value is unavailable.

INCOTERMS AND FREIGHT:
- Compare the stated Incoterms with the Bill of Lading freight payment terms.
- CIF and CFR generally require the seller to arrange and pay for the main carriage.
- CIF or CFR paired with "Freight Collect" may be a conflict worth flagging.
- Do not automatically treat every Incoterm and freight-term combination as contradictory.
- If the relationship is uncertain, mark it "possible" and explain why.

WEIGHTS:
- Distinguish gross weight from net weight.
- Do not call a gross-versus-net difference a definite mismatch.
- Compare values only when they refer to the same weight basis and unit.
- If the weight basis is unclear, mark it "possible" or omit it.

OTHER CHECKS:
- Compare shipper, buyer, consignee, Notify Party, goods descriptions, currency, totals and HS codes where both documents provide comparable information.
- Do not treat a field that normally appears on only one document type as missing information or a discrepancy.
- Do not claim that a difference is an error merely because formatting, punctuation or abbreviations differ.

HUMAN REVIEW:
- Respect needs_human_review and low_confidence_fields supplied with the extracted documents.
- If a field is flagged for human review because of stamps, creases, glare, blur, cropping or other visual obstruction, do not treat its uncertain reading as a confirmed discrepancy.
- Identify the affected field in the review note when relevant.
- Do not silently resolve uncertain digits or override a human-review warning with an assumed value.

CONFIDENCE:
- "likely": a clear discrepancy supported by both documents and not dependent on an uncertain reading.
- "possible": a difference that may need human verification or could have a legitimate explanation.

Return ONLY valid JSON in this exact shape:
{
  "findings": [
    {
      "field": "field name",
      "documents": [
        {
          "name": "exact uploaded filename",
          "value": "value from that document or Not available"
        }
      ],
      "confidence": "likely",
      "note": "short explanation"
    }
  ]
}

If no genuine findings exist, return:
{"findings":[]}

Return no markdown and no text outside the JSON.`;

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
    const files = form.getAll("files");

    if (
      files.length < 2 ||
      files.length > 5 ||
      !files.every((file) => file instanceof File)
    ) {
      return NextResponse.json(
        { error: "Between 2 and 5 documents are required" },
        { status: 400 },
      );
    }

    const validTypes = [
      "application/pdf",
      "image/jpeg",
      "image/png",
      "image/webp",
    ];

    if (!files.every((file) => validTypes.includes((file as File).type))) {
      return NextResponse.json(
        { error: "Only PDF, JPEG, PNG and WEBP documents are supported" },
        { status: 400 },
      );
    }

    const b64 = async (file: File) =>
      Buffer.from(await file.arrayBuffer()).toString("base64");

    const encodedFiles = await Promise.all(
      (files as File[]).map(async (file) => ({
        file,
        data: await b64(file),
      })),
    );

    const response = await generateWithRetry({
      contents: [
        {
          role: "user",
          parts: [
            ...encodedFiles.flatMap(({ file, data }, index) => [
              { text: `Document ${index + 1} - filename: ${file.name}` },
              {
                inlineData: {
                  mimeType: file.type,
                  data,
                },
              },
            ]),
            { text: PROMPT },
          ],
        },
      ],
      config: {
        responseMimeType: "application/json",
      },
    });

    let json: any;

    try {
      json = JSON.parse(response.text ?? "");
    } catch {
      return NextResponse.json(
        { error: "The review did not return valid data. Try again." },
        { status: 502 },
      );
    }

    const findings = Array.isArray(json?.findings)
      ? json.findings.slice(0, 15)
      : [];

    return NextResponse.json({ findings });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message ?? "Review failed" },
      { status: 500 },
    );
  }
}

