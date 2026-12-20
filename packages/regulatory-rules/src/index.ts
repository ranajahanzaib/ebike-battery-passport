export const ruleset = "eu-lmt-guidance-v1";
export const source = "https://eur-lex.europa.eu/eli/reg/2023/1542/oj";
export const guidance =
  "https://single-market-economy.ec.europa.eu/document/download/cd1e5e6c-4a4a-4b99-995a-49eb6916187e_en?filename=Digital+Batteries+Passport+-+data+point+by+category.pdf";
export type Field = {
  id: string;
  label: string;
  level: "model" | "unit";
  access: "public" | "restricted";
  citation: string;
  status:
    | "required"
    | "conditional"
    | "optional"
    | "future"
    | "not-applicable"
    | "unresolved";
  type: "text" | "number" | "date";
  unit?: string;
  effectiveDate: string;
  source: string;
  description: string;
  condition?: string;
  evidence?: string;
};
const make = (
  id: string,
  label: string,
  level: Field["level"],
  citation: string,
  type: Field["type"] = "text",
  unit?: string,
  status: Field["status"] = "required",
  access: Field["access"] = "public",
): Field => ({
  id,
  label,
  level,
  citation,
  type,
  unit,
  status,
  access,
  effectiveDate: "2027-02-18",
  source: guidance,
  description: label,
  condition:
    status === "conditional"
      ? "Review applicability for this battery"
      : undefined,
  evidence:
    status === "required" ? "Source provenance should be reviewed" : undefined,
});
export const fields: Field[] = [
  make("passportId", "Unique passport identifier", "unit", "Article 77(3)"),
  make(
    "responsibleOperator",
    "Responsible economic operator",
    "model",
    "Article 77(4)",
  ),
  make("manufacturer", "Manufacturer name", "model", "Annex VI A(1)"),
  make(
    "manufacturerAddress",
    "Manufacturer postal address",
    "model",
    "Annex VI A(1)",
  ),
  make("name", "Model identification", "model", "Annex VI A(2)"),
  make(
    "manufacturingPlace",
    "Manufacturing location",
    "model",
    "Annex VI A(3)",
  ),
  make("productionDate", "Manufacturing date", "unit", "Annex VI A(4)", "date"),
  make("weightKg", "Battery weight", "model", "Annex VI A(5)", "number", "kg"),
  make(
    "capacityAh",
    "Rated capacity",
    "model",
    "Annex VI A(6)",
    "number",
    "Ah",
  ),
  make("chemistry", "Battery chemistry", "model", "Annex VI A(7)"),
  make("hazardousSubstances", "Hazardous substances", "model", "Annex VI A(8)"),
  make(
    "extinguishingAgent",
    "Usable extinguishing agent",
    "model",
    "Annex VI A(9)",
  ),
  make(
    "criticalMaterials",
    "Critical raw materials",
    "model",
    "Annex VI A(10)",
  ),
  make(
    "renewableContent",
    "Renewable content",
    "model",
    "Annex XIII 1(f)",
    "number",
    "%",
  ),
  make(
    "minVoltage",
    "Minimum voltage",
    "model",
    "Annex XIII 1(h)",
    "number",
    "V",
  ),
  make(
    "nominalVoltage",
    "Nominal voltage",
    "model",
    "Annex XIII 1(h)",
    "number",
    "V",
  ),
  make(
    "maxVoltage",
    "Maximum voltage",
    "model",
    "Annex XIII 1(h)",
    "number",
    "V",
  ),
  make(
    "originalPower",
    "Original power capability",
    "model",
    "Annex XIII 1(i)",
    "number",
    "W",
  ),
  make("powerLimits", "Power limits", "model", "Annex XIII 1(i)"),
  make(
    "expectedCycles",
    "Expected lifetime in cycles",
    "model",
    "Annex XIII 1(j)",
    "number",
    "cycles",
  ),
  make("cycleTest", "Reference lifetime test", "model", "Annex XIII 1(j)"),
  make(
    "storageTemperature",
    "Storage temperature range and reference test",
    "model",
    "Annex XIII 1(l)",
  ),
  make(
    "warrantyMonths",
    "Commercial warranty period",
    "model",
    "Annex XIII 1(m)",
    "number",
    "months",
    "conditional",
  ),
  make(
    "initialEfficiency",
    "Initial round-trip efficiency",
    "model",
    "Annex XIII 1(n)",
    "number",
    "%",
  ),
  make(
    "cellResistance",
    "Internal cell resistance",
    "model",
    "Annex XIII 1(o)",
    "number",
    "Ω",
  ),
  make(
    "packResistance",
    "Internal pack resistance",
    "model",
    "Annex XIII 1(o)",
    "number",
    "Ω",
  ),
  make("chargeRate", "Charge C-rate", "model", "Annex XIII 1(p)", "number"),
  make(
    "dischargeRate",
    "Discharge C-rate",
    "model",
    "Annex XIII 1(p)",
    "number",
    undefined,
    "optional",
  ),
  make(
    "marking13_4",
    "Article 13(4) marking information",
    "model",
    "Annex XIII 1(q)",
  ),
  make(
    "marking13_5",
    "Article 13(5) marking information",
    "model",
    "Annex XIII 1(q)",
    "text",
    undefined,
    "conditional",
  ),
  make(
    "conformityDeclaration",
    "EU declaration of conformity link and integrity",
    "model",
    "Annex XIII 1(r)",
  ),
  make(
    "wasteGuidance",
    "Waste prevention and management information",
    "model",
    "Annex XIII 1(s)",
  ),
  make(
    "capacityWh",
    "Rated energy",
    "model",
    "Technical specification",
    "number",
    "Wh",
    "optional",
  ),
  make(
    "recycledContent",
    "Recycled material content",
    "model",
    "Article 8; Annex XIII 1(e)",
    "number",
    "%",
    "unresolved",
  ),
  make(
    "composition",
    "Detailed composition",
    "model",
    "Annex XIII 2(a)",
    "text",
    undefined,
    "required",
    "restricted",
  ),
  make(
    "repairDocumentation",
    "Repair information",
    "model",
    "Annex XIII 2",
    "text",
    undefined,
    "unresolved",
    "restricted",
  ),
  make(
    "dismantlingInstructions",
    "Dismantling instructions",
    "model",
    "Annex XIII 2",
    "text",
    undefined,
    "unresolved",
    "restricted",
  ),
];
