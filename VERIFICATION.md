# Verification record — December 2, 2026

Executed locally in this session:

- TypeScript type checking, including the Edge Function through its handler test import: passed.
- 57 tests across ten files: passed. Core matching/validation (16), isolated preview lifecycle (2), actual Edge handler with a mocked REST transport (7), typed PostgreSQL storage/migration tests (9), summary extraction regressions (6), location validation (5), storage mapping (2), migration failure/rollback/reapply checks (2), fail-closed production/request/error-copy behavior (5), and heading-geometry/crop-bound tests (3).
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

Frontend overhaul — December 2, 2026

- Substantial visual redesign: original static SVG waves, charcoal/violet/periwinkle/cyan palette, restrained green highlights, a small cached grain tile, and locally hosted Manrope variable fonts (about 39 KB; SIL OFL included). No new runtime dependency or external font request.
- Split the flow into add music, review/correction, and profile/sharing choices. Draft fields survive backward navigation and policy-page visits. Ranked artist and song corrections are available. Adult confirmation and participation start unchecked, as do location and Instagram sharing. The server, matching algorithm, data contract and privacy enforcement were not modified.
- Phone-sized Chrome checks passed at 360, 390 and 430 px, plus 768 px tablet and 1440 px desktop. Checks cover horizontal overflow and interactive targets of at least 44 px, navigation, screenshot/manual entry, artist/song reordering, localized digits, Arabic input, long non-Latin match names, dependent country/region/city choices, signup, private-link copy plus clipboard-denial fallback/file download, copied-link reload, global/local filters, empty states, profile editing, consent revocation, withdrawal/rejoining, and keyboard skip navigation without changing the private fragment, and a native deletion confirmation with Escape support. A reduced 390×500 viewport check confirmed a focused input remains reachable without fixed controls covering it.
- Screenshots of the landing, add, review, profile, results, long-name, empty, deletion, privacy and project-information screens were captured in ignored `test-results/` and representative renders were visually inspected. Fixed tablet artwork overflow, accessible names that had included helper text, and the positioning of the private-link panel so the closest result leads.
- Browser screenshot-reading checks passed for a generated English card, the supplied summary capture, and the supplied real `IMG_1785.PNG`: reviewed fields populated, truncated titles/absent song artists stayed unchanged, empty suggestions did not overwrite fields, damaged images offered manual recovery, and cancellation worked. Observed outside requests were asset-only GETs to jsDelivr and Project Naptha, with no screenshot/text upload. Other language/layout recognition remains unverified.
- Production build browser test passed using locally fulfilled service requests, with no participant writes forwarded to Supabase. A failed match request keeps the private-link controls and displays a load failure rather than a false empty-pool claim; retry recovers to the honest empty state. Developer error details are not shown.
- Unit tests enforce production failure rather than local persistence when configuration is missing, including a production environment with the preview flag enabled. The actual production output contains no synthetic people, preview storage keys, old launch placeholders, or Vercel OIDC variable. The development preview module is removed by the production build.
- Representative contrast ratios: muted body text on the lightest flat panel 7.11:1, primary button 9.61:1, secondary button 13.55:1, error text 11.77:1. These spot checks are not an exhaustive accessibility audit. Real mobile hardware and the physical on-screen keyboards of iOS/Android were not available; the checks used installed headless Chrome.
- Public copy is plain language. Provider names remain only in the privacy disclosure where relevant. No operator email, security/legal certification, or exact provider backup/log retention period was invented. The owner supplied Josh’s Web Solutions and joshswebsolutions.com; its public contact form was inspected without submitting anything. Actual provider backup and request-log retention settings remain for the operator to confirm before rollout of the revised notice.
- The owner separately reports the typed schema, backend, signup, matching, and incognito private access are live. This frontend change was not deployed, and no live profiles, backend logic, secrets, or paid services were changed during the overhaul.

- Final read-only hosted check: an OPTIONS preflight for the last shared origin, `https://wrap-match.vercel.app`, returned HTTP 204. The earlier origin rejection for that address is resolved at the time of this check. No live profile was submitted or read. This does not verify the redesigned frontend on Vercel; it remains unpublished.

Summary-card reading follow-up

- Added word-position-based detection of a single English two-column summary card and four focused on-device reads to exclude a neighboring carousel card. Missing, misaligned or ambiguous headings retain ordinary recognition. Crop detection scales with detected geometry and is bounded for repeated headings.
- Regression text includes the owner’s noisy capture with trailing heading fragments and a stray line before minutes. Text-only parsing preserves uncertain suffixes rather than pretending to recover lost spatial information. Joined ranks from focused recognition are accepted only under a labeled section in rank order.
- Chrome read the actual supplied screenshot starting from empty fields: five artists, five songs, 21,701 minutes and Emo Rap populated; neighboring-card suffixes M/Top/5/L were absent. A valid initial minutes read was retained when the focused crop was unreadable. No missing song artist or truncated song title was invented. Cancellation, damaged-image/manual recovery and asset-only external requests also passed.
- Type checks, 57 tests and a production build passed. No matching/backend/schema changes, live profile writes, or public deployment were performed.

