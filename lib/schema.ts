import { z } from "zod";

export const LineItemSchema = z.object({
  description: z.string(),
  quantity: z.number().nullable(),
  package_quantity: z.number().nullable().optional(),
  package_unit: z.string().nullable().optional(),
  piece_quantity: z.number().nullable().optional(),
  piece_unit: z.string().nullable().optional(),
  hs_code: z.string().nullable().describe("Harmonized System code exactly as printed; null if absent. Never guess."),
  weight_kg: z.number().nullable(),
  unit_price: z.number().nullable(),
});

export const DocumentSchema = z.object({
  doc_type: z.enum(["BILL_OF_LADING", "COMMERCIAL_INVOICE", "CUSTOMS_MANIFEST", "PACKING_LIST"]),
  doc_number: z.string().nullable(),
  tracking_id: z.string().nullable().describe("Container, B/L, or tracking number"),
  shipper: z.string().nullable(),
  consignee: z.string().nullable(),

  buyer: z.string().nullable().optional(),
  notify_party: z.string().nullable().optional(),

  port_of_loading: z.string().nullable().optional(),
  port_of_discharge: z.string().nullable().optional(),
  container_number: z.string().nullable().optional(),
  seal_number: z.string().nullable().optional(),
  export_references: z.string().nullable().optional(),

  incoterms: z.string().nullable().optional(),
  freight_terms: z.string().nullable().optional(),

  total_gross_weight_kg: z.number().nullable(),
  total_value: z.number().nullable(),
  currency: z.string().nullable(),
  line_items: z.array(LineItemSchema),
  needs_human_review: z.boolean().optional().default(false),
  low_confidence_fields: z.array(z.string()).describe("Field names you are unsure about (blurry, ambiguous, inferred)"),
});

export type ExtractedDoc = z.infer<typeof DocumentSchema>;


