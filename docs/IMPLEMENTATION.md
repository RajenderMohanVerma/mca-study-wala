# Implementation

## Stack at a glance

| Layer | Technology |
| --- | --- |
| Frontend | Vanilla HTML/CSS/JS single-page app — no framework, no bundler, no build step for the app code |
| Hosting | Vercel (static files from `public/` + serverless functions from `api/`) |
| Backend | Node.js (≥18) serverless functions; the only npm dependency is `pg` |
| Database | Neon Postgres in production (via `pg`); local JSON file fallback for development |
| Auth | scrypt password hashing, opaque session tokens (HMAC-hashed at rest), HttpOnly cookie |
| PWA | Web app manifest + service worker (network-first with cache fallback) |
| Content | Static JSON files served from `public/` (see [CONTENT.md](CONTENT.md)) |

## Frontend SPA

Three files in `public/`:

- **`index.html`** (~135 lines) — the app shell: SEO meta and JSON-LD for the
  home page, the pre-paint theme script, top bar + category strip, side
  drawer, `<main id="app">`, footer, and mobile bottom navigation. Views are
  rendered into `#app` by JavaScript.
- **`styles.css`** (~570 lines) — the whole design system (see
  [DESIGN.md](DESIGN.md)).
- **`app.js`** (~2,000 lines) — all client logic in one strict-mode script:
  - boot: fetch `/content.json`, load the current user (`/api/me`) and their
    progress (`/api/progress`), then run the router;
  - hash router (`router()` on `hashchange`) with per-route document
    title/meta/canonical updates (`setPageMeta`);
  - view functions per page (`viewHome`, `viewSubject`, `viewTopic`,
    `viewPyqHome/List`, `viewMockHome/Setup`, `viewAuth`, `viewProfile`,
    `viewBookmarks`, `viewSyllabus`, `viewStudyMaterial`, `viewAbout`,
    `viewContact`, `viewSearch`, `viewNotFound`);
  - mock-test engine (question selection, timer, palette, marking, result
    with unit-wise analysis and answer review);
  - inline SVG diagram generators and the topic-matching rules that decide
    which diagram a topic gets (`diagramFor`, `extraDiagram`);
  - preferences (dark mode, reading font size, recent searches, last topic)
    in `localStorage` under `pref:` keys; activity/streak/settings synced to
    the account through the progress API;
  - login-gating (`requireLogin`) with post-login return to the exact page
    and pending action (see [FEATURES.md](FEATURES.md));
  - polish: marquee, scroll-reveal, animated counters, back-to-top, toasts,
    offline/online toasts, PWA install prompt handling, service-worker
    registration.
- All user/content strings rendered into HTML go through an `esc()` escaper.

### Routing

The app uses **hash routing** so it works as static files with no server
rewrites for in-app navigation:

```
#/                              home
#/syllabus  #/study-material  #/about  #/contact
#/subject/<CODE>                subject page (units + topics)
#/topic/<CODE>/<unitIdx>/<topicIdx>
#/pyq  #/pyq/<CODE>  #/pyq/<CODE>/<index>
#/mock  #/mock/<CODE>
#/search?q=<query>
#/login  #/signup  #/profile  #/bookmarks
```

In parallel, **clean URLs** (`/subject/<CODE>`, `/topic/...`, `/pyq/...`,
`/mock/<CODE>`, `/syllabus`, `/study-material`, `/about`, `/contact`) are
rewritten by `vercel.json` to the server-rendered SEO function `api/seo.js`,
which returns indexable HTML for the same content with links into the app
(see [SEO.md](SEO.md)). Share links from topic pages use the clean URL.

## Backend: Vercel functions (`api/`)

Each file is one endpoint, a plain `(req, res)` handler:

| Endpoint | Methods | Purpose |
| --- | --- | --- |
| `/api/signup` | POST | Create account from name + email-or-phone + password; auto-generates a username; starts a session |
| `/api/login` | POST | Log in with username, email, or phone + password |
| `/api/logout` | POST | Delete the session, clear the cookie |
| `/api/me` | GET | Current user from the session cookie (or `null`) |
| `/api/attempts` | GET, POST | List / save mock-test attempts (login required) |
| `/api/progress` | GET, POST | List / save-or-remove progress items: read marks, bookmarks, activity days, settings (login required) |
| `/api/profile` | POST | Change display name, or change password after verifying the current one (login required) |
| `/api/seo` | GET | Server-rendered clean-URL pages (not called directly; reached via rewrites) |

Scoring is enforced server-side in `/api/attempts`: score = number correct
(1 mark per question, no negative marking), accuracy computed from totals.

## Shared library (`lib/`)

- **`lib/auth.js`** — password hashing with Node `crypto.scryptSync`
  (16-byte random salt, 64-byte key, stored as `scrypt:<salt>:<hash>`,
  verified with `timingSafeEqual`); session tokens are 32 random bytes,
  stored only as an HMAC-SHA256 hash keyed by `SESSION_SECRET`; cookie
  `mca_session` is HttpOnly, `SameSite=Lax`, 30-day `Max-Age`, `Secure` in
  production; `generateUsername` builds `<name><4 digits>` (name lowercased,
  alphanumeric, ≤16 chars) and retries on collision; JSON body reader with a
  1 MB cap; `publicUser` strips everything except id/name/username/email/phone.
