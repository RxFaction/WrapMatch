# Verification record — December 2, 2026

Executed locally in this session:

- TypeScript type checking, including the Edge Function through its handler test import: passed.
- 47 tests across eight files: passed. Core matching/validation (16), demo lifecycle (2), actual Edge handler with a mocked REST transport (7), typed PostgreSQL storage/migration tests (9), summary extraction regressions (4), location validation (5), storage mapping (2), and migration failure/rollback/reapply checks (2).
- Vite production build: passed. OCR library emitted separately from the initial frontend bundle.
- Headless installed Chrome at 390×844: signup, Arabic display-name input with `dir=auto`, real demo matching, management fragment, reload, edit, withdrawal and deletion: passed. No page errors or horizontal overflow observed. Desktop check at 1440×1000 also passed. Review captures in ignored `test-results/`.
- Browser OCR smoke test: generated black-on-white English image, Tesseract worker/core/WASM/model initialization, recognition of Lorde and Billie Eilish, numbered-list suggestions: passed. Observed external requests were GET requests to `cdn.jsdelivr.net` and `tessdata.projectnaptha.com`. No image upload occurred. This is an engine smoke test, **not a representative Wrapped screenshot/layout test**.
- Follow-up: the supplied real English ending-summary screenshot (`IMG_1785.PNG`) was read locally in Chrome. Apply filled five artists, five songs, Emo Rap and 21,701 minutes. The browser test also checked the exact pasted OCR capture, retained truncated titles/blank song artists, and verified visible no-fields feedback without overwriting existing fields. No screenshot was uploaded or persisted by the application. Spacing recognition mistakes remain for user review.
- All 17 configured language-model URLs returned HTTP 200 to HEAD requests. The IDs are listed in README. This does not verify recognition accuracy, download integrity, or all combinations of scripts on real devices.
- npm install audit after patched pinned dependencies: zero known reported vulnerabilities.

Not verified:

- Recognition/extraction beyond the one supplied English ending-summary screenshot is untested, including separate artist/song/genre cards, multilingual, mixed-script and RTL screenshots. Manual entry works independently.
- The owner has separately reported successful live signup/database persistence, matching between two participants, and private-link access in incognito on the original JSON schema. These are owner-reported checks, not agent inspection. The typed-schema upgrade has not been deployed or verified live. Gateway forwarded-IP trust, real network concurrency, hosted RLS and Vercel deployment remain unverified by the agent.
- No real Safari/iOS/Android devices, screen-reader audit, exhaustive keyboard audit, load test, security audit, or legal-compliance certification.

Before public launch, supply owner/contact/abuse details and provider retention information, validate the full live lifecycle in a separate development project, check gateway IP trust and public REST denial, and then explicitly authorize publishing and unpause signups. No paid services or public publishing were enabled.

Follow-up: dependent location selectors and city-input review

- Added 249 country/territory entries and their regions from the pinned country-region-data 4.1.0 snapshot (MIT), plus UK constituent-country choices. No runtime location API.
- Mobile Chrome passed country-specific option changes, clearing dependent state/city values, disabled fields until parent selection, save/reload/edit persistence, malicious-city rejection, and literal text rendering of a hostile legacy city value without an image element or script execution. The full existing demo lifecycle also passed.
- Backend handler tests reject forged country/state pairs and city markup/SQL payloads. Local PostgreSQL tests deliberately bypass the app validator and bind hostile city text into JSON to confirm it remains data and does not execute SQL. Apostrophes and non-Latin city names remain valid.
- Legacy profiles can revoke contact consent without resubmitting location values under the new validation rules. Normal profile edits require listed country/region values.
- These checks supplement the original tests. The shared server validation and frontend changed together; live integration remains unverified. No public publishing was performed.

Follow-up: typed profile storage

- Added a transactional second migration; the already deployed first migration remains unchanged. Existing profile JSON is backfilled into typed text/boolean/integer/ordered-array columns and removed only after constraints pass. No production JSON profile column remains.
- Local PostgreSQL tests cover preservation of full Unicode profiles, blank optional song slots, rank order, token hashes/IDs, withdrawn status, RLS, service-role execution, candidate redaction, GIN index retention, caps, rates, typed edits/revocation/withdrawal/deletion, and bound SQL-like strings. Invalid legacy data rolls the whole migration back. A manual reverse script and reapplication preserve data, identity, hashes and timestamps in a dedicated test.
- Edge handler tests use typed REST payloads/projections; the public frontend API is unchanged. The browser-local demo remains separate. Demo tests explicitly stub empty Supabase environment variables so live workspace configuration cannot redirect them to the real backend.
- No live schema changes, migrations, deployments, or production test writes were performed for this upgrade. Use the README maintenance-window steps and repeat the owner’s live checks afterward.
