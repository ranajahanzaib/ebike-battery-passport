# PackPassport

PackPassport is an API-first workspace for managing digital passports for light means of transport batteries. It brings together inventory imports, shipment assessments, passport publication, QR labels, evidence, and simulated registry submissions.

The application is under active development. The regulatory catalog and security controls require independent review before production use. Readiness findings do not constitute legal certification or guarantee market access.

![PackPassport operations overview showing fictional battery inventory and shipment readiness](docs/screenshots/overview.png)

_Operations overview using the local fictional seed dataset._

## Features

- Organization workspaces and session authentication
- Battery models, individual batteries, and shipment assessments
- CSV mapping, dry runs, duplicate detection, and imports
- Versioned public passport snapshots and QR label exports
- Private evidence storage and time-limited access grants
- Lifecycle records, audit events, and simulated registry responses

Registry rehearsals are simulations. No official registry registration is performed.

## Import workbench

Upload a CSV, map its columns, and run a dry run to inspect duplicate and validation findings before confirming an import. The preview below uses the included fictional fixture.

![CSV import dry-run review](docs/screenshots/import.png)

### Shipment workspace

Review destination, market date, and readiness for each shipment, then open validation or export findings.

![Shipment workspace with fictional shipments](docs/screenshots/shipments.png)

## Local development

Requirements are Node.js 22, pnpm 10, and a supported operating system for Wrangler.

```sh
pnpm install --frozen-lockfile
pnpm db:migrate
pnpm db:seed
pnpm dev
```

Open the Vite URL printed in the terminal. The default address is `http://localhost:3000`. The development Worker listens on port 18987.

The seed creates fictional data for 100 batteries, five models, and four shipments. It generates a random local credential in the ignored `.wrangler` directory. The development proxy uses this credential for the local workspace. The credential is not included in the browser bundle. Seed data is unsuitable for production.

To run the checks:

```sh
pnpm test
pnpm build
pnpm exec playwright install chromium
pnpm test:e2e
```

The browser tests require a seeded local database.

## Authentication and configuration

The Worker uses Better Auth with D1. Set `AUTH_URL` to the application origin and configure `AUTH_SECRET` as a secret. For local authentication, copy `.dev.vars.example` to `.dev.vars` and supply a randomly generated secret of at least 32 characters. Local development uses the seeded workspace by default.

Keep environment files, credentials, and database exports private. The example environment file contains no credentials.

## API

Versioned endpoints are available under `/api/v1`. Interactive documentation is served at `/docs`, with the OpenAPI document at `/openapi.json`. API documentation currently covers a subset of endpoints.

Authenticated API clients can use a scoped bearer credential created in organization settings. Set `PACKPASSPORT_API_KEY` in the local shell to a credential issued for the target organization.

```sh
curl -H "Authorization: Bearer $PACKPASSPORT_API_KEY" \
  https://your-instance.example/api/v1/overview
```

Published passports are available without authentication at `/p/:passportId` and `/api/v1/public/passports/:passportId`.

## Architecture

```text
React / Vite -> Hono Worker -> D1
                       |----> public passport snapshots
                       |----> mock registry adapter
                       |----> private R2 evidence
```

The pnpm workspace separates the applications, regulatory catalog, validation engine, passport schema, database schema, registry adapters, and TypeScript SDK. SHA-256 hashes support content integrity checks and do not establish source accuracy.

## Regulatory scope

The initial catalog covers a subset of LMT data points. Conditional and unresolved requirements need assessment against applicable legislation. See the [Battery Regulation](https://eur-lex.europa.eu/eli/reg/2023/1542/oj), [ESPR](https://eur-lex.europa.eu/eli/reg/2024/1781/oj), and [Commission battery passport guidance](docs/regulatory/sources.md).

## Deployment

Create a Cloudflare D1 database and private R2 bucket. Configure their bindings in `wrangler.jsonc`. Set the application origin as `AUTH_URL` and provision `AUTH_SECRET` using Wrangler's secret management.

```sh
pnpm build
pnpm exec wrangler d1 migrations apply packpassport --remote
pnpm exec wrangler deploy
```

Hosted deployment has not been verified. Review [D1 limits](https://developers.cloudflare.com/d1/platform/limits/) and [Workers pricing](https://developers.cloudflare.com/workers/platform/pricing/) for the intended workload. Preserve the public resolution hostname and passport paths when migrating. Database backups and private evidence exports are necessary for continuity.

## Limitations

The catalog has incomplete regulatory coverage. Professional entitlement verification, lifecycle responsibility transitions, full API documentation, portability exports, and comprehensive integration testing remain incomplete. Do not use the application to process confidential production data without a security review.

## License & Custom Work

[![Hire me](https://img.shields.io/badge/Open%20to%20work-work%40withrana.com-brightgreen)](mailto:work@withrana.com) [![LinkedIn](https://img.shields.io/badge/LinkedIn-workwithrana-0A66C2?style=flat&logo=linkedin&logoColor=white)](https://www.linkedin.com/in/workwithrana)
[![Upwork](https://img.shields.io/badge/Upwork-Hire%20Me-14A800?style=flat&logo=upwork&logoColor=white)](https://www.upwork.com/freelancers/~01bbcf6edb91a8df5f)
[![Contra](https://img.shields.io/badge/Contra-Hire%20Me-000000?style=flat)](https://contra.com/ranajahanzaib/)

**License:** MIT, see [LICENSE](LICENSE). Free for personal, academic, and commercial use.

**Author:** Rana Jahanzaib

**Need this built for your stack?** Email me what you’re working on: work@withrana.com
