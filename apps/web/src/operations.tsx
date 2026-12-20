import { useEffect, useState } from "react";
type Api = (path: string, body?: unknown, method?: string) => Promise<any>;
export function Operations({
  page,
  api,
  models,
}: {
  page: string;
  api: Api;
  models: any[];
}) {
  const [rows, setRows] = useState<any[]>([]),
    [message, setMessage] = useState(""),
    [model, setModel] = useState(""),
    [field, setField] = useState("repairDocumentation"),
    [value, setValue] = useState(""),
    [file, setFile] = useState<File | null>(null),
    [name, setName] = useState(""),
    [scope, setScope] = useState("operations");
  const endpoint =
    page === "Evidence library"
      ? "evidence"
      : page === "Audit log"
        ? "audit"
        : page === "API credentials"
          ? "credentials"
          : "organization";
  async function load() {
    try {
      const r = await api(endpoint);
      setRows(Array.isArray(r) ? r : [r]);
      if (endpoint === "organization") setName(r.name);
    } catch (e) {
      setMessage(String(e));
    }
  }
  useEffect(() => {
    setMessage("");
    void load();
  }, [page]);
  async function run(path: string, body: unknown, method?: string) {
    try {
      const r = await api(path, body, method);
      setMessage(JSON.stringify(r));
      await load();
    } catch (e) {
      setMessage(String(e));
    }
  }
  return (
    <section>
      <h2>{page}</h2>
      {endpoint === "evidence" && (
        <>
          <p>Upload private supporting documents to a model.</p>
          <label>
            Model{" "}
            <select value={model} onChange={(e) => setModel(e.target.value)}>
              <option value="">Select model</option>
              {models.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Document{" "}
            <input
              type="file"
              accept=".pdf,.txt,.png,.jpg,.jpeg"
              onChange={(e) => setFile(e.target.files?.[0] || null)}
            />
          </label>
          <button
            disabled={!file || !model}
            onClick={() => {
              const f = new FormData();
              f.set("file", file!);
              f.set("modelId", model);
              void run("evidence", f);
            }}
          >
            Upload evidence
          </button>
        </>
      )}
      {endpoint === "credentials" && (
        <>
          <label>
            Scope{" "}
            <select value={scope} onChange={(e) => setScope(e.target.value)}>
              <option>operations</option>
              <option>reviewer</option>
            </select>
          </label>
          <button onClick={() => void run("credentials", { scope })}>
            Create credential
          </button>
        </>
      )}
      {endpoint === "organization" && (
        <>
          <label>
            Organization name{" "}
            <input value={name} onChange={(e) => setName(e.target.value)} />
          </label>
          <button onClick={() => void run("organization", { name }, "PUT")}>
            Save organization
          </button>
        </>
      )}
      {rows.map((r, i) => (
        <div className="item" key={r.id || i}>
          <code>{r.filename || r.action || r.name || r.id}</code>
          <span>{r.verification || r.scope || r.created_at}</span>
          {endpoint === "credentials" && !r.revoked && (
            <button
              onClick={() => void run("credentials/" + r.id + "/revoke", {})}
            >
              Revoke
            </button>
          )}
        </div>
      ))}
      {page === "Evidence library" && (
        <div className="dialog">
          <h2>Restricted model information</h2>
          <select value={model} onChange={(e) => setModel(e.target.value)}>
            <option value="">Select model</option>
            {models.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
          <select value={field} onChange={(e) => setField(e.target.value)}>
            <option>repairDocumentation</option>
            <option>dismantlingInstructions</option>
            <option>composition</option>
          </select>
          <textarea
            value={value}
            onChange={(e) => setValue(e.target.value)}
            aria-label="Restricted value"
          />
          <button
            disabled={!model || !value}
            onClick={() =>
              void run(
                "models/" + model + "/restricted",
                { field, value },
                "PUT",
              )
            }
          >
            Save restricted field
          </button>
        </div>
      )}
      {message && <p role="status">{message}</p>}
    </section>
  );
}
