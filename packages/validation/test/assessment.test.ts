import { describe, expect, it } from "vitest";
import { MockRegistryAdapter } from "../../registry-adapters/src/index";
import { fields } from "../../regulatory-rules/src/index";
import { assess } from "../src/index";
const model = Object.fromEntries(
  fields
    .filter(
      (f) =>
        f.level === "model" && f.access === "public" && f.status === "required",
    )
    .map((f) => [f.id, f.type === "number" ? 1 : "Fictional"]),
);
describe("readiness assessment", () => {
  it("preserves unresolved applicability", () => {
    const r = assess(
      model,
      { productionDate: "2026-01-01", passportId: "test" },
      "2026-12-19",
    );
    expect(r.findings.some((f) => f.severity === "unresolved")).toBe(true);
    expect(r.findings.some((f) => f.severity === "blocking")).toBe(false);
  });
  it("blocks missing unit fields and invalid numeric values", () => {
    const r = assess({ ...model, capacityAh: -1 }, {}, "2026-12-19");
    expect(r.findings.map((f) => f.field)).toContain("productionDate");
    expect(r.findings.map((f) => f.field)).toContain("capacityAh");
  });
  it("respects the applicability boundary", () => {
    expect(assess({}, {}, "2026-12-19", "2027-02-17").findings).toHaveLength(0);
    expect(
      assess({}, {}, "2026-12-19", "2027-02-18").findings.length,
    ).toBeGreaterThan(0);
  });
  it("does not evaluate restricted fields as public requirements", () => {
    expect(
      assess({}, {}, "2026-12-19").findings.some(
        (f) => f.field === "composition",
      ),
    ).toBe(false);
  });
});
it("marks registry results as simulated", async () => {
  const a = new MockRegistryAdapter();
  expect(await a.submit(a.prepare("test"))).toMatchObject({
    status: "simulated-success",
    receipt: "MOCK-test",
  });
  expect(await a.submit(a.prepare("test"), "rate")).toMatchObject({
    status: "simulated-error",
    code: "RATE_LIMIT",
  });
});
