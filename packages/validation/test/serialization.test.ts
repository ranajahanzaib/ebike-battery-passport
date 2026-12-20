import { expect, it } from "vitest";
import { serializePublicSnapshot } from "../../passport-schema/src/index";
it("strips undeclared fields from public snapshots", () => {
  const input = {
    passportId: "p",
    serial: "s",
    model: {
      name: "A",
      manufacturer: "B",
      chemistry: "LFP",
      capacityWh: 500,
      secret: "private",
    },
    productionDate: "2026-01-01",
    ruleset: "r",
    schemaVersion: "1" as const,
    privateNote: "private",
  };
  expect(serializePublicSnapshot(input)).not.toContain("private");
});