Social sharing card

- Created an original image with the built-in image generation tool using the local landing-page capture as a style reference. Visually checked brand spelling, exact tagline, contrast and margins. Saved the unmodified 1734×907 PNG (1,842,722 bytes) to `public/social-card-v1.png`; exact prompt and generation mode are retained in `assets/prompts/social-card-v1.txt`.
- Added static Open Graph and X/Twitter large-image metadata using the owner-confirmed public origin `https://wrap-match.vercel.app/`. Verified the production HTML uses absolute HTTPS image URLs, correct PNG dimensions/type, one value per metadata key, and no private return-link information. Verified the built image is byte-identical to the saved asset and below 5 MB.
- Type checks, 57 tests, and production build passed. No public deployment or social-platform cache refresh was performed; platform-specific appearance remains unverified until deployment and fetching by those platforms. No Supabase changes were needed.

Empty matches and community sharing

- Added encouragement to check back as more music lovers join, plus a Share WrapMatch button in successful empty results. Local results retain the explicit worldwide option; service errors and withdrawn profiles keep their own states.
- Sharing uses only `https://wrap-match.vercel.app/`. Native share cancellation leaves the clipboard alone; unavailable sharing falls back to copying, then a selectable public URL if clipboard access fails.
- Type checks, production build, 61 tests and the isolated browser flow passed, including empty-state sharing and mobile layout checks. No live profile writes or deployment were performed. This change requires only a Vercel deployment.

Match visibility and owner totals

- Clarified that profiles are not public listings: other participants see profile details only as qualifying matches, with location/contact details still subject to their sharing choices. Existing two-artist match and three-artist contact thresholds are unchanged.
- Added the read-only owner query `supabase/queries/current_match_totals.sql` for current unique eligible pairs and participant counts. This does not measure historical result deliveries or apply the API's candidate and top-five limits.
- Verification was limited to type checking and executing the SQL locally against controlled rows: reciprocal pair deduplication, a one-artist nonmatch, a withdrawn profile and an empty database passed. No full test suite, browser suite, migration, live database query or deployment was run for this change.

Optional email contact

- Added separate optional email and email-sharing controls, both off/blank initially, email links on qualifying match cards, and updated privacy/management copy. Email is not verified and the application sends no email.
- Added typed columns and a transactional migration extending the signup RPC with optional email arguments. Candidate retrieval continues to omit all contact columns; the existing fresh-record check supplies email only with its own consent and at least three shared top artists. Revocation and withdrawal disable both contact choices, including in local preview.
- Ran 23 focused tests in email contact, Edge Function, database and migration files, plus the production build/type check. These cover email validation and injection attempts, separate consent, the two-versus-three artist boundary, email storage, candidate projection privacy, legacy signup calls, revocation and withdrawal. They passed. No full suite or browser suite was run. No hosted migration, live data changes, email sends or deployment was performed.

Increased candidate ceiling

- Raised the application and database candidate ceilings from 300 to 5,000 using a new migration. Backend retrieval uses pages of 500 and scores the combined pool before selecting the best five; contact fields remain excluded from candidate retrieval.
- Type checks and 20 focused Edge Function/database tests passed. Added a second-page strongest-match check and a database fixture with 5,001 added profiles verifying retrieval above 300, the 5,000 ceiling, smaller requested caps and a zero cap. Existing authorization and contact tests in those files also passed. No full suite, browser suite, hosted load test or deployment was run.
- Deploy the migration to the remote database before deploying the Edge Function. This change alone requires no Vercel deployment. Higher ceilings increase backend work; performance at 5,000 live candidates has not been measured.

Contact-first result option

- Added an off-by-default results checkbox for contact-first ranking, connected through live and isolated-preview APIs. Available contacts are grouped first, then music similarity sorts each group. Five results, two-artist eligibility, three-artist contact thresholds and separate consents remain in effect. The lead card uses a preference-aware label rather than claiming the closest overall music overlap.
- Added a migration exposing only a boolean availability signal in the service-role candidate RPC. Candidate addresses/handles are still omitted; selected records are reread and reranked with current participation, location and consent before returning authorized contact details.
- Production build/type checking and 31 focused checks in priority ranking, API, Edge Function and database files passed. Coverage includes a reachable sixth candidate displacing a noncontact match, restoring music-first order, music ranking within groups, insufficient overlap, location/withdrawal exclusions, consent changes, boolean-only RPC output, API flag validation and retention of the 5,000 ceiling. No full suite, browser suite, load test or hosted deployment was performed.
