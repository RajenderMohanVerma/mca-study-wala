# Design System

MCA Study Wala follows a **course-platform style** (modelled on the
GeeksforGeeks courses layout): a white top navigation bar with search, a
category strip under it, a hero with search and stats, horizontally scrolling
"Popular Now" course cards, category tiles, subject grids with semester
filters, feature cards, a call-to-action band, and a multi-column dark footer.
All styling lives in one file, `public/styles.css` (~570 lines, no framework,
no web fonts).

## Colours

The palette is green-led, defined as CSS custom properties on `:root`:

| Token | Light value | Role |
| --- | --- | --- |
| `--green` | `#2f8d46` | Primary buttons, links, accents |
| `--green-dark` | `#14532d` | Headings, hover states, gradient ends |
| `--green-soft` | `#e8f5ec` | Chips, soft backgrounds, table headers |
| `--bg` / `--card` | `#ffffff` | Page and card backgrounds |
| `--bg-soft` | `#f7f9f7` | Section backgrounds |
| `--text` | `#1c2b21` | Body text |
| `--muted` | `#5b6b60` | Secondary text |
| `--border` | `#e2eae3` | Borders and dividers |
| `--amber` | `#fef3c7` | Quick-revision callouts |
| `--red` | `#dc2626` | Danger buttons, low timer, wrong answers |

Subject cards and banners use one of 8 two-stop gradients (greens, teals,
purples, oranges, pinks, blues), chosen deterministically from the subject
code so a subject always gets the same colour (`PALETTES` / `paletteFor` in
`public/app.js`). The card thumbnail shows the subject's initials and code
over the gradient with soft decorative circles.

## Typography and layout

- System font stack only: `system-ui, -apple-system, "Segoe UI", Roboto,
  Arial, sans-serif` — fast, no font downloads.
- Capitalisation standard (2026-12-18): headings, buttons, menu items,
  labels, card titles and subject/topic names use **Title Case** (small
  words like "of/and/the" stay lowercase); body text uses sentence case.
  Technical names keep their correct form (TCP, DBMS, SQL, Java, IoT, ASP).
  All 2,951 topic names, subject names, group names and MCQ topic labels in
  `content.json` / `notes/*.json` / `mcqs.json` were normalised to this
  standard; new content must follow it.
- Login/Register pages have a dynamic gradient side panel whose content
  differs per mode (Login: "Welcome Back" + streak/continue perks;
  Sign Up: "Join MCA Study Wala" + benefits and 3 steps), with a sliding
  tab pill, staggered perk/step animations and a compact stacked layout
  on mobile (≤767px) only the form shows, the side panel is hidden;
  tablet/desktop show both sides. Reduced-motion preferences disable
  these animations.
- Header profile menu (2026-12-18): after login the header shows only a
  round initials avatar; clicking it opens a dropdown (name, @username,
  email/phone, Dashboard, My History, Bookmarks, Settings/Profile,
  Logout). No long username text in the header. Global `overflow-x:hidden`
  plus `minmax(min(Npx,100%),1fr)` grids prevent horizontal scrolling on
  360–430px phones; the category strip scrolls internally.
- Line height 1.55; fluid heading sizes with `clamp()` (hero up to 44px,
  section heads up to 30px).
- Content column max-width 1240px, 18px side padding.
- Card radius 14px (`--radius`), soft green-tinted shadows
  (`--shadow`, `--shadow-lg`).
- Grids use `auto-fill` with `minmax()` (subject cards ≥262px, topic lists
  ≥272px, category tiles ≥172px), so layouts reflow without many breakpoints.
- Breakpoints: ≤1150px hides the wide-only top-nav links, ≤900px collapses
  the auth layout and footer, ≤700px switches to the mobile layout (bottom
  navigation, 2-column stats, smaller hero).

## Navigation chrome

