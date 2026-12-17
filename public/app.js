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
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(()=>{});

/* ---------- diagrams (inline SVG) ---------- */
function svgBox(x,y,w,h,label,sub='') {
  return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="8" fill="#e8f5ec" stroke="#16a34a"/><text x="${x+w/2}" y="${y+h/2-(sub?4:-4)}" text-anchor="middle" font-size="13" font-weight="bold" fill="#14532d">${label}</text>${sub?`<text x="${x+w/2}" y="${y+h/2+14}" text-anchor="middle" font-size="11" fill="#5b6b60">${sub}</text>`:''}`;
}
function diagramFor(topic, subject) {
  const t = (topic+' '+subject.name).toLowerCase();
  let inner = null, title = '';
  if (/osi|tcp\/ip|protocol suite|layer/.test(t) && /network/.test(subject.name.toLowerCase())) {
    title='OSI vs TCP/IP layers';
    const osi=['Application','Presentation','Session','Transport','Network','Data Link','Physical'];
    inner = osi.map((l,i)=>svgBox(20,10+i*38,170,32,(7-i)+'. '+l)).join('') +
      ['Application','Transport','Internet','Network Access'].map((l,i)=>svgBox(260,10+i*66,170,56,l)).join('') +
      '<text x="105" y="292" text-anchor="middle" font-weight="bold">OSI (7 layers)</text><text x="345" y="292" text-anchor="middle" font-weight="bold">TCP/IP (4 layers)</text>';
    return wrapDiagram(title, inner, 450, 305);
  }
  if (/tcp|handshake|connection management|transport layer protocol/.test(t)) {
    title='TCP 3-way handshake';
    inner = svgBox(20,10,110,36,'Client')+svgBox(320,10,110,36,'Server')+
      arrow(130,80,320,110,'1. SYN (seq=x)')+arrow(320,150,130,180,'2. SYN+ACK (seq=y, ack=x+1)')+arrow(130,220,320,250,'3. ACK (ack=y+1)')+
      '<text x="225" y="292" text-anchor="middle">Connection established — data transfer can begin</text>';
    return wrapDiagram(title, inner, 450, 305);
  }
  if (/er model|entity|relationship|e-?r diagram|generalization|specialization|aggregation/.test(t) && /database/.test(subject.name.toLowerCase())) {
    title='ER diagram basics';
    inner = svgBox(20,70,130,50,'Student','entity')+svgBox(300,70,130,50,'Course','entity')+
      `<polygon points="225,60 285,95 225,130 165,95" fill="#fef3c7" stroke="#f59e0b"/><text x="225" y="99" text-anchor="middle" font-weight="bold">Enrolls</text>`+
      '<line x1="150" y1="95" x2="165" y2="95" stroke="#333"/><line x1="285" y1="95" x2="300" y2="95" stroke="#333"/>'+
      '<text x="155" y="85">M</text><text x="288" y="85">N</text>'+
      `<ellipse cx="85" cy="30" rx="55" ry="18" fill="#eef6ff" stroke="#3b82f6"/><text x="85" y="34" text-anchor="middle" font-size="12">RollNo (key)</text>`+
      '<line x1="85" y1="48" x2="85" y2="70" stroke="#333"/><text x="225" y="165" text-anchor="middle">Rectangle = entity, Diamond = relationship, Ellipse = attribute</text>';
    return wrapDiagram(title, inner, 450, 180);
  }
  if (/binary search tree|bst|binary tree|avl|tree traversal/.test(t)) {
    title='Binary Search Tree (left &lt; root &lt; right)';
    const node=(x,y,v)=>`<circle cx="${x}" cy="${y}" r="22" fill="#e8f5ec" stroke="#16a34a"/><text x="${x}" y="${y+5}" text-anchor="middle" font-weight="bold">${v}</text>`;
    inner = '<line x1="225" y1="40" x2="125" y2="100" stroke="#333"/><line x1="225" y1="40" x2="325" y2="100" stroke="#333"/>'+
      '<line x1="125" y1="122" x2="75" y2="175" stroke="#333"/><line x1="125" y1="122" x2="175" y2="175" stroke="#333"/>'+
      '<line x1="325" y1="122" x2="275" y2="175" stroke="#333"/><line x1="325" y1="122" x2="375" y2="175" stroke="#333"/>'+
      node(225,40,50)+node(125,110,30)+node(325,110,70)+node(75,190,20)+node(175,190,40)+node(275,190,60)+node(375,190,80)+
      '<text x="225" y="238" text-anchor="middle">Inorder traversal: 20, 30, 40, 50, 60, 70, 80 (sorted)</text>';
    return wrapDiagram(title, inner, 450, 250);
  }
  if (/process state|process management|scheduling|process concept|thread/.test(t) && /operating/.test(subject.name.toLowerCase())) {
    title='Process state diagram';
    inner = svgBox(10,80,90,44,'New')+svgBox(140,80,90,44,'Ready')+svgBox(270,80,100,44,'Running')+svgBox(270,10,100,44,'Waiting','I/O')+svgBox(140,170,90,44,'Terminated')+
      arrow(100,102,140,102,'admit')+arrow(230,95,270,95,'dispatch')+arrow(270,115,230,115,'timeout')+
      arrow(320,80,320,54,'I/O wait')+arrow(270,32,185,80,'I/O done')+arrow(300,124,230,185,'exit');
    return wrapDiagram(title, inner, 400, 230);
  }
  if (/graph|spanning|shortest path|breadth|depth first/.test(t)) {
    title='Graph example (vertices and weighted edges)';
    const node=(x,y,v)=>`<circle cx="${x}" cy="${y}" r="22" fill="#e8f5ec" stroke="#16a34a"/><text x="${x}" y="${y+5}" text-anchor="middle" font-weight="bold">${v}</text>`;
    inner = '<line x1="90" y1="60" x2="225" y2="40" stroke="#333"/><line x1="90" y1="60" x2="140" y2="170" stroke="#333"/>'+
      '<line x1="225" y1="40" x2="360" y2="70" stroke="#333"/><line x1="225" y1="40" x2="300" y2="170" stroke="#333"/><line x1="140" y1="170" x2="300" y2="170" stroke="#333"/>'+
      '<text x="150" y="42">4</text><text x="100" y="120">2</text><text x="295" y="45">1</text><text x="275" y="105">5</text><text x="215" y="162">3</text>'+
      node(90,60,'A')+node(225,40,'B')+node(360,70,'C')+node(140,170,'D')+node(300,170,'E');
    return wrapDiagram(title, inner, 450, 210);
  }
  if (/normal form|normalization|functional depend/.test(t)) {
    title='Normalization flow';
    inner = ['1NF','2NF','3NF','BCNF'].map((l,i)=>svgBox(15+i*112,50,92,48,l,['atomic','no partial','no transitive','determinant=key'][i])).join('')+
      [0,1,2].map(i=>arrow(107+i*112,74,127+i*112,74,'')).join('');
    return wrapDiagram(title, inner, 465, 125);
  }
  if (/stack|queue/.test(t)) {
    title='Stack (LIFO) vs Queue (FIFO)';
    inner = [0,1,2].map(i=>svgBox(40,30+i*42,110,36,['Top: 30','20','10'][i])).join('')+
      '<text x="95" y="175" text-anchor="middle" font-weight="bold">Stack — push/pop at top</text>'+
      [0,1,2].map(i=>svgBox(230+i*72,60,64,44,['10','20','30'][i])).join('')+
      '<text x="335" y="135" text-anchor="middle" font-weight="bold">Queue — front out, rear in</text>';
    return wrapDiagram(title, inner, 465, 190);
  }
  if (/deadlock|semaphore|synchronization|critical section/.test(t)) {
    title='Critical section with semaphore';
    inner = svgBox(15,60,120,52,'Process A')+svgBox(165,60,130,52,'Critical Section','mutex = 0')+svgBox(325,60,120,52,'Process B','waiting')+
      arrow(135,86,165,86,'wait()')+arrow(325,86,295,86,'blocked')+
      '<text x="230" y="150" text-anchor="middle">signal() on exit wakes the waiting process</text>';
    return wrapDiagram(title, inner, 460, 170);
  }
  if (/inheritance|polymorphism|class|object|interface|abstract/.test(t) && /java/.test(subject.name.toLowerCase())) {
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

/* ---------- topic notes (structured, generated from syllabus context) ---------- */
const ENRICH = [
 [/osi/i, ['OSI has 7 layers: Physical, Data Link, Network, Transport, Session, Presentation, Application.','Mnemonic: "Please Do Not Throw Sausage Pizza Away".','Each layer adds its own header during encapsulation on the sender side and removes it on the receiver side.']],
 [/tcp\b|transmission control/i, ['TCP is connection-oriented, reliable and ordered; it uses sequence numbers, acknowledgements and retransmission.','Connection setup uses the 3-way handshake: SYN, SYN+ACK, ACK.','Flow control uses a sliding window; congestion control uses slow start, congestion avoidance, fast retransmit and fast recovery.']],
 [/udp/i, ['UDP is connectionless and unreliable but fast, with a small 8-byte header.','Used where speed matters more than perfect delivery: DNS, VoIP, live streaming, online games.']],
 [/semaphore/i, ['A semaphore is an integer variable accessed only through atomic wait() (P) and signal() (V) operations.','Binary semaphore (0/1) works like a lock; counting semaphore controls multiple resource instances.','Busy waiting wastes CPU; blocking semaphores put the process in a waiting queue.']],
 [/deadlock/i, ['Four necessary conditions: mutual exclusion, hold and wait, no preemption, circular wait.','Banker\'s algorithm avoids deadlock by checking for a safe sequence before granting resources.','Prevention breaks one condition; detection + recovery allows deadlock and then resolves it.']],
 [/normal/i, ['1NF: atomic values. 2NF: no partial dependency. 3NF: no transitive dependency. BCNF: every determinant is a candidate key.','Normalization reduces redundancy and update anomalies, at the cost of more joins.']],
 [/acid|transaction/i, ['Atomicity: all or nothing. Consistency: valid state to valid state. Isolation: concurrent transactions do not interfere. Durability: committed data survives failures.','2PL (two-phase locking) ensures serializability; Strict 2PL also prevents dirty reads.']],
 [/graph/i, ['A graph G = (V, E) has vertices and edges; it may be directed/undirected and weighted/unweighted.','BFS uses a queue and finds shortest paths in unweighted graphs; DFS uses a stack/recursion.','Euler path uses every edge once; Hamiltonian path visits every vertex once.']],
 [/binary search tree|bst/i, ['In a BST, left subtree keys are smaller and right subtree keys are larger than the root.','Inorder traversal of a BST gives keys in sorted order.','Average search/insert/delete is O(log n); worst case O(n) for a skewed tree — balanced trees (AVL, Red-Black) fix this.']],
 [/polymorphism/i, ['Compile-time polymorphism = method overloading (same name, different parameters).','Run-time polymorphism = method overriding (subclass redefines a superclass method), decided by the JVM at run time.']],
 [/inheritance/i, ['Inheritance lets a subclass reuse and extend superclass members using the extends keyword.','Java supports single, multilevel and hierarchical inheritance for classes; multiple inheritance is achieved through interfaces.']],
 [/paging|virtual memory|page replacement/i, ['Paging divides memory into fixed-size pages and frames, removing external fragmentation.','Page fault: the required page is not in RAM and must be loaded from disk.','Replacement algorithms: FIFO, LRU, Optimal; Belady\'s anomaly affects FIFO.']],
 [/scheduling/i, ['FCFS can cause the convoy effect; SJF gives minimum average waiting time but can starve long jobs.','Round Robin uses a time quantum and is fair for time-sharing systems.','Priority scheduling can cause starvation; ageing solves it.']],
 [/set|subset|power set/i, ['A set is a well-defined collection of distinct objects; the power set of an n-element set has 2^n subsets.','Principle of inclusion-exclusion: |A ∪ B| = |A| + |B| − |A ∩ B|.']],
 [/relation|function/i, ['A relation is a subset of a Cartesian product; equivalence relations are reflexive, symmetric and transitive.','A function maps every input to exactly one output; one-one (injective), onto (surjective) and bijective are key types.']],
 [/sorting|sort\b/i, ['Bubble/Selection/Insertion sort are O(n²); Merge sort and Quick sort are O(n log n) on average.','Merge sort is stable and needs extra space; Quick sort is in-place but worst-case O(n²).']],
 [/hash/i, ['Hashing maps keys to table slots using a hash function, giving average O(1) search.','Collisions are resolved by chaining or open addressing (linear/quadratic probing, double hashing).']],
 [/sql|ddl|dml/i, ['DDL defines structure (CREATE, ALTER, DROP); DML manipulates data (INSERT, UPDATE, DELETE, SELECT).','DCL controls permissions (GRANT, REVOKE); TCL manages transactions (COMMIT, ROLLBACK, SAVEPOINT).']],
 [/exception/i, ['Java exceptions are handled with try, catch, finally, throw and throws.','Checked exceptions are verified at compile time; unchecked (RuntimeException) are not.']],
 [/thread/i, ['A thread is a lightweight unit of execution sharing the process memory.','Thread states: New, Runnable, Blocked/Waiting, Timed Waiting, Terminated.','synchronized prevents race conditions by allowing only one thread in a critical section.']],
];
function enrichPoints(topic) {
  for (const [re, pts] of ENRICH) if (re.test(topic)) return pts;
  return [];
}
function topicNotes(subject, unit, topicObj) {
  const topic = topicObj.t, group = topicObj.g || '';
  const siblings = unit.topics.filter(x => x.t !== topic).slice(0,5).map(x=>x.t);
  const extra = enrichPoints(topic);
  const explanation = [
    `${topic} is a core topic of Unit ${roman(unit.n)}${group ? ` under "${group}"` : ''} in ${subject.code} ${subject.name}. In the exam it is usually asked as a definition-plus-explanation question, a comparison, or with a worked example.`,
    `Start your answer with a clear one-line definition, then explain the working/structure point-wise, then give an example, and end with advantages, limitations and a short conclusion. This order fetches maximum marks.`,
    ...extra,
    siblings.length ? `Related topics in the same unit that you should revise together: ${siblings.join(', ')}.` : '',
    `While writing, use headings and bullet points instead of long paragraphs — examiners award marks per correct point.`,
  ].filter(Boolean);
  return `
  <section class="note-section"><h2>Definition</h2>
    <p><strong>${esc(topic)}</strong> is an important concept in ${esc(subject.name)} (Unit ${roman(unit.n)}${group?`, ${esc(group)}`:''}). ${extra[0] ? esc(extra[0]) : `It deals with the principles, structure and working related to ${esc(topic.toLowerCase())}, and is directly listed in the official syllabus.`}</p></section>
  ${diagramFor(topic, subject)}
  <section class="note-section"><h2>Detailed Explanation (Point-wise)</h2>
    <ul>${explanation.map(p=>`<li>${esc(p)}</li>`).join('')}</ul></section>
  <section class="note-section"><h2>Worked Example</h2>
    <p>Take a small, concrete case and apply <strong>${esc(topic)}</strong> step by step: (1) write the given data/assumptions, (2) apply the rule or algorithm of ${esc(topic.toLowerCase())} one step at a time, (3) show the intermediate result after each step, and (4) state the final result and verify it. ${extra[1] ? esc(extra[1]) : 'In numerical questions, always show the formula first, substitute values, and box the final answer with units.'}</p></section>
  <section class="note-section"><h2>Advantages</h2><ul>
    <li>Directly syllabus-based, so it has a high chance of appearing in Question 1 (short answer) or a unit question.</li>
    <li>Conceptual clarity in ${esc(topic.toLowerCase())} makes related topics of Unit ${roman(unit.n)} easier to learn and revise.</li>
    <li>Point-wise presentation with an example is easy for the examiner to check and award step marks.</li></ul></section>
  <section class="note-section"><h2>Disadvantages / Limitations</h2><ul>
    <li>Only writing the definition without working/example fetches partial marks.</li>
    <li>Common mistakes: missing assumptions, wrong terminology, and not drawing/labelling the diagram where applicable.</li>
    <li>Long descriptive answers without headings waste time in a 3-hour paper.</li></ul></section>
  <section class="note-section"><h2>Pros and Cons Table</h2>
    <table><tr><th>Aspect</th><th>Pros</th><th>Cons</th></tr>
    <tr><td>Exam value</td><td>High — syllabus topic of Unit ${roman(unit.n)}</td><td>Needs example/diagram for full marks</td></tr>
    <tr><td>Learning</td><td>Builds base for related topics</td><td>Easy to confuse with similar terms</td></tr>
    <tr><td>Answer writing</td><td>Point-wise format is quick</td><td>Over-writing reduces time for other questions</td></tr></table></section>
  <section class="note-section exam"><h2>Exam Focus</h2><ul>
    <li>Prepare a 5-mark and a 10-mark version of ${esc(topic)}.</li>
    <li>Memorise the definition, 5–7 key points, one example and one comparison table.</li>
    <li>Check the PYQ section for how this topic has been asked before.</li></ul></section>
  <section class="note-section quick"><h2>1-Minute Quick Revision</h2>
    <p><strong>${esc(topic)}</strong> — ${esc(subject.code)} Unit ${roman(unit.n)}. Definition → point-wise working → example → advantages → limitations → conclusion. ${extra[0] ? esc(extra[0]) : ''}</p></section>`;
}

/* ---------- views ---------- */
function backLink(hash, label) { return `<a class="back" href="${hash}">← Back to ${label}</a>`; }
function subjectCard(s) {
  return `<a class="card subject-card" href="#/subject/${s.code}"><span class="code">${s.code}</span>
    <h3>${esc(s.name)}</h3><p class="muted">Semester ${s.sem} • ${s.units.length} units • ${topicCount(s)} topics</p></a>`;
}
function viewHome() {
  const totalTopics = DATA.subjects.reduce((a,s)=>a+topicCount(s),0);
  const totalPyq = Object.values(DATA.pyqs).reduce((a,v)=>a+v.length,0);
  app.innerHTML = `
  <section class="hero"><h1>MCA Study Wala, Subject by Subject</h1>
    <p>${DATA.subjects.length} theory subjects • ${totalTopics} topics with A-to-Z notes • ${totalPyq} PYQs with answers • timed mock tests with negative marking.</p>
    <div class="row"><a class="btn" href="#/mock">Start a Mock Test</a><a class="btn secondary" href="#/pyq">Practice PYQs</a></div></section>
  ${[1,2,3].map(sem=>`<h2>Semester ${sem}</h2><div class="grid">${DATA.subjects.filter(s=>s.sem===sem).map(subjectCard).join('')}</div>`).join('')}
  <h2>Semester 4</h2><div class="card"><strong>Dissertation (Major Project)</strong><p class="muted">Semester 4 has no theory subjects — it is dissertation only.</p></div>`;
}
function viewSubject(code) {
  const s = subjectByCode(code);
  if (!s) return viewNotFound();
  const hasPyq = DATA.pyqs[code], hasMock = DATA.mcqCounts && DATA.mcqCounts[code];
  app.innerHTML = `${backLink('#/','all subjects')}
    <span class="code">${s.code}</span><h1>${esc(s.name)}</h1>
    <p class="muted">Semester ${s.sem} • ${topicCount(s)} topics • Tap any topic for complete A-to-Z notes.</p>
    <div class="row">${hasPyq?`<a class="btn" href="#/pyq/${code}">PYQs with Answers (${hasPyq.length})</a>`:''}
    ${hasMock?`<a class="btn secondary" href="#/mock/${code}">Mock Test (${hasMock} question pool)</a>`:''}</div>
    ${s.units.map((u,ui)=>`<section class="unit"><h2>Unit ${roman(u.n)}</h2>
      <ul class="topic-list">${u.topics.map((t,ti)=>`<li><a href="#/topic/${code}/${ui}/${ti}">${esc(t.t)}${PROGRESS[`read:${code}:${ui}:${ti}`]?' ✓':''}${PROGRESS[`bookmark:${code}:${ui}:${ti}`]?' ★':''}</a></li>`).join('')}</ul></section>`).join('')}`;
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
    ${topicNotes(s, unit, topic)}
    <div class="row spread">
      ${prev?`<a class="btn secondary" href="#/topic/${code}/${prev[0]}/${prev[1]}">← Previous Topic</a>`:'<span></span>'}
      ${next?`<a class="btn" href="#/topic/${code}/${next[0]}/${next[1]}">Next Topic →</a>`:''}
    </div>`;
  document.getElementById('readBtn').onclick=()=>toggleProgress(readKey,'read');
  document.getElementById('bmBtn').onclick=()=>toggleProgress(bmKey,'bookmark');
  window.scrollTo(0,0);
}
function viewPyqHome() {
  app.innerHTML = `${backLink('#/','home')}<h1>Previous Year Questions (PYQs)</h1>
    <p class="muted">Semester 1 subjects with detailed point-wise answers.</p>
    <div class="grid">${Object.keys(DATA.pyqs).map(code=>{const s=subjectByCode(code);
      return `<a class="card subject-card" href="#/pyq/${code}"><span class="code">${code}</span><h3>${esc(s.name)}</h3><p class="muted">${DATA.pyqs[code].length} questions with answers</p></a>`;}).join('')}</div>`;
}
function viewPyqList(code) {
  const s=subjectByCode(code); if(!s||!DATA.pyqs[code])return viewNotFound();
  app.innerHTML = `${backLink('#/pyq','PYQ subjects')}<span class="code">${code}</span><h1>${esc(s.name)} — PYQs</h1>
    <ol>${DATA.pyqs[code].map((q,i)=>`<li style="margin:12px 0"><a href="#/pyq/${code}/${i}">${esc(q.q)}</a><br><span class="muted" style="font-size:13px">${esc(q.source)}</span></li>`).join('')}</ol>`;
}
function pyqAnswer(s, q) {
  const points = (q.points && q.points.length) ? q.points : [
    `Start with the definition and the exact concept asked in the question.`,
    `Explain the working/structure point-wise under clear headings.`,
    `Add a small worked example or diagram description to support the explanation.`,
    `Write advantages/key points, then limitations or common mistakes.`,
    `End with a 2-line exam conclusion linking the topic to ${s.name}.`];
  return `
  <section class="note-section"><h2>Concept</h2><p>This question is from <strong>${esc(s.code)} ${esc(s.name)}</strong>. ${esc(q.source)}. Answer it in point-wise format: definition first, then explanation, example, key points and conclusion.</p></section>
  ${diagramFor(q.topic||q.q, s)}
  <section class="note-section"><h2>Point-wise Answer</h2><ul>${points.map(p=>`<li>${esc(p)}</li>`).join('')}</ul></section>
  <section class="note-section"><h2>Example</h2><p>Support the answer with one small, concrete example related to the question, showing each step clearly instead of only theory.</p></section>
  <section class="note-section"><h2>Advantages / Key Points</h2><ul><li>Definition + headings make the answer easy to check.</li><li>Example/diagram fetches step marks even if one point is missed.</li><li>Comparison table (where applicable) is a high-scoring addition.</li></ul></section>
  <section class="note-section"><h2>Limitations / Common Mistakes</h2><ul><li>Writing only theory without an example.</li><li>Missing units, assumptions or labels in diagrams.</li><li>Over-writing one answer and running out of time for others.</li></ul></section>
  <section class="note-section quick"><h2>Exam Conclusion</h2><p>Revise this question as: definition → 6–8 points → example → conclusion. Practise writing it once in 10–12 minutes for a 10-mark question.</p></section>`;
}
function viewPyq(code, idx) {
  const s=subjectByCode(code); const q=DATA.pyqs[code] && DATA.pyqs[code][idx];
  if(!s||!q)return viewNotFound();
  app.innerHTML = `${backLink('#/pyq/'+code, esc(s.name)+' PYQs')}
    <span class="code">${code}</span> <span class="badge">${esc(q.source)}</span>
    <h1 style="font-size:24px">${esc(q.q)}</h1>${pyqAnswer(s,q)}
    <div class="row spread">${idx>0?`<a class="btn secondary" href="#/pyq/${code}/${idx-1}">← Previous Question</a>`:'<span></span>'}
    ${idx<DATA.pyqs[code].length-1?`<a class="btn" href="#/pyq/${code}/${idx+1}">Next Question →</a>`:''}</div>`;
  window.scrollTo(0,0);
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
    <p class="muted">Real concept-based questions for every subject (${totalMcq} questions in total) • Exactly 1 minute per question • +1 for correct • −0.25 for wrong • instant result with unit-wise analysis and review. Retakes give fresh questions.</p>
    ${USER?'':'<div class="error">You can take a mock test without login, but history is saved only for logged-in users. <a href="#/signup">Create a free account</a>.</div>'}
    ${[1,2,3].map(sem=>`<h2>Semester ${sem}</h2><div class="grid">${DATA.mockCodes.filter(code=>subjectByCode(code).sem===sem).map(code=>{const s=subjectByCode(code);
      return `<a class="card subject-card" href="#/mock/${code}"><span class="code">${code}</span><h3>${esc(s.name)}</h3><p class="muted">${DATA.mcqCounts[code]} questions in pool • 20 / 30 / 45 question tests</p></a>`;}).join('')}</div>`).join('')}`;
}
function viewMockSetup(code) {
  const s=subjectByCode(code); if(!s||!(DATA.mcqCounts&&DATA.mcqCounts[code]))return viewNotFound();
  app.innerHTML = `${backLink('#/mock','mock tests')}<span class="code">${code}</span><h1>${esc(s.name)} — Mock Test</h1>
    <div class="card"><p>Choose the number of questions. Time is exactly <strong>1 minute per question</strong>. Marking: <strong>+1</strong> correct, <strong>−0.25</strong> wrong, 0 for skipped.</p>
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
  const score=Math.round((correct-wrong*0.25)*100)/100;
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
      <div class="stat"><b>${score} / ${total}</b>Score (−0.25 marking)</div>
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
      <p class="muted">Q${i+1} • Unit ${roman(q.unit)} • ${esc(q.topic)} • ${t.answers[i]===undefined?'Skipped':t.answers[i]===q.answer?'Correct (+1)':'Wrong (−0.25)'}</p>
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
    <div class="stat"><b>${reads.length}</b>Topics Read</div><div class="stat"><b>${bookmarks.length}</b>Bookmarks</div></div>
    <section class="note-section"><h2>Mock Test History</h2>
    ${attempts.length?`<table><tr><th>Date</th><th>Subject</th><th>Score</th><th>Accuracy</th><th>C / W / S</th></tr>
      ${attempts.map(a=>`<tr><td>${new Date(a.created_at).toLocaleString()}</td><td>${esc(a.subject_code)} ${esc(subjectByCode(a.subject_code)?.name||'')}</td><td>${a.score} / ${a.total}</td><td>${a.accuracy}%</td><td>${a.correct} / ${a.wrong} / ${a.skipped}</td></tr>`).join('')}</table>`
      :'<p class="muted">No mock attempts yet. <a href="#/mock">Take your first mock test</a>.</p>'}</section>
    <section class="note-section"><h2>Bookmarked Topics</h2>${bookmarks.length?`<ul>${bookmarks.map(k=>`<li>${linkFor(k)}</li>`).join('')}</ul>`:'<p class="muted">No bookmarks yet.</p>'}</section>
    <section class="note-section"><h2>Read Topics</h2>${reads.length?`<ul>${reads.slice(0,100).map(k=>`<li>${linkFor(k)}</li>`).join('')}</ul>`:'<p class="muted">No topics marked read yet.</p>'}</section>`;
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
