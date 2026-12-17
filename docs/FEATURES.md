# Features

Everything on MCA Study Wala is free. Notes and PYQs need no account; a free
account unlocks mock tests, Mark as Read, and Bookmark, and keeps history and
progress saved server-side across devices.

## Study content

- **50 theory subjects** across MCA Semesters 1–3 (Semester 1: 5,
  Semester 2: 17, Semester 3: 28; Semester 4 is dissertation only), each
  with 4 units, taken from the official syllabus.
- **2,951 topic notes** — one structured note per syllabus topic:
  Definition, Why It Matters / Where It Is Used, a diagram where one truly
  fits, point-wise Explanation, Working/Types step by step, Example,
  comparison table where relevant (1,474 topics), Advantages,
  Disadvantages/Limitations, Exam/PYQ Focus, and a 1-minute Quick Revision.
  Written in beginner-simple language (see [CONTENT.md](CONTENT.md)).
- **164 PYQs with answers** for the five Semester 1 subjects (Computer
  Networks 60, Operating System 31, DBMS 25, Discrete Structures 24, Java 24),
  point-wise, with the deep note sections of the linked topic shown under
  the answer. PYQ lists support a **year filter** and a **🔁 Repeated**
  badge for questions asked in more than one year/paper.
- **Search** across topics, subjects, and PYQs from the top bar or hero,
  with recent-search history (last 8, clearable) and trending topic chips
  when there is no history.

## Mock tests

- **5,120 real concept-based MCQs** covering all 50 subjects: 120 questions
  each for the five Semester 1 subjects plus MCA-102, 100 each for the other
  44. Questions test definition, identification, example, and application —
  no meta/"which unit" filler questions.
- Test sizes: **20, 30, or 45 questions**, with **exactly 1 minute per
  question** on a countdown timer (auto-submit at zero).
- Marking: **1 mark per question, +1 correct, 0 wrong or skipped — no
  negative marking** (enforced again on the server when saving).
- Test screen: question palette (current/answered/marked-for-review states),
  previous/next, mark for review, clear answer, per-question time tracking.
- **Fresh retakes:** the previous attempt's question IDs (from the account
  history, with a localStorage fallback) are excluded from the next draw and
  option order is shuffled, so a retake is a genuinely new set.
- **Result screen:** score, accuracy, correct/wrong/skipped, total and
  average time per question, weak topics to revise, unit-wise performance
  table, and a full answer review with explanations and time per question.
- **Weak-question practice:** wrong/skipped questions are saved with the
  attempt (`unit_stats._wrong`), so the dashboard can list weak topics by
  frequency and run a test of only those questions.

## Accounts and login-gating

- **Signup:** name + Gmail/email or phone + password. A unique username is
  generated automatically (`<name><4 digits>`) and shown on a success screen
  with a copy button. Login accepts username, email, or phone.
- Auth form polish: Login/Sign Up tabs, show/hide password, inline
  validation, benefit perks panel.
- **Login-gating rule:** without login, mock tests, Mark as Read, and
  Bookmark do not run. Clicking one opens the login page with a clear
  message; after login the user returns to the same page and a pending
  mark/bookmark is applied automatically. Notes and PYQs stay open.
- **Server-side history:** attempts and progress (read marks, bookmarks,
  activity days, settings) are stored in Postgres tied to the account, so
  they survive logout and device changes.
- Profile editing: change display name; change password (current password
  verified first).

## Dashboard (My History / Profile)

- Greeting header with avatar, stat cards (attempts, average score, topics
  read, bookmarks, streak), syllabus progress bar, quick links.
- **Continue Reading** — jumps back to the last opened topic.
- **Subject-wise mock performance** with per-subject averages and personal
  best scores; attempt history with subject filter and expandable
  per-attempt unit detail.
- **Daily streak + daily target:** activity (reading, marking, tests) is
  recorded per day; the home page shows a today strip with streak, today's
  count vs target, and exam countdown when logged in.
- **Exam-date planner:** set an exam date and daily target; the dashboard
  shows days left, topics remaining, and topics/day needed to finish.
- **Weak topics list** aggregated across attempts, with one-tap
  practice-only-weak-questions per subject.
- **Bookmarks page** (`#/bookmarks`): bookmarked topics and recently read
  topics, newest first.

## Pages

- **Home** — hero with search, trending/recent chips and animated stats,
  marquee strip, today strip (logged in), Popular Now (Semester 1 course
  cards, horizontal scroll), Course Categories tiles, All Subjects with
  semester filter, Mock Tests cards, Why MCA Study Wala features, CTA band.
- **Syllabus** (`#/syllabus`) — the full 204-page, 2.2 MB syllabus PDF in an
  embedded viewer (read online in the page), plus Open in New Tab and
  Download buttons, and the semester-wise subject list linking into notes.
- **Study Material** (`#/study-material`) — every subject as a card with
  direct Notes / PYQs / Mock Test actions, subject search, and semester
  filter (subjects without PYQs yet show a disabled "No PYQ Yet" state).
- **About** (`#/about`) — what the site offers, how to use it, and who made
  it, with live content totals.
- **Contact** (`#/contact`) — GitHub Issues / repository / LinkedIn cards, a
  message form (name, email, type, subject/topic, message) that emails the
  message to rajendramohan7800@gmail.com via the free FormSubmit service
  (professional subject line, table layout, reply-to = sender's email,
  honeypot spam trap, client-side validation), and an FAQ. FormSubmit needs
  a one-time activation: the first submission sends an activation email to
  that inbox and the link in it must be clicked before messages are
  delivered.
- Subject, topic, PYQ, mock, search, login/signup, profile, and bookmarks
  pages as described above; every inner page has a top-left back link.

## Comfort and platform features

- **Dark mode** toggle (persisted, respects OS preference first time,
  contrast-audited — see [DESIGN.md](DESIGN.md)).
- **Reading font size** A−/A+ on topic pages (14–22px, persisted).
- **Share / copy clean link** and **print-friendly** topic pages.
- **PWA:** installable to the home screen (Install App button when offered),
  offline shell via service worker, offline/online toast notifications.
- Toasts for small confirmations, back-to-top button, scroll-reveal
  animations with reduced-motion support, mobile bottom navigation and
  side drawer menu.
