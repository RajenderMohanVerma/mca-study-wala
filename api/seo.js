// Server-side prerendered SEO pages for clean URLs (/subject/..., /topic/...,
// /pyq/..., /mock/...). Same content for users and search engines, with a link
// into the interactive app. SPA hash routes cannot be indexed per-topic, so
// these pages make every subject/topic/PYQ discoverable by Google.
const BASE = 'https://mca-study-wala.vercel.app';
let contentCache = null;
const notesCache = {};
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const clip = (s, n) => { s = String(s || '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1) + '…' : s; };
const roman = n => ['I','II','III','IV'][n - 1] || n;

const proto = host => /localhost|127\.0\.0\.1/.test(host) ? 'http' : 'https';
async function getContent(host) {
  if (!contentCache) contentCache = await (await fetch(`${proto(host)}://${host}/content.json`)).json();
  return contentCache;
}
async function getNotes(host, code) {
  if (!notesCache[code]) {
    try { notesCache[code] = await (await fetch(`${proto(host)}://${host}/notes/${code}.json`)).json(); }
    catch { notesCache[code] = {}; }
  }
  return notesCache[code];
}
function page({ title, desc, canonical, body, jsonLd }) {
  return `<!DOCTYPE html>
<html lang="en"><head>
<meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${esc(title)}</title>
<meta name="description" content="${esc(clip(desc, 160))}">
<meta name="robots" content="index, follow">
<link rel="canonical" href="${esc(canonical)}">
<meta property="og:type" content="article">
<meta property="og:site_name" content="MCA Study Wala">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(clip(desc, 200))}">
<meta property="og:url" content="${esc(canonical)}">
<meta property="og:image" content="${BASE}/icons/icon-512.png">
<meta name="twitter:card" content="summary">
<meta name="twitter:title" content="${esc(title)}">
<meta name="twitter:description" content="${esc(clip(desc, 200))}">
<meta name="twitter:image" content="${BASE}/icons/icon-512.png">
<link rel="icon" type="image/svg+xml" href="/logo.svg">
<script>try{var d=JSON.parse(localStorage.getItem('pref:dark'));if(d===null)d=matchMedia('(prefers-color-scheme: dark)').matches;document.documentElement.dataset.theme=d?'dark':'light';}catch(e){}</script>
<link rel="stylesheet" href="/styles.css">
${jsonLd ? `<script type="application/ld+json">${JSON.stringify(jsonLd)}</script>` : ''}
</head><body>
<header class="topbar"><div class="topbar-inner">
<a class="brand" href="/"><img class="brand-logo" src="/logo.svg" alt="MCA Study Wala logo" width="40" height="40"><span>MCA Study <em>Wala</em></span></a>
<nav class="topnav"><a href="/">Courses</a><a href="/#/pyq">PYQs</a><a href="/#/mock">Mock Tests</a><a class="btn small" href="/#/signup">Sign Up Free</a></nav>
</div></header>
<main class="container">${body}
<section class="cta"><h2>Study free on MCA Study Wala</h2>
<p>Semester-wise notes, PYQs with answers and timed mock tests for every MCA subject.</p>
<p><a class="btn" href="/">Explore All Subjects</a></p></section>
</main>
<footer class="footer"><div class="footer-inner"><div class="foot-col foot-brand">
<p><strong>MCA Study Wala</strong> — free MCA notes, PYQs and mock tests, semester-wise.</p></div></div></footer>
</body></html>`;
}
const crumbs = items => ({
  '@context': 'https://schema.org', '@type': 'BreadcrumbList',
  itemListElement: items.map((it, i) => ({ '@type': 'ListItem', position: i + 1, name: it[0], item: BASE + it[1] }))
});

module.exports = async (req, res) => {
  try {
    const url = new URL(req.url, 'https://x');
    const type = url.searchParams.get('type');
    const code = url.searchParams.get('code') || '';
    const host = req.headers.host || 'mca-study-wala.vercel.app';
    const DATA = await getContent(host);
    const s = DATA.subjects.find(x => x.code === code);
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', 'public, s-maxage=86400, stale-while-revalidate=604800');
    if (!s) { res.statusCode = 404; return res.end(page({ title: 'Not Found | MCA Study Wala', desc: 'Page not found.', canonical: BASE + '/', body: '<h1>Page Not Found</h1><p><a href="/">Go to MCA Study Wala home</a></p>' })); }
    const topicCount = s.units.reduce((a, u) => a + u.topics.length, 0);

    if (type === 'subject') {
      const canonical = `${BASE}/subject/${code}`;
      const body = `<nav aria-label="breadcrumb"><a href="/">Home</a> › Semester ${s.sem} › ${esc(s.name)}</nav>
      <h1>${esc(s.name)} (${code}) — MCA Semester ${s.sem} Notes</h1>
      <p>Complete unit-wise notes for <strong>${esc(s.name)}</strong>: ${s.units.length} units, ${topicCount} topics with definition, point-wise explanation, example, advantages and limitations${DATA.pyqs[code] ? `, plus ${DATA.pyqs[code].length} previous-year questions with answers` : ''}${DATA.mcqCounts[code] ? ` and a ${DATA.mcqCounts[code]}-question mock test pool` : ''}. Free on MCA Study Wala.</p>
      <p><a class="btn" href="/#/subject/${code}">Open in App — Read Notes</a>
      ${DATA.pyqs[code] ? `<a class="btn secondary" href="/#/pyq/${code}">PYQs with Answers</a>` : ''}
      ${DATA.mcqCounts[code] ? `<a class="btn secondary" href="/mock/${code}">Mock Test</a>` : ''}</p>
      ${s.units.map((u, ui) => `<section class="unit"><h2>Unit ${roman(u.n)}</h2><ul class="topic-list">
        ${u.topics.map((t, ti) => `<li><a href="/topic/${code}/${ui}/${ti}">${esc(t.t)}</a></li>`).join('')}</ul></section>`).join('')}`;
      return res.end(page({
        title: `${s.name} (${code}) Notes — MCA Semester ${s.sem} | MCA Study Wala`,
        desc: `${s.name} complete notes: ${topicCount} topics unit-wise with examples, PYQs and mock tests. Free MCA Semester ${s.sem} study material.`,
        canonical, body,
        jsonLd: [{ '@context': 'https://schema.org', '@type': 'Course', name: `${s.name} (${code})`,
          description: `MCA Semester ${s.sem} ${s.name} notes, PYQs and mock tests.`,
          provider: { '@type': 'Organization', name: 'MCA Study Wala', sameAs: BASE }, url: canonical },
          crumbs([['Home', '/'], [s.name, `/subject/${code}`]])]
      }));
    }

    if (type === 'topic') {
      const ui = Number(url.searchParams.get('ui')), ti = Number(url.searchParams.get('ti'));
      const unit = s.units[ui], topic = unit && unit.topics[ti];
      if (!topic) { res.statusCode = 404; return res.end('Not found'); }
      const notes = await getNotes(host, code);
      const e = notes[topic.t + '|Unit' + unit.n] || notes[topic.t] || {};
      const canonical = `${BASE}/topic/${code}/${ui}/${ti}`;
      const sec = (h, inner) => inner ? `<section class="note-section"><h2>${h}</h2>${inner}</section>` : '';
      const list = arr => arr && arr.length ? `<ul>${arr.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : '';
      const related = unit.topics.map((t, i) => ({ t, i })).filter(x => x.i !== ti).slice(0, 8);
      const body = `<nav aria-label="breadcrumb"><a href="/">Home</a> › <a href="/subject/${code}">${esc(s.name)}</a> › Unit ${roman(unit.n)}</nav>
      <article><h1>${esc(topic.t)} — ${esc(s.name)} (${code})</h1>
      <p><a class="btn" href="/#/topic/${code}/${ui}/${ti}">Open in App — Mark as Read, Bookmark &amp; Diagrams</a></p>
      ${sec('Definition', e.d ? `<p>${esc(e.d)}</p>` : '')}
      ${sec('Why It Matters / Where It Is Used', e.w ? `<p>${esc(e.w)}</p>` : '')}
      ${sec('Explanation (Point-wise)', list(e.p))}
      ${sec('Working / Types (Step by Step)', e.s && e.s.length ? `<ol>${e.s.map(x => `<li>${esc(x)}</li>`).join('')}</ol>` : '')}
      ${sec('Example', e.e ? `<p>${esc(e.e)}</p>` : '')}
      ${e.c && e.c.h && e.c.r ? sec('Comparison', `<div class="table-wrap"><table><thead><tr>${e.c.h.map(h => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${e.c.r.map(r => `<tr>${r.map(c => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`) : ''}
      ${sec('Advantages', e.a ? `<p>${esc(e.a)}</p>` : '')}
      ${sec('Disadvantages / Limitations', e.l ? `<p>${esc(e.l)}</p>` : '')}
      ${sec('Exam / PYQ Focus', e.x ? `<p>${esc(e.x)}</p>` : '')}
      ${sec('Quick Revision (1 Minute)', list(e.r))}
      </article>
      <section><h2>Related Topics in Unit ${roman(unit.n)}</h2><ul class="topic-list">
      ${related.map(({ t, i }) => `<li><a href="/topic/${code}/${ui}/${i}">${esc(t.t)}</a></li>`).join('')}</ul></section>`;
      return res.end(page({
        title: `${topic.t} — ${s.name} Notes (${code}) | MCA Study Wala`,
        desc: e.d || `${topic.t} explained with definition, example, advantages and limitations for MCA ${s.name}.`,
        canonical, body,
        jsonLd: [{ '@context': 'https://schema.org', '@type': 'Article', headline: `${topic.t} — ${s.name}`,
          description: clip(e.d || topic.t, 200), url: canonical,
          author: { '@type': 'Organization', name: 'MCA Study Wala' },
          publisher: { '@type': 'Organization', name: 'MCA Study Wala', logo: { '@type': 'ImageObject', url: BASE + '/icons/icon-512.png' } } },
          crumbs([['Home', '/'], [s.name, `/subject/${code}`], [topic.t, `/topic/${code}/${ui}/${ti}`]])]
      }));
    }

    if (type === 'pyq') {
      const idx = Number(url.searchParams.get('idx'));
      const q = DATA.pyqs[code] && DATA.pyqs[code][idx];
      if (!q) { res.statusCode = 404; return res.end('Not found'); }
      const canonical = `${BASE}/pyq/${code}/${idx}`;
      const notes = await getNotes(host, code);
      const e = q.topic ? (notes[q.topic + '|Unit' + (q.unit || 1)] || notes[q.topic] || {}) : {};
      const points = (q.points && q.points.length) ? q.points : (e.p || []);
      const body = `<nav aria-label="breadcrumb"><a href="/">Home</a> › <a href="/subject/${code}">${esc(s.name)}</a> › PYQ</nav>
      <article><h1>${esc(q.q)}</h1>
      <p class="muted">${esc(s.name)} (${code}) • ${esc(q.source || 'Previous-year question')}</p>
      <p><a class="btn" href="/#/pyq/${code}/${idx}">Open in App</a> <a class="btn secondary" href="/#/pyq/${code}">All ${esc(s.name)} PYQs</a></p>
      ${e.d ? `<section class="note-section"><h2>Definition</h2><p>${esc(e.d)}</p></section>` : ''}
      ${points.length ? `<section class="note-section"><h2>Point-wise Answer</h2><ul>${points.map(p => `<li>${esc(p)}</li>`).join('')}</ul></section>` : ''}
      ${e.e ? `<section class="note-section"><h2>Example</h2><p>${esc(e.e)}</p></section>` : ''}
      ${e.a ? `<section class="note-section"><h2>Advantages</h2><p>${esc(e.a)}</p></section>` : ''}
      ${e.l ? `<section class="note-section"><h2>Disadvantages / Limitations</h2><p>${esc(e.l)}</p></section>` : ''}
      </article>`;
      return res.end(page({
        title: `${clip(q.q, 90)} — ${s.name} PYQ Answer | MCA Study Wala`,
        desc: clip(points.join(' ') || e.d || q.q, 160),
        canonical, body,
        jsonLd: [{ '@context': 'https://schema.org', '@type': 'QAPage',
          mainEntity: { '@type': 'Question', name: q.q,
            acceptedAnswer: { '@type': 'Answer', text: clip(points.join(' ') || e.d || '', 1000) } } },
          crumbs([['Home', '/'], [s.name, `/subject/${code}`], ['PYQ', `/pyq/${code}/${idx}`]])]
      }));
    }

    if (type === 'mock') {
      const canonical = `${BASE}/mock/${code}`;
      const n = DATA.mcqCounts[code] || 0;
      const body = `<nav aria-label="breadcrumb"><a href="/">Home</a> › <a href="/subject/${code}">${esc(s.name)}</a> › Mock Test</nav>
      <h1>${esc(s.name)} Mock Test (${code}) — ${n} MCQs</h1>
      <p>Free timed mock test for MCA Semester ${s.sem} ${esc(s.name)}: ${n} real concept-based questions, exactly 1 minute per question, 1 mark per question, no negative marking, instant result with unit-wise analysis. Retakes give fresh questions.</p>
      <p><a class="btn" href="/#/mock/${code}">Start Mock Test (Free Login)</a>
      <a class="btn secondary" href="/subject/${code}">Read ${esc(s.name)} Notes First</a></p>
      <section><h2>Units Covered</h2><ul>${s.units.map(u => `<li>Unit ${roman(u.n)} — ${u.topics.length} topics</li>`).join('')}</ul></section>`;
      return res.end(page({
        title: `${s.name} Mock Test — ${n} MCQs, No Negative Marking | MCA Study Wala`,
        desc: `Free ${s.name} (${code}) mock test with ${n} MCQs, 1 minute per question, no negative marking and instant unit-wise result.`,
        canonical, body,
        jsonLd: [{ '@context': 'https://schema.org', '@type': 'Course', name: `${s.name} Mock Test`,
          description: `Timed MCQ mock test for ${s.name}.`,
          provider: { '@type': 'Organization', name: 'MCA Study Wala', sameAs: BASE }, url: canonical },
          crumbs([['Home', '/'], [s.name, `/subject/${code}`], ['Mock Test', `/mock/${code}`]])]
      }));
    }

    res.statusCode = 404; return res.end('Not found');
  } catch (e) {
    console.error(e);
    res.statusCode = 500; res.end('Server error');
  }
};
