import { fields, ruleset, source } from "../../regulatory-rules/src/index";
export type Data = Record<string, unknown>;
export function assess(
  model: Data,
  unit: Data,
  date: string,
  marketDate = "2027-02-18",
) {
  const findings = fields.flatMap((f) => {
    if (
      f.access === "restricted" ||
      f.status === "optional" ||
      f.status === "not-applicable"
    )
      return [];
    const v = (f.level === "model" ? model : unit)[f.id];
    const decisions = model.applicability as
      | Record<string, { applies: boolean; reason: string }>
      | undefined;
    const decision = decisions?.[f.id];
    const conditional = f.status === "unresolved" || f.status === "conditional";
    if (conditional && decision?.applies === false && decision.reason)
      return [];
    const unresolved =
      conditional && !(decision?.applies === true && decision.reason);
    const future = marketDate < f.effectiveDate;
    if (future) return [];
    if (unresolved)
      return [
        {
          code: "APPLICABILITY_UNRESOLVED",
          severity: "unresolved",
          field: f.id,
          explanation: "Applicability requires review",
          citation: f.citation,
          source,
          effectiveDate: f.effectiveDate,
          suggestion: "Determine applicability from the relevant source",
        },
      ];
    const missing = v === undefined || v === null || v === "";
    const invalid =
      !missing &&
      (f.type === "number"
        ? typeof v !== "number" ||
          !Number.isFinite(v) ||
          v < 0 ||
          (f.unit === "%" && v > 100)
        : f.type === "date"
          ? typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v)
          : typeof v !== "string");
    if (!missing && !invalid) return [];
    return [
      {
        code: missing ? "MISSING_FIELD" : "INVALID_VALUE",
        severity: "blocking",
        field: f.id,
        explanation: "Provide a valid " + f.label,
        citation: f.citation,
        source,
        effectiveDate: f.effectiveDate,
        suggestion: "Provide a valid " + f.label,
      },
    ];
  });
  return {
    ruleset,
    date,
    marketDate,
    applicability: marketDate < "2027-02-18" ? "future" : "active",
    findings,
  };
}
