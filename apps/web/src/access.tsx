import { useEffect, useState } from "react";
type Api = (path: string, body?: unknown, method?: string) => Promise<any>;
export function AccessPanel({
  api,
  requests,
  onChange,
}: {
  api: Api;
  requests: any[];
  onChange: () => void;
}) {
  const [grants, setGrants] = useState<any[]>([]),
    [message, setMessage] = useState(""),
    [verified, setVerified] = useState(false);
  async function refresh() {
    try {
      setGrants(await api("grants"));
      onChange();
    } catch (e) {
      setMessage(String(e));
    }
  }
  useEffect(() => {
    void refresh();
  }, []);
  async function action(path: string, body: unknown) {
    try {
      await api(path, body);
      setMessage("Updated");
      setVerified(false);
      await refresh();
    } catch (e) {
      setMessage(String(e));
    }
  }
  return (
    <section>
      <h2>Professional access</h2>
      <p>
        Verify the requester’s entitlement and stated purpose before approving
        access.
      </p>
      <label>
        <input
          type="checkbox"
          checked={verified}
          onChange={(e) => setVerified(e.target.checked)}
        />{" "}
        I have verified entitlement for the requested purpose
      </label>
      {requests.map((r) => (
        <div className="item" key={r.id}>
          <code>{r.passport_id}</code>
          <span>
            {r.requester} · {r.purpose} · {r.status}
          </span>
          {r.status === "pending" && (
            <button
              disabled={!verified}
              onClick={() =>
                void action("access-requests/" + r.id + "/approve", {
                  fields: ["repairDocumentation"],
                  expiresAt: new Date(Date.now() + 86400000).toISOString(),
                  entitlementVerified: true,
                })
              }
            >
              Approve repair documentation for 24 hours
            </button>
          )}
        </div>
      ))}
      <h2>Grants</h2>
      {grants.map((g) => (
        <div className="item" key={g.id}>
          <code>{g.requester}</code>
          <span>
            {g.expires_at} · {g.revoked_at ? "Revoked" : "Active"}
          </span>
          {!g.revoked_at && (
            <button
              onClick={() => void action("grants/" + g.id + "/revoke", {})}
            >
              Revoke
            </button>
          )}
        </div>
      ))}
      {message && <p role="status">{message}</p>}
    </section>
  );
}
