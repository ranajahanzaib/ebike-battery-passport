import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { useForm } from "react-hook-form";
type Form = { email: string; password: string; name: string; purpose: string };
export function ProfessionalAccess() {
  const id = location.pathname.split("/")[2],
    { register, handleSubmit, getValues } = useForm<Form>();
  const [message, setMessage] = useState(""),
    [details, setDetails] = useState<unknown>(null);
  async function send(path: string, data: unknown) {
    const r = await fetch(path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
    if (!r.ok) throw Error("Request failed (" + r.status + ")");
    return r.json();
  }
  async function auth(create: boolean) {
    try {
      const d = getValues();
      await send("/api/auth/" + (create ? "sign-up/email" : "sign-in/email"), {
        name: d.name,
        email: d.email,
        password: d.password,
      });
      setMessage("Signed in");
    } catch (e) {
      setMessage(String(e));
    }
  }
  async function request(d: Form) {
    try {
      await send("/api/professional/access-requests", {
        passportId: id,
        purpose: d.purpose,
      });
      setMessage("Request submitted for review");
    } catch (e) {
      setMessage(String(e));
    }
  }
  async function view() {
    try {
      const r = await fetch(
        "/api/professional/passports/" +
          id +
          "?purpose=" +
          encodeURIComponent(getValues("purpose")),
      );
      if (!r.ok) throw Error("No active grant");
      setDetails(await r.json());
    } catch (e) {
      setMessage(String(e));
    }
  }
  return (
    <div className="public">
      <a href={"/p/" + id}>Back to passport</a>
      <h1>Professional access</h1>
      <section>
        <form className="dialog" onSubmit={handleSubmit(request)}>
          <label>
            Name for new account
            <input {...register("name")} />
          </label>
          <label>
            Email
            <input type="email" {...register("email")} />
          </label>
          <label>
            Password
            <input type="password" {...register("password")} />
          </label>
          <div className="actions">
            <button type="button" onClick={() => void auth(false)}>
              Sign in
            </button>
            <button type="button" onClick={() => void auth(true)}>
              Create account
            </button>
          </div>
          <label>
            Permitted purpose
            <textarea
              {...register("purpose", { required: true, minLength: 10 })}
            />
          </label>
          <button type="submit">Request access</button>
          <button type="button" onClick={() => void view()}>
            View granted fields
          </button>
        </form>
        {message && <p role="status">{message}</p>}
        {details !== null && <pre>{JSON.stringify(details, null, 2)}</pre>}
      </section>
    </div>
  );
}
export function PassportHistory() {
  const id = location.pathname.split("/")[2];
  const { data, error } = useQuery({
    queryKey: ["history", id],
    queryFn: async () => {
      const r = await fetch("/api/v1/public/passports/" + id + "/history");
      if (!r.ok) throw Error("Unavailable");
      return r.json() as Promise<
        { id: string; hash: string; published_at: string }[]
      >;
    },
  });
  return (
    <div className="public">
      <a href={"/p/" + id}>Back to passport</a>
      <h1>Revision history</h1>
      <section>
        {error ? (
          <p>History unavailable</p>
        ) : (
          data?.map((r) => (
            <div className="item" key={r.id}>
              <b>{r.published_at}</b>
              <code>{r.id}</code>
            </div>
          )) || <p>Loading…</p>
        )}
      </section>
    </div>
  );
}