- **`lib/db.js`** — the data layer with two interchangeable backends:
  - **Production:** Neon Postgres via `pg` when `DATABASE_URL` is set
    (pool max 3, SSL except localhost). Tables are created idempotently on
    first use (`CREATE TABLE IF NOT EXISTS`): `users`, `sessions`,
    `attempts` (with `unit_stats` and `question_ids` as JSONB), and
    `progress` (primary key `(user_id, item_key)`).
  - **Local fallback:** without `DATABASE_URL`, the same functions read/write
    a JSON file (default `/tmp/mca-study-db.json`, overridable with
    `LOCAL_DB_FILE`) so the full auth/history flow can be tested locally
    with no database. Production must set `DATABASE_URL`.

## Content files

Content is static JSON, fetched by the client (and by `api/seo.js`):

- **`public/content.json`** (~330 KB) — the index: `subjects` (code, name,
  semester, units with topic titles), `pyqs` (per subject), `mockCodes`,
  `mcqCounts`, and `meta` (provenance notes). Loaded at boot.
- **`public/notes/<CODE>.json`** — one file per subject (50 files, ~5.5 MB
  total), lazy-loaded the first time a topic of that subject is opened and
  cached in memory. Keys are topic titles (29 keys carry a `|Unit<n>` suffix
  where the same title appears in more than one unit). Field format is
  documented in [CONTENT.md](CONTENT.md).
- **`public/mcqs.json`** (~3.9 MB) — the mock question bank keyed by subject
  code, lazy-loaded when a test starts.
- **`public/MCA-Syllabus.pdf`** — the full syllabus PDF (204 pages,
  2,204,658 bytes), embedded in the Syllabus page and downloadable. It is
  **not** committed as a binary: the repo stores `scripts/syllabus-pdf.b64`
  (base64 text) and `scripts/decode-syllabus.js` decodes it at build time,
  verifying byte length and the `%PDF` header. The PDF is gitignored. This
  exists because the GitHub snapshot push used for this repo accepts UTF-8
  text only (see [DEPLOYMENT.md](DEPLOYMENT.md)).

## PWA

- `public/manifest.webmanifest` — name/short name, standalone display,
  portrait, theme/background `#14532d`, maskable 192/512 icons.
- `public/sw.js` — service worker, cache name versioned by hand
  (currently `mca-study-v15`; bump it when shell files change). Strategy:
  network-first for GET requests with cache fallback, precaching the shell
  (`/`, `index.html`, `styles.css`, `app.js`, `content.json`, `mcqs.json`,
  manifest, logo, icons) on install; old caches deleted on activate.
  `/api/` requests and the syllabus PDF are never cached. `vercel.json`
  serves `sw.js` with no-cache headers and `Service-Worker-Allowed: /`.
- The Install App button appears on `beforeinstallprompt`; offline/online
  events show toasts.

## Scripts (`scripts/`)

| Script | Role |
| --- | --- |
| `generate-icons.js` | Dependency-free Node PNG writer producing the 192/512 PWA icons from the logo artwork |
| `decode-syllabus.js` | Decodes `syllabus-pdf.b64` → `public/MCA-Syllabus.pdf` with size/header validation |
| `generate-sitemap.js` | Regenerates `public/sitemap.xml` and `public/robots.txt` from `content.json` |
| `generate-content.py` | Offline content pipeline: parses the syllabus PDF (and Sem-1 PYQ answer PDFs) with `pdftotext` into `content.json`; not part of the deploy build |
| `syllabus-pdf.b64` | Base64 text of the syllabus PDF (the committed form of the binary) |

## Local development

`dev-server.js` is a small static + API server for local work only (not used
on Vercel): it serves `public/` and mounts every `api/*.js` handler at
`/api/<name>`, on `PORT` (default 3000). Without `DATABASE_URL` the JSON
fallback in `lib/db.js` is used automatically. See [TESTING.md](TESTING.md).

## File-by-file map

```
.
├── package.json            name, scripts (dev/build/start), pg dependency, Node >=18
├── vercel.json             build command, sw.js/manifest headers, clean-URL rewrites
├── dev-server.js           local dev server (static + api handlers)
├── .env.example            environment variable names (no values)
├── api/
│   ├── signup.js  login.js  logout.js  me.js     auth endpoints
│   ├── attempts.js         mock attempt save/list
│   ├── progress.js         read/bookmark/activity/settings save/list
│   ├── profile.js          name + password change
│   └── seo.js              server-rendered clean-URL pages
├── lib/
│   ├── auth.js             scrypt, sessions, cookies, username generation
│   └── db.js               Neon Postgres (pg) + local JSON fallback
├── public/
│   ├── index.html          app shell
│   ├── app.js              SPA logic (router, views, mock engine, diagrams)
│   ├── styles.css          design system
│   ├── content.json        subjects/units/topics index + PYQs + MCQ counts
│   ├── notes/<CODE>.json   per-subject topic notes (50 files, lazy-loaded)
│   ├── mcqs.json           mock question bank (lazy-loaded)
│   ├── logo.svg            brand logo / favicon
│   ├── manifest.webmanifest, sw.js   PWA
│   ├── robots.txt, sitemap.xml       generated at build
│   ├── icons/              generated PWA icons (gitignored)
│   └── MCA-Syllabus.pdf    decoded at build (gitignored)
├── scripts/
│   ├── generate-icons.js  decode-syllabus.js  generate-sitemap.js
│   ├── generate-content.py
│   └── syllabus-pdf.b64
└── docs/                   this documentation
```
