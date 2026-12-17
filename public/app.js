'use strict';
const app = document.getElementById('app');
let DATA = null, USER = null, PROGRESS = {}, deferredInstall = null, testState = null, timerId = null;

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const subjectByCode = code => DATA.subjects.find(s => s.code === code);
const roman = n => ['I','II','III','IV'][n-1] || n;
const topicCount = s => s.units.reduce((a,u)=>a+u.topics.length,0);

async function api(path, opts={}) {
  const r = await fetch(path, {headers:{'Content-Type':'application/json'}, credentials:'same-origin', ...opts});
  const data = await r.json().catch(()=>({}));
  if (!r.ok) throw new Error(data.error || 'Request failed');
  return data;
}
async function loadUser() {
  try { USER = (await api('/api/me')).user; } catch { USER = null; }
  renderAuth();
  if (USER) {
    try { const p = await api('/api/progress'); PROGRESS = {}; p.progress.forEach(x=>PROGRESS[x.item_key]=x); } catch {}
  } else PROGRESS = {};
}
function renderAuth() {
  const el = document.getElementById('authArea');
  el.innerHTML = USER
    ? `<a href="#/profile">${esc(USER.name.split(' ')[0])} (@${esc(USER.username)})</a> <button class="btn small secondary" id="logoutBtn">Logout</button>`
    : `<a href="#/login">Login</a> <a class="btn small" href="#/signup">Sign Up</a>`;
  const b = document.getElementById('logoutBtn');
  if (b) b.onclick = async () => { await api('/api/logout',{method:'POST',body:'{}'}).catch(()=>{}); USER=null; PROGRESS={}; renderAuth(); location.hash='#/'; };
}
window.addEventListener('beforeinstallprompt', e => {
  e.preventDefault(); deferredInstall = e;
  document.getElementById('installBtn').classList.remove('hidden');
});
document.getElementById('installBtn').onclick = async () => {
  if (!deferredInstall) return;
  deferredInstall.prompt(); await deferredInstall.userChoice; deferredInstall = null;
  document.getElementById('installBtn').classList.add('hidden');
};
document.getElementById('globalSearch').onsubmit = e => {
  e.preventDefault();
  const q = document.getElementById('searchInput').value.trim();
  if (q) location.hash = '#/search?q=' + encodeURIComponent(q);
};
document.addEventListener('click', e => {
  const a = e.target.closest('[data-scroll]'); if (!a) return;
  const id = a.dataset.scroll;
  const go = () => { const el = document.getElementById(id); if (el) el.scrollIntoView({behavior:'smooth', block:'start'}); };
  if (location.hash && location.hash !== '#/') { location.hash = '#/'; setTimeout(go, 120); }
  else { e.preventDefault(); go(); }
});
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(()=>{});

