import { useEffect, useState } from "react";
type Api = (path: string, body?: unknown, method?: string) => Promise<any>;
export function ModelFields({
  api,
  models,
  onDone,
}: {
  api: Api;
  models: any[];
  onDone: () => void;
}) {
  const [fields, setFields] = useState<any[]>([]),
    [model, setModel] = useState(""),
    [field, setField] = useState(""),
    [value, setValue] = useState(""),
    [message, setMessage] = useState(""),
    [applies, setApplies] = useState("");
  useEffect(() => {
    void api("rulesets")
      .then((r) => setFields(r.fields))
      .catch((e) => setMessage(String(e)));
  }, []);
  const selected = fields.find((f) => f.id === field);
  async function save() {
    try {
      await api(
        "models/" + model + "/fields",
        {
          field,
          value:
            value === ""
              ? null
              : selected?.type === "number"
                ? Number(value)
                : value,
        },
        "PUT",
      );
      setMessage("Model field saved. Published snapshots remain unchanged.");
      onDone();
    } catch (e) {
      setMessage(String(e));
    }
  }
  async function decide() {
    try {
      await api(
        "models/" + model + "/applicability",
        { field, applies: applies === "yes", reason: value },
        "PUT",
      );
      setMessage("Applicability decision recorded.");
      onDone();
    } catch (e) {
      setMessage(String(e));
    }
  }
  return (
    <section>
      <h2>Model field editor</h2>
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
        Field{" "}
        <select value={field} onChange={(e) => setField(e.target.value)}>
          <option value="">Select field</option>
          {fields
            .filter((f) => f.level === "model" && f.access === "public")
            .map((f) => (
              <option key={f.id} value={f.id}>
                {f.label}
              </option>
            ))}
        </select>
      </label>
      {selected && (
        <p>
          {selected.citation} · {selected.status}{" "}
          {selected.unit && "· " + selected.unit}{" "}
          <a href={selected.source}>Source</a>
        </p>
      )}
      <label>
        Value{" "}
        <input
          type={
            selected?.type === "number"
              ? "number"
              : selected?.type === "date"
                ? "date"
                : "text"
          }
          value={value}
          onChange={(e) => setValue(e.target.value)}
        />
      </label>
      <button disabled={!model || !field} onClick={() => void save()}>
        Save field
      </button>
      {selected && ["conditional", "unresolved"].includes(selected.status) && (
        <div className="dialog">
          <h2>Applicability review</h2>
          <label>
            Decision{" "}
            <select
              value={applies}
              onChange={(e) => setApplies(e.target.value)}
            >
              <option value="">Choose decision</option>
              <option value="yes">Applies</option>
              <option value="no">Does not apply</option>
            </select>
          </label>
          <label>
            Source and rationale{" "}
            <input value={value} onChange={(e) => setValue(e.target.value)} />
          </label>
          <button
            disabled={!model || !applies || value.length < 10}
            onClick={() => void decide()}
          >
            Record reviewed decision
          </button>
        </div>
      )}
      {message && <p role="status">{message}</p>}
    </section>
  );
}
