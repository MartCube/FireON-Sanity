# FireOn-Sanity (Sanity Studio 3.2.4)

## Rules
- Reply to the user in Russian. Write code and code comments in English.
- Never commit or push. A push to `main` deploys the Studio.
- Do not change the schema or data of `magazine` / `basket`. The `app` schema may only be changed additively.
- The only dataset is the live `production`. Write to it only through a migration script: `--dry-run` first,
  then a backup (`npx sanity dataset export production backups/production-<date>.tar.gz`),
  then the real run only after the user's explicit "yes".
- Sanity stays on 3.2.x. Check APIs against types in `node_modules/sanity`, not newer docs.
- No new i18n plugins.

## Never write
`.git`, `.env*`, `node_modules`, `dist`, `schemas/docs/magazine.ts`, `schemas/docs/basket.ts`,
`schemas/docs/app.ts` (no manual edits; package manager and build output is fine)

## Risky areas (review with opus)
`migrations/**`, any script that writes to the dataset, custom Sanity input components

## Checks
`npm test` (once vitest is added), `npx sanity build`

## Docs
Spec and plan live in `../FireON/docs/superpowers/`.