/* ---------- diagrams (inline SVG) ---------- */
function svgBox(x,y,w,h,label,sub='') {
  return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="8" fill="#e8f5ec" stroke="#16a34a"/><text x="${x+w/2}" y="${y+h/2-(sub?4:-4)}" text-anchor="middle" font-size="13" font-weight="bold" fill="#14532d">${label}</text>${sub?`<text x="${x+w/2}" y="${y+h/2+14}" text-anchor="middle" font-size="11" fill="#5b6b60">${sub}</text>`:''}`;
}
function diagramFor(topic, subject) {
  const t = topic.toLowerCase(); const subj = subject.name.toLowerCase();
  let inner = null, title = '';
  if (/\bosi\b|tcp\/ip protocol suite|reference model/.test(t) && /network/.test(subj)) {
    title='OSI vs TCP/IP layers';
    const osi=['Application','Presentation','Session','Transport','Network','Data Link','Physical'];
    inner = osi.map((l,i)=>svgBox(20,10+i*38,170,32,(7-i)+'. '+l)).join('') +
      ['Application','Transport','Internet','Network Access'].map((l,i)=>svgBox(260,10+i*66,170,56,l)).join('') +
      '<text x="105" y="292" text-anchor="middle" font-weight="bold">OSI (7 layers)</text><text x="345" y="292" text-anchor="middle" font-weight="bold">TCP/IP (4 layers)</text>';
    return wrapDiagram(title, inner, 450, 305);
  }
  if (/handshake|tcp connection|connection management/.test(t) && /network/.test(subj)) {
    title='TCP 3-way handshake';
    inner = svgBox(20,10,110,36,'Client')+svgBox(320,10,110,36,'Server')+
      arrow(130,80,320,110,'1. SYN (seq=x)')+arrow(320,150,130,180,'2. SYN+ACK (seq=y, ack=x+1)')+arrow(130,220,320,250,'3. ACK (ack=y+1)')+
      '<text x="225" y="292" text-anchor="middle">Connection established — data transfer can begin</text>';
    return wrapDiagram(title, inner, 450, 305);
  }
  if (/er model|e-?r diagram|entity-relationship|generalization|specialization|aggregation/.test(t) && /database/.test(subj)) {
    title='ER diagram basics';
    inner = svgBox(20,70,130,50,'Student','entity')+svgBox(300,70,130,50,'Course','entity')+
      `<polygon points="225,60 285,95 225,130 165,95" fill="#fef3c7" stroke="#f59e0b"/><text x="225" y="99" text-anchor="middle" font-weight="bold">Enrolls</text>`+
      '<line x1="150" y1="95" x2="165" y2="95" stroke="#333"/><line x1="285" y1="95" x2="300" y2="95" stroke="#333"/>'+
      '<text x="155" y="85">M</text><text x="288" y="85">N</text>'+
      `<ellipse cx="85" cy="30" rx="55" ry="18" fill="#eef6ff" stroke="#3b82f6"/><text x="85" y="34" text-anchor="middle" font-size="12">RollNo (key)</text>`+
      '<line x1="85" y1="48" x2="85" y2="70" stroke="#333"/><text x="225" y="165" text-anchor="middle">Rectangle = entity, Diamond = relationship, Ellipse = attribute</text>';
    return wrapDiagram(title, inner, 450, 180);
  }
  if (/binary search tree|\bbst\b|\bavl\b/.test(t) || (/binary tree|tree traversal/.test(t) && /data|algorithm/.test(subj))) {
    title='Binary Search Tree (left &lt; root &lt; right)';
    const node=(x,y,v)=>`<circle cx="${x}" cy="${y}" r="22" fill="#e8f5ec" stroke="#16a34a"/><text x="${x}" y="${y+5}" text-anchor="middle" font-weight="bold">${v}</text>`;
    inner = '<line x1="225" y1="40" x2="125" y2="100" stroke="#333"/><line x1="225" y1="40" x2="325" y2="100" stroke="#333"/>'+
      '<line x1="125" y1="122" x2="75" y2="175" stroke="#333"/><line x1="125" y1="122" x2="175" y2="175" stroke="#333"/>'+
      '<line x1="325" y1="122" x2="275" y2="175" stroke="#333"/><line x1="325" y1="122" x2="375" y2="175" stroke="#333"/>'+
      node(225,40,50)+node(125,110,30)+node(325,110,70)+node(75,190,20)+node(175,190,40)+node(275,190,60)+node(375,190,80)+
      '<text x="225" y="238" text-anchor="middle">Inorder traversal: 20, 30, 40, 50, 60, 70, 80 (sorted)</text>';
    return wrapDiagram(title, inner, 450, 250);
  }
  if (/process state|process concept|scheduling criteria|scheduling algorithm/.test(t) && /operating/.test(subj)) {
    title='Process state diagram';
    inner = svgBox(10,80,90,44,'New')+svgBox(140,80,90,44,'Ready')+svgBox(270,80,100,44,'Running')+svgBox(270,10,100,44,'Waiting','I/O')+svgBox(140,170,90,44,'Terminated')+
      arrow(100,102,140,102,'admit')+arrow(230,95,270,95,'dispatch')+arrow(270,115,230,115,'timeout')+
      arrow(320,80,320,54,'I/O wait')+arrow(270,32,185,80,'I/O done')+arrow(300,124,230,185,'exit');
    return wrapDiagram(title, inner, 400, 230);
  }
  if (/\bgraphs?\b|spanning tree|shortest path|breadth.first|depth.first/.test(t) && !/cryptograph|graphic/.test(t)) {
    title='Graph example (vertices and weighted edges)';
    const node=(x,y,v)=>`<circle cx="${x}" cy="${y}" r="22" fill="#e8f5ec" stroke="#16a34a"/><text x="${x}" y="${y+5}" text-anchor="middle" font-weight="bold">${v}</text>`;
    inner = '<line x1="90" y1="60" x2="225" y2="40" stroke="#333"/><line x1="90" y1="60" x2="140" y2="170" stroke="#333"/>'+
      '<line x1="225" y1="40" x2="360" y2="70" stroke="#333"/><line x1="225" y1="40" x2="300" y2="170" stroke="#333"/><line x1="140" y1="170" x2="300" y2="170" stroke="#333"/>'+
      '<text x="150" y="42">4</text><text x="100" y="120">2</text><text x="295" y="45">1</text><text x="275" y="105">5</text><text x="215" y="162">3</text>'+
      node(90,60,'A')+node(225,40,'B')+node(360,70,'C')+node(140,170,'D')+node(300,170,'E');
    return wrapDiagram(title, inner, 450, 210);
  }
  if (/normali[sz]ation|normal forms?\b/.test(t) && /database/.test(subj)) {
    title='Normalization flow';
    inner = ['1NF','2NF','3NF','BCNF'].map((l,i)=>svgBox(15+i*112,50,92,48,l,['atomic','no partial','no transitive','determinant=key'][i])).join('')+
      [0,1,2].map(i=>arrow(107+i*112,74,127+i*112,74,'')).join('');
    return wrapDiagram(title, inner, 465, 125);
  }
  if (/\bstacks?\b|\bqueues?\b/.test(t) && /data|algorithm|compiler/.test(subj)) {
    title='Stack (LIFO) vs Queue (FIFO)';
    inner = [0,1,2].map(i=>svgBox(40,30+i*42,110,36,['Top: 30','20','10'][i])).join('')+
      '<text x="95" y="175" text-anchor="middle" font-weight="bold">Stack — push/pop at top</text>'+
      [0,1,2].map(i=>svgBox(230+i*72,60,64,44,['10','20','30'][i])).join('')+
      '<text x="335" y="135" text-anchor="middle" font-weight="bold">Queue — front out, rear in</text>';
    return wrapDiagram(title, inner, 465, 190);
  }
  if (/semaphore|critical section/.test(t) && /operating/.test(subj)) {
    title='Critical section with semaphore';
    inner = svgBox(15,60,120,52,'Process A')+svgBox(165,60,130,52,'Critical Section','mutex = 0')+svgBox(325,60,120,52,'Process B','waiting')+
      arrow(135,86,165,86,'wait()')+arrow(325,86,295,86,'blocked')+
      '<text x="230" y="150" text-anchor="middle">signal() on exit wakes the waiting process</text>';
    return wrapDiagram(title, inner, 460, 170);
  }
  if (/inheritance|polymorphism/.test(t) && /java|object oriented software/.test(subj)) {
    title='Inheritance example';
    inner = svgBox(165,15,130,46,'Animal','sound()')+svgBox(55,120,130,46,'Dog','sound(): Bark')+svgBox(275,120,130,46,'Cat','sound(): Meow')+
      '<line x1="150" y1="120" x2="215" y2="61" stroke="#333"/><line x1="310" y1="120" x2="245" y2="61" stroke="#333"/>'+
      '<text x="230" y="195" text-anchor="middle">Subclasses override sound() — run-time polymorphism</text>';
    return wrapDiagram(title, inner, 460, 210);
  }
  return '';
}
function arrow(x1,y1,x2,y2,label) {
  const mx=(x1+x2)/2, my=(y1+y2)/2;
  return `<defs><marker id="ah" markerWidth="8" markerHeight="8" refX="7" refY="3" orient="auto"><path d="M0,0 L7,3 L0,6" fill="#333"/></marker></defs><line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#333" marker-end="url(#ah)"/>${label?`<text x="${mx}" y="${my-6}" text-anchor="middle" font-size="12">${label}</text>`:''}`;
}
function wrapDiagram(title, inner, w, h) {
  return `<div class="diagram"><strong>${title}</strong><br><svg viewBox="0 0 ${w} ${h}" width="100%" style="max-width:${w}px" role="img" aria-label="${esc(title)}">${inner}</svg></div>`;
}

