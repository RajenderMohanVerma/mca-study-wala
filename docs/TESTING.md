# Testing and Verification

There is no automated test suite or CI in this repo; verification is a
repeatable manual + scripted checklist run before and after every deploy.
A change is not "done" until the live site has been checked, not just the
local copy.

## Local development server

```bash
npm run dev          # node dev-server.js
# open http://localhost:3000  (PORT env var overrides)
```

`dev-server.js` serves `public/` and mounts every `api/*.js` handler at
`/api/<name>`, so the full app — including auth, attempts, and progress —
runs locally. Without `DATABASE_URL`, `lib/db.js` falls back to a local
JSON file (default `/tmp/mca-study-db.json`), which is enough to exercise
signup → login → attempt → history end to end. Delete that file to reset
local test data. Note: clean-URL rewrites are a Vercel feature; locally the
SEO function can be exercised directly via `/api/seo?type=subject&code=MCA-101`
etc.

## Static checks (before deploy)

1. **Syntax:** `node --check` on every changed JS file
   (`public/app.js`, `public/sw.js`, `api/*.js`, `lib/*.js`, `scripts/*.js`).
2. **JSON validity:** parse `public/content.json`, `public/mcqs.json`, and
   every `public/notes/*.json` (e.g. `python3 -m json.tool` or a small Node
   script) — a single trailing comma breaks the whole app boot.
3. **Build dry run:** run the build command locally
   (`node scripts/generate-icons.js && node scripts/decode-syllabus.js &&
   node scripts/generate-sitemap.js`) and confirm: icons written, syllabus
   PDF decoded with the expected byte count (the script fails loudly on a
   size/header mismatch), sitemap URL count printed and sane.
4. **Content counts:** subjects = 50, topics = 2,951, PYQs = 164,
   MCQs = 5,120, and `content.json` `mcqCounts` matches the real
   `mcqs.json` array lengths per subject.

## Flow tests (local, then live)

Run the core user journeys, ideally with a throwaway test account:

1. **Auth:** signup (username auto-generated and shown) → logout → wrong
   password rejected (401) → login with the generated username → `/api/me`
   returns the user. Also login by email/phone.
2. **Login-gating:** logged out, clicking Mock Test / Mark as Read /
   Bookmark lands on the login page with the notice; after login you are
   back on the same page and the pending mark/bookmark has applied. Notes
   and PYQs open without login.
3. **Mock test:** start a 20-question test → timer counts down from 20:00 →
   answer, mark for review, clear, use the palette → submit → result shows
   score = correct count (no negative marking), unit-wise table, weak
   topics, answer review with explanations.
4. **Fresh retake:** retake the same subject and confirm the question set
   does not repeat the previous attempt's questions (overlap should be 0
   when the pool allows).
5. **History persistence:** attempt saved → logout → login again → history,
   subject filter, averages, and expandable unit detail still there
   (proves server-side storage, not localStorage).
6. **Progress:** Mark as Read and Bookmark persist across logout/login and
   appear on the bookmarks page; streak/activity and exam planner update.
7. **Pages:** Home, Syllabus (PDF viewer loads, download works), Study
   Material (search + semester filter), About, Contact (form opens a
   prefilled GitHub issue), search with recent/trending chips, PYQ year
   filter and Repeated badge, dark-mode toggle on every page type
   (including diagrams and banners), mobile layout (bottom nav, drawer).
8. **PWA:** manifest loads, service worker registers, Install App appears
   where supported, offline reload serves the shell, offline toast shows.

## Content audits

Run whenever notes/MCQs/diagrams change:

- **Completeness:** every topic in `content.json` has a notes entry with
  all ten fields (`d w p s e c a l x r`) non-empty (`c` may be `null`);
  every subject has a notes file and an MCQ pool.
- **Duplicate/filler audit:** no two topics share the same definition,
  example, why, or exam-focus text; no template sentences with only the
  topic name swapped; no meta MCQs ("which unit…").
- **Diagram relevance audit:** sample topics across subjects and confirm
  each diagram matches its topic (tight topic + subject matching); a wrong
  or repeated-everywhere diagram is a bug, not a feature.
- **Language spot-check:** read a few notes as a complete beginner —
  daily-life example first, technical terms explained on first use, simple
  sentences (see [CONTENT.md](CONTENT.md)).

## Live verification (after deploy)

1. Fetch the live home page, `/styles.css`, `/app.js`, `/sw.js` (check the
   cache version bumped when shell files changed), `/manifest.webmanifest`,
   `/robots.txt`, `/sitemap.xml`, `/content.json`, one `notes/<CODE>.json`,
   and `/MCA-Syllabus.pdf` — all HTTP 200 with sensible content.
2. Fetch one clean URL of each type (`/subject/MCA-101`,
   `/topic/MCA-101/0/0`, `/pyq/MCA-103/0`, `/mock/MCA-101`, `/syllabus`,
   `/study-material`, `/about`, `/contact`) — 200, correct title/canonical,
   real content in the HTML.
3. Repeat the auth + attempt + history flow test on the live site with a
   test account (this exercises the production Neon database).
4. Confirm the deployed commit matches what was pushed; if the live site
   still serves old assets, check the service-worker cache version first.
