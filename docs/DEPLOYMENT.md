# Deployment

## Where it runs

- **Repository:** https://github.com/RajenderMohanVerma/mca-study-wala (public)
- **Hosting:** Vercel project `mca-study-wala` — static files from `public/`,
  serverless functions from `api/`, configuration in `vercel.json`.
- **Live URL:** https://mca-study-wala.vercel.app/
- **Database:** Neon Postgres, connected to the Vercel project; the app
  reaches it through the `DATABASE_URL` environment variable. Tables are
  created automatically on first use — there are no migration steps.

## Build command

Configured in both `package.json` (`npm run build`) and `vercel.json`
(`buildCommand`):

```bash
node scripts/generate-icons.js && node scripts/decode-syllabus.js && node scripts/generate-sitemap.js
```

1. `generate-icons.js` — writes the PWA icons `public/icons/icon-192.png`
   and `icon-512.png` (dependency-free PNG generation mirroring
   `public/logo.svg`).
2. `decode-syllabus.js` — decodes `scripts/syllabus-pdf.b64` into
   `public/MCA-Syllabus.pdf`, verifying the exact byte length (2,204,658)
   and `%PDF` header; the build fails if either is wrong.
3. `generate-sitemap.js` — regenerates `public/sitemap.xml` (3,216 URLs)
   and `public/robots.txt` from `content.json`.

There is no bundling or transpilation: `public/app.js`, `styles.css`, and
`index.html` deploy exactly as written. The only runtime dependency is `pg`
(Node ≥ 18).

`vercel.json` also sets response headers (`/sw.js` no-cache +
`Service-Worker-Allowed: /`; manifest content type) and the clean-URL
rewrites to `api/seo.js` (see [SEO.md](SEO.md)).

## Environment variables

Names only — values live in the Vercel project settings and must never be
committed (`.env*` is gitignored except `.env.example`, which lists names):

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | Neon Postgres connection string (production). When unset, the app uses the local JSON fallback — development only. |
| `SESSION_SECRET` | Long random secret used to HMAC-hash session tokens before storage. |
| `LOCAL_DB_FILE` | Optional local-dev override for the JSON fallback file path. |
| `PORT` | Optional local dev-server port (default 3000). |

## The base64 syllabus PDF

The syllabus PDF is a 2.2 MB binary. It is **not** committed as a binary:
the repository stores it as base64 text in `scripts/syllabus-pdf.b64`, and
the build decodes it to `public/MCA-Syllabus.pdf` (gitignored, along with
the generated icons). To update the syllabus: replace the base64 file,
update `EXPECTED_BYTES` in `scripts/decode-syllabus.js`, and rebuild.

## Snapshot push method and its limits

Changes are published to GitHub as **whole-file UTF-8 text snapshots**
(each changed file's full text content is pushed through the GitHub API)
rather than a normal `git push` from this workspace. Consequences that
shape the repo:

- **Text only.** Binary files cannot travel through the snapshot push —
  hence the syllabus PDF as base64, icons generated at build time, and the
  logo as SVG text. Any new binary asset must either be generated at build
  time or stored as base64 text with a decode step.
- **Whole files, every time.** Large JSON content files are pushed in full;
  keep an eye on file sizes when adding content.
- **Stale-snapshot risk.** Before pushing, fetch/reset to the current
  `origin/main` and reapply only the intended change, so an old local copy
  cannot silently revert someone else's newer file. After pushing, verify
  the live site (see [TESTING.md](TESTING.md)) rather than trusting the
  local state.
- The local checkout keeps a sync record of the last pushed snapshot
  alongside the project folder (outside the repo).

## Deploy checklist

1. Run the static checks and flow tests in [TESTING.md](TESTING.md).
2. If `public/app.js`, `styles.css`, or `index.html` changed, bump the
   service-worker cache version in `public/sw.js` (`CACHE = 'mca-study-vNN'`)
   so installed PWAs pick up the new shell.
3. Push the changed files (snapshot method above); Vercel builds and
   deploys automatically from the repository.
4. Verify live: home, assets, `sw.js` version, sitemap/robots, one clean
   URL of each SEO type, syllabus PDF, and the signup → attempt → logout →
   login → history flow with a test account.
