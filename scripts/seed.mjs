import { execFileSync } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
const q = (x) => "'" + String(x).replaceAll("'", "''") + "'";
mkdirSync(".wrangler", { recursive: true });
const credentialFile = ".wrangler/local-credential.json";
const token = existsSync(credentialFile)
  ? JSON.parse(readFileSync(credentialFile, "utf8")).token
  : randomBytes(32).toString("hex");
writeFileSync(credentialFile, JSON.stringify({ token }), { mode: 0o600 });
const hash = createHash("sha256").update(token).digest("hex");
const sql = [
  "INSERT OR IGNORE INTO organizations(id,name) VALUES('demo','Northstar Operations')",
  `INSERT INTO credentials(id,org_id,hash,scope) VALUES('demo-key','demo',${q(hash)},'*') ON CONFLICT(id) DO UPDATE SET hash=excluded.hash,revoked=0`,
];
const names = [
  "Atlas 500",
  "Atlas 625",
  "Voltline 750",
  "Cinder 400",
  "Cinder 600",
];
for (let i = 0; i < 5; i++) {
  const data = {
    name: names[i],
    manufacturer: ["Northstar Cells", "Voltline Energy", "Cinder Works"][i % 3],
    chemistry: i === 3 ? "LFP" : "NMC",
    capacityWh: [500, 625, 750, 400, 600][i],
  };
  sql.push(
    `INSERT OR IGNORE INTO models(id,org_id,name,data) VALUES('model-${i}','demo',${q(data.name)},${q(JSON.stringify(data))})`,
  );
}
for (let i = 0; i < 4; i++)
  sql.push(
    `INSERT OR IGNORE INTO shipments VALUES('ship-${i}','demo','EU-2026-0${i + 1}',${q(["Germany", "France", "Netherlands", "Belgium"][i])},'2027-0${i + 2}-15')`,
  );
// Synthetic demonstration values only. These are not measured or verified evidence.
const synthetic = {
  fictionalFixtureVersion: 1,
  responsibleOperator: "Fictional EU Importer",
  manufacturerAddress: "1 Example Street, Fictionland",
  manufacturingPlace: "Example Facility, Fictionland",
  weightKg: 3.4,
  capacityAh: 13.9,
  hazardousSubstances: "Synthetic declaration for demonstration",
  extinguishingAgent: "See fictional safety documentation",
  criticalMaterials: "Synthetic material declaration",
  renewableContent: 0,
  minVoltage: 30,
  nominalVoltage: 36,
  maxVoltage: 42,
  originalPower: 500,
  powerLimits: "Synthetic test limits",
  expectedCycles: 800,
  cycleTest: "Fictional reference test",
  storageTemperature: "0–30 C, fictional test",
  initialEfficiency: 90,
  cellResistance: 0.02,
  packResistance: 0.08,
  chargeRate: 0.5,
  marking13_4: "Synthetic marking record",
  conformityDeclaration: "https://example.invalid/fictional-declaration",
  wasteGuidance: "Use an authorized battery collection point",
};
for (let i = 0; i < 5; i++) {
  const extra = { ...synthetic };
  if (i === 4) delete extra.originalPower;
  sql.push(
    `UPDATE models SET data=json_patch(${q(JSON.stringify(extra))},data) WHERE id='model-${i}' AND org_id='demo' AND json_extract(data,'$.fictionalFixtureVersion') IS NULL`,
  );
}
let csv = ["serial,issuer,modelId,productionDate,shipmentId"];
for (let i = 0; i < 100; i++) {
  const serial = "PP-" + String(10001 + i),
    issuer = "Fictional Works",
    model = "model-" + (i % 5),
    ship = "ship-" + Math.floor(i / 25),
    date = i % 7 === 0 ? "" : "2026-11-12";
  sql.push(
    `INSERT OR IGNORE INTO batteries VALUES('battery-${i}','demo',${q(model)},${q(ship)},${q(issuer)},${q(serial)},${q(JSON.stringify({ productionDate: date || null }))},'demo-passport-${i}')`,
  );
  csv.push([serial, issuer, model, date, ship].join(","));
  if (i < 12 && date) {
    const snapshot = {
      passportId: "demo-passport-" + i,
      serial,
      model: {
        name: names[i % 5],
        manufacturer: ["Northstar Cells", "Voltline Energy", "Cinder Works"][
          i % 3
        ],
        chemistry: i % 5 === 3 ? "LFP" : "NMC",
        capacityWh: [500, 625, 750, 400, 600][i % 5],
      },
      productionDate: date,
      ruleset: "eu-lmt-review-2026-12",
      schemaVersion: "1",
    };
    const s = JSON.stringify(snapshot);
    sql.push(
      `INSERT OR IGNORE INTO revisions(id,org_id,battery_id,snapshot,hash) VALUES('rev-${i}','demo','battery-${i}',${q(s)},${q(createHash("sha256").update(s).digest("hex"))})`,
    );
  }
}
sql.push(
  "INSERT OR IGNORE INTO events(id,org_id,battery_id,type,description) VALUES('demo-event','demo','battery-1','Repair','Fictional service example')",
);
sql.push(
  "INSERT OR IGNORE INTO labels(id,org_id,passport_id) VALUES('demo-label','demo','demo-passport-1')",
);
sql.push(
  'INSERT OR IGNORE INTO rehearsals(id,org_id,passport_id,payload,response) VALUES(\'demo-rehearsal\',\'demo\',\'demo-passport-1\',\'{"mode":"rehearsal"}\',\'{"status":"simulated-success","receipt":"MOCK-demo"}\')',
);
writeFileSync("fixtures/batteries/fictional-100.csv", csv.join("\n") + "\n");
writeFileSync("/tmp/packpassport-seed.sql", sql.join(";\n") + ";");
execFileSync(
  "pnpm",
  [
    "exec",
    "wrangler",
    "d1",
    "execute",
    "packpassport",
    "--local",
    "--file",
    "/tmp/packpassport-seed.sql",
  ],
  { stdio: "inherit" },
);
