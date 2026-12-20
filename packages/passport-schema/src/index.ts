import { z } from "zod";
import { fields } from "../../regulatory-rules/src/index";
export const publicSnapshotSchema = z.object({
  passportId: z.string(),
  serial: z.string(),
  model: z.object({
    name: z.string(),
    manufacturer: z.string(),
    chemistry: z.string(),
    capacityWh: z.number().positive(),
  }),
  productionDate: z.string(),
  ruleset: z.string(),
  schemaVersion: z.literal("1"),
  specifications: z
    .record(z.string(), z.union([z.string(), z.number()]))
    .optional(),
});
export function publicSpecifications(model: Record<string, unknown>) {
  return Object.fromEntries(
    fields
      .filter(
        (f) =>
          f.level === "model" &&
          f.access === "public" &&
          f.id in model &&
          typeof model[f.id] !== "object",
      )
      .map((f) => [f.id, model[f.id]]),
  ) as Record<string, string | number>;
}
export function serializePublicSnapshot(
  input: z.input<typeof publicSnapshotSchema>,
) {
  return JSON.stringify(publicSnapshotSchema.parse(input));
}