/* ---------- topic notes (authored proper notes, lazy-loaded) ---------- */
const NOTES = {}, notesPromises = {};
function loadNotes(code) {
  if (NOTES[code]) return Promise.resolve(NOTES[code]);
  if (!notesPromises[code]) notesPromises[code] = fetch('/notes/' + code + '.json').then(r => r.json()).then(d => { NOTES[code] = d; return d; });
  return notesPromises[code];
}
function noteEntry(code, unitN, topic) {
  const bySubject = NOTES && NOTES[code];
  if (!bySubject) return null;
  return bySubject[topic + '|Unit' + unitN] || bySubject[topic] || null;
}
function comparisonTable(c) {
  if (!c || !c.h || !c.r || !c.r.length) return '';
  return `<section class="note-section" id="sec-compare"><h2>Comparison</h2>
    <div class="table-wrap"><table><thead><tr>${c.h.map(h => `<th>${esc(h)}</th>`).join('')}</tr></thead>
    <tbody>${c.r.map(row => `<tr>${row.map(cell => `<td>${esc(cell)}</td>`).join('')}</tr>`).join('')}</tbody></table></div></section>`;
}
function noteSections(entry, subject, topic) {
  const secs = [['sec-def','Definition']];
  if (entry.w) secs.push(['sec-why','Why It Matters']);
  secs.push(['sec-explain','Explanation']);
  if (entry.s && entry.s.length) secs.push(['sec-working','Working / Types']);
  secs.push(['sec-example','Example']);
  if (entry.c) secs.push(['sec-compare','Comparison']);
  secs.push(['sec-adv','Advantages'],['sec-lim','Limitations']);
  if (entry.x) secs.push(['sec-exam','Exam Focus']);
  if (entry.r && entry.r.length) secs.push(['sec-revision','Quick Revision']);
  const toc = `<nav class="toc"><strong>Table of Contents</strong><ol>${secs.map(([id,label]) => `<li><a href="javascript:void(0)" onclick="document.getElementById('${id}').scrollIntoView({behavior:'smooth'})">${label}</a></li>`).join('')}</ol></nav>`;
  return toc + `
  <section class="note-section" id="sec-def"><h2>Definition</h2><p>${esc(entry.d)}</p></section>
  ${entry.w ? `<section class="note-section" id="sec-why"><h2>Why It Matters / Where It Is Used</h2><p>${esc(entry.w)}</p></section>` : ''}
  ${diagramFor(topic, subject)}
  <section class="note-section" id="sec-explain"><h2>Explanation (Point-wise)</h2>
    <ul>${entry.p.map(p => `<li>${esc(p)}</li>`).join('')}</ul></section>
  ${entry.s && entry.s.length ? `<section class="note-section" id="sec-working"><h2>Working / Types (Step by Step)</h2>
    <ol>${entry.s.map(p => `<li>${esc(p)}</li>`).join('')}</ol></section>` : ''}
  <section class="note-section" id="sec-example"><h2>Example</h2><p>${esc(entry.e)}</p></section>
  ${comparisonTable(entry.c)}
  <section class="note-section" id="sec-adv"><h2>Advantages</h2><p>${esc(entry.a)}</p></section>
  <section class="note-section" id="sec-lim"><h2>Disadvantages / Limitations</h2><p>${esc(entry.l)}</p></section>
  ${entry.x ? `<section class="note-section exam-focus" id="sec-exam"><h2>Exam / PYQ Focus</h2><p>${esc(entry.x)}</p></section>` : ''}
  ${entry.r && entry.r.length ? `<section class="note-section quick-revision" id="sec-revision"><h2>Quick Revision (1 Minute)</h2>
    <ul>${entry.r.map(p => `<li>${esc(p)}</li>`).join('')}</ul></section>` : ''}`;
}
function topicNotes(subject, unit, topicObj, ui) {
  const topic = topicObj.t;
  const entry = noteEntry(subject.code, unit.n, topic);
  const related = unit.topics
    .map((t, ti) => ({ t: t.t, ti }))
    .filter(x => x.t !== topic)
    .slice(0, 6);
  const relatedHtml = related.length ? `
  <section class="note-section"><h2>Related Topics in Unit ${roman(unit.n)}</h2>
    <ul>${related.map(x => `<li><a href="#/topic/${subject.code}/${ui}/${x.ti}">${esc(x.t)}</a></li>`).join('')}</ul></section>` : '';
  if (!entry) {
    return `<div class="card"><p>Notes for <strong>${esc(topic)}</strong> are being updated. Please check back shortly.</p></div>${relatedHtml}`;
  }
  return noteSections(entry, subject, topic) + relatedHtml;
}

/* ---------- views ---------- */
function backLink(hash, label) { return `<a class="back" href="${hash}">← Back to ${label}</a>`; }
const PALETTES = [
  'linear-gradient(120deg,#14532d,#2f8d46)','linear-gradient(120deg,#0f4c5c,#1b9aaa)',
  'linear-gradient(120deg,#3b2d8f,#7c5cd6)','linear-gradient(120deg,#8a4b0f,#e08a1e)',
  'linear-gradient(120deg,#7a1f3d,#c94f7c)','linear-gradient(120deg,#1d4e89,#3f8fd2)',
  'linear-gradient(120deg,#5b3a8e,#9b5de5)','linear-gradient(120deg,#0b5563,#12a5a5)'];
