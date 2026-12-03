# WrapMatch

Your year in music. Your kind of people.

A React/TypeScript/Vite MVP with browser-local demo, Supabase Postgres migration and Edge Function. Independent fan project; no Spotify API or account access. The owner has verified live signup, persistence, matching between two participants, and private-link access in incognito on the original schema. The owner subsequently confirmed that the typed-column migration and updated function were deployed successfully. The frontend redesign has not been publicly published.

## Run locally

Use Node 22.12+ (or a current supported LTS), npm, and a browser supporting WebAssembly and Web Crypto. Dependencies are pinned and locked.

```sh
npm ci
npm run dev
```

Keep your existing `.env.local`. On a fresh checkout, create it from `.env.example` and configure both public Supabase connection values before using the live service. Production never falls back to sample records or local profile persistence: missing configuration shows an unavailable message.

For isolated development and browser QA only, explicitly enable the local preview:

```sh
VITE_LOCAL_PREVIEW=true npm run dev -- --port 5180 --strictPort
```

This flag only works in a Vite development build. The preview module contains synthetic records and local storage, is dynamically imported only in this development mode, and is removed from production builds even if the flag is set there. It is not reachable through a public route or query string. Preview storage and return links use separate keys from live access. To reset it, remove `wrapmatch-demo-v1` and `wrapmatch-demo-link` in your browser's developer storage tools. Do not use a preview private link as a live profile link. The public UI has no developer banners or controls.

## Verification

```sh
npm run typecheck
npm test
npm run build
# With the isolated developer preview running on port 5180:
npm run test:browser
node tests/ocr-browser.mjs
# Or include the representative summary image from your own device:
node tests/ocr-browser.mjs /absolute/path/to/IMG_1785.PNG
# For a production-build error-state check, serve dist locally:
npm run preview -- --port 5181 --strictPort
# In another terminal:
npm run test:production
```

Browser scripts use installed macOS Chrome; set `CHROME_PATH` for another installation. Set `WRAPMATCH_TEST_URL` or `WRAPMATCH_PRODUCTION_URL` to override the default local ports. The production browser check intercepts every Supabase service request and never forwards participant submissions to the real project.

The unit/database checks cover matching, validation, privacy controls, typed storage and rollback, authorization, Unicode, location hierarchy, and production/preview separation. Browser checks exercise the staged flow, screenshot reading and correction, manual fallback, empty/error states, private-link controls, profile management, and layouts at 360, 390, 430, 768 and 1440 pixels. Database tests use local PostgreSQL WASM/PGlite, not your hosted project. See `VERIFICATION.md` for actual results and limits.

## Connect Supabase (no secrets in chat)

Use a separate **free development project** first. Do not enable paid upgrades. Install the Supabase CLI following its official instructions; the commands below assume `supabase` is on PATH. Keep provider credentials in the local CLI login or provider dashboard.

1. Create a free Supabase project and save its project reference, project URL, and public publishable key. Do not put the service-role key in any `VITE_` variable or frontend file.
2. From this directory:

   ```sh
   supabase login
   supabase link --project-ref YOUR_PROJECT_REFERENCE
   supabase db push
   ```

   Alternatively, run both SQL migrations in filename order in the Supabase SQL Editor. Do not apply either twice. It creates profiles, GIN artist/song indexes, RLS-denied public access, privileged RPCs, rate limits, and settings. **Signups start paused.**

3. In Supabase Dashboard → Edge Functions → Secrets, configure:
   - `ALLOWED_ORIGINS`: exact comma-separated origins, initially `http://127.0.0.1:5173`. Later add the exact Vercel/custom-domain HTTPS origin. No wildcard or trailing slash.
   - `RATE_LIMIT_SALT`: a random secret of at least 32 bytes. Generate locally using a password manager or `openssl rand -hex 32`. Store it only in the backend secret dashboard.
   - `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` are supplied automatically by hosted Supabase Edge Functions. Verify their presence; never expose them in frontend configuration. This function uses the server service-role key to access RLS-protected tables.

4. Deploy the backend when you are ready to connect your development project:

   ```sh
   supabase functions deploy wrapmatch --no-verify-jwt
   ```

   `supabase/config.toml` deliberately disables platform JWT verification because users have private management tokens, not Supabase accounts. The function requires `X-Management-Token` for every private operation and stores only SHA-256 token hashes. A publishable key is public, not management authorization.

