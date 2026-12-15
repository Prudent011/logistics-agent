
import { NextResponse, connection } from "next/server";
import { sql } from "@/lib/db";
import { checkAuth } from "@/lib/auth";

const denied = () => NextResponse.json({ error: "Not authorised" }, { status: 401 });

export async function POST(req: Request) {
  if (!checkAuth(req)) return denied();

  try {
    const { documents, discrepancies, aiFindings = [] } = await req.json();

    if (!Array.isArray(documents) || documents.length === 0) {
      return NextResponse.json({ error: "No documents" }, { status: 400 });
    }

    if (!Array.isArray(aiFindings)) {
      return NextResponse.json({ error: "Invalid AI findings" }, { status: 400 });
    }

    const trackingId: string =
      documents.map((d: any) => d.document?.tracking_id).find(Boolean) ??
      `UNKNOWN-${Date.now()}`;

    const status = (discrepancies ?? []).some(
      (d: any) => d.severity === "error"
    )
      ? "flagged"
      : "ok";

    const rows = await sql`
      INSERT INTO shipments (tracking_id, status, ai_findings)
      VALUES (
        ${trackingId},
        ${status},
        ${JSON.stringify(aiFindings)}::jsonb
      )
      ON CONFLICT (tracking_id) DO UPDATE SET
        status = EXCLUDED.status,
        ai_findings = EXCLUDED.ai_findings
      RETURNING id
    `;

    const shipmentId = rows[0].id;

    await sql`DELETE FROM documents WHERE shipment_id = ${shipmentId}`;
    await sql`DELETE FROM discrepancies WHERE shipment_id = ${shipmentId}`;

    for (const d of documents) {
      await sql`
        INSERT INTO documents (shipment_id, file_name, doc_type, data)
        VALUES (
          ${shipmentId},
          ${d.name},
          ${d.document.doc_type},
          ${JSON.stringify(d.document)}::jsonb
        )
      `;
    }

    for (const x of discrepancies ?? []) {
      await sql`
        INSERT INTO discrepancies (shipment_id, severity, message)
        VALUES (${shipmentId}, ${x.severity}, ${x.message})
      `;
    }

    return NextResponse.json({ ok: true, shipmentId, trackingId, status });
  } catch (e: any) {
    return NextResponse.json(
      { error: e?.message ?? "Save failed" },
      { status: 500 }
    );
  }
}

export async function GET(req: Request) {
  await connection();

  if (!checkAuth(req)) return denied();

  try {
    const shipments = await sql`
      SELECT
        s.id,
        s.tracking_id,
        s.status,
        s.created_at,
        s.ai_findings,
        (
          SELECT json_agg(
            json_build_object(
              'file_name', d.file_name,
              'doc_type', d.doc_type,
              'data', d.data
            ) ORDER BY d.id
          )
          FROM documents d
          WHERE d.shipment_id = s.id
        ) AS documents,
        (
          SELECT json_agg(
            json_build_object(
              'severity', x.severity,
              'message', x.message,
              'status', x.status
            )
          )
          FROM discrepancies x
          WHERE x.shipment_id = s.id
        ) AS discrepancies
      FROM shipments s
      ORDER BY s.created_at DESC
      LIMIT 50
    `;

    return NextResponse.json({ shipments });
  } catch (e: any) {
    return NextResponse.json(
      { error: e?.message ?? "Load failed" },
      { status: 500 }
    );
  }
}