const paletteFor = code => PALETTES[[...code].reduce((a,c)=>a+c.charCodeAt(0),0) % PALETTES.length];
const initialsFor = name => name.replace(/[^A-Za-z ]/g,'').split(' ').filter(w=>w.length>2).slice(0,2).map(w=>w[0]).join('').toUpperCase() || 'MCA';
function subjectCard(s) {
  const pyq = DATA.pyqs[s.code], mock = DATA.mcqCounts && DATA.mcqCounts[s.code];
  return `<a class="course-card" href="#/subject/${s.code}">
    <div class="thumb" style="background:${paletteFor(s.code)}"><span class="thumb-init">${initialsFor(s.name)}</span><span class="thumb-code">${s.code}</span></div>
    <div class="course-body">
      <h3>${esc(s.name)}</h3>
      <div class="course-meta"><span>▤ ${topicCount(s)} topics</span><span>▦ ${s.units.length} units</span>${mock?`<span>◷ ${mock} MCQs</span>`:''}</div>
      <div class="course-tags"><span class="code">Semester ${s.sem}</span>${pyq?`<span class="badge">${pyq.length} PYQs</span>`:''}<span class="badge">A-to-Z Notes</span></div>
      <div class="level">Level: <b>Semester ${s.sem} • Exam Ready</b></div>
      <div class="course-foot"><span class="free">Free</span><span class="go">Explore →</span></div>
    </div></a>`;
}
function mockCard(code) {
  const s = subjectByCode(code);
  return `<a class="course-card" href="#/mock/${code}">
    <div class="thumb" style="background:${paletteFor(code)}"><span class="thumb-init">${initialsFor(s.name)}</span><span class="thumb-code">${code}</span></div>
    <div class="course-body">
      <h3>${esc(s.name)} — Mock Test</h3>
      <div class="course-meta"><span>◷ 1 min / question</span><span>▤ ${DATA.mcqCounts[code]} questions pool</span></div>
      <div class="course-tags"><span class="code">Semester ${s.sem}</span><span class="badge">No Negative Marking</span><span class="badge">Fresh Retakes</span></div>
      <div class="level">Format: <b>20 / 30 / 45 questions</b></div>
      <div class="course-foot"><span class="free">Free</span><span class="go">Start Test →</span></div>
    </div></a>`;
}
function sectionHead(title, sub, linkHref, linkText) {
  return `<div class="section-head"><div><h2>${title}</h2>${sub?`<p>${sub}</p>`:''}</div>${linkHref?`<a href="${linkHref}">${linkText} →</a>`:''}</div>`;
}
function viewHome() {
  const totalTopics = DATA.subjects.reduce((a,s)=>a+topicCount(s),0);
  const totalPyq = Object.values(DATA.pyqs).reduce((a,v)=>a+v.length,0);
  const totalMcq = Object.values(DATA.mcqCounts||{}).reduce((a,v)=>a+v,0);
  const popular = DATA.subjects.filter(s=>s.sem===1);
  const catTile = (ico, bg, title, sub, attrs) =>
    `<a class="cat-tile" ${attrs}><span class="cat-ico" style="background:${bg}">${ico}</span>${title}<small>${sub}</small></a>`;
  app.innerHTML = `
  <section class="hero">
    <div>
      <h1>Learn MCA, <em>Subject by Subject</em></h1>
      <p>Proper notes for every syllabus topic, previous-year questions with point-wise answers, and timed mock tests — all in one free platform.</p>
      <form class="hero-search" id="heroSearch">
        <input id="heroSearchInput" type="search" placeholder="Search a topic — try &quot;TCP handshake&quot;, &quot;deadlock&quot;…" autocomplete="off" aria-label="Search a topic">
        <button type="submit">Search</button>
      </form>
      <div class="hero-chips">
        ${['Deadlock','TCP','Normalization','Semaphore','Graph','Inheritance'].map(t=>`<a href="#/search?q=${encodeURIComponent(t)}">${t}</a>`).join('')}
      </div>
      <div class="hero-stats">
        <div><b>${DATA.subjects.length}</b><span>Theory Subjects</span></div>
        <div><b>${totalTopics.toLocaleString('en-IN')}</b><span>Topic Notes</span></div>
        <div><b>${totalPyq}</b><span>PYQs Answered</span></div>
        <div><b>${totalMcq.toLocaleString('en-IN')}</b><span>Mock MCQs</span></div>
      </div>
    </div>
    <div class="hero-art" aria-hidden="true">
      <div class="mini"><b>▤ A-to-Z Topic Notes</b><span>Definition • Example • Advantages • Limitations</span></div>
      <div class="mini"><b>◷ Timed Mock Tests</b><span>1 minute per question • No negative marking</span></div>
      <div class="mini"><b>◎ History Saved</b><span>Login once — progress stays in your account</span></div>
    </div>
  </section>

  <section class="section" id="popular">
    ${sectionHead('Popular Now','Semester 1 subjects students start with — notes, PYQs and mock tests ready.')}
    <div class="hscroll">${popular.map(subjectCard).join('')}</div>
  </section>

  <section class="section" id="categories">
    ${sectionHead('Course Categories','Pick your semester, or jump straight to PYQs and mock tests.')}
    <div class="cat-grid">
      ${catTile('1','linear-gradient(120deg,#14532d,#2f8d46)','Semester 1',DATA.subjects.filter(s=>s.sem===1).length+' subjects','href="#/" data-scroll="sem-1"')}
      ${catTile('2','linear-gradient(120deg,#0f4c5c,#1b9aaa)','Semester 2',DATA.subjects.filter(s=>s.sem===2).length+' subjects','href="#/" data-scroll="sem-2"')}
      ${catTile('3','linear-gradient(120deg,#3b2d8f,#7c5cd6)','Semester 3',DATA.subjects.filter(s=>s.sem===3).length+' subjects','href="#/" data-scroll="sem-3"')}
      ${catTile('▤','linear-gradient(120deg,#8a4b0f,#e08a1e)','PYQs',totalPyq+' questions answered','href="#/pyq"')}
      ${catTile('◷','linear-gradient(120deg,#7a1f3d,#c94f7c)','Mock Tests',totalMcq.toLocaleString('en-IN')+' MCQs','href="#/mock"')}
      ${catTile('◎','linear-gradient(120deg,#1d4e89,#3f8fd2)','My History','Scores & bookmarks','href="#/profile"')}
    </div>
  </section>

  <section class="section" id="all-subjects">
    ${sectionHead('All Subjects','Every theory subject from the MCA syllabus, unit-wise.')}
    <div class="filter-row" id="semFilter">
      ${[0,1,2,3].map(n=>`<button class="filter-btn ${n===0?'active':''}" data-sem="${n}">${n===0?'All Semesters':'Semester '+n}</button>`).join('')}
    </div>
    <div id="subjectSections">
    ${[1,2,3].map(sem=>`<div class="sem-block" id="sem-${sem}" data-sem="${sem}">
      <h3 style="margin:22px 0 14px">Semester ${sem} <span class="muted" style="font-size:14px">• ${DATA.subjects.filter(s=>s.sem===sem).length} subjects</span></h3>
      <div class="grid">${DATA.subjects.filter(s=>s.sem===sem).map(subjectCard).join('')}</div></div>`).join('')}
    <div class="sem-block" data-sem="4">
      <h3 style="margin:22px 0 14px">Semester 4</h3>
      <div class="card"><strong>Dissertation (Major Project)</strong><p class="muted" style="margin-bottom:0">Semester 4 has no theory subjects — it is dissertation only.</p></div>
    </div>
    </div>
  </section>

  <section class="section" id="mock-section">
    ${sectionHead('Mock Tests','Real concept-based questions for every subject. Retakes always give a fresh set.','#/mock','All Mock Tests')}
    <div class="hscroll">${popular.map(s=>mockCard(s.code)).join('')}</div>
  </section>

  <section class="section">
    ${sectionHead('Why MCA Study Wala','Everything you need for exam preparation, in one place.')}
    <div class="feature-grid">
      <div class="feature"><div class="f-ico">▤</div><h3>Proper A-to-Z Notes</h3><p>Every topic with definition, point-wise explanation, example, advantages and limitations — no filler lines.</p></div>
      <div class="feature"><div class="f-ico">✎</div><h3>PYQs with Answers</h3><p>Previous-year questions explained in detail, so one reading is enough for the exam hall.</p></div>
      <div class="feature"><div class="f-ico">◷</div><h3>Timed Mock Tests</h3><p>Exactly 1 minute per question, 1 mark each, no negative marking, instant unit-wise result.</p></div>
      <div class="feature"><div class="f-ico">◎</div><h3>Progress That Stays</h3><p>Login once — mock history, read topics and bookmarks stay saved in your account on any device.</p></div>
    </div>
  </section>

  <section class="cta">
    <h2>Start studying today — it is completely free</h2>
    <p>Create an account to save your mock history and bookmarks, or install the app on your phone for one-tap study.</p>
    <div class="row" style="justify-content:center">
      ${USER?'<a class="btn" href="#/mock">Take a Mock Test</a><a class="btn secondary" href="#/profile">My History</a>'
            :'<a class="btn" href="#/signup">Create Free Account</a><a class="btn secondary" href="#/login">Login</a>'}
    </div>
  </section>`;
  const hs = document.getElementById('heroSearch');
  hs.onsubmit = e => { e.preventDefault();
    const q = document.getElementById('heroSearchInput').value.trim();
    if (q) location.hash = '#/search?q=' + encodeURIComponent(q); };
  document.querySelectorAll('#semFilter .filter-btn').forEach(b => b.onclick = () => {
    document.querySelectorAll('#semFilter .filter-btn').forEach(x=>x.classList.toggle('active', x===b));
    const sem = b.dataset.sem;
    document.querySelectorAll('.sem-block').forEach(el =>
      el.style.display = (sem==='0' || el.dataset.sem===sem) ? '' : 'none');
  });
  window.scrollTo(0,0);
}
function viewSubject(code) {
  const s = subjectByCode(code);
  if (!s) return viewNotFound();
  const hasPyq = DATA.pyqs[code], hasMock = DATA.mcqCounts && DATA.mcqCounts[code];
  app.innerHTML = `${backLink('#/','all subjects')}
    <section class="subject-banner" style="background:${paletteFor(code)}">
      <span class="code">${s.code}</span> <span class="badge">Semester ${s.sem}</span>
      <h1>${esc(s.name)}</h1>
      <p>${s.units.length} units • ${topicCount(s)} topics with A-to-Z notes${hasPyq?` • ${hasPyq.length} PYQs`:''}${hasMock?` • ${hasMock} mock MCQs`:''}. Tap any topic to read it directly.</p>
      <div class="row">${hasPyq?`<a class="btn" href="#/pyq/${code}">PYQs with Answers (${hasPyq.length})</a>`:''}
      ${hasMock?`<a class="btn secondary" href="#/mock/${code}">Mock Test (${hasMock} question pool)</a>`:''}</div>
    </section>
    ${s.units.map((u,ui)=>`<section class="unit"><h2>Unit ${roman(u.n)}</h2>
      <ul class="topic-list">${u.topics.map((t,ti)=>`<li><a href="#/topic/${code}/${ui}/${ti}">${esc(t.t)}${PROGRESS[`read:${code}:${ui}:${ti}`]?' ✓':''}${PROGRESS[`bookmark:${code}:${ui}:${ti}`]?' ★':''}</a></li>`).join('')}</ul></section>`).join('')}`;
  window.scrollTo(0,0);
}
async function toggleProgress(key, kind) {
  if (!USER) { alert('Please log in to save progress and bookmarks.'); location.hash='#/login'; return; }
  const remove = !!PROGRESS[key];
  await api('/api/progress',{method:'POST',body:JSON.stringify({itemKey:key,kind,remove,value:true})});
  if (remove) delete PROGRESS[key]; else PROGRESS[key]={item_key:key,kind};
  router();
}
function viewTopic(code, ui, ti) {
  const s = subjectByCode(code); if (!s) return viewNotFound();
  const unit = s.units[ui]; if (!unit || !unit.topics[ti]) return viewNotFound();
  const topic = unit.topics[ti];
  const flat = []; s.units.forEach((u,a)=>u.topics.forEach((t,b)=>flat.push([a,b])));
  const idx = flat.findIndex(([a,b])=>a==ui&&b==ti);
  const prev = flat[idx-1], next = flat[idx+1];
  const readKey=`read:${code}:${ui}:${ti}`, bmKey=`bookmark:${code}:${ui}:${ti}`;
  app.innerHTML = `${backLink('#/subject/'+code, esc(s.name))}
    <span class="code">${code}</span> <span class="badge">Unit ${roman(unit.n)}</span>
    <h1>${esc(topic.t)}</h1>
    <div class="row">
      <button class="btn small ${PROGRESS[readKey]?'':'secondary'}" id="readBtn">${PROGRESS[readKey]?'✓ Marked as Read':'Mark as Read'}</button>
      <button class="btn small ${PROGRESS[bmKey]?'':'secondary'}" id="bmBtn">${PROGRESS[bmKey]?'★ Bookmarked':'☆ Bookmark'}</button>
    </div>
    <div id="noteBody"><div class="card">Loading notes…</div></div>
    <div class="row spread">
      ${prev?`<a class="btn secondary" href="#/topic/${code}/${prev[0]}/${prev[1]}">← Previous Topic</a>`:'<span></span>'}
      ${next?`<a class="btn" href="#/topic/${code}/${next[0]}/${next[1]}">Next Topic →</a>`:''}
    </div>`;
  document.getElementById('readBtn').onclick=()=>toggleProgress(readKey,'read');
  document.getElementById('bmBtn').onclick=()=>toggleProgress(bmKey,'bookmark');
  window.scrollTo(0,0);
  const hashAtStart = location.hash;
  loadNotes(code).then(()=>{
    if (location.hash!==hashAtStart) return;
    const el=document.getElementById('noteBody');
    if (el) el.innerHTML=topicNotes(s, unit, topic, ui);
  }).catch(()=>{
    const el=document.getElementById('noteBody');
    if (el && location.hash===hashAtStart) el.innerHTML='<div class="card"><p>Could not load notes. Please check your internet connection and refresh.</p></div>';
  });
}
function viewPyqHome() {
  app.innerHTML = `${backLink('#/','home')}<h1>Previous Year Questions (PYQs)</h1>
    <p class="muted">Semester 1 subjects with detailed point-wise answers.</p>
    <div class="grid">${Object.keys(DATA.pyqs).map(code=>subjectCard(subjectByCode(code))).join('')}</div>`;
}
function viewPyqList(code) {
  const s=subjectByCode(code); if(!s||!DATA.pyqs[code])return viewNotFound();
  app.innerHTML = `${backLink('#/pyq','PYQ subjects')}<span class="code">${code}</span><h1>${esc(s.name)} — PYQs</h1>
    <ol>${DATA.pyqs[code].map((q,i)=>`<li style="margin:12px 0"><a href="#/pyq/${code}/${i}">${esc(q.q)}</a><br><span class="muted" style="font-size:13px">${esc(q.source)}</span></li>`).join('')}</ol>`;
}
function pyqAnswer(s, q) {
  const entry = q.topic ? noteEntry(s.code, q.unit || 1, q.topic) : null;
  const points = (q.points && q.points.length) ? q.points : (entry ? entry.p : []);
  let html = '';
  if (entry) html += `<section class="note-section"><h2>Definition</h2><p>${esc(entry.d)}</p></section>`;
  html += diagramFor(q.topic || q.q, s);
  if (points.length) {
    html += `<section class="note-section"><h2>Point-wise Answer</h2><ul>${points.map(p => `<li>${esc(p)}</li>`).join('')}</ul></section>`;
  }
  if (entry) {
    if (entry.w) html += `<section class="note-section"><h2>Why It Matters / Where It Is Used</h2><p>${esc(entry.w)}</p></section>`;
    if (entry.s && entry.s.length) html += `<section class="note-section"><h2>Working / Types (Step by Step)</h2><ol>${entry.s.map(p => `<li>${esc(p)}</li>`).join('')}</ol></section>`;
    html += `<section class="note-section"><h2>Example</h2><p>${esc(entry.e)}</p></section>`;
    html += comparisonTable(entry.c);
    html += `<section class="note-section"><h2>Advantages</h2><p>${esc(entry.a)}</p></section>
    <section class="note-section"><h2>Disadvantages / Limitations</h2><p>${esc(entry.l)}</p></section>`;
    if (entry.x) html += `<section class="note-section exam-focus"><h2>Exam / PYQ Focus</h2><p>${esc(entry.x)}</p></section>`;
    if (entry.r && entry.r.length) html += `<section class="note-section quick-revision"><h2>Quick Revision (1 Minute)</h2><ul>${entry.r.map(p => `<li>${esc(p)}</li>`).join('')}</ul></section>`;
  }
  if (!points.length && !entry) {
    html += `<div class="card"><p>Detailed answer for this question is being updated. Please check back shortly.</p></div>`;
  }
  return html;
}
function viewPyq(code, idx) {
  const s=subjectByCode(code); const q=DATA.pyqs[code] && DATA.pyqs[code][idx];
  if(!s||!q)return viewNotFound();
  app.innerHTML = `${backLink('#/pyq/'+code, esc(s.name)+' PYQs')}
    <span class="code">${code}</span> <span class="badge">${esc(q.source)}</span>
    <h1 style="font-size:24px">${esc(q.q)}</h1><div id="pyqBody"><div class="card">Loading answer…</div></div>
    <div class="row spread">${idx>0?`<a class="btn secondary" href="#/pyq/${code}/${idx-1}">← Previous Question</a>`:'<span></span>'}
    ${idx<DATA.pyqs[code].length-1?`<a class="btn" href="#/pyq/${code}/${idx+1}">Next Question →</a>`:''}</div>`;
  window.scrollTo(0,0);
  const hashAtStart = location.hash;
  loadNotes(code).then(()=>{
    if (location.hash!==hashAtStart) return;
    const el=document.getElementById('pyqBody');
    if (el) el.innerHTML=pyqAnswer(s,q);
  }).catch(()=>{
    const el=document.getElementById('pyqBody');
    if (el && location.hash===hashAtStart) el.innerHTML=pyqAnswer(s,q);
  });
}
function viewSearch(q) {
  const needle=q.toLowerCase(); const results=[];
  DATA.subjects.forEach(s=>{
    if ((s.name+' '+s.code).toLowerCase().includes(needle))
      results.push({type:'Subject',title:`${s.code} — ${s.name}`,href:`#/subject/${s.code}`,sub:`Semester ${s.sem}`});
    s.units.forEach((u,ui)=>u.topics.forEach((t,ti)=>{
      if (t.t.toLowerCase().includes(needle))
        results.push({type:'Topic',title:t.t,href:`#/topic/${s.code}/${ui}/${ti}`,sub:`${s.code} ${s.name} • Unit ${roman(u.n)}`});
    }));
  });
  Object.entries(DATA.pyqs).forEach(([code,list])=>list.forEach((item,i)=>{
    if (item.q.toLowerCase().includes(needle))
      results.push({type:'PYQ',title:item.q,href:`#/pyq/${code}/${i}`,sub:`${code} ${subjectByCode(code).name}`});
  }));
  app.innerHTML = `${backLink('#/','home')}<h1>Search results for "${esc(q)}"</h1>
    <p class="muted">${results.length} result(s) found. Tap any result to open it directly.</p>
    ${results.slice(0,200).map(r=>`<div class="card" style="margin:10px 0"><span class="badge">${r.type}</span>
      <a href="${r.href}" style="font-weight:700"> ${esc(r.title)}</a><div class="muted">${esc(r.sub)}</div></div>`).join('') || '<div class="card">No results. Try a shorter keyword like "TCP", "semaphore" or "graph".</div>'}`;
}
function viewMockHome() {
  const totalMcq = Object.values(DATA.mcqCounts||{}).reduce((a,v)=>a+v,0);
  app.innerHTML = `${backLink('#/','home')}<h1>Mock Tests</h1>
    <p class="muted">Real concept-based questions for every subject (${totalMcq} questions in total) • Exactly 1 minute per question • 1 mark per question • +1 for correct • 0 for wrong/skipped (no negative marking) • instant result with unit-wise analysis and review. Retakes give fresh questions.</p>
    ${USER?'':'<div class="error">You can take a mock test without login, but history is saved only for logged-in users. <a href="#/signup">Create a free account</a>.</div>'}
    ${[1,2,3].map(sem=>`<section class="section" style="margin-top:28px">${sectionHead('Semester '+sem,'')}<div class="grid">${DATA.mockCodes.filter(code=>subjectByCode(code).sem===sem).map(mockCard).join('')}</div></section>`).join('')}`;
}
function viewMockSetup(code) {
  const s=subjectByCode(code); if(!s||!(DATA.mcqCounts&&DATA.mcqCounts[code]))return viewNotFound();
  app.innerHTML = `${backLink('#/mock','mock tests')}<span class="code">${code}</span><h1>${esc(s.name)} — Mock Test</h1>
    <div class="card"><p>Choose the number of questions. Time is exactly <strong>1 minute per question</strong>. Marking: <strong>1 mark per question</strong> — <strong>+1</strong> for correct, <strong>0</strong> for wrong or skipped. No negative marking.</p>
    <div class="row">${[20,30,45].map(n=>`<button class="btn" data-n="${n}">${n} Questions • ${n} Minutes</button>`).join('')}</div>
    <p class="muted">Questions are concept-based (definition, example, application). Retakes automatically avoid questions from your previous attempt and shuffle the option order, so you get a fresh set every time.</p></div>`;
  app.querySelectorAll('[data-n]').forEach(b=>b.onclick=()=>startTest(code, Number(b.dataset.n)));
}
function shuffled(arr){const a=arr.slice();for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;}
let MCQDATA = null;
async function loadMcqs() {
  if (!MCQDATA) MCQDATA = await (await fetch('/mcqs.json')).json();
  return MCQDATA;
}
async function startTest(code, count) {
  app.innerHTML = '<div class="card">Loading questions…</div>';
  let pool;
  try { pool = (await loadMcqs())[code].map((q,i)=>({...q,id:i})); }
  catch(e) { app.innerHTML = '<div class="card"><h1>Could not load questions</h1><p>Please check your internet connection and try again.</p></div>'; return; }
  let prevIds = [];
  try { prevIds = JSON.parse(localStorage.getItem('lastAttempt:'+code) || '[]'); } catch {}
  if (USER) {
    try {
      const attempts = (await api('/api/attempts')).attempts;
      const last = attempts.find(a=>a.subject_code===code && a.question_ids);
      if (last) {
        const ids = typeof last.question_ids==='string' ? JSON.parse(last.question_ids) : last.question_ids;
        if (Array.isArray(ids) && ids.length) prevIds = ids;
      }
    } catch {}
  }
  let fresh = shuffled(pool.filter(q=>!prevIds.includes(q.id)));
  if (fresh.length < count) fresh = fresh.concat(shuffled(pool.filter(q=>prevIds.includes(q.id))));
  const questions = fresh.slice(0,count).map(q=>{
    const order = shuffled(q.options.map((_,i)=>i));
    return {...q, options: order.map(i=>q.options[i]), answer: order.indexOf(q.answer)};
  });
  testState = {code, questions, answers:{}, marked:{}, current:0, secondsLeft:count*60, startedAt:Date.now()};
  renderTest();
  clearInterval(timerId);
  timerId = setInterval(()=>{
    testState.secondsLeft--;
    const el=document.getElementById('timer');
    if (el){ el.textContent=fmtTime(testState.secondsLeft); el.classList.toggle('low', testState.secondsLeft<=60); }
    if (testState.secondsLeft<=0) submitTest(true);
  },1000);
}
function fmtTime(sec){sec=Math.max(0,sec);return Math.floor(sec/60)+':'+String(sec%60).padStart(2,'0');}
function renderTest() {
  const t=testState, q=t.questions[t.current], s=subjectByCode(t.code);
  app.innerHTML = `<div class="row spread"><div><span class="code">${t.code}</span> <strong>${esc(s.name)}</strong></div>
    <div class="timer ${t.secondsLeft<=60?'low':''}" id="timer">${fmtTime(t.secondsLeft)}</div></div>
    <div class="palette">${t.questions.map((_,i)=>`<button data-i="${i}" class="${i===t.current?'current':''} ${t.answers[i]!==undefined?'answered':''} ${t.marked[i]?'marked':''}">${i+1}</button>`).join('')}</div>
    <div class="card"><p class="muted">Question ${t.current+1} of ${t.questions.length} • Unit ${roman(q.unit)} • ${esc(q.topic)}</p>
    <h2 style="font-size:20px">${esc(q.q)}</h2>
    ${q.options.map((o,i)=>`<button class="option ${t.answers[t.current]===i?'selected':''}" data-opt="${i}">${'ABCD'[i]}. ${esc(o)}</button>`).join('')}
    <div class="row" style="margin-top:14px">
      <button class="btn secondary" id="prevBtn" ${t.current===0?'disabled':''}>← Previous</button>
      <button class="btn secondary" id="markBtn">${t.marked[t.current]?'Unmark':'Mark for Review'}</button>
      <button class="btn secondary" id="clearBtn">Clear Answer</button>
      ${t.current<t.questions.length-1?'<button class="btn" id="nextBtn">Next →</button>':''}
      <button class="btn danger" id="submitBtn">Submit Test</button>
    </div></div>`;
  app.querySelectorAll('.palette button').forEach(b=>b.onclick=()=>{t.current=Number(b.dataset.i);renderTest();});
  app.querySelectorAll('[data-opt]').forEach(b=>b.onclick=()=>{t.answers[t.current]=Number(b.dataset.opt);renderTest();});
  const on=(id,fn)=>{const e=document.getElementById(id);if(e)e.onclick=fn;};
  on('prevBtn',()=>{t.current--;renderTest();});
  on('nextBtn',()=>{t.current++;renderTest();});
  on('markBtn',()=>{t.marked[t.current]=!t.marked[t.current];renderTest();});
  on('clearBtn',()=>{delete t.answers[t.current];renderTest();});
  on('submitBtn',()=>{if(confirm('Submit the test now?'))submitTest(false);});
}
async function submitTest(auto) {
  clearInterval(timerId);
  const t=testState; if(!t)return;
  let correct=0,wrong=0,skipped=0; const unitStats={};
  t.questions.forEach((q,i)=>{
    unitStats[q.unit]=unitStats[q.unit]||{total:0,correct:0,wrong:0,skipped:0};
    unitStats[q.unit].total++;
    if (t.answers[i]===undefined){skipped++;unitStats[q.unit].skipped++;}
    else if (t.answers[i]===q.answer){correct++;unitStats[q.unit].correct++;}
    else {wrong++;unitStats[q.unit].wrong++;}
  });
  const total=t.questions.length;
  const score=correct;
  const accuracy=Math.round(correct/total*1000)/10;
  const ids=t.questions.map(q=>q.id);
  localStorage.setItem('lastAttempt:'+t.code, JSON.stringify(ids));
  let savedMsg = USER ? '' : 'Login to save this attempt in your history.';
  if (USER) {
    try { await api('/api/attempts',{method:'POST',body:JSON.stringify({subjectCode:t.code,total,correct,wrong,skipped,unitStats,questionIds:ids})});
      savedMsg='Attempt saved to your account history.'; }
    catch(e){ savedMsg='Could not save attempt: '+e.message; }
  }
  const s=subjectByCode(t.code);
  app.innerHTML = `${backLink('#/mock','mock tests')}<h1>${esc(s.name)} — Result</h1>
    ${auto?'<div class="error">Time up! Your test was submitted automatically.</div>':''}
    <div class="stats">
      <div class="stat"><b>${score} / ${total}</b>Score (1 mark per question)</div>
      <div class="stat"><b>${accuracy}%</b>Accuracy</div>
      <div class="stat"><b>${correct}</b>Correct</div>
      <div class="stat"><b>${wrong}</b>Wrong</div>
      <div class="stat"><b>${skipped}</b>Skipped</div>
    </div>
    <p class="muted">${esc(savedMsg)}</p>
    <section class="note-section"><h2>Unit-wise Performance</h2>
    <table><tr><th>Unit</th><th>Total</th><th>Correct</th><th>Wrong</th><th>Skipped</th></tr>
    ${Object.entries(unitStats).sort().map(([u,v])=>`<tr><td>Unit ${roman(Number(u))}</td><td>${v.total}</td><td>${v.correct}</td><td>${v.wrong}</td><td>${v.skipped}</td></tr>`).join('')}</table></section>
    <div class="row"><button class="btn" id="retakeBtn">Retake (Fresh Questions)</button>
    <a class="btn secondary" href="#/subject/${t.code}">Revise Topics</a>
    ${USER?'<a class="btn secondary" href="#/profile">View History</a>':''}</div>
    <h2>Answer Review</h2>
    ${t.questions.map((q,i)=>`<div class="card" style="margin:12px 0">
      <p class="muted">Q${i+1} • Unit ${roman(q.unit)} • ${esc(q.topic)} • ${t.answers[i]===undefined?'Skipped':t.answers[i]===q.answer?'Correct (+1)':'Wrong (0)'}</p>
      <strong>${esc(q.q)}</strong>
      ${q.options.map((o,j)=>`<div class="option ${j===q.answer?'correct':(t.answers[i]===j?'wrong':'')}">${'ABCD'[j]}. ${esc(o)}${j===q.answer?' ✓':''}</div>`).join('')}
      <p class="muted">${esc(q.explanation)}</p></div>`).join('')}`;
  document.getElementById('retakeBtn').onclick=()=>startTest(t.code,total);
  testState=null; window.scrollTo(0,0);
}
function viewAuth(mode) {
  const isSignup = mode==='signup';
  app.innerHTML = `<form class="auth card" id="authForm"><h1>${isSignup?'Create Free Account':'Login'}</h1>
    <div id="authMsg"></div>
    ${isSignup?'<label>Full Name</label><input type="text" name="name" required autocomplete="name" placeholder="e.g. Rajender Mohan Verma">':''}
    <label>${isSignup?'Gmail / Email or Phone Number':'Username, Email or Phone'}</label>
    <input type="text" name="identifier" required autocomplete="username" placeholder="${isSignup?'you@gmail.com or 9876543210':'your username'}">
    <label>Password</label><input type="password" name="password" required autocomplete="${isSignup?'new-password':'current-password'}" placeholder="Minimum 6 characters">
    <p style="margin-top:18px"><button class="btn" type="submit" style="width:100%">${isSignup?'Sign Up':'Login'}</button></p>
    <p class="muted">${isSignup?'Already have an account? <a href="#/login">Login</a>':'New here? <a href="#/signup">Create a free account</a>'}</p>
    ${isSignup?'<p class="muted">A unique username will be generated automatically. Save it for login. Your mock history, read topics and bookmarks stay tied to your account.</p>':''}
  </form>`;
  document.getElementById('authForm').onsubmit = async e => {
    e.preventDefault();
    const fd=new FormData(e.target), msg=document.getElementById('authMsg');
    try {
      const data = isSignup
        ? await api('/api/signup',{method:'POST',body:JSON.stringify({name:fd.get('name'),identifier:fd.get('identifier'),password:fd.get('password')})})
        : await api('/api/login',{method:'POST',body:JSON.stringify({login:fd.get('identifier'),password:fd.get('password')})});
      USER=data.user; renderAuth(); await loadUser();
      if (isSignup) {
        app.innerHTML=`<div class="card auth"><div class="success">Account created successfully!</div>
          <h2>Your Username</h2><p style="font-size:26px;font-weight:800">${esc(data.username)}</p>
          <p>Save this username. You can login with username + password (email/phone also works).</p>
          <a class="btn" href="#/">Start Studying</a></div>`;
      } else location.hash='#/profile';
    } catch(err){ msg.innerHTML=`<div class="error">${esc(err.message)}</div>`; }
  };
}
async function viewProfile() {
  if (!USER) { location.hash='#/login'; return; }
  app.innerHTML='<div class="card">Loading your history…</div>';
  let attempts=[];
  try { attempts=(await api('/api/attempts')).attempts; } catch(e){ app.innerHTML=`<div class="error">${esc(e.message)}</div>`; return; }
  const bookmarks=Object.keys(PROGRESS).filter(k=>k.startsWith('bookmark:'));
  const reads=Object.keys(PROGRESS).filter(k=>k.startsWith('read:'));
  const linkFor=key=>{const [,code,ui,ti]=key.split(':');const s=subjectByCode(code);
    const t=s&&s.units[ui]&&s.units[ui].topics[ti];return t?`<a href="#/topic/${code}/${ui}/${ti}">${esc(t.t)}</a> <span class="muted">(${code})</span>`:esc(key);};
  app.innerHTML = `${backLink('#/','home')}<h1>${esc(USER.name)}</h1>
    <p class="muted">Username: <strong>@${esc(USER.username)}</strong>${USER.email?' • '+esc(USER.email):''}${USER.phone?' • '+esc(USER.phone):''}</p>
    <div class="stats"><div class="stat"><b>${attempts.length}</b>Mock Attempts</div>
    <div class="stat"><b>${attempts.length?Math.round(attempts.reduce((x,a)=>x+a.correct/a.total*100,0)/attempts.length):0}%</b>Average Score</div>
    <div class="stat"><b>${new Set(attempts.map(a=>a.subject_code)).size}</b>Subjects Attempted</div>
    <div class="stat"><b>${reads.length}</b>Topics Read</div><div class="stat"><b>${bookmarks.length}</b>Bookmarks</div></div>
    <section class="note-section"><h2>Mock Test History</h2>
    <p class="muted">Your history is saved in your account — it stays here after logout/login and on any device. Score = correct answers (1 mark per question, no negative marking).</p>
    ${attempts.length?`<div class="row" style="margin:10px 0"><label>Subject: <select id="histFilter"><option value="">All Subjects</option>${[...new Set(attempts.map(a=>a.subject_code))].map(c=>`<option value="${esc(c)}">${esc(c)} ${esc(subjectByCode(c)?.name||'')}</option>`).join('')}</select></label></div>
      <div id="histList"></div>`
      :'<p class="muted">No mock attempts yet. <a href="#/mock">Take your first mock test</a>.</p>'}</section>
    <section class="note-section"><h2>Bookmarked Topics</h2>${bookmarks.length?`<ul>${bookmarks.map(k=>`<li>${linkFor(k)}</li>`).join('')}</ul>`:'<p class="muted">No bookmarks yet.</p>'}</section>
    <section class="note-section"><h2>Read Topics</h2>${reads.length?`<ul>${reads.slice(0,100).map(k=>`<li>${linkFor(k)}</li>`).join('')}</ul>`:'<p class="muted">No topics marked read yet.</p>'}</section>`;
  if (attempts.length){ renderHistory(attempts,''); const f=document.getElementById('histFilter'); if(f) f.onchange=()=>renderHistory(attempts,f.value); }
}

