# MCA Study Wala — Documentation

**MCA Study Wala** is a free study platform for MCA (Master of Computer Applications)
students: semester-wise notes for 50 theory subjects and 2,951 topics, previous-year
questions (PYQs) with point-wise answers, topic search, and timed mock tests with no
negative marking. It is an installable PWA with a free account system that saves mock
history, read topics, and bookmarks.

- **Live site:** https://mca-study-wala.vercel.app/
- **Repository:** https://github.com/RajenderMohanVerma/mca-study-wala

This folder documents how the project is designed, built, filled with content,
optimised for search engines, tested, and deployed.

## Index

| Document | What it covers |
| --- | --- |
| [DESIGN.md](DESIGN.md) | Design system — course-platform layout, colours, typography, dark/light mode, animations, side drawer, mobile bottom navigation, logo and icons. |
| [IMPLEMENTATION.md](IMPLEMENTATION.md) | Tech stack and architecture — vanilla JS SPA, Vercel serverless functions, Neon Postgres, auth, PWA, content files, routing, and a file-by-file map. |
| [FEATURES.md](FEATURES.md) | Everything the site does for students — subjects, notes, PYQs, mock tests, login-gating, history, streak, exam planner, weak topics, and pages. |
| [CONTENT.md](CONTENT.md) | Content structure and writing rules — notes JSON fields, beginner-simple language rule, diagrams, comparison tables, PYQ/MCQ formats. |
| [SEO.md](SEO.md) | Search-engine implementation — prerendered clean URLs, sitemap/robots, meta/Open Graph/Twitter tags, JSON-LD, canonical URLs. |
| [TESTING.md](TESTING.md) | How changes are verified — local dev server, syntax and JSON checks, live verification, flow tests, and content audits. |
| [DEPLOYMENT.md](DEPLOYMENT.md) | GitHub + Vercel deployment — build command, environment variables (names only), the base64 syllabus PDF, and the snapshot push method with its limits. |

## Quick facts

- **Subjects:** 50 theory subjects (Semester 1: 5, Semester 2: 17, Semester 3: 28;
  Semester 4 is dissertation only), each with 4 units.
- **Topics:** 2,951 topic notes, one per syllabus topic.
- **PYQs:** 164 previous-year questions with answers (Semester 1 subjects).
- **Mock tests:** 5,120 concept-based MCQs across all 50 subjects; exactly
  1 minute per question; 1 mark per question; +1 correct, 0 wrong/skipped
  (no negative marking); retakes serve fresh questions.
- **Access rule:** notes and PYQs are free without login; mock tests,
  Mark as Read, and Bookmark require a free account.
