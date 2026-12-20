import { drizzleAdapter } from "@better-auth/drizzle-adapter";
import { betterAuth } from "better-auth";
import { drizzle } from "drizzle-orm/d1";
import { schema } from "../../../packages/database/src/schema";
export function createAuth(db: D1Database, secret: string, origin: string) {
  return betterAuth({
    database: drizzleAdapter(drizzle(db, { schema }), {
      provider: "sqlite",
      schema,
    }),
    secret,
    baseURL: origin,
    basePath: "/api/auth",
    emailAndPassword: { enabled: true },
    trustedOrigins: [origin],
    advanced: { useSecureCookies: origin.startsWith("https:") },
  });
}
