# MOTION website source

Public source snapshot of the MOTION storefront at [motionpouches.com](https://www.motionpouches.com), prepared December 8, 2026 for development and advertising collaboration.

This repository contains the current Next.js application, components, API routes, public media, database schema, and automated tests. It is a source reference snapshot, not a production deployment connection. Changes pushed here do not publish to the live website. Production hosting and service access are managed separately by MOTION.

## Local setup

Use Node.js 24 (see `.nvmrc`).

```sh
nvm use
npm ci
cp .env.example .env.local
npm run dev
```

Open http://localhost:3000. Configure your own local or staging services in `.env.local` as needed. Some pages and server features require Shopify, a database, or other service credentials. Copying the example file does not connect those services. Never put secret keys in variables starting with `NEXT_PUBLIC_`.

```sh
npm test
npm run build
npm run start
```

## Where to work

- `app/`: pages, layouts, and server API routes.
- `components/`: storefront UI and marketing landing pages.
- `lib/`: commerce, analytics, consent, support, and referral logic.
- `public/`: site images, videos, fonts, and other public assets.
- `supabase/`: optional support verification functions and schema.
- `tests/`: automated tests and isolated local fixtures.
- `scripts/check-setup.mjs`: offline configuration validation; reports variable names without reading local environment files or contacting services.

Advertising integrations use `NEXT_PUBLIC_GA_ID`, `NEXT_PUBLIC_GOOGLE_ADS_ID`, `NEXT_PUBLIC_META_PIXEL_ID`, `NEXT_PUBLIC_CLARITY_PROJECT_ID`, and related settings. Existing event handling and consent logic live in `lib/` and are covered by analytics tests. Obtain the correct account settings from MOTION before using a staging site with live advertising services.

## Public snapshot boundaries

Credentials, environment files, deployment metadata, private operational documents, customer exports, and previous Git history are excluded. Local asset-generation tooling is not part of this snapshot.

`lib/data/giveaway-historical-rates.json` intentionally has an empty `rates` map. Production historical order records are private and must be supplied through an authorized secure process if that feature is deployed. Historical lookups without a known record require review rather than inventing an award. Tests use fictional examples. A few production-shaped identifiers in other test fixtures have also been replaced with fictional values.

Do not use this snapshot as a production replacement without restoring the required private configuration and data, reviewing integrations, and obtaining deployment access. New changes to the live website are not automatically mirrored here.

All brand content and assets remain the property of their respective owners. Public visibility does not grant a license to reuse them outside authorized MOTION work.
