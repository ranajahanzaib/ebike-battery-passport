import React, { useState } from "react";
import { useForm } from "react-hook-form";
import { Button } from "../../../packages/ui/src/button";
type Credentials = {
  name: string;
  email: string;
  password: string;
  organization: string;
};
export function IdentityGate({ children }: { children: React.ReactNode }) {
  const [org, setOrg] = useState(localStorage.getItem("pp-org") || "");
  const [mode, setMode] = useState<"sign-in" | "sign-up">("sign-in");
  const [error, setError] = useState("");
  const { register, handleSubmit } = useForm<Credentials>();
  async function submit(d: Credentials) {
    setError("");
    try {
      const r = await fetch(
        "/api/auth/" + (mode === "sign-up" ? "sign-up/email" : "sign-in/email"),
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: d.name,
            email: d.email,
            password: d.password,
          }),
        },
      );
      if (!r.ok) throw Error("Sign-in or registration failed");
      if (mode === "sign-up") {
        const o = await fetch("/api/organizations", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name: d.organization }),
        });
        if (!o.ok) throw Error("Organization creation failed");
        const { id } = (await o.json()) as { id: string };
        localStorage.setItem("pp-org", id);
        setOrg(id);
      } else {
        setOrg("select");
      }
    } catch (e) {
      setError(String(e));
    }
  }
  async function select(d: Credentials) {
    const r = await fetch("/api/organizations");
    if (!r.ok) {
      setError("Unable to load organizations");
      return;
    }
    const list = (await r.json()) as { id: string; name: string }[];
    setOrganizations(list);
  }
  const [organizations, setOrganizations] = useState<
    { id: string; name: string }[]
  >([]);
  if (import.meta.env.DEV || (org && org !== "select")) return <>{children}</>;
  return (
    <div className="public">
      <section>
        <h1>PackPassport</h1>
        {org === "select" ? (
          <>
            <Button onClick={() => void select({} as Credentials)}>
              Load organizations
            </Button>
            {organizations.map((o) => (
              <button
                key={o.id}
                onClick={() => {
                  localStorage.setItem("pp-org", o.id);
                  setOrg(o.id);
                }}
              >
                {o.name}
              </button>
            ))}
          </>
        ) : (
          <form onSubmit={handleSubmit(submit)} className="dialog">
            <h2>{mode === "sign-in" ? "Sign in" : "Create workspace"}</h2>
            {mode === "sign-up" && (
              <>
                <label>
                  Name
                  <input {...register("name", { required: true })} />
                </label>
                <label>
                  Organization
                  <input {...register("organization", { required: true })} />
                </label>
              </>
            )}
            <label>
              Email
              <input type="email" {...register("email", { required: true })} />
            </label>
            <label>
              Password
              <input
                type="password"
                {...register("password", { required: true, minLength: 8 })}
              />
            </label>
            <Button type="submit">
              {mode === "sign-in" ? "Sign in" : "Create workspace"}
            </Button>
            <button
              type="button"
              onClick={() =>
                setMode(mode === "sign-in" ? "sign-up" : "sign-in")
              }
            >
              {mode === "sign-in" ? "Create an account" : "Sign in"}
            </button>
          </form>
        )}
        {error && <p role="alert">{error}</p>}
      </section>
    </div>
  );
}
