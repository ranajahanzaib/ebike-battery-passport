import Papa from "papaparse";
import { useState } from "react";
import { csvReport } from "./reports";
type Api = (path: string, body?: unknown, method?: string) => Promise<any>;
const fields = [
  "serial",
  "issuer",
  "modelId",
  "productionDate",
  "shipmentId",
] as const;
type Field = (typeof fields)[number];
export function Importer({ api, onDone }: { api: Api; onDone: () => void }) {
  const [headers, setHeaders] = useState<string[]>([]),
    [raw, setRaw] = useState<Record<string, string>[]>([]),
    [mapping, setMapping] = useState<Record<Field, string>>({
      serial: "",
      issuer: "",
      modelId: "",
      productionDate: "",
      shipmentId: "",
    }),
    [preview, setPreview] = useState<any[]>([]),
    [message, setMessage] = useState(""),
    [partial, setPartial] = useState(false),
    [step, setStep] = useState(1);
  async function read(file?: File) {
    if (!file) return;
    try {
      if (file.size > 5_000_000) throw Error("File exceeds 5 MB");
      const text = new TextDecoder("utf-8", { fatal: true }).decode(
        await file.arrayBuffer(),
      );
      const parsed = Papa.parse<Record<string, string>>(text, {
        header: true,
        skipEmptyLines: "greedy",
        transformHeader: (h) => h.trim(),
      });
      if (parsed.errors.length) throw Error(parsed.errors[0].message);
      const h = parsed.meta.fields || [];
      if (!h.length || parsed.data.length > 5000)
        throw Error("Invalid header or more than 5,000 rows");
      setHeaders(h);
      setRaw(parsed.data);
      setMapping(
        Object.fromEntries(
          fields.map((f) => [f, h.includes(f) ? f : ""]),
        ) as Record<Field, string>,
      );
      setPreview([]);
      setStep(2);
      setMessage(
        parsed.data.length +
          " rows · delimiter " +
          JSON.stringify(parsed.meta.delimiter),
      );
    } catch (e) {
      setMessage(String(e));
      setStep(1);
    }
  }
  const normalized = () =>
    raw.map((r) =>
      Object.fromEntries(fields.map((f) => [f, (r[mapping[f]] || "").trim()])),
    );
  async function validate() {
    try {
      if (!mapping.serial || !mapping.issuer || !mapping.modelId)
        throw Error("Map serial, issuer and modelId");
      const rows = normalized();
      const invalid = rows.findIndex(
        (r) =>
          r.productionDate && !/^\d{4}-\d{2}-\d{2}$/.test(r.productionDate),
      );
      if (invalid >= 0)
        throw Error("Use ISO dates (YYYY-MM-DD), row " + (invalid + 1));
      const result = await api("imports/preview", { rows });
      setPreview(result.rows);
      setStep(4);
      setMessage("Dry run complete. No records were created.");
    } catch (e) {
      setMessage(String(e));
    }
  }
  async function commit() {
    try {
      const r = await api("imports/commit", { rows: normalized(), partial });
      setMessage(r.imported + " imported, " + r.skipped + " skipped");
      setStep(5);
      onDone();
    } catch (e) {
      setMessage(String(e));
    }
  }
  return (
    <section>
      <h2>CSV import workbench</h2>
      <p>Upload → Map → Normalize → Validate → Review → Confirm</p>
      <div
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          void read(e.dataTransfer.files[0]);
        }}
        className="dialog"
      >
        <label>
          Drop a UTF-8 CSV or choose a file
          <input
            type="file"
            accept=".csv,text/csv"
            onChange={(e) => void read(e.target.files?.[0])}
          />
        </label>
        <button
          onClick={() => csvReport([[...fields]], "battery-template.csv")}
        >
          Download template
        </button>
      </div>
      {step >= 2 && (
        <>
          <h2>Column mapping</h2>
          {fields.map((f) => (
            <label className="item" key={f}>
              {f}
              <select
                value={mapping[f]}
                onChange={(e) => {
                  setMapping({ ...mapping, [f]: e.target.value });
                  setPreview([]);
                  setStep(2);
                }}
              >
                <option value="">Skip column</option>
                {headers.map((h) => (
                  <option key={h}>{h}</option>
                ))}
              </select>
            </label>
          ))}
          <p>Whitespace is trimmed. Dates must use YYYY-MM-DD.</p>
          <button onClick={() => void validate()}>
            Normalize and validate
          </button>
        </>
      )}
      {step >= 4 && (
        <>
          <h2>Row review</h2>
          <div style={{ maxHeight: 350, overflow: "auto" }}>
            <table>
              <thead>
                <tr>
                  <th>Row</th>
                  <th>Serial</th>
                  <th>Result</th>
                </tr>
              </thead>
              <tbody>
                {preview.map((r, i) => (
                  <tr key={i}>
                    <td>{r.row}</td>
                    <td>{r.serial}</td>
                    <td>{r.error || "Ready"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <label>
            <input
              type="checkbox"
              checked={partial}
              onChange={(e) => setPartial(e.target.checked)}
            />{" "}
            Import valid rows only
          </label>
          <button
            onClick={() =>
              csvReport(
                [
                  ["Row", "Serial", "Error"],
                  ...preview
                    .filter((r) => r.error)
                    .map((r) => [r.row, r.serial, r.error]),
                ],
                "import-errors.csv",
              )
            }
          >
            Download errors
          </button>
          <button
            disabled={step === 5 || (!partial && preview.some((r) => r.error))}
            onClick={() => void commit()}
          >
            Confirm import
          </button>
        </>
      )}
      {message && <p role="status">{message}</p>}
    </section>
  );
}
