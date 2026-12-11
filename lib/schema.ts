import { z } from "zod";

export const LineItemSchema = z.object({
  description: z.string(),
  quantity: z.number().nullable(),
  hs_code: z.string().nullable().describe("Harmonized System code exactly as printed; null if absent. Never guess."),
  weight_kg: z.number().nullable(),
  unit_price: z.number().nullable(),
});

export const DocumentSchema = z.object({
  doc_type: z.enum(["BILL_OF_LADING", "COMMERCIAL_INVOICE", "CUSTOMS_MANIFEST"]),
  doc_number: z.string().nullable(),
  tracking_id: z.string().nullable().describe("Container, B/L, or tracking number"),
  shipper: z.string().nullable(),
  consignee: z.string().nullable(),
  total_gross_weight_kg: z.number().nullable(),
  total_value: z.number().nullable(),
  currency: z.string().nullable(),
  line_items: z.array(LineItemSchema),
  low_confidence_fields: z.array(z.string()).describe("Field names you are unsure about (blurry, ambiguous, inferred)"),
});

export type ExtractedDoc = z.infer<typeof DocumentSchema>;