5. Set `.env.local` locally:

   ```dotenv
   VITE_SUPABASE_URL=https://YOUR_PROJECT_REFERENCE.supabase.co
   VITE_SUPABASE_PUBLISHABLE_KEY=YOUR_PUBLIC_PUBLISHABLE_KEY
   ```

   Restart Vite. With the development-preview flag off, profiles are saved through the live service. Before testing signup, temporarily unpause this development project in SQL Editor:

   ```sql
   update public.app_settings set signups_paused=false where id=true;
   ```

6. Test two actual profiles in separate browser contexts: signup, private-link reload, match explanations, location filters, consent off/on/revoked, wrong-token rejection, withdrawal and deletion. Verify public REST reads of `profiles` and all privileged RPCs are denied with the public key. Verify API responses have `Cache-Control: no-store, private`. Inspect hosted gateway behavior: confirm the trusted forwarded IP cannot be spoofed by browser-supplied headers. If the gateway's forwarding contract differs, adjust IP derivation before release. This has not been verified against a live project here.

7. Pause again until ready for release:

   ```sql
   update public.app_settings set signups_paused=true where id=true;
   ```

The signup cap defaults to 5,000 stored profiles (a safety ceiling, **not a capacity promise**). Change `max_profiles` in `app_settings` if appropriate. Signup checks and count are protected by a settings-row lock, so concurrent signups cannot exceed the cap. Withdrawal preserves the stored profile and still counts toward the cap; deletion removes it.

## Upgrade an existing live project to typed columns

This is a separate database/backend upgrade. **The owner reports this upgrade is already applied to the live project. No additional database migration is needed for the frontend redesign.** These instructions remain available for fresh installations and other environments. The original migration is unchanged. For a fresh project, `supabase db push` applies both migrations in order before you deploy the function. For a project already running the original JSON schema, use these steps during a short maintenance window:

1. Keep a private backup of the current `profiles` data and the previous deployed Edge Function source. Do not commit profile exports or token hashes. Close active app/test windows and stop the local Vite process. Pause signups in SQL Editor:

   ```sql
   update public.app_settings set signups_paused=true where id=true;
   ```

   The signup pause does not stop existing management requests. Existing private operations may fail briefly between migration and function deployment; this is not a zero-downtime migration.

2. From this project directory, apply the pending migration:

   ```sh
   supabase db push
   ```

   It applies `202612020002_typed_profiles.sql`, converts existing profile JSON into typed columns in one transaction, validates it, and removes the old stored `profile` column. IDs, token hashes, timestamps, participation, rank order, contact choices, indexed normalization keys, and settings are retained. It aborts and rolls back if legacy data violates the new constraints. Do not delete rows to get past a failed migration; inspect and correct the reported issue first.

   If the original schema was installed manually without CLI migration history, run **only** `supabase/migrations/202612020002_typed_profiles.sql` in SQL Editor instead. Do not rerun the original schema migration. Keep CLI migration history consistent with your installation method.

3. Immediately deploy the updated backend:

   ```sh
   supabase functions deploy wrapmatch --no-verify-jwt
   ```

   The old backend expects the removed JSON column and will not work with the new schema. The frontend HTTP API still accepts/returns the same JSON objects, so existing pages and private links remain compatible once the new backend is deployed. This storage change does not require a frontend rebuild or new frontend environment variables.

4. In SQL Editor, confirm the profiles are visible in separate columns and no JSON column remains:

   ```sql
   select column_name, data_type
   from information_schema.columns
   where table_schema='public' and table_name='profiles'
   order by ordinal_position;

   select id, display_name, participating, top_artists, song_titles,
          song_artists, genres, listening_minutes, country, region, city,
          display_location, share_contact, created_at
   from public.profiles
   order by created_at;
   ```

   Compare counts and a known profile's fields with your private backup. Open an existing private link and verify its profile and matches. Confirm a withdrawn profile stays withdrawn. Start Vite again with `npm run dev` to test management access.

