// Generates public/sitemap.xml + public/robots.txt from content.json.
const fs = require('fs'); const path = require('path');
const BASE = 'https://mca-study-wala.vercel.app';
const DATA = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'public', 'content.json'), 'utf8'));
const urls = [{ loc: BASE + '/', pri: '1.0' },
  { loc: BASE + '/syllabus', pri: '0.9' },
  { loc: BASE + '/MCA-Syllabus.pdf', pri: '0.8' },
  { loc: BASE + '/study-material', pri: '0.9' },
  { loc: BASE + '/about', pri: '0.6' },
  { loc: BASE + '/contact', pri: '0.6' }];
for (const s of DATA.subjects) {
  urls.push({ loc: `${BASE}/subject/${s.code}`, pri: '0.9' });
  if (DATA.mcqCounts[s.code]) urls.push({ loc: `${BASE}/mock/${s.code}`, pri: '0.8' });
  s.units.forEach((u, ui) => u.topics.forEach((t, ti) =>
    urls.push({ loc: `${BASE}/topic/${s.code}/${ui}/${ti}`, pri: '0.7' })));
}
for (const [code, list] of Object.entries(DATA.pyqs))
  list.forEach((q, i) => urls.push({ loc: `${BASE}/pyq/${code}/${i}`, pri: '0.8' }));
const today = new Date().toISOString().slice(0, 10);
const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
  urls.map(u => `  <url><loc>${u.loc}</loc><lastmod>${today}</lastmod><changefreq>weekly</changefreq><priority>${u.pri}</priority></url>`).join('\n') +
  `\n</urlset>\n`;
fs.writeFileSync(path.join(__dirname, '..', 'public', 'sitemap.xml'), xml);
fs.writeFileSync(path.join(__dirname, '..', 'public', 'robots.txt'),
  `User-agent: *\nAllow: /\nDisallow: /api/\n\nSitemap: ${BASE}/sitemap.xml\n`);
console.log('sitemap urls:', urls.length);