function renderHistory(attempts, filterCode) {
  const list = filterCode ? attempts.filter(a=>a.subject_code===filterCode) : attempts;
  const el = document.getElementById('histList'); if(!el) return;
  if(!list.length){ el.innerHTML='<p class="muted">No attempts for this subject yet.</p>'; return; }
  const avg = Math.round(list.reduce((x,a)=>x+a.correct/a.total*100,0)/list.length);
  el.innerHTML = `<p class="muted">${list.length} attempt(s) • Average score ${avg}%</p>` + list.map(a=>{
    const units = a.unit_stats && typeof a.unit_stats==='object' ? Object.entries(a.unit_stats) : [];
    return `<details class="card" style="margin:10px 0"><summary style="cursor:pointer"><strong>${esc(a.subject_code)} ${esc(subjectByCode(a.subject_code)?.name||'')}</strong> — ${a.correct} / ${a.total} (${a.accuracy}%) <span class="muted">• ${new Date(a.created_at).toLocaleString('en-IN')}</span></summary>
      <p>Correct: <strong>${a.correct}</strong> • Wrong: <strong>${a.wrong}</strong> • Skipped: <strong>${a.skipped}</strong> • Accuracy: <strong>${a.accuracy}%</strong></p>
      ${units.length?`<table><tr><th>Unit</th><th>Total</th><th>Correct</th><th>Wrong</th><th>Skipped</th></tr>${units.sort().map(([u,v])=>`<tr><td>Unit ${roman(Number(u))}</td><td>${v.total}</td><td>${v.correct}</td><td>${v.wrong}</td><td>${v.skipped}</td></tr>`).join('')}</table>`:''}
      <p><a class="btn secondary" href="#/mock/${esc(a.subject_code)}">Retake This Subject</a></p></details>`;
  }).join('');
}
function viewNotFound(){ app.innerHTML=`${backLink('#/','home')}<div class="card"><h1>Page Not Found</h1><p>The page you are looking for does not exist.</p></div>`; }