5. When those checks pass, unpause signups:

   ```sql
   update public.app_settings set signups_paused=false where id=true;
   ```

   Verify a disposable new signup, editing, consent revocation, withdrawal, and deletion. Your existing live checks covered the previous schema; repeat them for this upgrade.

If deployment fails, keep signups paused and finish deploying the matching backend. A manual data-preserving reverse script is provided at `supabase/rollback/typed_profiles_to_json.sql`, outside the automatically applied migration directory. Use it only with the previous JSON-based backend source. For a permanent rollback after CLI deployment, also mark migration `202612020002` reverted using `supabase migration repair 202612020002 --status reverted`; do not run that command on an upgraded schema. The reverse/reapply path is locally tested, but a private backup remains appropriate for a live schema change.

### Typed storage layout and tradeoffs

| Columns                                                                 | PostgreSQL type                             |
| ----------------------------------------------------------------------- | ------------------------------------------- |
| `id`, `token_hash`, `created_at`                                        | Existing UUID, text hash, timestamp         |
| `display_name`, `country`, `region`, `city`, `instagram_handle`         | Text                                        |
| `adult_confirmed`, `participating`, `display_location`, `share_contact` | Boolean                                     |
| `listening_minutes`                                                     | Nullable integer                            |
| `top_artists`, `song_titles`, `song_artists`, `genres`                  | Ordered `text[]` arrays                     |
| `artist_keys`, `song_keys`                                              | Existing indexed normalized `text[]` arrays |

There is no JSON/JSONB profile-storage column after the upgrade. JSON is still the HTTP request/response format; the browser-local demo still uses browser JSON storage. Those are separate from production Postgres storage.

Benefits: easier Supabase table inspection and SQL filtering, explicit data types, and database checks for adulthood, string/list bounds, five artists, matching song-title/artist array lengths, minutes, location context, and contact choices. RLS remains enabled, with public access denied and the service-role key exclusively on the backend. The candidate RPC returns no Instagram or token-hash columns. Consent revocation/withdrawal update only their specific columns rather than rewriting all profile data.

