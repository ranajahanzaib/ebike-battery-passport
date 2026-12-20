import {
  QueryClient,
  QueryClientProvider,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import {
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  RouterProvider,
  useNavigate,
  useRouterState,
} from "@tanstack/react-router";
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  Battery,
  BookOpen,
  Box,
  ChevronDown,
  ChevronRight,
  Code,
  FileText,
  FolderOpen,
  Globe,
  History,
  KeyRound,
  Layers,
  LayoutDashboard,
  Package,
  PanelLeft,
  ScanLine,
  Search,
  Settings,
  ShieldCheck,
  Upload,
} from "lucide-react";
import QRCode from "qrcode";
import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { Button } from "../../../packages/ui/src/button";
import { AccessPanel } from "./access";
import { IdentityGate } from "./identity";
import { Importer } from "./importer";
import { LabelStudio } from "./labels";
import { ModelFields } from "./model-fields";
import { Operations } from "./operations";
import { PassportHistory, ProfessionalAccess } from "./public-access";
import { csvReport, shipmentReport } from "./reports";
import "./style.css";
import { ShipmentTable } from "./table";
import { ThemePicker } from "./theme";
const MissingChart = React.lazy(() =>
  import("./chart").then((m) => ({ default: m.MissingChart })),
);
const nav = [
  ["Overview", LayoutDashboard],
  ["Shipments", Package],
  ["Battery models", Layers],
  ["Individual batteries", Box],
  ["Digital passports", FileText],
  ["Import workbench", Upload],
  ["QR label studio", ScanLine],
  ["Registry rehearsals", Globe],
  ["Compliance workbench", ShieldCheck],
  ["Regulatory field catalog", BookOpen],
  ["Evidence library", FolderOpen],
  ["Lifecycle events", History],
  ["Access requests", KeyRound],
  ["Audit log", Activity],
  ["API credentials", KeyRound],
  ["Organization settings", Settings],
  ["API documentation", Code],
] as const;
const client = new QueryClient();
async function api(path: string, body?: unknown, method?: string) {
  const r = await fetch("/api/v1/" + path, {
    method: method || (body ? "POST" : "GET"),
    headers: {
      ...(import.meta.env.DEV
        ? {}
        : { "X-Organization-ID": localStorage.getItem("pp-org") || "" }),
      ...(body instanceof FormData
        ? {}
        : { "Content-Type": "application/json" }),
    },
    body:
      body instanceof FormData ? body : body ? JSON.stringify(body) : undefined,
  });
  const j: any = await r.json();
  if (!r.ok) throw Error(j.error || "Request failed");
  return j;
}
function App() {
  const navigate = useNavigate();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const page = pathname.startsWith("/workspace/")
    ? decodeURIComponent(pathname.slice(11))
    : "Overview";
  const [collapsed, setCollapsed] = useState(false),
    [search, setSearch] = useState(""),
    [palette, setPalette] = useState(false),
    [message, setMessage] = useState(""),
    [form, setForm] = useState<Record<string, string>>({}),
    [modal, setModal] = useState(""),
    [qr, setQr] = useState("");
  const qc = useQueryClient();
  const { data, error, isLoading } = useQuery({
    queryKey: ["overview"],
    queryFn: () => api("overview"),
  });
  useEffect(() => {
    const fn = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault();
        setPalette((v) => !v);
      }
      if (e.key === "Escape") {
        setPalette(false);
        setModal("");
      }
    };
    window.addEventListener("keydown", fn);
    return () => window.removeEventListener("keydown", fn);
  }, []);
  const go = (p: string) => {
    void navigate({ to: "/workspace/$section", params: { section: p } });
    setPalette(false);
    setSearch("");
    setMessage("");
  };
  const act = async (path: string, body: unknown, method?: string) => {
    try {
      const r = await api(path, body, method);
      setMessage(JSON.stringify(r));
      setModal("");
      await qc.invalidateQueries({ queryKey: ["overview"] });
      return r;
    } catch (e) {
      setMessage(String(e));
      return null;
    }
  };
  if (location.pathname.startsWith("/p/")) return <PublicPage />;
  const bs = data?.batteries || [],
    ss = data?.shipments || [],
    ms = data?.models || [],
    fs = data?.findings || [],
    rs = data?.revisions || [];
  const ready = fs.filter(
    (f: any) => f.applicability === "active" && f.findings.length === 0,
  ).length;
  const blocked = fs.filter((f: any) =>
    f.findings.some((x: any) => x.severity === "blocking"),
  ).length;
  const unresolved = fs.filter((f: any) =>
    f.findings.some((x: any) => x.severity === "unresolved"),
  ).length;
  const percent = bs.length ? Math.round((ready / bs.length) * 100) : 0;
  const missing: Record<string, number> = {};
  fs.forEach((f: any) =>
    f.findings
      .filter((x: any) => x.severity === "blocking")
      .forEach((x: any) => (missing[x.field] = (missing[x.field] || 0) + 1)),
  );
  const shipmentRows = ss.map((s: any) => {
    const units = bs.filter((b: any) => b.shipment_id === s.id);
    const passes = units.filter(
      (b: any) =>
        fs.find((f: any) => f.id === b.id)?.applicability === "active" &&
        fs.find((f: any) => f.id === b.id)?.findings.length === 0,
    ).length;
    return { ...s, count: units.length, passes };
  });
  const open = (kind: string, initial: Record<string, string> = {}) => {
    setForm(initial);
    setModal(kind);
    setQr("");
  };
  const submit = async () => {
    if (modal === "Edit battery")
      await act(
        "batteries/" + form.id,
        { productionDate: form.productionDate || null },
        "PUT",
      );
    else if (modal === "Edit model")
      await act(
        "models/" + form.id,
        {
          name: form.name,
          manufacturer: form.manufacturer,
          chemistry: form.chemistry,
          capacityWh: Number(form.capacityWh),
        },
        "PUT",
      );
    else if (modal === "Create model")
      await act("models", { ...form, capacityWh: Number(form.capacityWh) });
    else if (modal === "Create shipment") await act("shipments", form);
    else if (modal === "Record event") await act("lifecycle/events", form);
    else if (modal === "Registry rehearsal")
      await act("registry/rehearsals", form);
    else if (modal === "Request access") await act("access-requests", form);
  };
  const input = (key: string, label: string) => (
    <label key={key}>
      {label}
      <input
        value={form[key] || ""}
        onChange={(e) => setForm({ ...form, [key]: e.target.value })}
      />
    </label>
  );
  return (
    <div className={"shell " + (collapsed ? "collapsed" : "")}>
      <aside>
        <div className="brand">
          <div className="mark">
            <Battery size={23} />
          </div>
          {!collapsed && (
            <div>
              <strong>PackPassport</strong>
              <small>OPERATIONS PLATFORM</small>
            </div>
          )}
        </div>
        <div className="workspace">
          <div className="avatar">N</div>
          {!collapsed && (
            <div>
              <b>Northstar Operations</b>
              <small>Workspace</small>
            </div>
          )}
          <ChevronDown size={15} />
        </div>
        <nav>
          {nav.map(([p, I], i) => (
            <React.Fragment key={p}>
              {!collapsed && [0, 8, 14].includes(i) && (
                <div className="navgroup">
                  {i === 0
                    ? "WORKSPACE"
                    : i === 8
                      ? "GOVERNANCE"
                      : "ADMINISTRATION"}
                </div>
              )}
              <button
                title={p}
                className={page === p ? "selected" : ""}
                onClick={() => go(p)}
              >
                <I size={17} />
                {!collapsed && p}
              </button>
            </React.Fragment>
          ))}
        </nav>
      </aside>
      <main>
        <header>
          <button
            className="icon"
            onClick={() => setCollapsed(!collapsed)}
            aria-label="Toggle sidebar"
          >
            <PanelLeft size={19} />
          </button>
          <span className="crumb">
            Workspace <ChevronRight size={14} /> <b>{page}</b>
          </span>
          <button className="search" onClick={() => setPalette(true)}>
            <Search size={16} /> Search workspace <kbd>⌘ K</kbd>
          </button>
          <ThemePicker />
          <div className="avatar">N</div>
        </header>
        <article>
          <div className="eyebrow">
            <span className="dot" /> BATTERY OPERATIONS{" "}
            <span className="divider">/</span> LMT
          </div>
          <div className="heading">
            <div>
              <h1>{page === "Overview" ? "Operations overview" : page}</h1>
              <p>
                {page === "Overview"
                  ? "Monitor battery passport readiness across your shipments."
                  : "Manage " + page.toLowerCase() + " in your workspace."}
              </p>
            </div>
            {page === "Overview" ? (
              <Button onClick={() => go("Import workbench")}>
                <Upload size={16} /> Import batteries
              </Button>
            ) : null}
          </div>
          <div className="notice">
            <ShieldCheck size={16} /> Fictional demonstration workspace · Data
            readiness does not establish legal compliance.
          </div>
          {isLoading && <p>Loading workspace…</p>}
          {error && (
            <p role="alert">
              {String(error)}{" "}
              <button onClick={() => qc.invalidateQueries()}>Retry</button>
            </p>
          )}
          {message && (
            <div className="notice" role="status">
              {message}
              <button onClick={() => setMessage("")}>×</button>
            </div>
          )}
          {page === "Overview" ? (
            <>
              <div className="sectionTitle">
                <h2>Readiness summary</h2>
                <span>LIVE INVENTORY</span>
              </div>
              <div className="metrics">
                {[
                  ["Total batteries", bs.length, Box, "Inventory units"],
                  [
                    "Data readiness",
                    percent + "%",
                    ShieldCheck,
                    ready + " of " + bs.length + " with no findings",
                  ],
                  [
                    "Blocking findings",
                    blocked,
                    AlertTriangle,
                    "Batteries needing attention",
                  ],
                  [
                    "Unresolved requirements",
                    unresolved,
                    Activity,
                    "Batteries requiring review",
                  ],
                  [
                    "Published passports",
                    rs.length,
                    FileText,
                    "Published revisions",
                  ],
                ].map(([label, value, I, sub]: any, i) => (
                  <div className="metric" key={label}>
                    <div className="metricTop">
                      {label}
                      <I size={18} />
                    </div>
                    <strong className={i === 1 ? "teal" : ""}>{value}</strong>
                    <small>{sub}</small>
                  </div>
                ))}
              </div>
              <div className="panels">
                <section>
                  <div className="sectionTitle">
                    <h2>Shipment readiness</h2>
                    <span>BY SHIPMENT</span>
                  </div>
                  <div className="bars">
                    {shipmentRows.map((s: any) => (
                      <div className="barrow" key={s.id}>
                        <div>
                          <b>{s.reference}</b>
                          <span>
                            {s.passes}/{s.count} ready
                          </span>
                        </div>
                        <div className="track">
                          <i
                            style={{
                              width:
                                (s.count ? (s.passes / s.count) * 100 : 0) +
                                "%",
                            }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
                <section>
                  <div className="sectionTitle">
                    <h2>Missing information</h2>
                    <span>BLOCKING</span>
                  </div>
                  {Object.entries(missing).length > 0 && (
                    <React.Suspense fallback={<p>Loading chart…</p>}>
                      <MissingChart values={missing} />
                    </React.Suspense>
                  )}
                  {Object.entries(missing).length ? (
                    Object.entries(missing).map(([k, v]) => (
                      <div className="missing" key={k}>
                        <span>
                          <AlertTriangle size={15} /> {k}
                        </span>
                        <b>{v} units</b>
                      </div>
                    ))
                  ) : (
                    <p>No blocking fields found.</p>
                  )}
                  <button
                    className="link"
                    onClick={() => go("Compliance workbench")}
                  >
                    Inspect findings <ArrowUpRight size={15} />
                  </button>
                </section>
              </div>
              <section>
                <div className="sectionTitle">
                  <h2>Shipment workbench</h2>
                  <button className="link" onClick={() => go("Shipments")}>
                    View shipments <ArrowUpRight size={15} />
                  </button>
                </div>
                <ShipmentTable
                  data={shipmentRows}
                  onValidate={(id) =>
                    void act("shipments/" + id + "/validate", {})
                  }
                />
              </section>
            </>
          ) : (
            <>
              <div className="actions">
                {page === "Battery models" && (
                  <button
                    className="primary"
                    onClick={() => open("Create model")}
                  >
                    Create model
                  </button>
                )}
                {page === "Shipments" && (
                  <button
                    className="primary"
                    onClick={() => open("Create shipment")}
                  >
                    Create shipment
                  </button>
                )}
                {page === "Lifecycle events" && (
                  <button
                    className="primary"
                    onClick={() => open("Record event")}
                  >
                    Record event
                  </button>
                )}
                {page === "Registry rehearsals" && (
                  <button
                    className="primary"
                    onClick={() => open("Registry rehearsal")}
                  >
                    Run rehearsal
                  </button>
                )}
              </div>
              {page === "QR label studio" ? (
                <LabelStudio
                  batteries={bs.filter((b: any) =>
                    rs.some((r: any) => r.battery_id === b.id),
                  )}
                  record={(id) => act("labels/" + id, {})}
                />
              ) : page === "Access requests" ? (
                <AccessPanel
                  api={api}
                  requests={data?.accessRequests || []}
                  onChange={() =>
                    qc.invalidateQueries({ queryKey: ["overview"] })
                  }
                />
              ) : page === "Import workbench" ? (
                <Importer
                  api={api}
                  onDone={() =>
                    void qc.invalidateQueries({ queryKey: ["overview"] })
                  }
                />
              ) : page === "Regulatory field catalog" ? (
                <Catalog />
              ) : page === "API documentation" ? (
                <section>
                  <h2>API access</h2>
                  <p>Use a Bearer credential with the versioned API.</p>
                  <pre>GET /api/v1/overview</pre>
                  <pre>GET /api/v1/public/passports/:id</pre>
                </section>
              ) : [
                  "Evidence library",
                  "Audit log",
                  "API credentials",
                  "Organization settings",
                ].includes(page) ? (
                <Operations key={page} page={page} api={api} models={ms} />
              ) : (
                <section>
                  <h2>{page}</h2>
                  {page === "Battery models" ? (
                    ms.map((m: any) => (
                      <div className="item" key={m.id}>
                        <b>{m.name}</b>
                        <code>{m.id}</code>
                        <span>{JSON.parse(m.data).capacityWh} Wh</span>
                        <button
                          onClick={() =>
                            open("Edit model", {
                              ...JSON.parse(m.data),
                              id: m.id,
                              capacityWh: String(JSON.parse(m.data).capacityWh),
                            })
                          }
                        >
                          Edit draft
                        </button>
                      </div>
                    ))
                  ) : page === "Shipments" ? (
                    shipmentRows.map((s: any) => (
                      <div className="item" key={s.id}>
                        <b>{s.reference}</b>
                        <span>
                          {s.market} · {s.passes}/{s.count} ready
                        </span>
                        <button
                          onClick={() =>
                            act("shipments/" + s.id + "/validate", {})
                          }
                        >
                          Validate
                        </button>
                        <button onClick={() => void shipmentReport(s, bs, fs)}>
                          Download dossier
                        </button>
                        <button
                          onClick={() =>
                            csvReport(
                              fs
                                .filter((f: any) =>
                                  bs.some(
                                    (b: any) =>
                                      b.id === f.id && b.shipment_id === s.id,
                                  ),
                                )
                                .flatMap((f: any) =>
                                  f.findings.map((x: any) => [
                                    f.id,
                                    x.field,
                                    x.code,
                                    x.severity,
                                    x.source,
                                  ]),
                                )
                                .reduce(
                                  (rows: any[], r: any) => [...rows, r],
                                  [
                                    [
                                      "Battery",
                                      "Field",
                                      "Code",
                                      "Severity",
                                      "Source",
                                    ],
                                  ],
                                ),
                              s.reference + "-findings.csv",
                            )
                          }
                        >
                          Export findings
                        </button>
                      </div>
                    ))
                  ) : page === "Lifecycle events" ? (
                    data?.events.map((e: any) => (
                      <div className="item" key={e.id}>
                        <b>{e.type}</b>
                        <span>
                          {e.description} · {e.created_at}
                        </span>
                      </div>
                    ))
                  ) : page === "Access requests" ? (
                    data?.accessRequests.map((e: any) => (
                      <div className="item" key={e.id}>
                        {e.requester}
                        <span>
                          {e.purpose} · {e.status}
                        </span>
                      </div>
                    ))
                  ) : page === "Compliance workbench" ? (
                    fs.map((f: any) => (
                      <div className="item" key={f.id}>
                        <code>
                          {bs.find((b: any) => b.id === f.id)?.serial}
                        </code>
                        <span>
                          {f.findings
                            .map((x: any) => x.code + " · " + x.field)
                            .join(", ") || "No findings"}
                        </span>
                      </div>
                    ))
                  ) : page === "Registry rehearsals" ? (
                    <>
                      <p>
                        Simulated responses only. No official registration is
                        performed.
                      </p>
                      {data?.rehearsals.map((r: any) => (
                        <div className="item" key={r.id}>
                          {r.passport_id} {r.response}
                        </div>
                      ))}
                    </>
                  ) : [
                      "Individual batteries",
                      "Digital passports",
                      "QR label studio",
                    ].includes(page) ? (
                    bs.map((b: any) => (
                      <div className="item" key={b.id}>
                        <code>{b.serial}</code>
                        <span>{b.passport_id}</span>
                        {page === "Digital passports" ? (
                          <>
                            <button
                              onClick={() => {
                                if (
                                  window.confirm(
                                    "Have you reviewed the data and unresolved requirements?",
                                  )
                                )
                                  void act(
                                    "passports/" + b.passport_id + "/review",
                                    { acknowledgeUnresolved: true },
                                  );
                              }}
                            >
                              Review
                            </button>
                            <button
                              onClick={() =>
                                act(
                                  "passports/" + b.passport_id + "/publish",
                                  {},
                                )
                              }
                            >
                              Publish
                            </button>
                            <a href={"/p/" + b.passport_id}>Open</a>
                          </>
                        ) : page === "QR label studio" ? (
                          <button
                            onClick={async () => {
                              const result = await act(
                                "labels/" + b.passport_id,
                                {},
                              );
                              if (!result) return;
                              setQr(
                                await QRCode.toDataURL(
                                  location.origin + "/p/" + b.passport_id,
                                ),
                              );
                              setModal("QR label");
                            }}
                          >
                            Generate
                          </button>
                        ) : (
                          <button
                            onClick={() =>
                              open("Edit battery", {
                                id: b.id,
                                productionDate:
                                  JSON.parse(b.data).productionDate || "",
                              })
                            }
                          >
                            Edit unit
                          </button>
                        )}
                      </div>
                    ))
                  ) : (
                    <p>Records will appear here when available.</p>
                  )}
                </section>
              )}
              {page === "Battery models" && (
                <ModelFields
                  api={api}
                  models={ms}
                  onDone={() =>
                    void qc.invalidateQueries({ queryKey: ["overview"] })
                  }
                />
              )}
            </>
          )}
        </article>
      </main>
      {palette && (
        <div className="overlay" onClick={() => setPalette(false)}>
          <div className="dialog" onClick={(e) => e.stopPropagation()}>
            <input
              autoFocus
              placeholder="Search pages or serials"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            {nav
              .filter(([p]) => p.toLowerCase().includes(search.toLowerCase()))
              .map(([p]) => (
                <button key={p} onClick={() => go(p)}>
                  {p}
                </button>
              ))}
            {search &&
              bs
                .filter((b: any) =>
                  b.serial.toLowerCase().includes(search.toLowerCase()),
                )
                .map((b: any) => (
                  <button key={b.id} onClick={() => go("Individual batteries")}>
                    {b.serial}
                  </button>
                ))}
          </div>
        </div>
      )}
      {modal && (
        <div className="overlay">
          <div className="dialog">
            <h2>{modal}</h2>
            {modal === "QR label" ? (
              <>
                <img src={qr} width="240" />
                <a href={qr} download="passport.png">
                  Download PNG
                </a>
              </>
            ) : (
              <>
                {(modal === "Edit battery"
                  ? ["productionDate"]
                  : modal === "Create model" || modal === "Edit model"
                    ? ["name", "manufacturer", "chemistry", "capacityWh"]
                    : modal === "Create shipment"
                      ? ["reference", "market", "target_date"]
                      : modal === "Record event"
                        ? ["passportId", "type", "description"]
                        : modal === "Registry rehearsal"
                          ? ["passportId", "scenario"]
                          : ["passportId", "requester", "purpose"]
                ).map((k) => input(k, k))}
                <button className="primary" onClick={submit}>
                  Save
                </button>
              </>
            )}
            <button onClick={() => setModal("")}>Close</button>
          </div>
        </div>
      )}
    </div>
  );
}
function Catalog() {
  const { data } = useQuery({
    queryKey: ["rules"],
    queryFn: () => api("rulesets"),
  });
  return (
    <section>
      <h2>Regulatory field catalog</h2>
      <p>{data?.ruleset}</p>
      {data?.fields.map((f: any) => (
        <div className="item" key={f.id}>
          {f.label}{" "}
          <span>
            {f.citation} · {f.status}
          </span>
        </div>
      ))}
    </section>
  );
}
function PublicPage() {
  const id = location.pathname.split("/")[2];
  const { data, error } = useQuery({
    queryKey: ["public", id],
    queryFn: async () => {
      const r = await fetch("/api/v1/public/passports/" + id);
      if (!r.ok) throw Error("Passport unavailable");
      return r.json() as Promise<any>;
    },
  });
  return (
    <div className="public">
      <div className="eyebrow">PACKPASSPORT / DIGITAL BATTERY PASSPORT</div>
      {error ? (
        <p>Passport unavailable</p>
      ) : data ? (
        <>
          {data.fictional && (
            <div className="notice">Fictional demonstration passport</div>
          )}
          <h1>{data.model.name}</h1>
          <p>{data.model.manufacturer}</p>
          <section>
            <h2>Battery specifications</h2>
            <div className="item">
              Serial <code>{data.serial}</code>
            </div>
            <div className="item">
              Chemistry <b>{data.model.chemistry}</b>
            </div>
            <div className="item">
              Rated energy <b>{data.model.capacityWh} Wh</b>
            </div>
            <div className="item">
              Manufactured <b>{data.productionDate}</b>
            </div>
          </section>
          {data.specifications && (
            <section>
              <h2>Additional specifications</h2>
              {Object.entries(data.specifications).map(([k, v]) => (
                <div className="item" key={k}>
                  <span>{k}</span>
                  <b>{String(v)}</b>
                </div>
              ))}
            </section>
          )}
          <p>Revision {data.revision}</p>
          <div className="actions">
            <a href={"/p/" + id + "/history"}>Revision history</a>
            <a href={"/p/" + id + "/access"}>Professional access</a>
          </div>
          <a href={"/api/v1/public/passports/" + id} download="passport.json">
            Download public data
          </a>
        </>
      ) : (
        <p>Loading…</p>
      )}
    </div>
  );
}
const rootRoute = createRootRoute({ component: Outlet });
const homeRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/",
  component: () => (
    <IdentityGate>
      <App />
    </IdentityGate>
  ),
});
const workspaceRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/workspace/$section",
  component: () => (
    <IdentityGate>
      <App />
    </IdentityGate>
  ),
});
const passportRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/p/$passportId",
  component: PublicPage,
});
const historyRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/p/$passportId/history",
  component: PassportHistory,
});
const accessRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/p/$passportId/access",
  component: ProfessionalAccess,
});
const router = createRouter({
  routeTree: rootRoute.addChildren([
    homeRoute,
    workspaceRoute,
    passportRoute,
    historyRoute,
    accessRoute,
  ]),
});
createRoot(document.getElementById("root")!).render(
  <QueryClientProvider client={client}>
    <RouterProvider router={router} />
  </QueryClientProvider>,
);
