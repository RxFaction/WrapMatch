# WrapMatch

**Meet through music.**

WrapMatch helps people connect through their music taste. Bring your Spotify Wrapped results, review your favorites, and discover people who share them.

[Visit WrapMatch](https://wrap-match.vercel.app/) · [Privacy](https://wrap-match.vercel.app/privacy) · [About](https://wrap-match.vercel.app/about)

![WrapMatch: Your year in music. Your kind of people.](public/social-card-v1.png)

## Early traction

- **350+ user signups in under 24 hours.**
- **80+ verified matches**, counted as unique qualifying pairs sharing at least two top artists.
- **Users in 42+ countries.**
  

## Technology stack

| Layer | Technologies and purpose |
| --- | --- |
| Frontend | **React 19, TypeScript, HTML, CSS** — mobile-first interface, editable ranked lists, location filters, and profile management. |
| Build tooling | **Vite 7, Node.js, npm** — development server, TypeScript checks, dependency management, and production bundling. |
| Screenshot recognition | **Tesseract.js 6, Web Workers, WebAssembly, Canvas API** — browser-local image preprocessing and OCR, with editable extraction results. Recognition assets are downloaded from jsDelivr and Project Naptha. |
| Backend | **Supabase Edge Functions, Deno, TypeScript** — request validation, authoritative matching, contact-consent checks, and rate limiting. |
| Database | **Supabase PostgreSQL, SQL, PL/pgSQL, PostgREST** — typed profile columns, ordered arrays, migrations, database functions, constraints, row-level security, and GIN indexes for candidate lookup. |
| Private-link access | **Web Crypto API, SHA-256** — generated management tokens with only their hashes stored in the database. |
| Hosting | **Vercel** for the frontend; **Supabase** for the database and Edge Function. |
| Testing | **Vitest, Playwright, PGlite** — matching and validation checks, browser flows, and local PostgreSQL storage, migration, and authorization tests. |
| Design assets | **SVG, Manrope variable fonts** — custom wave artwork and locally hosted typography. |
| Development workflow | **Git, GitHub, Prettier** — version control, repository hosting, and code formatting. |

## Engineering highlights

- **Browser-local OCR:** screenshots are processed on the visitor's device; reviewed structured fields are sent to the backend. Manual entry provides an independent path when recognition is imperfect.
- **Explainable matching:** shared TypeScript logic calculates rank-weighted music overlap and returns the artists, songs, and genres behind each result. Production ranking runs on the backend.
- **Consent-aware contact ranking:** an optional preference promotes reachable matches using a database availability flag. Contact details are rechecked before being returned, without a separate lookup for every candidate.
- **Bounded candidate retrieval:** indexed database queries retrieve up to 5,000 candidates in pages of 500 before the best five results are selected.
- **Profile lifecycle controls:** private return links support editing, separate contact-sharing choices, revocation, withdrawal, and deletion without a Spotify account or password-based signup.

## A few favorites, a lot of common ground.

### Bring your music

Add a Wrapped screenshot or enter your top five artists. Songs, genres, and listening minutes are optional. Screenshot reading happens on your device, and you can review and correct the results before saving.

### Make it yours

Choose a display name and decide what you want to share. Add an approximate location to explore nearby matches, or keep your search worldwide. Instagram and email are optional, with separate sharing choices that start off.

### Find your people

See up to five matches with explanations of the music you share. Turn on **Prioritize people I can contact** to put matches with shared contact details first, or leave it off for the closest music overlap.

## How matching works

Both people must be participating and share **at least two of their top five artists** to qualify as a match.

| Signal | Ranking weight |
| --- | --- |
| Artists | 75% |
| Songs | 20% |
| Genres | 5% |

Higher-ranked shared favorites carry more weight. Missing songs or genres do not count against someone; their absent categories are left out of the weighting. Listening minutes do not affect ranking, and location filters who appears without changing music scores.

Contact-first sorting puts qualifying matches with available contact details ahead of other matches, then ranks each group by music similarity. It does not lower the matching or contact-sharing thresholds.

Matches describe shared listening, not a promise of personal compatibility. Results can change as people join, edit their music, or withdraw.

## Your profile, your choices

- **No Spotify login.** WrapMatch uses the results you choose to provide.
- **Screenshots stay on your device.** Only reviewed profile details are submitted. Screenshot reading downloads recognition tools and language files from external providers.
- **Profiles are not public listings.** Other participants see your display name and shared music only when they qualify as a match.
- **Contact sharing is optional.** Instagram and email each require your consent and at least three shared top artists before they appear to a match. Email addresses are unverified; WrapMatch does not send emails.
- **Location sharing is optional.** You can filter by location without displaying it to matches.
- **You stay in control.** Use your private return link to edit your profile, revoke contact sharing, withdraw, or delete it. Keep that link private: anyone holding it can manage your profile. Details already seen or copied by someone else cannot be recalled.

WrapMatch is for adults aged **18 and older**. Read the [privacy information](https://wrap-match.vercel.app/privacy) for details about storage, service providers, and removal.

## About the project

Created by [Josh's Web Solutions](https://joshswebsolutions.com/).

WrapMatch is an independent fan project and is not affiliated with or endorsed by Spotify.

For questions, privacy requests, or reports of misuse, use the [contact form](https://joshswebsolutions.com/#contact). Please do not post private return links, email addresses, or other participants' information in GitHub issues.

Third-party acknowledgments are included in [third-party notices](public/third-party-notices.txt), the [Manrope font license](public/licenses/manrope-OFL.txt), and the [location dataset license](shared/data/COUNTRY-REGION-LICENSE.txt).