- **Top bar (sticky):** hamburger button, logo + wordmark ("MCA Study
  *Wala*", with "Wala" in green), global search box, top nav (Home, Syllabus,
  Study Material, PYQs, Mock Tests), dark-mode toggle, Install App button
  (shown when the browser offers PWA install), and the auth area
  (Login / Sign Up, or the user's name + Logout).
- **Category strip:** a horizontally scrollable pill row under the top bar —
  Home, Syllabus, Study Material, About, Contact, Popular Now, Course
  Categories, Semester 1–3, PYQs, Mock Tests, Bookmarks, My History.
- **Side drawer menu:** the hamburger opens a dark-green gradient drawer
  (`min(320px, 86vw)`) sliding in from the left over a dimmed overlay.
  Sections: main pages (Home, Syllabus, Study Material, About, Contact) with
  large 20px links, "Study Tools" (PYQs, Mock Tests, Bookmarks, My History),
  and an Account block (Login / Create Free Account, or the logged-in user
  with My Dashboard + Logout). The current route is highlighted; the drawer
  closes on overlay click, close button, or link tap, and body scroll locks
  while it is open.
- **Mobile bottom navigation:** at ≤700px a fixed bottom bar appears with
  Home, PYQs, Mock, Saved (bookmarks), and Profile.
- **Footer:** dark green (`#10251a`), four columns — brand + summary, Study,
  Semesters (noting Semester 4 is dissertation only), Account — plus a
  one-line note.

## Dark and light mode

- Theme is `html[data-theme="dark"|"light"]`. An inline script in
  `index.html` sets it before first paint from the saved preference
  (`localStorage` key `pref:dark`), falling back to the OS
  `prefers-color-scheme`, so there is no flash of the wrong theme.
- The 🌙/☀️ toggle in the top bar switches and persists the choice; the
  `theme-color` meta updates with it (`#2f8d46` light, `#0d1f14` dark).
- Dark mode redefines the tokens (background `#0d1710`, card `#14231a`,
  text `#e6f2e8`, muted `#9db8a5`, border `#24402d`) and carries explicit
  contrast fixes: deeper green (`#1f7a3d`) behind white button text,
  white-on-gradient banner buttons keep dark text, gradient banners keep a
  deep green instead of the light dark-mode tint, tinted note sections
  (quick revision, exam focus) get dark variants, and inline SVG diagrams
  are recoloured (boxes, lines, arrows, caption text) so they stay readable.
- Server-rendered SEO pages include the same pre-paint theme script, so they
  respect the saved preference too.

## Motion and polish

- **Entrance:** sections and cards fade up (`fadeUp`, ~0.35–0.45s);
  scroll-reveal via `IntersectionObserver` with a small stagger.
- **Marquee:** a green gradient strip under the home hero scrolls subject
  names and feature phrases (30s linear loop, pauses on hover, edge fade
  mask).
- **Hero:** slowly shifting gradient background, animated shine text on the
  highlighted word, floating mini-cards (`floaty`).
- **Micro-interactions:** button shine sweep on hover, nav underline grow,
  logo tilt on hover, card lift + thumbnail-initial zoom, progress-bar
  shine, animated stat counters (count up once, ~900ms), back-to-top button
  after 600px of scroll, toast notifications, custom scrollbar and
  selection colour, visible focus rings.
- **Reduced motion:** `prefers-reduced-motion` disables animations,
  transitions, the marquee, and smooth scrolling; counters and reveal are
  skipped in JS as well.
- **Print:** top bar, footer, bottom nav, drawer, and reading tools are
  hidden; note sections avoid page-break splits.

## Reading experience

Topic pages are article-style: stacked note sections with a green left
border (Definition, Why It Matters, diagram, point-wise Explanation,
Working/Types, Example, Comparison table, Advantages, Limitations, Exam/PYQ
Focus, 1-minute Quick Revision), previous/next topic links, and reading
tools — Mark as Read, Bookmark, font size A−/A+ (14–22px, persisted as
`--read-size`), Share (Web Share API with copy-link fallback), and Print.
There is deliberately no table of contents on topic pages.

## Logo and icons

- `public/logo.svg` — emerald gradient rounded square, gold graduation cap
  over an open white book. Used as favicon and brand mark everywhere.
- PWA icons `public/icons/icon-192.png` and `icon-512.png` (maskable) are
  generated at build time by `scripts/generate-icons.js`, a dependency-free
  Node PNG writer that mirrors the SVG artwork pixel by pixel. The PNGs are
  gitignored build output. Manifest colours: background/theme `#14532d`.
- UI icons are text glyphs (⌂ ▦ ▤ ◎ ✉ ★ ◷ ✎ ↺) rather than an icon font,
  keeping the shell dependency-free.
