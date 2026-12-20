import { OpenAPIHono, z as oz } from "@hono/zod-openapi";
import { apiReference } from "@scalar/hono-api-reference";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { sqliteTable, text } from "drizzle-orm/sqlite-core";
import { z } from "zod";
import {
  publicSpecifications,
  serializePublicSnapshot,
} from "../../../packages/passport-schema/src/index";
import { MockRegistryAdapter } from "../../../packages/registry-adapters/src/index";
import { fields, ruleset } from "../../../packages/regulatory-rules/src/index";
import { assess } from "../../../packages/validation/src/index";
import { createAuth } from "./auth";
type Env = {
  DB: D1Database;
  FILES: R2Bucket;
  ASSETS: Fetcher;
  AUTH_SECRET?: string;
  AUTH_URL?: string;
};
const app = new OpenAPIHono<{
  Bindings: Env;
  Variables: { org: string; role: string; actor: string };
}>();
const hash = async (s: string) =>
  Array.from(
    new Uint8Array(
      await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)),
    ),
  )
    .map((x) => x.toString(16).padStart(2, "0"))
    .join("");
const id = () => crypto.randomUUID();
app.use("*", async (c, next) => {
  const requestId = crypto.randomUUID();
  await next();
  c.header("X-Request-ID", requestId);
});
app.doc("/openapi.json", {
  openapi: "3.0.3",
  info: { title: "PackPassport API", version: "1.0.0" },
});
app.get("/docs", apiReference({ url: "/openapi.json" }));
app.openAPIRegistry.registerComponent("securitySchemes", "Bearer", {
  type: "http",
  scheme: "bearer",
});
app.openAPIRegistry.registerPath({
  method: "get",
  path: "/api/v1/public/passports/{id}",
  request: { params: oz.object({ id: oz.string() }) },
  responses: {
    200: {
      description: "Published public passport",
      content: {
        "application/json": {
          schema: oz
            .object({
              passportId: oz.string(),
              model: oz.object({
                name: oz.string(),
                manufacturer: oz.string(),
                chemistry: oz.string(),
                capacityWh: oz.number(),
              }),
            })
            .passthrough(),
        },
      },
    },
    404: { description: "Passport unavailable" },
  },
});
app.openAPIRegistry.registerPath({
  method: "post",
  path: "/api/v1/models",
  security: [{ Bearer: [] }],
  request: {
    body: {
      content: {
        "application/json": {
          schema: oz.object({
            name: oz.string(),
            manufacturer: oz.string(),
            chemistry: oz.string(),
            capacityWh: oz.number().positive(),
          }),
        },
      },
    },
  },
  responses: {
    201: { description: "Model created" },
    400: { description: "Invalid input" },
    401: { description: "Authentication required" },
  },
});
const modelTable = sqliteTable("models", {
  id: text("id"),
  org_id: text("org_id"),
  name: text("name"),
  data: text("data"),
  version: text("version"),
});
app.onError((e, c) => {
  console.error(e.message);
  return c.json({ error: "Request could not be completed" }, 400);
});
app.all("/api/auth/*", async (c) => {
  if (!c.env.AUTH_SECRET || !c.env.AUTH_URL)
    return c.json({ error: "Authentication is not configured" }, 503);
  return createAuth(c.env.DB, c.env.AUTH_SECRET, c.env.AUTH_URL).handler(
    c.req.raw,
  );
});
app.get("/api/organizations", async (c) => {
  if (!c.env.AUTH_SECRET || !c.env.AUTH_URL)
    return c.json({ error: "Authentication is not configured" }, 503);
  const session = await createAuth(
    c.env.DB,
    c.env.AUTH_SECRET,
    c.env.AUTH_URL,
  ).api.getSession({ headers: c.req.raw.headers });
  if (!session) return c.json({ error: "Authentication required" }, 401);
  const rows = await c.env.DB.prepare(
    "SELECT o.id,o.name FROM organizations o JOIN auth_memberships m ON m.org_id=o.id WHERE m.user_id=?",
  )
    .bind(session.user.id)
    .all();
  return c.json(rows.results);
});
app.post("/api/organizations", async (c) => {
  if (!c.env.AUTH_SECRET || !c.env.AUTH_URL)
    return c.json({ error: "Authentication is not configured" }, 503);
  const session = await createAuth(
    c.env.DB,
    c.env.AUTH_SECRET,
    c.env.AUTH_URL,
  ).api.getSession({ headers: c.req.raw.headers });
  if (!session) return c.json({ error: "Authentication required" }, 401);
  const d = z
    .object({ name: z.string().min(1).max(200) })
    .parse(await c.req.json());
  const org = id();
  await c.env.DB.batch([
    c.env.DB.prepare("INSERT INTO organizations(id,name) VALUES(?,?)").bind(
      org,
      d.name,
    ),
    c.env.DB.prepare("INSERT INTO auth_memberships VALUES(?,?,?)").bind(
      org,
      session.user.id,
      "owner",
    ),
  ]);
  return c.json({ id: org }, 201);
});
app.post("/api/professional/access-requests", async (c) => {
  if (!c.env.AUTH_SECRET || !c.env.AUTH_URL)
    return c.json({ error: "Authentication is not configured" }, 503);
  const session = await createAuth(
    c.env.DB,
    c.env.AUTH_SECRET,
    c.env.AUTH_URL,
  ).api.getSession({ headers: c.req.raw.headers });
  if (!session) return c.json({ error: "Authentication required" }, 401);
  const d = z
    .object({ passportId: z.string(), purpose: z.string().min(10).max(1000) })
    .parse(await c.req.json());
  const b = await c.env.DB.prepare(
    "SELECT b.org_id FROM batteries b JOIN revisions r ON r.battery_id=b.id WHERE b.passport_id=? LIMIT 1",
  )
    .bind(d.passportId)
    .first<{ org_id: string }>();
  if (!b) return c.json({ error: "Not found" }, 404);
  const key = id();
  await c.env.DB.prepare(
    "INSERT INTO access_requests(id,org_id,passport_id,requester,purpose) VALUES(?,?,?,?,?)",
  )
    .bind(key, b.org_id, d.passportId, session.user.id, d.purpose)
    .run();
  return c.json({ id: key }, 201);
});
app.get("/api/professional/passports/:id", async (c) => {
  if (!c.env.AUTH_SECRET || !c.env.AUTH_URL)
    return c.json({ error: "Authentication required" }, 401);
  const session = await createAuth(
    c.env.DB,
    c.env.AUTH_SECRET,
    c.env.AUTH_URL,
  ).api.getSession({ headers: c.req.raw.headers });
  if (!session) return c.json({ error: "Authentication required" }, 401);
  const purpose = c.req.query("purpose") || "";
  const grants = await c.env.DB.prepare(
    "SELECT g.fields FROM access_grants g JOIN access_requests r ON r.id=g.request_id WHERE r.passport_id=? AND g.requester=? AND g.purpose=? AND g.revoked_at IS NULL AND g.expires_at>?",
  )
    .bind(c.req.param("id"), session.user.id, purpose, new Date().toISOString())
    .all<{ fields: string }>();
  if (!grants.results.length) return c.json({ error: "No active grant" }, 403);
  const allowed = new Set(
    grants.results.flatMap((g) => JSON.parse(g.fields) as string[]),
  );
  const rows = await c.env.DB.prepare(
    "SELECT v.field,v.value FROM restricted_values v JOIN batteries b ON b.model_id=v.model_id AND b.org_id=v.org_id WHERE b.passport_id=?",
  )
    .bind(c.req.param("id"))
    .all<{ field: string; value: string }>();
  return c.json(
    Object.fromEntries(
      rows.results
        .filter((r) => allowed.has(r.field))
        .map((r) => [r.field, JSON.parse(r.value)]),
    ),
    200,
    { "Cache-Control": "private, no-store" },
  );
});
app.use("/api/v1/*", async (c, next) => {
  if (
    !["GET", "HEAD"].includes(c.req.method) &&
    !c.req.header("Authorization")
  ) {
    if (
      !c.env.AUTH_URL ||
      c.req.header("Origin") !== new URL(c.env.AUTH_URL).origin
    )
      return c.json({ error: "Invalid origin" }, 403);
  }

  if (c.req.path.startsWith("/api/v1/public/")) return next();
  const token = c.req.header("Authorization")?.replace(/^Bearer /, "");
  if (token) {
    const key = await c.env.DB.prepare(
      "SELECT org_id,scope FROM credentials WHERE hash=? AND revoked=0",
    )
      .bind(await hash(token))
      .first<{ org_id: string; scope: string }>();
    if (!key) return c.json({ error: "Invalid credential" }, 401);
    c.set("org", key.org_id);
    c.set("role", key.scope === "*" ? "owner" : key.scope);
    c.set("actor", "api-key");
  } else {
    if (!c.env.AUTH_SECRET || !c.env.AUTH_URL)
      return c.json({ error: "Authentication required" }, 401);
    const session = await createAuth(
      c.env.DB,
      c.env.AUTH_SECRET,
      c.env.AUTH_URL,
    ).api.getSession({ headers: c.req.raw.headers });
    if (!session) return c.json({ error: "Authentication required" }, 401);
    const membership = await c.env.DB.prepare(
      "SELECT org_id,role FROM auth_memberships WHERE user_id=? AND org_id=?",
    )
      .bind(session.user.id, c.req.header("X-Organization-ID") || "")
      .first<{ org_id: string; role: string }>();
    if (!membership)
      return c.json({ error: "Organization membership required" }, 403);
    c.set("org", membership.org_id);
    c.set("role", membership.role);
    c.set("actor", session.user.id);
  }
  const window = Math.floor(Date.now() / 60000);
  const rate = await c.env.DB.prepare(
    "INSERT INTO rate_windows(key,count,window) VALUES(?,1,?) ON CONFLICT(key) DO UPDATE SET count=CASE WHEN window=excluded.window THEN count+1 ELSE 1 END,window=excluded.window RETURNING count",
  )
    .bind(c.get("org"), window)
    .first<{ count: number }>();
  if ((rate?.count || 0) > 600)
    return c.json({ error: "Rate limit exceeded" }, 429);
  const role = c.get("role");
  if (c.req.method !== "GET" && role !== "owner") {
    const path = c.req.path;
    const allowed =
      (role === "operations" &&
        !path.includes("/credentials") &&
        !path.includes("/grants") &&
        !path.includes("/approve") &&
        !path.includes("/restricted") &&
        !path.includes("/review") &&
        !path.includes("/applicability")) ||
      (role === "reviewer" &&
        (path.includes("/grants") ||
          path.includes("/approve") ||
          path.includes("/restricted") ||
          path.includes("/applicability") ||
          path.includes("/publish") ||
          path.includes("/validate") ||
          path.includes("/review")));
    if (!allowed) return c.json({ error: "Permission denied" }, 403);
  }
  await next();
  if (c.req.method !== "GET" && c.res.ok)
    await c.env.DB.prepare("INSERT INTO audit(id,org_id,action) VALUES(?,?,?)")
      .bind(
        id(),
        c.get("org"),
        c.get("actor") + " " + c.req.method + " " + c.req.path,
      )
      .run();
});
app.get("/api/v1/overview", async (c) => {
  const org = c.get("org");
  const [
    models,
    shipments,
    batteries,
    revisions,
    labels,
    rehearsals,
    events,
    access_requests,
  ] = await Promise.all(
    [
      "models",
      "shipments",
      "batteries",
      "revisions",
      "labels",
      "rehearsals",
      "events",
      "access_requests",
    ].map(async (t) =>
      t === "models"
        ? {
            results: await drizzle(c.env.DB)
              .select()
              .from(modelTable)
              .where(eq(modelTable.org_id, org))
              .all(),
          }
        : c.env.DB.prepare("SELECT * FROM " + t + " WHERE org_id=?")
            .bind(org)
            .all(),
    ),
  );
  const bs = batteries.results as Record<string, string>[];
  const ms = models.results as Record<string, string>[];
  const today = new Date().toISOString().slice(0, 10);
  const shipmentRows = shipments.results as Record<string, string>[];
  const findings = bs.map((b) => ({
    id: b.id,
    ...assess(
      JSON.parse(ms.find((m) => m.id === b.model_id)?.data || "{}"),
      { ...JSON.parse(b.data), passportId: b.passport_id },
      today,
      shipmentRows.find((s) => s.id === b.shipment_id)?.target_date || today,
    ),
  }));
  return c.json({
    models: ms,
    shipments: shipments.results,
    batteries: bs,
    revisions: revisions.results,
    labels: labels.results,
    rehearsals: rehearsals.results,
    events: events.results,
    accessRequests: access_requests.results,
    findings,
  });
});
app.get("/api/v1/rulesets", (c) => c.json({ ruleset, fields }));
app.post("/api/v1/models", async (c) => {
  const d = z
    .object({
      name: z.string().min(1),
      manufacturer: z.string().min(1),
      chemistry: z.string().min(1),
      capacityWh: z.number().positive(),
    })
    .parse(await c.req.json());
  const key = id();
  await c.env.DB.prepare(
    "INSERT INTO models(id,org_id,name,data) VALUES(?,?,?,?)",
  )
    .bind(key, c.get("org"), d.name, JSON.stringify(d))
    .run();
  return c.json({ id: key }, 201);
});
app.post("/api/v1/shipments", async (c) => {
  const d = z
    .object({
      reference: z.string().min(1),
      market: z.string().min(1),
      target_date: z.string().min(1),
    })
    .parse(await c.req.json());
  const key = id();
  await c.env.DB.prepare("INSERT INTO shipments VALUES(?,?,?,?,?)")
    .bind(key, c.get("org"), d.reference, d.market, d.target_date)
    .run();
  return c.json({ id: key }, 201);
});
app.post("/api/v1/imports/preview", async (c) => {
  const d = z
    .object({
      rows: z
        .array(
          z.object({
            serial: z.string().min(1),
            issuer: z.string().min(1),
            modelId: z.string(),
            productionDate: z.string().optional(),
            shipmentId: z.string().optional(),
          }),
        )
        .max(5000),
    })
    .parse(await c.req.json());
  const org = c.get("org");
  const models = await c.env.DB.prepare("SELECT id FROM models WHERE org_id=?")
    .bind(org)
    .all<{ id: string }>();
  const shipments = await c.env.DB.prepare(
    "SELECT id FROM shipments WHERE org_id=?",
  )
    .bind(org)
    .all<{ id: string }>();
  const existing = await c.env.DB.prepare(
    "SELECT issuer,serial FROM batteries WHERE org_id=?",
  )
    .bind(org)
    .all<{ issuer: string; serial: string }>();
  const seen = new Set(
    existing.results.map((b) => JSON.stringify([b.issuer, b.serial])),
  );
  const rows = d.rows.map((r, i) => {
    const k = JSON.stringify([r.issuer, r.serial]);
    const error = seen.has(k)
      ? "Duplicate serial"
      : !models.results.some((m) => m.id === r.modelId)
        ? "Unknown model"
        : r.shipmentId && !shipments.results.some((s) => s.id === r.shipmentId)
          ? "Unknown shipment"
          : null;
    seen.add(k);
    return { ...r, row: i + 1, error };
  });
  return c.json({ rows });
});
app.post("/api/v1/imports/commit", async (c) => {
  const body = await c.req.json<{
    rows: Record<string, string>[];
    partial?: boolean;
  }>();
  const org = c.get("org");
  const digest = await hash(JSON.stringify(body.rows));
  const prior = await c.env.DB.prepare(
    "SELECT result FROM imports WHERE org_id=? AND hash=?",
  )
    .bind(org, digest)
    .first<{ result: string }>();
  if (prior) return c.json(JSON.parse(prior.result));
  const res = await app.request(
    "/api/v1/imports/preview",
    {
      method: "POST",
      headers: {
        ...(c.req.header("Authorization")
          ? { Authorization: c.req.header("Authorization")! }
          : {}),
        ...(c.req.header("Cookie") ? { Cookie: c.req.header("Cookie")! } : {}),
        "X-Organization-ID": org,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ rows: body.rows }),
    },
    c.env,
  );
  const preview = (await res.json()) as {
    rows: {
      serial: string;
      issuer: string;
      modelId: string;
      productionDate?: string;
      shipmentId?: string;
      error: string | null;
    }[];
  };
  if (!preview.rows || (!body.partial && preview.rows.some((r) => r.error)))
    return c.json({ error: "Invalid rows" }, 400);
  const valid = preview.rows.filter((r) => !r.error);
  const result = {
    imported: valid.length,
    skipped: preview.rows.length - valid.length,
  };
  const stmts = valid.map((r) =>
    c.env.DB.prepare("INSERT INTO batteries VALUES(?,?,?,?,?,?,?,?)").bind(
      id(),
      org,
      r.modelId,
      r.shipmentId || null,
      r.issuer,
      r.serial,
      JSON.stringify({ productionDate: r.productionDate || null }),
      id(),
    ),
  );
  stmts.push(
    c.env.DB.prepare("INSERT INTO imports VALUES(?,?,?,?)").bind(
      id(),
      org,
      digest,
      JSON.stringify(result),
    ),
  );
  await c.env.DB.batch(stmts);
  return c.json(result);
});
app.put("/api/v1/batteries/:id", async (c) => {
  const d = z
    .object({ productionDate: z.iso.date().nullable() })
    .parse(await c.req.json());
  const r = await c.env.DB.prepare(
    "UPDATE batteries SET data=? WHERE id=? AND org_id=?",
  )
    .bind(JSON.stringify(d), c.req.param("id"), c.get("org"))
    .run();
  if (!r.meta.changes) return c.json({ error: "Not found" }, 404);
  return c.json({ ok: true });
});
async function updateModel(
  db: D1Database,
  org: string,
  key: string,
  data: string,
  name?: string,
) {
  return db.batch([
    db
      .prepare(
        "INSERT OR IGNORE INTO model_versions(id,org_id,model_id,version,data) SELECT ?,org_id,id,version,data FROM models WHERE id=? AND org_id=?",
      )
      .bind(id(), key, org),
    name === undefined
      ? db
          .prepare(
            "UPDATE models SET data=?,version=version+1 WHERE id=? AND org_id=?",
          )
          .bind(data, key, org)
      : db
          .prepare(
            "UPDATE models SET data=?,name=?,version=version+1 WHERE id=? AND org_id=?",
          )
          .bind(data, name, key, org),
  ]);
}
app.get("/api/v1/models/:id/versions", async (c) => {
  const rows = await c.env.DB.prepare(
    "SELECT version,data,created_at FROM model_versions WHERE model_id=? AND org_id=? ORDER BY version DESC",
  )
    .bind(c.req.param("id"), c.get("org"))
    .all();
  return c.json(rows.results);
});
app.put("/api/v1/models/:id", async (c) => {
  const d = z
    .object({
      name: z.string().min(1),
      manufacturer: z.string().min(1),
      chemistry: z.string().min(1),
      capacityWh: z.number().positive(),
    })
    .parse(await c.req.json());
  const prior = await c.env.DB.prepare(
    "SELECT data FROM models WHERE id=? AND org_id=?",
  )
    .bind(c.req.param("id"), c.get("org"))
    .first<{ data: string }>();
  if (!prior) return c.json({ error: "Not found" }, 404);
  const result = await updateModel(
    c.env.DB,
    c.get("org"),
    c.req.param("id"),
    JSON.stringify({ ...JSON.parse(prior.data), ...d }),
    d.name,
  );
  if (!result[1].meta.changes) return c.json({ error: "Not found" }, 404);
  return c.json({ ok: true });
});
app.put("/api/v1/models/:id/applicability", async (c) => {
  if (!["owner", "reviewer"].includes(c.get("role")))
    return c.json({ error: "Reviewer permission required" }, 403);
  const d = z
    .object({
      field: z.string(),
      applies: z.boolean(),
      reason: z.string().min(10).max(2000),
    })
    .parse(await c.req.json());
  if (
    !fields.some(
      (f) =>
        f.id === d.field &&
        (f.status === "conditional" || f.status === "unresolved"),
    )
  )
    return c.json({ error: "Not a conditional field" }, 400);
  const row = await c.env.DB.prepare(
    "SELECT data FROM models WHERE id=? AND org_id=?",
  )
    .bind(c.req.param("id"), c.get("org"))
    .first<{ data: string }>();
  if (!row) return c.json({ error: "Not found" }, 404);
  const data = JSON.parse(row.data);
  data.applicability = {
    ...data.applicability,
    [d.field]: {
      applies: d.applies,
      reason: d.reason,
      reviewer: c.get("actor"),
      date: new Date().toISOString(),
    },
  };
  await updateModel(
    c.env.DB,
    c.get("org"),
    c.req.param("id"),
    JSON.stringify(data),
  );
  return c.json({ ok: true });
});
app.put("/api/v1/models/:id/fields", async (c) => {
  const d = z
    .object({
      field: z.string(),
      value: z.union([z.string().max(10000), z.number(), z.null()]),
    })
    .parse(await c.req.json());
  const field = fields.find(
    (f) => f.id === d.field && f.level === "model" && f.access === "public",
  );
  if (!field) return c.json({ error: "Unknown public model field" }, 400);
  if (
    d.value !== null &&
    (field.type === "number"
      ? typeof d.value !== "number"
      : typeof d.value !== "string")
  )
    return c.json({ error: "Invalid field type" }, 400);
  const row = await c.env.DB.prepare(
    "SELECT data FROM models WHERE id=? AND org_id=?",
  )
    .bind(c.req.param("id"), c.get("org"))
    .first<{ data: string }>();
  if (!row) return c.json({ error: "Not found" }, 404);
  const data = { ...JSON.parse(row.data), [d.field]: d.value };
  await updateModel(
    c.env.DB,
    c.get("org"),
    c.req.param("id"),
    JSON.stringify(data),
  );
  return c.json({ ok: true });
});
app.post("/api/v1/shipments/:id/validate", async (c) => {
  const org = c.get("org");
  const sid = c.req.param("id");
  const rows = await c.env.DB.prepare(
    "SELECT b.*,m.data AS model FROM batteries b JOIN models m ON m.id=b.model_id WHERE b.org_id=? AND m.org_id=? AND b.shipment_id=?",
  )
    .bind(org, org, sid)
    .all<Record<string, string>>();
  const shipment = await c.env.DB.prepare(
    "SELECT target_date FROM shipments WHERE id=? AND org_id=?",
  )
    .bind(sid, org)
    .first<{ target_date: string }>();
  if (!shipment) return c.json({ error: "Not found" }, 404);
  const inputs = rows.results;
  const findings = inputs.map((b) => ({
    batteryId: b.id,
    ...assess(
      JSON.parse(b.model),
      { ...JSON.parse(b.data), passportId: b.passport_id },
      new Date().toISOString().slice(0, 10),
      shipment.target_date,
    ),
  }));
  const key = id();
  await c.env.DB.prepare(
    "INSERT INTO assessments(id,org_id,shipment_id,ruleset,inputs,findings) VALUES(?,?,?,?,?,?)",
  )
    .bind(
      key,
      org,
      sid,
      ruleset,
      JSON.stringify(inputs),
      JSON.stringify(findings),
    )
    .run();
  return c.json({ id: key, findings });
});
async function publicationContent(
  db: D1Database,
  org: string,
  passport: string,
) {
  const b = await db
    .prepare(
      "SELECT b.*,m.data AS model FROM batteries b JOIN models m ON m.id=b.model_id WHERE b.org_id=? AND m.org_id=? AND b.passport_id=?",
    )
    .bind(org, org, passport)
    .first<Record<string, string>>();
  if (!b) return null;
  const model = JSON.parse(b.model),
    unit = JSON.parse(b.data);
  const assessment = assess(
    model,
    { ...unit, passportId: b.passport_id },
    new Date().toISOString().slice(0, 10),
  );
  if (assessment.findings.some((f) => f.severity === "blocking"))
    return { battery: b, assessment, snapshot: null };
  const snapshot = serializePublicSnapshot({
    passportId: b.passport_id,
    serial: b.serial,
    model: {
      name: model.name,
      manufacturer: model.manufacturer,
      chemistry: model.chemistry,
      capacityWh: model.capacityWh,
    },
    productionDate: unit.productionDate,
    ruleset,
    schemaVersion: "1",
    specifications: publicSpecifications(model),
  });
  return { battery: b, assessment, snapshot };
}
app.post("/api/v1/passports/:id/review", async (c) => {
  const d = z
    .object({ acknowledgeUnresolved: z.literal(true) })
    .parse(await c.req.json());
  const content = await publicationContent(
    c.env.DB,
    c.get("org"),
    c.req.param("id"),
  );
  if (!content) return c.json({ error: "Not found" }, 404);
  if (!content.snapshot)
    return c.json(
      { error: "Blocking findings", findings: content.assessment.findings },
      422,
    );
  await c.env.DB.prepare(
    "INSERT OR IGNORE INTO publication_reviews(id,org_id,battery_id,content_hash,reviewer) VALUES(?,?,?,?,?)",
  )
    .bind(
      id(),
      c.get("org"),
      content.battery.id,
      await hash(content.snapshot),
      c.get("actor"),
    )
    .run();
  return c.json({ ok: true });
});
app.post("/api/v1/passports/:id/publish", async (c) => {
  const org = c.get("org");
  const content = await publicationContent(c.env.DB, org, c.req.param("id"));
  if (!content) return c.json({ error: "Not found" }, 404);
  if (!content.snapshot)
    return c.json(
      { error: "Blocking findings", findings: content.assessment.findings },
      422,
    );
  const { battery: b, snapshot } = content;
  const review = await c.env.DB.prepare(
    "SELECT id FROM publication_reviews WHERE org_id=? AND battery_id=? AND content_hash=?",
  )
    .bind(org, b.id, await hash(snapshot))
    .first();
  if (!review)
    return c.json({ error: "Internal review required for this snapshot" }, 409);
  const key = id();
  await c.env.DB.prepare(
    "INSERT INTO revisions(id,org_id,battery_id,snapshot,hash) VALUES(?,?,?,?,?)",
  )
    .bind(key, org, b.id, snapshot, await hash(snapshot))
    .run();
  return c.json({ id: key });
});
app.get("/api/v1/public/passports/:id", async (c) => {
  const r = await c.env.DB.prepare(
    "SELECT r.snapshot,r.hash,r.id,r.published_at,r.org_id FROM revisions r JOIN batteries b ON b.id=r.battery_id WHERE b.passport_id=? ORDER BY r.rowid DESC LIMIT 1",
  )
    .bind(c.req.param("id"))
    .first<{
      snapshot: string;
      hash: string;
      id: string;
      published_at: string;
      org_id: string;
    }>();
  if (!r) return c.json({ error: "Not found" }, 404);
  return c.json({
    ...JSON.parse(r.snapshot),
    revision: r.id,
    hash: r.hash,
    publishedAt: r.published_at,
    fictional: r.org_id === "demo",
  });
});
app.get("/api/v1/public/passports/:id/history", async (c) => {
  const rows = await c.env.DB.prepare(
    "SELECT r.id,r.hash,r.published_at FROM revisions r JOIN batteries b ON b.id=r.battery_id WHERE b.passport_id=? ORDER BY r.rowid DESC",
  )
    .bind(c.req.param("id"))
    .all();
  return rows.results.length
    ? c.json(rows.results)
    : c.json({ error: "Not found" }, 404);
});
app.post("/api/v1/registry/rehearsals", async (c) => {
  const d = z
    .object({ passportId: z.string(), scenario: z.string().optional() })
    .parse(await c.req.json());
  const b = await c.env.DB.prepare(
    "SELECT id FROM batteries WHERE org_id=? AND passport_id=?",
  )
    .bind(c.get("org"), d.passportId)
    .first();
  if (!b) return c.json({ error: "Not found" }, 404);
  const adapter = new MockRegistryAdapter(),
    payload = adapter.prepare(d.passportId),
    response = await adapter.submit(payload, d.scenario),
    key = id();
  await c.env.DB.prepare(
    "INSERT INTO rehearsals(id,org_id,passport_id,payload,response) VALUES(?,?,?,?,?)",
  )
    .bind(
      key,
      c.get("org"),
      d.passportId,
      JSON.stringify(payload),
      JSON.stringify(response),
    )
    .run();
  return c.json({ id: key, response });
});
app.post("/api/v1/labels/:id", async (c) => {
  const b = await c.env.DB.prepare(
    "SELECT b.passport_id FROM batteries b JOIN revisions r ON r.battery_id=b.id WHERE b.org_id=? AND b.passport_id=?",
  )
    .bind(c.get("org"), c.req.param("id"))
    .first();
  if (!b) return c.json({ error: "Not found" }, 404);
  await c.env.DB.prepare(
    "INSERT INTO labels(id,org_id,passport_id) VALUES(?,?,?)",
  )
    .bind(id(), c.get("org"), c.req.param("id"))
    .run();
  return c.json({ ok: true });
});
app.post("/api/v1/lifecycle/events", async (c) => {
  const d = z
    .object({
      passportId: z.string(),
      type: z.enum([
        "Service",
        "Repair",
        "Resale",
        "Recycling",
        "Remanufacture",
      ]),
      description: z.string().min(1),
    })
    .parse(await c.req.json());
  const b = await c.env.DB.prepare(
    "SELECT id FROM batteries WHERE org_id=? AND passport_id=?",
  )
    .bind(c.get("org"), d.passportId)
    .first<{ id: string }>();
  if (!b) return c.json({ error: "Not found" }, 404);
  await c.env.DB.prepare(
    "INSERT INTO events(id,org_id,battery_id,type,description) VALUES(?,?,?,?,?)",
  )
    .bind(id(), c.get("org"), b.id, d.type, d.description)
    .run();
  return c.json({ ok: true });
});
app.post("/api/v1/access-requests", async (c) => {
  const d = z
    .object({
      passportId: z.string(),
      requester: z.string().min(1),
      purpose: z.string().min(1),
    })
    .parse(await c.req.json());
  const b = await c.env.DB.prepare(
    "SELECT org_id FROM batteries WHERE passport_id=?",
  )
    .bind(d.passportId)
    .first<{ org_id: string }>();
  if (!b || b.org_id !== c.get("org"))
    return c.json({ error: "Not found" }, 404);
  await c.env.DB.prepare(
    "INSERT INTO access_requests(id,org_id,passport_id,requester,purpose) VALUES(?,?,?,?,?)",
  )
    .bind(id(), b.org_id, d.passportId, d.requester, d.purpose)
    .run();
  return c.json({ ok: true });
});
app.get("/api/v1/organization", async (c) =>
  c.json(
    await c.env.DB.prepare("SELECT id,name FROM organizations WHERE id=?")
      .bind(c.get("org"))
      .first(),
  ),
);
app.put("/api/v1/organization", async (c) => {
  const d = z
    .object({ name: z.string().min(1).max(200) })
    .parse(await c.req.json());
  await c.env.DB.prepare("UPDATE organizations SET name=? WHERE id=?")
    .bind(d.name, c.get("org"))
    .run();
  return c.json({ ok: true });
});
app.get("/api/v1/credentials", async (c) =>
  c.get("role") !== "owner"
    ? c.json({ error: "Forbidden" }, 403)
    : c.json(
        (
          await c.env.DB.prepare(
            "SELECT id,scope,revoked FROM credentials WHERE org_id=?",
          )
            .bind(c.get("org"))
            .all()
        ).results,
      ),
);
app.post("/api/v1/credentials", async (c) => {
  const d = z
    .object({ scope: z.enum(["operations", "reviewer"]) })
    .parse(await c.req.json());
  const token = crypto.randomUUID() + crypto.randomUUID(),
    key = id();
  await c.env.DB.prepare(
    "INSERT INTO credentials(id,org_id,hash,scope) VALUES(?,?,?,?)",
  )
    .bind(key, c.get("org"), await hash(token), d.scope)
    .run();
  return c.json({ id: key, token }, 201);
});
app.post("/api/v1/credentials/:id/revoke", async (c) => {
  const r = await c.env.DB.prepare(
    "UPDATE credentials SET revoked=1 WHERE id=? AND org_id=?",
  )
    .bind(c.req.param("id"), c.get("org"))
    .run();
  return r.meta.changes
    ? c.json({ ok: true })
    : c.json({ error: "Not found" }, 404);
});
app.post("/api/v1/invitations", async (c) => {
  const d = z
    .object({ email: z.email(), role: z.enum(["operations", "reviewer"]) })
    .parse(await c.req.json());
  const token = crypto.randomUUID() + crypto.randomUUID(),
    key = id();
  await c.env.DB.prepare(
    "INSERT INTO invitations(id,org_id,email,role,token_hash,expires_at) VALUES(?,?,?,?,?,?)",
  )
    .bind(
      key,
      c.get("org"),
      d.email.toLowerCase(),
      d.role,
      await hash(token),
      new Date(Date.now() + 7 * 86400000).toISOString(),
    )
    .run();
  return c.json({ id: key, token }, 201);
});
app.post("/api/invitations/accept", async (c) => {
  if (!c.env.AUTH_SECRET || !c.env.AUTH_URL)
    return c.json({ error: "Authentication required" }, 401);
  const session = await createAuth(
    c.env.DB,
    c.env.AUTH_SECRET,
    c.env.AUTH_URL,
  ).api.getSession({ headers: c.req.raw.headers });
  if (!session) return c.json({ error: "Authentication required" }, 401);
  const d = z.object({ token: z.string() }).parse(await c.req.json());
  const invite = await c.env.DB.prepare(
    "SELECT id,org_id,role FROM invitations WHERE token_hash=? AND email=? AND expires_at>? AND accepted_at IS NULL",
  )
    .bind(
      await hash(d.token),
      session.user.email.toLowerCase(),
      new Date().toISOString(),
    )
    .first<{ id: string; org_id: string; role: string }>();
  if (!invite) return c.json({ error: "Invitation unavailable" }, 404);
  await c.env.DB.batch([
    c.env.DB.prepare("INSERT INTO auth_memberships VALUES(?,?,?)").bind(
      invite.org_id,
      session.user.id,
      invite.role,
    ),
    c.env.DB.prepare(
      "UPDATE invitations SET accepted_at=? WHERE id=? AND accepted_at IS NULL",
    ).bind(new Date().toISOString(), invite.id),
  ]);
  return c.json({ id: invite.org_id });
});
app.put("/api/v1/models/:id/restricted", async (c) => {
  const d = z
    .object({
      field: z.enum([
        "repairDocumentation",
        "dismantlingInstructions",
        "composition",
      ]),
      value: z.string().min(1).max(10000),
    })
    .parse(await c.req.json());
  const model = await c.env.DB.prepare(
    "SELECT id FROM models WHERE id=? AND org_id=?",
  )
    .bind(c.req.param("id"), c.get("org"))
    .first();
  if (!model) return c.json({ error: "Not found" }, 404);
  await c.env.DB.prepare(
    "INSERT INTO restricted_values(id,org_id,model_id,field,value) VALUES(?,?,?,?,?) ON CONFLICT(model_id,field) DO UPDATE SET value=excluded.value",
  )
    .bind(
      id(),
      c.get("org"),
      c.req.param("id"),
      d.field,
      JSON.stringify(d.value),
    )
    .run();
  return c.json({ ok: true });
});
app.get("/api/v1/evidence", async (c) =>
  c.json(
    (
      await c.env.DB.prepare(
        "SELECT id,filename,content_type,hash,model_id,battery_id,classification,verification,version,created_at FROM evidence WHERE org_id=?",
      )
        .bind(c.get("org"))
        .all()
    ).results,
  ),
);
app.post("/api/v1/evidence", async (c) => {
  const length = Number(c.req.header("Content-Length") || 0);
  if (length > 6_000_000) return c.json({ error: "File too large" }, 413);
  const form = await c.req.formData();
  const file = form.get("file");
  if (
    !(file instanceof File) ||
    file.size > 5_000_000 ||
    !["application/pdf", "text/plain", "image/png", "image/jpeg"].includes(
      file.type,
    )
  )
    return c.json({ error: "Unsupported file or size" }, 400);
  const modelId = String(form.get("modelId") || "");
  if (
    !(await c.env.DB.prepare("SELECT id FROM models WHERE id=? AND org_id=?")
      .bind(modelId, c.get("org"))
      .first())
  )
    return c.json({ error: "Unknown model" }, 404);
  const key = id(),
    bytes = await file.arrayBuffer();
  const digest = Array.from(
    new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)),
  )
    .map((n) => n.toString(16).padStart(2, "0"))
    .join("");
  const objectKey = c.get("org") + "/" + key;
  await c.env.FILES.put(objectKey, bytes);
  try {
    await c.env.DB.prepare(
      "INSERT INTO evidence(id,org_id,object_key,filename,content_type,hash,model_id,classification,version) VALUES(?,?,?,?,?,?,?,?,?)",
    )
      .bind(
        key,
        c.get("org"),
        objectKey,
        file.name,
        file.type,
        digest,
        modelId,
        "restricted",
        String(form.get("version") || "1"),
      )
      .run();
  } catch (e) {
    await c.env.FILES.delete(objectKey);
    throw e;
  }
  return c.json({ id: key }, 201);
});
app.get("/api/v1/evidence/:id", async (c) => {
  const row = await c.env.DB.prepare(
    "SELECT object_key,filename FROM evidence WHERE id=? AND org_id=?",
  )
    .bind(c.req.param("id"), c.get("org"))
    .first<{ object_key: string; filename: string }>();
  if (!row) return c.json({ error: "Not found" }, 404);
  const object = await c.env.FILES.get(row.object_key);
  if (!object) return c.json({ error: "Not found" }, 404);
  return new Response(object.body, {
    headers: {
      "Content-Type": "application/octet-stream",
      "Content-Disposition":
        "attachment; filename*=UTF-8''" + encodeURIComponent(row.filename),
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
});
app.get("/api/v1/audit", async (c) =>
  c.json(
    (
      await c.env.DB.prepare(
        "SELECT * FROM audit WHERE org_id=? ORDER BY created_at DESC LIMIT 1000",
      )
        .bind(c.get("org"))
        .all()
    ).results,
  ),
);
app.post("/api/v1/access-requests/:id/approve", async (c) => {
  const d = z
    .object({
      fields: z
        .array(
          z.enum([
            "repairDocumentation",
            "dismantlingInstructions",
            "composition",
          ]),
        )
        .min(1),
      expiresAt: z.iso.datetime(),
      entitlementVerified: z.literal(true),
    })
    .parse(await c.req.json());
  if (Date.parse(d.expiresAt) <= Date.now())
    return c.json({ error: "Expiry must be in the future" }, 400);
  const r = await c.env.DB.prepare(
    "SELECT * FROM access_requests WHERE id=? AND org_id=? AND status=?",
  )
    .bind(c.req.param("id"), c.get("org"), "pending")
    .first<{ id: string; requester: string; purpose: string }>();
  if (!r) return c.json({ error: "Request unavailable" }, 404);
  const key = id();
  await c.env.DB.batch([
    c.env.DB.prepare(
      "INSERT INTO access_grants(id,org_id,request_id,requester,purpose,fields,expires_at,verified_by) VALUES(?,?,?,?,?,?,?,?)",
    ).bind(
      key,
      c.get("org"),
      r.id,
      r.requester,
      r.purpose,
      JSON.stringify(d.fields),
      d.expiresAt,
      c.get("actor"),
    ),
    c.env.DB.prepare(
      "UPDATE access_requests SET status=? WHERE id=? AND org_id=?",
    ).bind("approved", r.id, c.get("org")),
  ]);
  return c.json({ id: key });
});
app.post("/api/v1/grants/:id/revoke", async (c) => {
  const r = await c.env.DB.prepare(
    "UPDATE access_grants SET revoked_at=? WHERE id=? AND org_id=? AND revoked_at IS NULL",
  )
    .bind(new Date().toISOString(), c.req.param("id"), c.get("org"))
    .run();
  return r.meta.changes
    ? c.json({ ok: true })
    : c.json({ error: "Not found" }, 404);
});
app.get("/api/v1/grants", async (c) =>
  c.json(
    (
      await c.env.DB.prepare("SELECT * FROM access_grants WHERE org_id=?")
        .bind(c.get("org"))
        .all()
    ).results,
  ),
);
app.all("*", (c) => c.env.ASSETS.fetch(c.req.raw));
export default {
  fetch: app.fetch,
  async scheduled(_controller: ScheduledController, env: Env) {
    await env.DB.batch([
      env.DB.prepare("DELETE FROM auth_sessions WHERE expires_at < ?").bind(
        Math.floor(Date.now() / 1000),
      ),
      env.DB.prepare("DELETE FROM rate_windows WHERE window < ?").bind(
        Math.floor(Date.now() / 60000) - 60,
      ),
    ]);
  },
};
