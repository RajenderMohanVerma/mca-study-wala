# SEO Implementation

The app itself uses hash routes (`#/topic/...`), which search engines cannot
index per topic. SEO is therefore handled by a parallel set of **clean URLs**
that return server-rendered HTML with the same content, plus standard meta,
structured data, sitemap, and robots handling. Canonical base:
`https://mca-study-wala.vercel.app`.

## Prerendered clean URLs (`api/seo.js`)

`vercel.json` rewrites clean URLs to the `api/seo.js` serverless function:

| Clean URL | Rewrite target | Page |
| --- | --- | --- |
| `/syllabus` | `/api/seo?type=page&page=syllabus` | Syllabus page + PDF links + subject lists |
| `/study-material` | `/api/seo?type=page&page=study-material` | All-subjects study material index |
| `/about` | `/api/seo?type=page&page=about` | About page |
| `/contact` | `/api/seo?type=page&page=contact` | Contact page |
| `/subject/<CODE>` | `/api/seo?type=subject&code=<CODE>` | Subject page: units + topic links |
| `/topic/<CODE>/<unitIdx>/<topicIdx>` | `/api/seo?type=topic&...` | Full topic note, all sections |
| `/pyq/<CODE>/<index>` | `/api/seo?type=pyq&...` | PYQ with point-wise answer |
| `/mock/<CODE>` | `/api/seo?type=mock&code=<CODE>` | Mock-test landing page per subject |

How it works:

- The function fetches `content.json` (and the subject's `notes/<CODE>.json`
  for topic/PYQ pages) from the same host and caches them in module scope.
- It renders a complete HTML document: breadcrumb navigation, the real
  content (topic pages include definition, why, explanation, working,
  example, comparison table, advantages, limitations, exam focus, quick
  revision, and related-topic links), an "Open in App" button into the
  matching hash route, a CTA band, and the site stylesheet — so users and
  crawlers see the same content (no cloaking).
- Unknown subjects/topics/pages return a proper 404 page.
- Responses carry `Cache-Control: public, s-maxage=86400,
  stale-while-revalidate=604800` for CDN caching.
- The pre-paint dark-mode script is included, so SEO pages respect the
  visitor's saved theme.

## Meta, Open Graph, Twitter, canonical

Every SEO page (and the SPA shell) includes:

- `<title>` and meta description (clipped to 160 chars) written per page
  from the actual subject/topic/question;
- `<meta name="robots" content="index, follow">`;
- a self-referencing `<link rel="canonical">` with the clean URL;
- Open Graph tags (`og:type`, `og:site_name`, `og:title`, `og:description`
  clipped to 200 chars, `og:url`, `og:image` = 512px icon) and the matching
  Twitter card tags (`summary` card);
- favicon (`/logo.svg`).

The home shell (`public/index.html`) additionally carries keywords, author,
and `theme-color` meta. Inside the SPA, `setPageMeta()` updates the document
title, description, OG/Twitter tags, and canonical on every route change,
pointing the canonical at the clean URL equivalent (e.g. `#/topic/...` →
`/topic/...`), so shared/bookmarked app states still reference the
indexable page.

## Structured data (JSON-LD)

- **Home:** `WebSite` (with `SearchAction` targeting `#/search?q={...}`),
  `Organization` (logo, founder), and `FAQPage` (free? subjects covered?
  negative marking? installable?).
- **Subject and mock pages:** `Course` (name, description, provider
  organization) + `BreadcrumbList`.
- **Topic pages:** `Article` (headline, description, author/publisher with
  logo) + `BreadcrumbList`.
- **PYQ pages:** `QAPage` with the question and accepted answer text +
  `BreadcrumbList`.
- **Syllabus / Study Material / About / Contact:** `WebPage` /
  `CollectionPage` / `AboutPage` / `ContactPage` + `BreadcrumbList`.

## Sitemap and robots

- `scripts/generate-sitemap.js` regenerates `public/sitemap.xml` and
  `public/robots.txt` from `content.json` on every build, so new content is
  included automatically.
- The sitemap currently lists **3,216 URLs**: home, the four static pages,
  the syllabus PDF, every subject (priority 0.9), every mock page (0.8),
  every topic (0.7), and every PYQ (0.8), each with `lastmod` (build date),
  weekly `changefreq`, and priority.
- `robots.txt` allows everything except `/api/` and points to the sitemap.

## Notes

- There is no guarantee of ranking; this setup makes every subject, topic,
  PYQ, and mock page properly crawlable and indexable with unique titles,
  descriptions, canonicals, and structured data.
- Submitting the sitemap in Google Search Console is a manual owner step
  outside the codebase.