Tradeoffs: the deployment must coordinate schema and backend changes, future fields require migrations, and stricter constraints can expose bad legacy data. Small ranked lists use PostgreSQL arrays, whose positions preserve ranks; title/artist arrays must stay aligned (database constraints enforce equal lengths and the backend writes them together). If future requirements need per-song joins, catalog identities, or extensive music analytics, child tables with explicit rank columns would be more flexible. This change is not a guaranteed performance improvement; JSONB itself supports indexing. [PostgreSQL arrays](https://www.postgresql.org/docs/current/arrays.html), [PostgreSQL JSON types](https://www.postgresql.org/docs/current/datatype-json.html).

## Deploy frontend to Vercel (steps for you; not performed)

1. Confirm provider backup/log retention details before public rollout. The privacy and project information views use the owner-provided Josh’s Web Solutions identity and its verified public contact form (`src/locales/en.json`). Review the live configuration in a separate development project first.
2. Put this directory into your Git repository and push it to your chosen provider. Never commit `.env.local`, backend secrets, private return links, or development participant data.
3. In Vercel, import that repository using a free plan suitable for your use. Choose framework **Vite**, root directory this project, install command `npm ci`, build command `npm run build`, output directory `dist`, and Node 22.x or 24.x. Do not enable paid add-ons or automatic upgrades.
4. Add `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` as Vercel environment variables for the intended environment. These are public configuration. Add no service-role key. Changes to `VITE_` values require a rebuild.
5. Choose deployment protection appropriate to testing. When you authorize publishing, deploy. Add the resulting exact origin to Supabase `ALLOWED_ORIGINS`; redeployment of the function is not normally needed for secret changes. Do not use a wildcard for preview deployments; explicitly allow only trusted test origins.
6. Open the deployed URL and verify a real profile through its full lifecycle. Confirm live persistence, zero fabricated matches in a new empty database, RLS denial, CORS, no-store responses, and management fragments staying out of requests/referrers. Only then unpause signups in SQL Editor. No deployment or live integration is claimed by this repository.

`vercel.json` supplies SPA routing, no-referrer/no-store headers, frame protection, and disables GPS/camera/microphone permissions. The frontend has no analytics, embeds, accounts, email service, public directory, or chat.

Official configuration references: [Vercel Vite](https://vercel.com/docs/frameworks/frontend/vite), [Supabase deployment](https://supabase.com/docs/guides/functions/deploy), [Supabase function authentication](https://supabase.com/docs/guides/functions/auth).

## Matching and cost boundaries

All authoritative production matching runs in the Edge Function. `shared/core.ts` holds weights and thresholds, also used by the demo:

- Artist overlap 0.75; songs 0.20; optional genres 0.05. Rank weights are 5, 4, 3, 2, 1. Overlap contributes the smaller of the two rank weights, divided by the larger total rank weight of the two lists. Categories absent on either profile are omitted from the weighted denominator.
- Songs use normalized title and artist. If either artist is absent, an equal title contributes half weight. Conflicting known artists do not match. Each candidate song is used at most once.
- Two distinct shared top artists are required for results. Three shared top artists plus that candidate's separate explicit contact consent are required for Instagram or email. These thresholds are deliberately conservative, not evidence of a probability. Multiple people can match. No mutual acceptance is implied.
- Evidence coverage is separate: results report how many song/genre slots both people supplied. Minutes and locations never alter score. Listening minutes are stored as optional profile display data, not exposed when irrelevant to shared-music explanations.
- Unicode NFKC, case, whitespace, and typographic quote/dash normalization; original display text is retained. No fuzzy matching, transliteration, external catalog, or inferred genres. Spelling variants, collaborations, translated names and inconsistent location labels can miss matches.
- GIN-indexed artist **or exact title+artist song** overlap retrieves at most 5,000 active candidates (in pages of 500), ordered by creation time and ID. Songs-only candidates cannot pass the artist threshold. This bound reduces CPU/bandwidth but can omit later, better candidates in large pools, especially in local filters. Scoring and local filtering happen after retrieval; an empty local result can reflect this bound. The browser receives at most five minimal matches, never the participant database.
- Candidate RPC omits handles and email addresses; it supplies only a server-side contact-availability flag for optional contact-first ranking. The function re-reads the final candidates, rescoring and checking current participation, location and consent before returning their authorized details. No persistent match cache. Responses disable HTTP caching. Already viewed/copied information cannot be recalled; in-flight requests can overlap changes.
- Anonymous abuse limits persist in Postgres: 120 requests/hour per salted gateway IP hash, 5 signup attempts/day per hash, 60 private operations/hour per token, and 20 match refreshes/hour per token. Shared networks share limits. No continuous polling or invasive fingerprinting. Rate buckets are cleaned on requests after expiry (maximum 24-hour window). Idle expired buckets may remain until the next request; provider logs have separate retention. Tune these limits for observed traffic.
- Bottlenecks include database size/compute/connections, Edge invocation quotas, rate-bucket churn and candidate retrieval. OCR consumes the visitor's CPU/memory and CDN bandwidth, not backend compute. Monitor free-plan usage; pause signups before limits. No specific capacity or free-tier permanence is promised.

## OCR and language coverage

Tesseract.js is lazy-loaded only on screenshot selection. Worker `6.0.1`, core `6.0.0` and WASM come from `cdn.jsdelivr.net`; language data from `tessdata.projectnaptha.com/4.0.0`. The exact selected language plus English is requested; English alone for English. No preload of all models. `cacheMethod: none` prevents Tesseract's IndexedDB language caching; normal HTTP asset caching may still occur. Images are resized locally to a maximum 2,400-pixel edge, converted to grayscale/contrast in a canvas, and released with `ImageBitmap.close()`/worker termination. Max four images of 12 MB each; 50-megapixel decoded cap. Images are never persisted or uploaded. These asset hosts receive network metadata only. [Tesseract configuration reference](https://github.com/naptha/tesseract.js/blob/master/docs/local-installation.md).

| Native selector label | Tesseract model | Model URL availability | Representative screenshot recognition/extraction               |
| --------------------- | --------------- | ---------------------- | -------------------------------------------------------------- |
| English               | eng             | HTTP 200 verified      | One supplied summary screenshot tested; OCR errors need review |
| Español               | spa             | HTTP 200 verified      | Untested                                                       |
| Português             | por             | HTTP 200 verified      | Untested                                                       |
| Français              | fra             | HTTP 200 verified      | Untested                                                       |
| Deutsch               | deu             | HTTP 200 verified      | Untested                                                       |
| Italiano              | ita             | HTTP 200 verified      | Untested                                                       |
| Nederlands            | nld             | HTTP 200 verified      | Untested                                                       |
| Svenska               | swe             | HTTP 200 verified      | Untested                                                       |
| Polski                | pol             | HTTP 200 verified      | Untested                                                       |
| Türkçe                | tur             | HTTP 200 verified      | Untested                                                       |
| Bahasa Indonesia      | ind             | HTTP 200 verified      | Untested                                                       |
| 日本語                | jpn             | HTTP 200 verified      | Untested                                                       |
| 한국어                | kor             | HTTP 200 verified      | Untested                                                       |
| 简体中文              | chi_sim         | HTTP 200 verified      | Untested                                                       |
| 繁體中文              | chi_tra         | HTTP 200 verified      | Untested                                                       |
| العربية               | ara             | HTTP 200 verified      | Untested                                                       |
| हिन्दी                | hin             | HTTP 200 verified      | Untested                                                       |

Extraction supports English side-by-side **Top Artists / Top Songs** rows by requiring the repeated rank to separate columns. **Minutes Listened / Top Genre** values are extracted from labeled summary fields. Separate numbered sections remain supported, with heading hints for English and a few Spanish, French, and German artist/song headings. One supplied English ending-summary screenshot (`IMG_1785.PNG`) was tested end to end in Chrome: all five artists, all five songs, 21,701 minutes, and Emo Rap populated after Apply. OCR retained spacing mistakes such as `Youare an Angel` and the already truncated `Who Will Fix Me...`; these are not silently repaired or expanded. Song artists are left blank when absent. No screenshots are copied into this repository; the user-provided OCR text is a regression fixture in `tests/fixtures/`.

Other layouts and screenshot languages remain unverified. Ambiguous column boundaries and unlabeled minutes are rejected rather than guessed. Recognized text stays editable alongside the fields, and Apply shows counts or an explicit no-fields message beside the button. Full interface translation: English only, in `src/locales/en.json`; native OCR language names are in `src/ocr.ts`. RTL free-text inputs use `dir="auto"`; browser checks cover an Arabic name, not a complete Arabic interface.

To repeat the real-image browser check with a local screenshot (without uploading it):

```sh
node tests/ocr-browser.mjs /absolute/path/to/IMG_1785.PNG
```

The file argument is optional; without it, the script exercises generated English OCR and the supplied summary-text regression. Set `WRAPMATCH_TEST_URL` if Vite uses a port other than 5173.

## Development data removal

There is no production seed migration or production demo endpoint. Reset the isolated development preview through browser storage tools as described above. Keep all live integration tests in a separate Supabase development project. To clear **that disposable project only**, pause signups and run in SQL Editor:

```sql
update public.app_settings set signups_paused=true where id=true;
truncate table public.profiles, public.rate_buckets;
```

This permanently removes every profile in the selected project. Do not run it against real participants. Use a fresh production project and apply the migration for launch, rather than moving a development database. No development data is uploaded by this repository.

## Location selectors and city-input review

Country and state / province / region use dependent dropdowns backed by a bundled snapshot of [country-region-data 4.1.0](https://github.com/country-regions/country-region-data/tree/85244c5594a7a8543af5af0ce1a743557bfc5395) (249 country/territory entries). UK constituent countries are supplemented for region selection. The MIT license is retained in `shared/data/COUNTRY-REGION-LICENSE.txt`. No external location lookup, GPS, or extra runtime dependency is used. The snapshot can become outdated and is not an authoritative geographic source.

Changing country clears region and city; changing region clears city. City entry is enabled after a valid region selection. The shared validation used by the Edge Function rejects forged country/region combinations, even if a caller bypasses the dropdowns. Existing free-text labels that are not in the snapshot appear as previous values and must be reselected before a normal profile save. Withdrawal, deletion and the token-authorized `revoke-contact` operation remain available without correcting legacy location labels. The location-selector update itself leaves stored display labels unchanged. The typed-column upgrade requires its own migration, described in the upgrade section. A live installation must redeploy both the Edge Function and frontend together.

The city injection review found no executable city-text path: the Edge Function sends profile fields in a JSON body to PostgREST/RPC, never interpolates city into SQL or REST filter URLs, and the SQL uses bound values and fixed statements without dynamic execution. React renders location as a text child, without raw HTML insertion or code evaluation. [OWASP recommends parameter binding and context-appropriate output encoding](https://cheatsheetseries.owasp.org/cheatsheets/Input_Validation_Cheat_Sheet.html); validation complements those protections.

City names additionally have an 80-character server limit and a Unicode-aware place-name character allowlist. Letters, combining marks, numbers, spaces, apostrophes, hyphens/dashes, periods, commas, parentheses, slashes, and script joiners are permitted; markup, code punctuation and control characters are rejected. This is a data-quality constraint, not the primary injection defense or proof that a city exists. Local tests cover malformed requests, forged dropdown values, international names, apostrophes, JSON/SQL binding, and inert rendering of hostile legacy text in Chrome. This was not a penetration test or verification of a hosted Supabase deployment.

## Frontend redesign notes

The charcoal/violet visual system uses original static SVG wave artwork, a cached grain tile, and locally hosted Manrope variable-font subsets (about 39 KB total). Manrope is licensed under the SIL Open Font License, included at `public/licenses/manrope-OFL.txt`. Its files were fetched from Google Fonts Manrope v23; visitors request them from this website, not a third-party font service. Existing country-data licensing is retained. No animation library, tracker, chat, account system, or new paid dependency was added.

Routes `/add`, `/review`, `/profile`, `/matches`, `/privacy` and `/about` use the existing SPA rewrite. The staged flow retains entered information when moving backward. The server's music matching, evidence/contact thresholds, schema and token authorization remain unchanged. The frontend still submits the same reviewed structured profile shape and uses the management header. Live HTTP errors are translated into public recovery messages; failure to retrieve matches is shown separately from a successfully retrieved empty result.

Operator identity supplied by the owner: Josh’s Web Solutions. Public privacy/abuse contact: `https://joshswebsolutions.com/#contact`, whose contact form was inspected without submitting anything. No account email was inferred or published. Actual provider backup and request-log retention settings remain for the operator to confirm; no exact period or legal compliance guarantee was invented.

No visual-reference image accompanied the overhaul brief, so the original artwork follows its written direction. Public copy is in `src/locales/en.json`; development fixtures live in `src/preview.ts`, excluded from the production build. This redesign has not been publicly published and requires no Supabase migration or backend deployment.

### Summary-card reading repair

The on-device reader now requests word positions in its first pass. When the four English summary headings identify a single aligned two-column card, it reads the artist, song, minutes and genre regions separately. Region bounds come from the detected headings rather than fixed screenshot coordinates, excluding adjacent carousel cards and the surrounding player controls. Multiple plausible layouts or missing headings keep the ordinary editable reading. Work is bounded for images with repeated headings.

A valid minutes reading from the initial pass is retained if the numeric crop is unreadable. Section parsing tolerates trailing heading fragments, a small amount of noise above labeled minutes, and joined ranks such as `2GOAGAIN`, in order under a recognized section. It does not strip arbitrary letters from titles/genres, infer missing artists, or expand truncated titles. In already-pasted noisy text, position information is absent, so suffixes such as an extra `M` or `L` remain editable rather than being guessed away. Reread the original screenshot to benefit from the layout pass.

The supplied English ending-summary screenshot was tested with this path: five artists, five songs, 21,701 minutes and Emo Rap populated from initially empty fields without neighboring-card suffixes. Other layouts/languages remain unverified. The additional readings use the same browser worker and images never go to a server; progress and cancellation remain available. This fix needs a frontend deployment only.

## Social sharing card

The original brand card is `public/social-card-v1.png` (1734 × 907, about 1.8 MB), generated with the built-in image tool and visually checked for copy, spelling, contrast and safe margins. Its exact prompt is saved at `assets/prompts/social-card-v1.txt`. It is not loaded as a visible image by the application, so it does not add to the normal page's image downloads.

`index.html` includes static Open Graph and X/Twitter large-image metadata with an absolute image URL for the owner-confirmed public origin, `https://wrap-match.vercel.app/`. It contains no profile details, contact handles or private return-link information. If the site's primary domain changes, update `og:url`, `og:image` and `twitter:image` there. The versioned image filename supports deliberate replacement for future designs. Metadata follows the [Open Graph protocol](https://ogp.me/).

Deploy the frontend with `npx vercel --prod` to make the new image and metadata public. No Supabase change is needed. Social platforms may retain cached previews; local verification is not a guarantee that each platform has refreshed an old shared link. No public deployment was performed for this change.

## Owner match totals

Run `supabase/queries/current_match_totals.sql` in your project's Supabase SQL Editor. This read-only query reports saved profiles, participating profiles, unique qualifying pairs and participants with a qualifying match. A pair requires two shared normalized top artists; A/B and B/A count once. No contact details or private tokens are returned. This is an owner query, not a public API or migration.

These are current worldwide eligibility totals before the service's candidate limit and five-result cutoff. They are not lifetime totals or proof that those results were returned to a visitor. Existing matching requests do not store that history, so historical delivery totals cannot be reconstructed accurately. Lifetime reporting would require backend instrumentation, a definition of unique pairs versus repeated result deliveries, and a retention policy. Do not present this current eligibility count as a lifetime matches-produced counter.

## Optional email contact

Email addresses are stored in the typed `email_address` column, with a separate `share_email` choice defaulting to false for every existing profile. Instagram consent never enables email sharing. The backend returns a person's email only when they opt in, are participating, and share at least three top artists with the requesting participant. Match cards open the visitor's email app; WrapMatch does not verify addresses or send emails. Revoking contact sharing or withdrawing turns off both contact choices. Turning off just email sharing is available in profile editing. Deletion removes the address with the profile.

Deploy in this order from the linked project directory:

```sh
supabase db push
supabase functions deploy wrapmatch --no-verify-jwt
npx vercel --prod
```

The migration is `202612030001_email_contact.sql`. Apply it before the new Edge Function, since the new function selects the email columns. The database RPC's two new arguments have safe defaults so the existing backend can still create profiles between migration and backend deployment. Existing frontend clients omit email choices and the new backend treats these as blank/off. Refresh open pages after deployment to use the new controls. No new environment variables or email provider is needed. The older JSON rollback script is scoped to the typed-column migration before this email migration; it is not a rollback procedure for the email schema.

## Increased candidate limit

Migration `202612030002_candidate_limit.sql` raises the database candidate ceiling from 300 to 5,000. The Edge Function requests the same ceiling, retrieving pages of 500 before scoring the collected candidates. Results remain limited to five matches and contact thresholds are unchanged. This aligns with the default 5,000 stored-profile signup cap; raising that signup cap later does not automatically raise the matching ceiling. Oldest-first truncation remains possible beyond the new ceiling. Larger pools require more backend data transfer and scoring; this is not a load-test or capacity guarantee.

With the CLI configuration that defaults to the local stack, deploy this backend change using:

```sh
npx supabase db push --remote
npx supabase functions deploy wrapmatch --no-verify-jwt
```

Apply the migration before deploying the Edge Function. No Vercel deployment is needed for this candidate-limit change alone.

## Contact-first result option

The results-page checkbox **Prioritize people I can contact** is off by default. When enabled, matches sharing an email or Instagram handle with the requesting participant come first; music score and stable ID order sort each group. Contact availability requires at least three shared top artists and the other person's separate consent. Matches without contact details still fill remaining slots. The result cap remains five, the two-artist eligibility threshold is unchanged, and the option does not affect music scores or the owner eligibility totals. Turning the option off restores music-first ordering. The preference applies to the current page session, including location changes and refreshes; reloading starts with it off.

Migration `202612030003_contact_priority.sql` adds only a boolean availability signal to the existing service-role-only candidate RPC. No raw contact details or profile schema fields are added. All candidates within the bounded search pool are ranked before the five-result cutoff. Selected profiles are still reread before contacts are returned. Availability is computed during candidate retrieval, so ranking adds no per-candidate network requests. In-flight consent changes can still affect which results survive the final check.

Deploy in order:

```sh
npx supabase db push --remote
npx supabase functions deploy wrapmatch --no-verify-jwt
npx vercel --prod
```
