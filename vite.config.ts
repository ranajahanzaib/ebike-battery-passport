import tailwind from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { existsSync, readFileSync } from "node:fs";
import { defineConfig } from "vite";
const credentialFile = ".wrangler/local-credential.json";
export default defineConfig(({ command }) => {
  const token =
    command === "serve" && existsSync(credentialFile)
      ? JSON.parse(readFileSync(credentialFile, "utf8")).token
      : undefined;
  return {
    plugins: [react(), tailwind()],
    server: {
      port: 3000,
      host: "127.0.0.1",
      proxy: {
        "/api/v1": {
          target: "http://127.0.0.1:18987",
          configure(proxy) {
            proxy.on("proxyReq", (request) => {
              if (token) request.setHeader("Authorization", "Bearer " + token);
            });
          },
        },
        "/api": "http://127.0.0.1:18987",
      },
    },
  };
});