function router() {
  clearInterval(timerId);
  const hash = location.hash || '#/';
  const [pathPart, queryPart] = hash.slice(1).split('?');
  const parts = pathPart.split('/').filter(Boolean);
  const query = new URLSearchParams(queryPart||'');
  if (!parts.length) return viewHome();
  if (parts[0]==='subject' && parts[1]) return viewSubject(parts[1]);
  if (parts[0]==='topic') return viewTopic(parts[1], Number(parts[2]), Number(parts[3]));
  if (parts[0]==='pyq' && !parts[1]) return viewPyqHome();
  if (parts[0]==='pyq' && parts[2]===undefined) return viewPyqList(parts[1]);
  if (parts[0]==='pyq') return viewPyq(parts[1], Number(parts[2]));
  if (parts[0]==='mock' && !parts[1]) return viewMockHome();
  if (parts[0]==='mock') return viewMockSetup(parts[1]);
  if (parts[0]==='search') return viewSearch(query.get('q')||'');
  if (parts[0]==='login') return viewAuth('login');
  if (parts[0]==='signup') return viewAuth('signup');
  if (parts[0]==='profile') return viewProfile();
  return viewNotFound();
}
window.addEventListener('hashchange', router);
(async function init(){
  try {
    DATA = await (await fetch('/content.json')).json();
    await loadUser();
    router();
  } catch(e) {
    app.innerHTML = '<div class="card"><h1>Could not load study material</h1><p>Please check your internet connection and refresh.</p></div>';
  }
})();
