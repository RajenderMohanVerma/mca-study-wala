# MCA Study Wala

A public, GeeksforGeeks-style MCA study website: semester-wise subjects, A-to-Z topic
notes, previous-year questions (PYQs) with point-wise answers, global topic search,
timed mock tests with negative marking, user accounts with saved history/bookmarks,
and PWA install + offline support. Mobile-friendly, proper English UI.

## Content

- **50 theory subjects** parsed from the official MCA syllabus PDF scheme + detailed
  sections: Semester 1 (5), Semester 2 (17), Semester 3 (28). Semester 4 is
  dissertation only. Discrete Structures (MCA-101, Sem 1) and Data and File
  Structures (MCA-102, Sem 2) are separate subjects.
- **~2,950 topics**, each with a structured note page: definition, point-wise
  explanation, worked example, advantages, disadvantages, pros/cons table,
  exam focus and 1-minute quick revision. Notes are generated from the syllabus
  topic text with subject/unit context (plus hand-written enrichment for key
  topics and inline SVG diagrams for OSI/TCP/IP, TCP handshake, ER model, BST,
  process states, graphs, normalization, stack/queue, semaphore and Java inheritance).
- **PYQs (Semester 1):** Computer Networks, Operating Systems and DBMS questions
  (with answer points) extracted from the supplied PYQ answer PDFs; Discrete
  Structures and Java PYQs are PYQ-style questions generated from syllabus topics
  and labelled as such in the app.
- **Mock tests:** Sem 1 subjects + MCA-102, 110-question pool each, 20/30/45
  questions, exactly 1 minute per question, palette, mark-for-review,
  +1 / −0.25 marking, result with score, accuracy, unit-wise analysis and full
  answer review. Retakes avoid the previous attempt's questions.
- Regenerate content: `python3 scripts/generate-content.py <syllabus.pdf> <cn.pdf> <os.pdf> <dbms.pdf>`

## Stack

- `public/` — static single-page app (vanilla JS/CSS), `content.json`, PWA
  `manifest.webmanifest` + `sw.js` (offline cache of app shell + content),
  install prompt button, generated PNG icons (192/512).
- `api/*.js` — Vercel serverless functions: `signup`, `login`, `logout`, `me`,
  `attempts`, `progress`.
- `lib/db.js` — Postgres via `pg` when `DATABASE_URL` is set (Neon / Vercel
  Postgres); tables (`users`, `sessions`, `attempts`, `progress`) auto-created on
  first use. Without `DATABASE_URL` it uses a local JSON file fallback
  (`LOCAL_DB_FILE` or `/tmp/mca-study-db.json`) for local testing only.
- `lib/auth.js` — scrypt password hashing (Node `crypto`), auto-generated unique
  username, login by username/email/phone, httpOnly session cookie (30 days,
  `Secure` in production), hashed session tokens in the DB.
- `dev-server.js` — local-only static + API harness (not used on Vercel).
- `scripts/generate-icons.js` — dependency-free PNG icon generator, run as the
  Vercel build command (icons are git-ignored build output).

## Local development

```bash
node scripts/generate-icons.js
node dev-server.js        # http://localhost:3000  (no DATABASE_URL needed locally)
```

## Deploy on Vercel

1. Import this GitHub repository in Vercel (framework preset: **Other**).
   Build command is already set in `vercel.json` (`node scripts/generate-icons.js`).
2. Create a free Postgres database (Neon, or Vercel Postgres/Neon integration)
   and copy its connection string.
3. In Vercel → Project → Settings → Environment Variables, add:
   - `DATABASE_URL` = the Postgres connection string (with `?sslmode=require`)
   - `SESSION_SECRET` = a long random string
4. Deploy. Tables are created automatically on the first API call.
   Never commit real secrets or a `.env` file (see `.env.example`).

## Auth summary

Sign up with name + Gmail/email or phone + password → a unique username is
generated and shown once. Login accepts username, email or phone + password.
Sessions persist for 30 days via an httpOnly cookie. Mock attempts, read topics
and bookmarks are tied to the account.
