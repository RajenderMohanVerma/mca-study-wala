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
  if (USER) {
    const initials = USER.name.trim().split(/\s+/).slice(0,2).map(w=>w[0].toUpperCase()).join('') || 'U';
    const contact = USER.email || USER.phone || '';
    el.innerHTML = `<div class="profile-menu">
      <button class="avatar-btn" id="avatarBtn" type="button" aria-haspopup="menu" aria-expanded="false" aria-label="Open profile menu" title="${esc(USER.name)} (@${esc(USER.username)})">${esc(initials)}</button>
      <div class="profile-dropdown" id="profileDropdown" role="menu" hidden>
        <div class="pd-head"><span class="pd-avatar">${esc(initials)}</span>
          <div class="pd-id"><b>${esc(USER.name)}</b><small>@${esc(USER.username)}</small>${contact?`<small>${esc(contact)}</small>`:''}</div></div>
        <a href="#/profile" role="menuitem"><span>▦</span>Dashboard</a>
        <a href="#/profile" role="menuitem"><span>↺</span>My History</a>
        <a href="#/bookmarks" role="menuitem"><span>★</span>Bookmarks</a>
        <a href="#/profile" role="menuitem"><span>⚙</span>Settings / Profile</a>
        <button type="button" id="logoutBtn" role="menuitem"><span>⏻</span>Logout</button>
      </div></div>`;
    const btn=document.getElementById('avatarBtn'), dd=document.getElementById('profileDropdown');
    const close=()=>{ dd.hidden=true; btn.setAttribute('aria-expanded','false'); };
    btn.onclick=e=>{ e.stopPropagation(); const open=dd.hidden; dd.hidden=!open; btn.setAttribute('aria-expanded',String(open)); };
    dd.addEventListener('click',e=>{ if(e.target.closest('a')) close(); });
    document.addEventListener('click',e=>{ if(!e.target.closest('.profile-menu')) close(); });
    document.addEventListener('keydown',e=>{ if(e.key==='Escape') close(); });
  } else {
    el.innerHTML = `<a href="#/login">Login</a> <a class="btn small" href="#/signup">Sign Up</a>`;
  }
  const b = document.getElementById('logoutBtn');
  if (b) b.onclick = async () => { await api('/api/logout',{method:'POST',body:'{}'}).catch(()=>{}); USER=null; PROGRESS={}; renderAuth(); location.hash='#/'; };
  const side = document.getElementById('sideAuth');
  if (side) {
    side.innerHTML = USER
      ? `<p class="side-user">Logged in as <b>${esc(USER.name)}</b> (@${esc(USER.username)})</p>
         <div class="side-auth"><a class="btn" href="#/profile">My Dashboard</a>
         <button class="btn secondary" type="button" id="sideLogoutBtn">Logout</button></div>`
      : `<div class="side-auth"><a class="btn" href="#/login">Login</a>
         <a class="btn secondary" href="#/signup">Create Free Account</a></div>`;
    const sb = document.getElementById('sideLogoutBtn');
    if (sb) sb.onclick = async () => { closeSideMenu(); await api('/api/logout',{method:'POST',body:'{}'}).catch(()=>{}); USER=null; PROGRESS={}; renderAuth(); location.hash='#/'; };
  }
}

/* ---------- preferences: dark mode, reading size, search history, activity ---------- */
const PREF = {
  get(k,d){ try{ const v=localStorage.getItem('pref:'+k); return v===null?d:JSON.parse(v);}catch{return d;} },
  set(k,v){ try{localStorage.setItem('pref:'+k,JSON.stringify(v));}catch{} }
};
function applyTheme(){
  const dark = PREF.get('dark', window.matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  const b=document.getElementById('themeBtn'); if(b){ b.textContent = dark?'☀️':'🌙'; b.title = dark?'Light mode':'Dark mode'; }
  const meta=document.querySelector('meta[name=theme-color]'); if(meta) meta.content = dark?'#0d1f14':'#2f8d46';
}
function applyFontSize(){
  const fs = Math.min(22, Math.max(14, PREF.get('fontSize',16)));
  document.documentElement.style.setProperty('--read-size', fs+'px');
}
const todayKey = (d=new Date()) => d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
async function recordActivity(n=1){
  if(!USER) return;
  const key='activity:'+todayKey();
  const cur = PROGRESS[key] && PROGRESS[key].value;
  const count = (cur && typeof cur==='object' ? cur.count||0 : 0) + n;
  PROGRESS[key]={item_key:key,kind:'activity',value:{count},updated_at:new Date().toISOString()};
  try{ await api('/api/progress',{method:'POST',body:JSON.stringify({itemKey:key,kind:'activity',value:{count}})}); }catch{}
}
function activityDays(){
  return new Set(Object.keys(PROGRESS).filter(k=>k.startsWith('activity:')).map(k=>k.slice(9)));
}
function streakCount(){
  const days=activityDays(); let streak=0; const d=new Date();
  if(!days.has(todayKey(d))) d.setDate(d.getDate()-1);
  while(days.has(todayKey(d))){ streak++; d.setDate(d.getDate()-1); }
  return streak;
}
function todayActivity(){ const v=PROGRESS['activity:'+todayKey()]?.value; return v&&typeof v==='object'?(v.count||0):0; }
function settingVal(key,d){ const v=PROGRESS['setting:'+key]?.value; return v===undefined||v===true?d:v; }
async function saveSetting(key,value){
  PROGRESS['setting:'+key]={item_key:'setting:'+key,kind:'setting',value};
  await api('/api/progress',{method:'POST',body:JSON.stringify({itemKey:'setting:'+key,kind:'setting',value})});
}
function rememberSearch(q){
  q=q.trim(); if(!q) return;
  const list=[q,...PREF.get('recentSearches',[]).filter(x=>x.toLowerCase()!==q.toLowerCase())].slice(0,8);
  PREF.set('recentSearches',list);
}
function examInfo(readCount,totalTopics){
  const dateStr = settingVal('examDate','');
  if(!dateStr) return null;
  const exam=new Date(dateStr+'T00:00:00'); const now=new Date(); now.setHours(0,0,0,0);
  const days=Math.round((exam-now)/86400000);
  const left=Math.max(0,totalTopics-readCount);
  return {dateStr,days,left,perDay:days>0?Math.ceil(left/days):left};
}
function weakTopicsFrom(attempts){
  const map=new Map();
  (attempts||[]).forEach(a=>{
    const us = a.unit_stats && typeof a.unit_stats==='object' ? a.unit_stats : {};
    (us._wrong||[]).forEach(w=>{
      const key=a.subject_code+'|'+w.topic;
      const cur=map.get(key)||{code:a.subject_code,topic:w.topic,unit:w.unit,ids:[],count:0};
      cur.count++; if(!cur.ids.includes(w.id)) cur.ids.push(w.id);
      map.set(key,cur);
    });
  });
  return [...map.values()].sort((a,b)=>b.count-a.count);
}
function toast(msg){
  let el=document.getElementById('toast');
  if(!el){ el=document.createElement('div'); el.id='toast'; document.body.appendChild(el); }
  el.textContent=msg; el.classList.add('show');
  clearTimeout(el._t); el._t=setTimeout(()=>el.classList.remove('show'),2600);
}
/* Login-gating: mock test, Mark as Read aur Bookmark bina login nahi chalenge.
   Click par login page khulta hai; login ke baad wapas wahi page/action. */
let pendingNotice = '';
function requireLogin(action, returnHash, pendingAction) {
  if (USER) return true;
  const dest = returnHash || location.hash || '#/';
  try { sessionStorage.setItem('postLogin', JSON.stringify({returnHash: dest, pendingAction: pendingAction || null})); } catch {}
  pendingNotice = `🔒 Please log in first to ${action}. Notes and PYQs are free to read without login — mock tests, Mark as Read and Bookmark need an account so your progress stays saved.`;
  if (location.hash === '#/login') router(); else location.hash = '#/login';
  return false;
}
function peekPostLogin() {
  try { return JSON.parse(sessionStorage.getItem('postLogin') || 'null'); } catch { return null; }
}
async function finishPostLogin() {
  let p = null;
  try { p = JSON.parse(sessionStorage.getItem('postLogin') || 'null'); sessionStorage.removeItem('postLogin'); } catch {}
  pendingNotice = '';
  if (p && p.pendingAction && USER) {
    try {
      await api('/api/progress', {method:'POST', body: JSON.stringify({itemKey:p.pendingAction.itemKey, kind:p.pendingAction.kind, value:true})});
      PROGRESS[p.pendingAction.itemKey] = {item_key:p.pendingAction.itemKey, kind:p.pendingAction.kind};
    } catch {}
  }
  let dest = (p && p.returnHash) || '#/profile';
  if (dest === '#/login' || dest === '#/signup') dest = '#/profile';
  if (location.hash === dest) router(); else location.hash = dest;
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

applyTheme(); applyFontSize();
const themeBtn=document.getElementById('themeBtn');
if(themeBtn) themeBtn.onclick=()=>{ PREF.set('dark', document.documentElement.dataset.theme!=='dark'); applyTheme(); };
window.addEventListener('offline',()=>toast('📴 You are offline — saved notes and app still work.'));
window.addEventListener('online',()=>toast('✅ Back online.'));
document.getElementById('globalSearch').onsubmit = e => {
  e.preventDefault();
  const q = document.getElementById('searchInput').value.trim();
  if (q) { rememberSearch(q); location.hash = '#/search?q=' + encodeURIComponent(q); }
};
document.addEventListener('click', e => {
  const a = e.target.closest('[data-scroll]'); if (!a) return;
  const id = a.dataset.scroll;
  const go = () => { const el = document.getElementById(id); if (el) el.scrollIntoView({behavior:'smooth', block:'start'}); };
  if (location.hash && location.hash !== '#/') { location.hash = '#/'; setTimeout(go, 120); }
  else { e.preventDefault(); go(); }
});
/* ---------- side menu (drawer) ---------- */
const sideMenu = document.getElementById('sideMenu');
const menuOverlay = document.getElementById('menuOverlay');
const menuBtn = document.getElementById('menuBtn');
function openSideMenu() {
  if (!sideMenu) return;
  sideMenu.classList.add('open');
  sideMenu.setAttribute('aria-hidden', 'false');
  if (menuBtn) { menuBtn.setAttribute('aria-expanded', 'true'); menuBtn.setAttribute('aria-label', 'Close menu'); }
  if (menuOverlay) { menuOverlay.hidden = false; requestAnimationFrame(() => menuOverlay.classList.add('show')); }
  document.body.classList.add('menu-open');
  updateSideMenuActive();
  const close = document.getElementById('menuClose');
  if (close) close.focus();
}
function closeSideMenu() {
  if (!sideMenu || !sideMenu.classList.contains('open')) return;
  sideMenu.classList.remove('open');
  sideMenu.setAttribute('aria-hidden', 'true');
  if (menuBtn) { menuBtn.setAttribute('aria-expanded', 'false'); menuBtn.setAttribute('aria-label', 'Open menu'); }
  if (menuOverlay) { menuOverlay.classList.remove('show'); setTimeout(() => { menuOverlay.hidden = true; }, 300); }
  document.body.classList.remove('menu-open');
  if (menuBtn) menuBtn.focus();
}
function updateSideMenuActive() {
  const route = (location.hash || '#/').slice(2).split(/[/?]/)[0] || '';
  document.querySelectorAll('.side-link').forEach(a =>
    a.classList.toggle('active', a.dataset.route === route));
}
if (menuBtn) menuBtn.onclick = () =>
  sideMenu && sideMenu.classList.contains('open') ? closeSideMenu() : openSideMenu();
const menuCloseBtn = document.getElementById('menuClose');
if (menuCloseBtn) menuCloseBtn.onclick = closeSideMenu;
if (menuOverlay) menuOverlay.onclick = closeSideMenu;
if (sideMenu) sideMenu.addEventListener('click', e => { if (e.target.closest('a')) closeSideMenu(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeSideMenu(); });

if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(()=>{});

/* ---------- diagrams (inline SVG) ---------- */
function svgBox(x,y,w,h,label,sub='') {
  return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="8" fill="#e8f5ec" stroke="#16a34a"/><text x="${x+w/2}" y="${y+h/2-(sub?4:-4)}" text-anchor="middle" font-size="13" font-weight="bold" fill="#14532d">${label}</text>${sub?`<text x="${x+w/2}" y="${y+h/2+14}" text-anchor="middle" font-size="11" fill="#5b6b60">${sub}</text>`:''}`;
}
/* extra relevant diagrams: helpers + tight topic rules */
function flowDiagram(title, labels, caption='') {
  const n = labels.length, bw = Math.min(118, Math.floor(440/n)-8), gap = (450-bw*n)/(n+1);
  let inner = labels.map((l,i)=>svgBox(gap+i*(bw+gap), 45, bw, 52, esc(l))).join('');
  inner += labels.slice(0,-1).map((l,i)=>arrow(gap+(i+1)*bw+i*gap, 71, gap+(i+1)*(bw+gap), 71, '')).join('');
  if (caption) inner += `<text x="225" y="135" text-anchor="middle" font-size="12">${esc(caption)}</text>`;
  return wrapDiagram(title, inner, 450, caption?150:120);
}
function layerDiagram(title, labels, caption='') {
  const inner = labels.map((l,i)=>svgBox(105, 8+i*42, 240, 34, esc(l))).join('') +
    (caption?`<text x="225" y="${18+labels.length*42}" text-anchor="middle" font-size="12">${esc(caption)}</text>`:'');
  return wrapDiagram(title, inner, 450, 16+labels.length*42+(caption?22:0));
}
function cycleDiagram(title, labels, caption='') {
  const cx=225, cy=105, rx=150, ry=72;
  const pts = labels.map((l,i)=>{const a=-Math.PI/2+i*2*Math.PI/labels.length;return [cx+rx*Math.cos(a), cy+ry*Math.sin(a)];});
  let inner = pts.map((p,i)=>{const q=pts[(i+1)%pts.length];return arrow(p[0],p[1],q[0],q[1],'');}).join('');
  inner += pts.map((p,i)=>svgBox(p[0]-58,p[1]-20,116,40,esc(labels[i]))).join('');
  if (caption) inner += `<text x="225" y="225" text-anchor="middle" font-size="12">${esc(caption)}</text>`;
  return wrapDiagram(title, inner, 450, caption?240:215);
}
function treeDiagram(title, root, children, caption='') {
  const n=children.length, bw=Math.min(118,Math.floor(440/n)-8), gap=(450-bw*n)/(n+1);
  let inner = children.map((c,i)=>`<line x1="225" y1="58" x2="${gap+i*(bw+gap)+bw/2}" y2="118" stroke="#333"/>`).join('');
  inner += svgBox(160,12,130,46,esc(root));
  inner += children.map((c,i)=>svgBox(gap+i*(bw+gap),118,bw,44,esc(c))).join('');
  if (caption) inner += `<text x="225" y="195" text-anchor="middle" font-size="12">${esc(caption)}</text>`;
  return wrapDiagram(title, inner, 450, caption?210:180);
}
function vsDiagram(title, left, right, caption='') {
  const col=(x,head,items)=>svgBox(x,10,195,36,esc(head))+items.map((it,i)=>svgBox(x,54+i*42,195,34,esc(it))).join('');
  const rows=Math.max(left[1].length,right[1].length);
  let inner = col(15,left[0],left[1])+col(240,right[0],right[1]);
  if (caption) inner += `<text x="225" y="${66+rows*42}" text-anchor="middle" font-size="12">${esc(caption)}</text>`;
  return wrapDiagram(title, inner, 450, 58+rows*42+(caption?22:0));
}
function gridDiagram(title, cells, caption='') {
  let inner = cells.map((c,i)=>svgBox(65+(i%2)*165, 15+Math.floor(i/2)*62, 155, 52, esc(c))).join('');
  if (caption) inner += `<text x="225" y="160" text-anchor="middle" font-size="12">${esc(caption)}</text>`;
  return wrapDiagram(title, inner, 450, caption?175:150);
}
function barsDiagram(title, labels, caption='') {
  const vals=[35,80,55,110,70,95].slice(0,labels.length), bw=Math.floor(400/labels.length)-14;
  let inner = '<line x1="35" y1="140" x2="430" y2="140" stroke="#333"/>';
  inner += labels.map((l,i)=>`<rect x="${50+i*(bw+14)}" y="${140-vals[i]}" width="${bw}" height="${vals[i]}" fill="#bbf7d0" stroke="#16a34a"/><text x="${50+i*(bw+14)+bw/2}" y="158" text-anchor="middle" font-size="11">${esc(l)}</text>`).join('');
  if (caption) inner += `<text x="225" y="182" text-anchor="middle" font-size="12">${esc(caption)}</text>`;
  return wrapDiagram(title, inner, 450, caption?195:170);
}
function nodesDiagram(title, labels, caption='') {
  const pts=[[80,55],[225,35],[370,55],[140,150],[310,150]];
  let inner = [[0,1],[1,2],[0,3],[1,3],[1,4],[3,4],[2,4]].map(([a,b])=>`<line x1="${pts[a][0]}" y1="${pts[a][1]}" x2="${pts[b][0]}" y2="${pts[b][1]}" stroke="#333"/>`).join('');
  inner += labels.slice(0,5).map((l,i)=>`<circle cx="${pts[i][0]}" cy="${pts[i][1]}" r="27" fill="#e8f5ec" stroke="#16a34a"/><text x="${pts[i][0]}" y="${pts[i][1]+4}" text-anchor="middle" font-size="11" font-weight="bold">${esc(l)}</text>`).join('');
  if (caption) inner += `<text x="225" y="205" text-anchor="middle" font-size="12">${esc(caption)}</text>`;
  return wrapDiagram(title, inner, 450, caption?220:195);
}
function extraDiagram(t, subj) {
  const R = [
    [/sql injection/, null, () => flowDiagram('SQL injection', ['Malicious Input','Unsanitised Query','Database Exposed'], 'Prepared statements block the attack')],
    [/cross.site|xss|csrf/, null, () => flowDiagram('Web attack flow', ['Attacker Script','Victim Browser','Trusted Site'], 'Validate input and use tokens to defend')],
    [/penetration testing|vulnerability assessment/, null, () => flowDiagram('Penetration testing', ['Recon','Scan','Exploit','Report','Fix'])],
    [/incident response/, null, () => cycleDiagram('Incident response', ['Prepare','Detect','Contain','Eradicate','Recover'])],
    [/forensic/, null, () => flowDiagram('Digital forensics', ['Seize','Image Copy','Analyse','Report Evidence'], 'Chain of custody must stay unbroken')],
    [/phishing|social engineering/, null, () => flowDiagram('Phishing attack', ['Fake Message','Victim Clicks','Credentials Stolen'])],
    [/denial of service|ddos|\bdos attack/, null, () => nodesDiagram('DDoS attack', ['Bot 1','Bot 2','Bot 3','Bot 4','Server'], 'Many sources flood one target')],
    [/ssl|tls|https/, /security|cyber|web|network/, () => flowDiagram('TLS handshake', ['Client Hello','Certificate','Key Exchange','Encrypted Session'])],
    [/kerberos/, null, () => flowDiagram('Kerberos tickets', ['Client','Authentication Server','Ticket','Service Server'])],
    [/ipsec|pgp|email security/, null, () => flowDiagram('Secure communication', ['Sender','Encrypt + Sign','Network','Verify + Decrypt'])],
    [/intrusion detection|intrusion prevention|\bids\b|\bips\b/, null, () => flowDiagram('Intrusion detection', ['Network Traffic','Sensor','Signature Match','Alert'])],
    [/cyber crime|cyber law|information technology act|it act/, null, () => treeDiagram('Cyber crime types', 'Cyber Crime', ['Hacking','Fraud','Identity Theft','Harassment'])],
    [/html|web page structure/, /web|full stack/, () => treeDiagram('HTML document structure', 'html', ['head','body'], 'Tags nest to build the page')],
    [/css|style sheet|box model|selector/, /web|full stack/, () => layerDiagram('CSS box model', ['Margin','Border','Padding','Content'], 'Every element is a box of these layers')],
    [/javascript|js events|event handling/, /web|full stack/, () => flowDiagram('JavaScript event flow', ['User Action','Event Fires','Handler Runs','DOM Updates'])],
    [/form validation|web form/, null, () => flowDiagram('Form validation', ['User Input','Validate','Error / Submit','Server'])],
    [/cookie|session tracking|session management/, /web|full stack|enterprise/, () => flowDiagram('Session with cookies', ['Login','Server Sets Cookie','Browser Sends Cookie','Recognised'])],
    [/ajax|asynchronous.*web/, null, () => flowDiagram('AJAX request', ['Page Stays','Background Request','Server Data','Partial Update'])],
    [/xml|json/, /web|full stack|database/, () => treeDiagram('Structured data', 'Root / Object', ['Element / Key','Element / Key','Value'], 'Nested tags or key-value pairs')],
    [/bootstrap|responsive design|grid system/, null, () => gridDiagram('Responsive grid', ['Column','Column','Column','Column'], 'Columns reflow on smaller screens')],
    [/angular/, /full stack|web/, () => treeDiagram('Angular application', 'Module', ['Component','Service','Router'], 'Components show views; services hold logic')],
    [/vue/, /full stack|web/, () => treeDiagram('Vue component', 'Vue App', ['Template','Script','Style'])],
    [/\bgit\b|version control|ci\/cd|continuous integration|deployment pipeline/, null, () => cycleDiagram('CI/CD pipeline', ['Commit','Build','Test','Deploy','Monitor'])],
    [/jwt|token.*auth|oauth/, null, () => flowDiagram('Token authentication', ['Login','Server Issues Token','Token in Header','Verified'])],
    [/graphql/, null, () => flowDiagram('GraphQL query', ['Client Query','Schema','Resolvers','Exact Data'])],
    [/middleware/, /full stack|web/, () => flowDiagram('Middleware pipeline', ['Request','Auth Check','Logging','Route Handler','Response'])],
    [/variables|data types|operators/, /python/, () => flowDiagram('Variables and values', ['Name','Assignment =','Value in Memory'], 'Python names refer to objects')],
    [/loop|for loop|while loop|iteration/, /python|java/, () => cycleDiagram('Loop execution', ['Initialise','Check Condition','Body','Update'])],
    [/functions|function definition|arguments|return/, /python/, () => flowDiagram('Function call', ['Call with Arguments','Function Body','Return Value'])],
    [/modules|import/, /python/, () => treeDiagram('Python modules', 'Package', ['Module A','Module B','Module C'], 'Import reuses code across files')],
    [/numpy|pandas|dataframe/, null, () => gridDiagram('DataFrame table', ['Row 0','Row 1','Column A','Column B'], 'Rows and columns of labelled data')],
    [/matplotlib|data visualization|plotting/, null, () => barsDiagram('Bar chart', ['A','B','C','D'], 'Visual comparison of values')],
    [/django|flask/, null, () => flowDiagram('Web framework request', ['URL','View Function','Model / DB','Template','Response'])],
    [/regular expression|regex/, /python|web/, () => flowDiagram('Regex matching', ['Pattern','Text','Match / No Match'])],
    [/decorator|generator|comprehension/, /python/, () => flowDiagram('Python feature flow', ['Original Function','Wrapper / Yield','Enhanced Result'])],
    [/sql|select query|insert|update statement|delete statement/, /database/, () => flowDiagram('SQL query execution', ['Query','Tables','Filter Rows','Result Set'])],
    [/\bddl\b|\bdml\b|\bdcl\b|\btcl\b|sql commands/, null, () => treeDiagram('SQL command types', 'SQL', ['DDL','DML','DCL','TCL'])],
    [/views in|database view|stored procedure|trigger|cursor/, /database/, () => flowDiagram('Stored logic in DBMS', ['Event / Call','Procedure or Trigger','Tables Updated'])],
    [/relational model|tuple|domain|relation schema/, /database/, () => gridDiagram('Relation (table)', ['Tuple 1','Tuple 2','Attribute','Domain'], 'Rows are tuples; columns are attributes')],
    [/armstrong|decomposition|lossless/, null, () => flowDiagram('Decomposition', ['Big Relation','Split by Dependency','Smaller Relations','Lossless Join'])],
    [/timestamp ordering|validation.*concurrency/, null, () => flowDiagram('Timestamp ordering', ['Older Transaction','Timestamp Check','Read / Write','Restart if Late'])],
    [/object.oriented database|object relational/, null, () => treeDiagram('Object database', 'Class', ['Object','Object','Object'], 'Objects stored with identity and methods')],
    [/temporal database|spatial database|multimedia database/, null, () => flowDiagram('Special database data', ['Time / Space / Media','Index','Query','Result'])],
    [/encapsulation|abstraction/, /java|object|python/, () => flowDiagram('Encapsulation', ['Private Data','Public Methods','Controlled Access'], 'Hide internals, expose behaviour')],
    [/overloading|overriding/, null, () => vsDiagram('Overloading vs overriding', ['Overloading',['Same class','Different parameters']], ['Overriding',['Subclass','Same signature']])],
    [/static|final keyword|this keyword|super keyword/, /java/, () => flowDiagram('Static members', ['Class','Shared Static Field','All Objects'], 'One copy shared by every object')],
    [/wrapper class|autoboxing/, null, () => flowDiagram('Autoboxing', ['int 10','Integer Object','Collections'], 'Primitives wrap into objects automatically')],
    [/generics/, /java/, () => flowDiagram('Generics type safety', ['List<String>','Compile-time Check','No Cast Needed'])],
    [/annotation|reflection/, /java/, () => flowDiagram('Reflection', ['Class Object','Inspect Methods','Invoke at Runtime'])],
    [/socket programming|networking.*java/, null, () => flowDiagram('Socket communication', ['Client Socket','Network','Server Socket','Streams'])],
    [/\brmi\b|remote method/, null, () => flowDiagram('RMI call', ['Client Stub','Network','Server Skeleton','Remote Object'])],
    [/applet|awt|swing|event delegation/, null, () => cycleDiagram('GUI event handling', ['User Action','Event Object','Listener','Response'])],
    [/serialization/, /java/, () => flowDiagram('Serialization', ['Object','Byte Stream','File / Network','Object Restored'])],
    [/synchronization|synchronized/, /java/, () => flowDiagram('Synchronized block', ['Thread Waits','Lock Acquired','Critical Code','Lock Released'])],
    [/communication process|communication barriers/, /management/, () => flowDiagram('Communication process', ['Sender','Message','Channel','Receiver','Feedback'])],
    [/decision making|decision-making/, /management/, () => flowDiagram('Decision making', ['Define Problem','Alternatives','Evaluate','Choose','Implement'])],
    [/recruitment|selection process|staffing/, null, () => flowDiagram('Staffing process', ['Vacancy','Recruit','Select','Train','Place'])],
    [/training|performance appraisal/, /management/, () => cycleDiagram('Training cycle', ['Need Analysis','Design','Deliver','Evaluate'])],
    [/conflict/, /management/, () => flowDiagram('Conflict handling', ['Disagreement','Discuss','Negotiate','Resolution'])],
    [/change management|lewin/, null, () => flowDiagram('Lewin change model', ['Unfreeze','Change','Refreeze'])],
    [/leadership/, /management/, () => treeDiagram('Leadership styles', 'Leader', ['Autocratic','Democratic','Laissez-faire'])],
    [/group development|team building|group dynamics/, null, () => flowDiagram('Group stages', ['Forming','Storming','Norming','Performing'])],
    [/delegation|centralization|decentralization/, null, () => vsDiagram('Centralised vs decentralised', ['Centralised',['Top decides','Uniform control']], ['Decentralised',['Units decide','Faster local action']])],
    [/seo|search engine optimization/, null, () => flowDiagram('SEO flow', ['Keywords','Optimise Pages','Search Ranking','Organic Traffic'])],
    [/social media marketing|content marketing|email marketing|affiliate|influencer/, null, () => flowDiagram('Digital campaign', ['Audience','Content','Engagement','Conversion'])],
    [/conversion|sales funnel|aida|consumer behaviour.*online/, null, () => layerDiagram('Conversion funnel', ['Awareness','Interest','Desire','Action'], 'Fewer people at each stage')],
    [/pay per click|ppc|google ads|search engine marketing/, null, () => flowDiagram('PPC advertising', ['Keyword Bid','Ad Shown','Click','Pay per Click','Landing Page'])],
    [/web analytics|google analytics/, null, () => flowDiagram('Web analytics', ['Visitors','Track Behaviour','Reports','Improve Site'])],
    [/mean|median|mode|central tendency/, /statistics/, () => barsDiagram('Measures of centre', ['Mean','Median','Mode'], 'One value summarising the data centre')],
    [/variance|standard deviation|dispersion/, null, () => barsDiagram('Spread of data', ['Low Spread','Medium','High Spread'], 'Standard deviation measures distance from mean')],
    [/binomial|poisson|probability distribution/, null, () => barsDiagram('Probability distribution', ['0','1','2','3','4'], 'Bar height = probability of each outcome')],
    [/hypothesis testing|t-test|z-test|chi-square|anova|level of significance/, /statistics|research/, () => flowDiagram('Hypothesis testing', ['Null Hypothesis','Test Statistic','p-value','Reject / Accept'])],
    [/sampling/, /statistics|research/, () => flowDiagram('Sampling', ['Population','Random Sample','Estimate','Inference'])],
    [/confidence interval|estimation/, /statistics/, () => flowDiagram('Confidence interval', ['Sample Mean','Margin of Error','Interval for True Mean'])],
    [/time series|trend analysis|index number/, null, () => barsDiagram('Time series trend', ['2021','2022','2023','2024'], 'Values changing over time')],
    [/data cleaning|data preprocessing|exploratory/, null, () => flowDiagram('Data preparation', ['Raw Data','Clean Missing','Transform','Analyse'])],
    [/requirement engineering|requirements analysis|srs/, /software/, () => flowDiagram('Requirements engineering', ['Elicit','Analyse','Specify (SRS)','Validate'])],
    [/design pattern|factory|singleton|observer pattern/, null, () => treeDiagram('Design pattern structure', 'Pattern', ['Participants','Collaborations'], 'Reusable solution to a recurring design problem')],
    [/coupling|cohesion/, null, () => vsDiagram('Coupling vs cohesion', ['Low Coupling',['Modules independent','Easy to change']], ['High Cohesion',['One clear job','Easy to understand']])],
    [/refactoring/, null, () => cycleDiagram('Refactoring', ['Tests Pass','Small Change','Tests Again','Cleaner Code'])],
    [/architecture pattern|layered architecture|client.server architecture/, /software|service/, () => layerDiagram('Layered architecture', ['Presentation','Business Logic','Data Access','Database'])],
    [/android components|activity|service|broadcast|content provider|intent/, /mobile/, () => treeDiagram('Android components', 'App', ['Activity','Service','Receiver','Provider'])],
    [/fragment/, /mobile/, () => cycleDiagram('Fragment lifecycle', ['Attach','Create View','Resume','Pause','Destroy View'])],
    [/sqlite|firebase/, /mobile|flutter/, () => flowDiagram('Mobile data storage', ['App','SQLite / Firebase','Sync','Cloud Backup'])],
    [/cross.platform|hybrid app|flutter.*react native/, null, () => flowDiagram('Cross-platform app', ['One Codebase','Framework','Android App','iOS App'])],
    [/play store|app publishing|app deployment/, /mobile/, () => flowDiagram('Publishing an app', ['Build Release','Store Listing','Review','Live for Users'])],
    [/three.tier|n-tier|frontend|backend/, /full stack|web/, () => layerDiagram('Three-tier architecture', ['Frontend (browser)','Backend (server)','Database'])],
    [/word embedding|language model|n-gram/, null, () => flowDiagram('Word embeddings', ['Word','Vector of Numbers','Similar Words Nearby'])],
    [/machine translation/, null, () => flowDiagram('Machine translation', ['Source Text','Model','Target Text'])],
    [/speech recognition/, null, () => flowDiagram('Speech recognition', ['Audio','Features','Acoustic Model','Text'])],
    [/chatbot|dialogue system/, null, () => cycleDiagram('Chatbot loop', ['User Message','Understand Intent','Reply','Next Turn'])],
    [/information retrieval|inverted index|search engine/, null, () => flowDiagram('Search engine', ['Crawler','Index','Ranking','Results'])],
    [/text classification|sentiment analysis/, null, () => flowDiagram('Text classification', ['Text','Features','Classifier','Label'])],
    [/minimax|game tree|alpha.beta/, null, () => treeDiagram('Minimax game tree', 'MAX Move', ['MIN Reply','MIN Reply'], 'Choose the move with the best worst-case')],
    [/semantic network|knowledge representation|frames|ontology/, /artificial|web intelligence/, () => nodesDiagram('Semantic network', ['Animal','Mammal','Dog','Cat','Pet'], 'Concepts linked by relationships')],
    [/forward chaining|backward chaining|inference engine/, null, () => flowDiagram('Rule inference', ['Facts','Match Rules','New Facts','Goal Reached'])],
    [/supervised|unsupervised|machine learning types/, null, () => treeDiagram('Machine learning types', 'Machine Learning', ['Supervised','Unsupervised','Reinforcement'])],
    [/overfitting|underfitting|bias.variance/, null, () => barsDiagram('Model fit error', ['Underfit','Good Fit','Overfit'], 'Balance bias and variance')],
    [/cross.validation|train.test|validation set/, null, () => gridDiagram('Cross-validation folds', ['Fold 1 Test','Fold 2 Test','Fold 3 Test','Fold 4 Test'], 'Each fold tests once')],
    [/feature selection|feature engineering/, null, () => flowDiagram('Feature engineering', ['Raw Features','Select / Create','Model','Better Accuracy'])],
    [/graph coloring|planar graph|euler|hamilton/, null, () => nodesDiagram('Graph paths and colouring', ['A','B','C','D','E'], 'Adjacent vertices need different colours')],
    [/inclusion.exclusion/, null, () => gridDiagram('Inclusion-exclusion', ['Only A','A and B','Only B','Neither'], 'Add sets, subtract the overlap counted twice')],
    [/generating function/, null, () => flowDiagram('Generating functions', ['Sequence','Power Series','Algebra','Coefficients Back'])],
    [/coding theory|error correcting code/, /discrete/, () => flowDiagram('Error-correcting code', ['Message','Add Redundancy','Noisy Channel','Decode'])],
    [/lexical analyzer|scanner|token/, /compiler/, () => flowDiagram('Lexical analysis', ['Characters','Scanner (DFA)','Tokens'])],
    [/first and follow|ll\(1\)|lr parsing|slr|lalr|parser/, /compiler/, () => flowDiagram('Parsing with a stack', ['Input Tokens','Stack','Parse Table','Accept'])],
    [/activation record|runtime environment|storage allocation/, /compiler/, () => layerDiagram('Activation record', ['Return Address','Saved Registers','Local Variables','Parameters'])],
    [/addressing mode/, /architecture|microprocessor/, () => flowDiagram('Addressing modes', ['Instruction','Address Calculation','Operand'])],
    [/instruction format|instruction set/, /architecture|microprocessor/, () => flowDiagram('Instruction format', ['Opcode','Operand 1','Operand 2'], 'Bits split into operation and operands')],
    [/hardwired|microprogrammed|control unit/, null, () => vsDiagram('Control unit types', ['Hardwired',['Fast','Hard to change']], ['Microprogrammed',['Flexible','Slower']])],
    [/pipeline hazard|superscalar|vector processor|gpu/, /architecture|parallel/, () => flowDiagram('Pipeline hazards', ['Fetch','Decode','Stall (Hazard)','Execute'], 'Forwarding and stalls resolve hazards')],
    [/cache coherence|mesi/, null, () => cycleDiagram('MESI cache states', ['Modified','Exclusive','Shared','Invalid'])],
    [/interconnection network|shared memory|message passing/, /parallel|architecture|distributed/, () => nodesDiagram('Interconnected processors', ['CPU 1','CPU 2','CPU 3','CPU 4','Memory'])],
    [/amdahl|speedup|parallel algorithm/, null, () => barsDiagram('Speedup with processors', ['1 CPU','2 CPU','4 CPU','8 CPU'], 'Serial part limits total speedup')],
    [/\bmpi\b|openmp|cuda/, null, () => flowDiagram('Parallel programming', ['Split Work','Threads / Processes','Synchronise','Combine Results'])],
    [/load balancing/, /parallel|cloud|distributed/, () => treeDiagram('Load balancer', 'Load Balancer', ['Server 1','Server 2','Server 3'], 'Requests spread evenly across servers')],
    [/remote procedure|\brpc\b/, null, () => flowDiagram('RPC flow', ['Client Stub','Network','Server Stub','Procedure'])],
    [/consistency model|replication.*distributed|fault tolerance/, /distributed/, () => nodesDiagram('Replicated data', ['Replica 1','Replica 2','Replica 3','Replica 4','Client'], 'Copies must stay consistent despite failures')],
    [/paxos|raft|consensus/, null, () => flowDiagram('Consensus', ['Leader Proposes','Nodes Vote','Majority Agrees','Value Committed'])],
    [/container|docker|kubernetes/, /cloud|full stack|distributed/, () => layerDiagram('Containers on a host', ['App Containers','Docker Engine','Host OS','Hardware'])],
    [/serverless|function as a service/, null, () => flowDiagram('Serverless function', ['Event','Function Runs','Response','Scales to Zero'])],
    [/auto scaling|elasticity/, /cloud/, () => cycleDiagram('Auto scaling', ['Monitor Load','Add Instances','Serve Traffic','Remove Instances'])],
    [/mqtt|publish.subscribe|zigbee|rfid/, null, () => flowDiagram('Publish-subscribe', ['Publisher','Broker','Subscribers'], 'Devices exchange messages through a broker')],
    [/edge computing|fog computing/, null, () => layerDiagram('Edge computing', ['Cloud','Edge Gateway','Devices'], 'Processing near the data source')],
    [/smart home|smart city|smart agriculture|iot application/, null, () => treeDiagram('Smart system', 'Controller', ['Sensors','Actuators','App'], 'Sense, decide and act automatically')],
    [/streaming|rtp|video on demand/, /multimedia/, () => flowDiagram('Media streaming', ['Server','Buffer','Player','Smooth Playback'])],
    [/hypermedia|multimedia authoring/, null, () => nodesDiagram('Hypermedia links', ['Page','Video','Audio','Image','Quiz'])],
    [/virtual reality|augmented reality/, null, () => flowDiagram('VR / AR system', ['Headset Sensors','Rendering','Display','User Movement'])],
    [/fourier|frequency domain|dct|transform coding/, /image|multimedia/, () => flowDiagram('Frequency transform', ['Pixels','DCT / Fourier','Coefficients','Compress / Filter'])],
    [/morpholog|erosion|dilation/, null, () => flowDiagram('Morphological operation', ['Binary Image','Structuring Element','Erode / Dilate','Cleaner Shape'])],
    [/image restoration|image enhancement/, null, () => flowDiagram('Image enhancement', ['Degraded Image','Filter','Restored Image'])],
    [/object recognition|image classification|computer vision/, null, () => flowDiagram('Vision pipeline', ['Image','Features','Classifier','Object Label'])],
    [/swarm|particle swarm|ant colony|simulated annealing/, null, () => cycleDiagram('Swarm optimisation', ['Particles Explore','Share Best','Move','Converge'])],
    [/game theory|payoff/, null, () => gridDiagram('Payoff matrix', ['Both Cooperate','A Defects','B Defects','Both Defect'], 'Each cell shows both players payoffs')],
    [/decision tree.*operational|decision theory/, /operational/, () => treeDiagram('Decision tree', 'Decision', ['Option A','Option B'], 'Branches show outcomes and probabilities')],
    [/replacement problem|sequencing problem/, /operational/, () => flowDiagram('Sequencing jobs', ['Jobs + Times','Order by Rule','Minimum Total Time'])],
    [/gauss elimination|linear equations|matrix inversion|eigen/, /numerical/, () => gridDiagram('Matrix system Ax = b', ['a11 a12','a21 a22','x1 x2','b1 b2'], 'Eliminate unknowns step by step')],
    [/numerical integration|trapezoidal|simpson/, null, () => barsDiagram('Numerical integration', ['Strip 1','Strip 2','Strip 3','Strip 4'], 'Area approximated by strips')],
    [/runge|euler method|differential equation/, /numerical/, () => flowDiagram('ODE step method', ['Current Point','Slope','Step h','Next Point'])],
    [/literature review/, null, () => flowDiagram('Literature review', ['Search Papers','Read + Compare','Find Gap','Your Contribution'])],
    [/questionnaire|data collection|survey/, /research/, () => flowDiagram('Data collection', ['Design Tool','Collect Responses','Clean Data','Analyse'])],
    [/report writing|thesis|research report/, null, () => layerDiagram('Report structure', ['Abstract','Introduction','Methodology','Results','Conclusion'])],
    [/capital budgeting|net present value|npv|irr/, null, () => flowDiagram('Capital budgeting', ['Investment','Future Cash Flows','Discount','NPV Decision'])],
    [/working capital/, null, () => cycleDiagram('Working capital cycle', ['Cash','Inventory','Receivables','Cash Back'])],
    [/dividend|capital structure|cost of capital/, null, () => gridDiagram('Capital structure', ['Equity','Debt','Preference','Retained Earnings'], 'Mix of long-term finance sources')],
    [/budget|budgeting/, /finance/, () => flowDiagram('Budgeting', ['Forecast','Allocate Funds','Spend','Compare Actual'])],
    [/depreciation/, null, () => barsDiagram('Depreciation over years', ['Year 1','Year 2','Year 3','Year 4'], 'Asset value falls with use and age')],
    [/journal|ledger|trial balance/, null, () => flowDiagram('Accounting cycle', ['Journal','Ledger','Trial Balance','Final Accounts'])],
    [/supply chain|\bscm\b/, null, () => flowDiagram('Supply chain', ['Supplier','Manufacturer','Distributor','Customer'])],
    [/\berp\b|enterprise resource/, null, () => treeDiagram('ERP modules', 'ERP System', ['Finance','HR','Inventory','Sales'], 'One database for all departments')],
    [/customer relationship|\bcrm\b/, null, () => cycleDiagram('CRM cycle', ['Attract','Sell','Serve','Retain'])],
    [/business intelligence|dashboard/, /management information|data/, () => flowDiagram('Business intelligence', ['Data Sources','Warehouse','Dashboards','Decisions'])],
    [/web service|wsdl|uddi|soap/, null, () => flowDiagram('Web service discovery', ['Publish (UDDI)','Find Service','Bind via SOAP','Invoke'])],
    [/microservice/, null, () => treeDiagram('Microservices', 'API Gateway', ['User Service','Order Service','Payment Service'], 'Small services, independently deployed')],
    [/business process|workflow|bpm/, null, () => flowDiagram('Business workflow', ['Start','Task','Approval','End'])],
    [/web mining|recommender|recommendation/, null, () => flowDiagram('Recommender system', ['User History','Similar Users / Items','Recommendations'])],
    [/social network analysis|social media analytics/, null, () => nodesDiagram('Social network', ['User A','User B','User C','User D','User E'], 'People as nodes, relationships as edges')],
    [/semantic web|rdf|ontology/, null, () => flowDiagram('Semantic web triple', ['Subject','Predicate','Object'], 'Machine-readable meaning of data')],
    [/dart|flutter/, /flutter/, () => treeDiagram('Flutter app structure', 'MaterialApp', ['Scaffold','AppBar','Body'], 'Everything is a widget')],
    [/state management|provider|bloc/, /flutter|full stack/, () => flowDiagram('State management', ['Event','State Changes','UI Rebuilds'])],
    [/navigation|routing/, /flutter|full stack|web/, () => flowDiagram('App navigation', ['Home Screen','Tap / Route','Detail Screen','Back'])],
    [/addie|instructional design model/, null, () => cycleDiagram('ADDIE model', ['Analyse','Design','Develop','Implement','Evaluate'])],
    [/mooc|online learning|e-learning/, null, () => flowDiagram('Online learning', ['Enrol','Watch + Read','Assignments','Certificate'])],
    [/pdca|tqm|total quality|six sigma|dmaic/, null, () => cycleDiagram('Quality improvement', ['Plan','Do','Check','Act'])],
    [/inspection|peer review|walkthrough/, /quality|software/, () => flowDiagram('Software inspection', ['Prepare','Meeting','Find Defects','Rework','Follow Up'])],
    [/work breakdown|\bwbs\b|scope management/, null, () => treeDiagram('Work breakdown structure', 'Project', ['Phase 1','Phase 2','Phase 3'], 'Big work split into manageable packages')],
    [/earned value/, null, () => barsDiagram('Earned value', ['Planned','Earned','Actual Cost'], 'Compare progress against plan and cost')],
    [/stakeholder/, /project/, () => treeDiagram('Project stakeholders', 'Project', ['Sponsor','Team','Users','Vendors'])],
    [/ejb|enterprise javabeans/, null, () => flowDiagram('EJB architecture', ['Client','EJB Container','Beans','Database'])],
    [/hibernate|\bjpa\b|\borm\b|object relational mapping/, null, () => flowDiagram('ORM mapping', ['Java Objects','Hibernate / JPA','SQL','Database Tables'])],
    [/spring|dependency injection/, /enterprise|java/, () => flowDiagram('Spring container', ['Beans Defined','Container Injects','Application Runs'])],
    [/jms|message queue|messaging/, /enterprise/, () => flowDiagram('Message queue', ['Producer','Queue','Consumer'], 'Asynchronous, decoupled communication')],
    [/parallel database/, null, () => treeDiagram('Parallel database', 'Coordinator', ['Node 1','Node 2','Node 3'], 'Query split across nodes')],
    [/graph database/, null, () => nodesDiagram('Graph database', ['Person','City','Company','Friend','Works'], 'Relationships stored as edges')],
    [/olap operations|roll up|drill down|data cube/, null, () => gridDiagram('OLAP cube operations', ['Roll Up','Drill Down','Slice','Dice'], 'Viewing data at different detail levels')],
    [/apriori|association.*mining|frequent itemset/, null, () => flowDiagram('Apriori algorithm', ['Frequent Items','Candidate Sets','Prune','Association Rules'])],
    [/outlier/, /mining|statistics/, () => nodesDiagram('Outlier detection', ['•','•','•','•','Outlier'], 'Points far from the crowd are outliers')],
    [/decidability|reducibility|undecidable/, null, () => flowDiagram('Reduction proof', ['Known Hard Problem','Transform','New Problem','Also Hard'])],
    [/pumping lemma/, null, () => flowDiagram('Pumping lemma', ['Long String','Split xyz','Pump y','Contradiction'])],
    [/lambda calculus/, null, () => flowDiagram('Lambda calculus', ['Function λx','Apply Argument','Reduce','Result'])],
    [/8085|8086|microprocessor architecture/, null, () => treeDiagram('Microprocessor blocks', 'CPU', ['ALU','Registers','Control','Bus Interface'])],
    [/8255|8257|8259|programmable.*interface|peripheral interface/, null, () => flowDiagram('Peripheral interface chip', ['CPU','Interface Chip','External Device'])],
    [/serial communication|uart|i2c|spi protocol/, null, () => flowDiagram('Serial communication', ['Sender','Clock + Data Lines','Receiver'], 'Bits travel one after another')],
    [/rtos|real.time operating.*embedded|task scheduling.*embedded/, null, () => flowDiagram('RTOS scheduling', ['Tasks Ready','Priority Scheduler','Highest Priority Runs','Preempt'])],
    [/test case design|boundary value|equivalence partition/, null, () => gridDiagram('Equivalence classes', ['Invalid Low','Valid Range','Invalid High','Boundary Values'], 'Test one value from each class')],
    [/decision table testing/, null, () => gridDiagram('Decision table', ['Condition T','Condition F','Action 1','Action 2'])],
    [/state transition testing/, null, () => cycleDiagram('State transitions', ['State A','Event','State B','Event'])],
    [/regression testing|performance testing|load testing/, null, () => flowDiagram('Regression testing', ['Code Change','Re-run Test Suite','Pass / Fail','Fix Breaks'])],
    [/selenium|test automation/, null, () => flowDiagram('Test automation', ['Test Script','Browser Driver','App Under Test','Report'])],
    [/defect life cycle|bug life/, null, () => cycleDiagram('Defect lifecycle', ['New','Assigned','Fixed','Retest','Closed'])],
    [/polygon filling|scan line|hidden surface|z-buffer|shading|illumination/, null, () => flowDiagram('Rendering pipeline', ['Vertices','Transform','Clip','Rasterise','Shade'])],
    [/bezier|spline|curve/, /graphics/, () => flowDiagram('Bezier curve', ['Control Points','Blend Polynomials','Smooth Curve'])],
    [/fractal/, null, () => treeDiagram('Fractal self-similarity', 'Shape', ['Smaller Copy','Smaller Copy'], 'Same pattern repeats at every scale')],
    [/8086|memory interfacing|io interfacing|interfacing/, /microprocessor/, () => flowDiagram('Interfacing', ['CPU Bus','Decoder','Memory / I/O Chip'])],
    [/topology|topologies/, null, () => treeDiagram('Star topology (switch at centre)', 'Switch', ['PC 1','PC 2','PC 3','PC 4'], 'Bus = one shared cable, Ring = closed loop, Mesh = many links')],
    [/guided transmission|twisted|coaxial|optical fib/, null, () => flowDiagram('Guided media', ['Sender','Cable','Receiver'], 'Twisted pair, coaxial cable and optical fibre guide the signal')],
    [/wireless transmission|satellite|mobile telephone|bluetooth|wi-?fi|wireless lan/, null, () => flowDiagram('Wireless link', ['Device','Access Point','Network'], 'Radio waves carry data without a cable')],
    [/multiplex/, null, () => flowDiagram('Multiplexing', ['Inputs','MUX','Shared Link','DEMUX','Outputs'], 'Many signals share one channel')],
    [/sampling theorem|pcm|digitization|quantization/, /network|multimedia|image/, () => flowDiagram('Analog to digital (PCM)', ['Analog Signal','Sampling','Quantizing','Encoding','Digital Bits'])],
    [/modulation|encoding format/, null, () => flowDiagram('Modulation', ['Data Signal','Carrier','Modulator','Modulated Signal'], 'Data changes amplitude, frequency or phase of the carrier')],
    [/error detection|error correction|checksum|crc|hamming/, null, () => flowDiagram('Error control', ['Data','Add Check Bits','Transmit','Verify at Receiver'], 'Receiver detects, and sometimes corrects, bit errors')],
    [/flow control|sliding window|stop.and.wait|go.back|selective repeat/, /network/, () => flowDiagram('Sliding window flow control', ['Sender Window','Frames in Flight','ACK','Window Slides'], 'Sender never overruns the receiver buffer')],
    [/aloha|csma|channel allocation|collision/, null, () => flowDiagram('Channel access', ['Sense Channel','Idle? Transmit','Wait for ACK','Busy? Back Off'], 'Collisions are detected and retried after random wait')],
    [/ethernet/, null, () => flowDiagram('Ethernet frame', ['Preamble','Dest. MAC','Source MAC','Data','CRC'])],
    [/ipv4|ipv6|ip addressing|subnet|classful|classless/, /network/, () => flowDiagram('IP address parts', ['IP Address','Network ID','Host ID'], 'Routers forward by network ID; hosts are identified inside it')],
    [/routing algorithm|distance vector|link state/, null, () => nodesDiagram('Routing: choosing the best path', ['A','B','C','D','E'], 'Routers exchange tables and pick the lowest-cost path')],
    [/packet format|datagram format|header format/, null, () => flowDiagram('Packet header fields', ['Version','Length','Source IP','Dest. IP','Data'])],
    [/multicast/, null, () => treeDiagram('Multicast tree', 'Source', ['Receiver 1','Receiver 2','Receiver 3'], 'One stream is copied only where paths branch')],
    [/congestion/, null, () => flowDiagram('Congestion control', ['Loss Detected','Window Shrinks','Slow Start','Window Grows'], 'TCP backs off, then probes for available bandwidth')],
    [/\bdns\b|domain name/, null, () => flowDiagram('DNS lookup', ['Browser','Resolver','Root Server','TLD Server','Answer IP'])],
    [/firewall/, null, () => flowDiagram('Firewall placement', ['Internet','Firewall','DMZ / LAN'], 'Rules allow or block traffic at the boundary')],
    [/electronic mail|e-?mail|www|world wide web|http/, null, () => flowDiagram('Client-server request', ['Client','Request','Server','Response'], 'The server processes and replies to each request')],
    [/public & private|public key|private key|asymmetric/, null, () => flowDiagram('Public-key encryption', ['Encrypt: Public Key','Cipher Text','Decrypt: Private Key'], 'Anyone can encrypt; only the owner can decrypt')],
    [/networking devices|\bhub\b|bridge|switch & router/, null, () => layerDiagram('Devices by layer', ['Router — Network layer','Switch / Bridge — Data Link','Hub / Repeater — Physical'])],
    [/physical layer|data link layer|network layer|transport layer/, /network/, () => layerDiagram('Where this layer sits (OSI)', ['Application','Transport','Network','Data Link','Physical'], 'Each layer serves the one above and uses the one below')],
    [/deadlock|banker/, null, () => cycleDiagram('Deadlock: circular wait', ['Process 1','Resource 1','Process 2','Resource 2'], 'Each process holds one resource and waits for another')],
    [/paging|page replacement|demand paging|thrashing|allocation of frames/, null, () => flowDiagram('Paging', ['CPU Address','Page Table','Frame in RAM','Page Fault? Load'], 'Pages map to frames; missing pages are loaded from disk')],
    [/segmentation/, /operating/, () => flowDiagram('Segmentation', ['Segment + Offset','Segment Table','Base + Limit Check','Physical Address'])],
    [/contiguous memory|fragmentation|memory allocation/, null, () => barsDiagram('Memory blocks and holes', ['OS','P1','Hole','P2','Hole','P3'], 'External fragmentation = free holes too small to use')],
    [/disk scheduling/, null, () => flowDiagram('Disk head movement', ['Request Queue','Head Moves','Serve Nearest','Total Seek Time'], 'FCFS, SSTF, SCAN and C-SCAN order the requests')],
    [/\braid\b/, null, () => treeDiagram('RAID: data across disks', 'Controller', ['Disk 1','Disk 2','Disk 3','Parity'], 'Striping for speed, mirroring/parity for safety')],
    [/file-system|file system|directory|allocation methods|free-space|access methods/, /operating/, () => treeDiagram('File system tree', 'Root /', ['home','etc','var','usr'], 'Directories organise files; inodes store metadata')],
    [/system calls/, null, () => flowDiagram('System call path', ['User Program','System Call','Kernel','Hardware'], 'Controlled entry from user mode to kernel mode')],
    [/\bthreads?\b|multithreading/, null, () => treeDiagram('Threads inside a process', 'Process', ['Thread 1','Thread 2','Thread 3'], 'Threads share memory but run independently')],
    [/inter-process|cooperating processes|\bipc\b|shared memory/, /operating/, () => flowDiagram('Inter-process communication', ['Process A','Pipe / Shared Memory','Process B'])],
    [/monitor|critical region|bakery|synchronization/, /operating/, () => flowDiagram('Mutual exclusion', ['Entry Section','Critical Section','Exit Section','Remainder'], 'Only one process inside at a time')],
    [/multilevel.*queue|feedback queue/, null, () => layerDiagram('Multilevel queues', ['Foreground (interactive)','Background (batch)','Lowest priority'], 'Feedback moves jobs between queues by behaviour')],
    [/batch operating|multi-programmed|time-shared|real time operating|distributed operating/, null, () => flowDiagram('Sharing the CPU', ['Jobs in Memory','CPU Switches','I/O Overlap','Better Utilization'])],
    [/components of operating|operating system services|operating system operations|user view|system view|computing environment/, null, () => layerDiagram('Operating system layers', ['User / Applications','Shell & System Calls','Kernel','Hardware'])],
    [/linux|basic commands/, /operating/, () => flowDiagram('Linux command flow', ['User','Shell','Kernel','Output'])],
    [/protection and security/, /operating/, () => layerDiagram('Protection rings', ['User programs (ring 3)','System services','Kernel (ring 0)'], 'Inner rings have more privilege')],
    [/three-schema|schema architecture|database architecture|dbms architecture/, null, () => layerDiagram('Three-schema architecture', ['External (views)','Conceptual (logical)','Internal (physical)'], 'Data independence between levels')],
    [/\bkeys?\b|super key|candidate key|primary key/, /database/, () => layerDiagram('Key hierarchy', ['Super Key','Candidate Key','Primary Key'], 'Each step removes redundancy; one candidate is chosen')],
    [/functional dependenc/, null, () => flowDiagram('Functional dependency X → Y', ['X Value','Determines','One Y Value'], 'Same X always gives the same Y')],
    [/transaction|acid/, /database|advanced database/, () => cycleDiagram('Transaction states', ['Active','Partially Committed','Committed','Failed','Aborted'])],
    [/locking|two-phase|2pl|concurrency control|serializab/, null, () => flowDiagram('Two-phase locking', ['Growing: Take Locks','Lock Point','Shrinking: Release'], 'No lock is taken after the first release')],
    [/recovery|checkpoint|log-based|undo|redo/, /database/, () => flowDiagram('Crash recovery', ['Write Log First','Crash','Redo Committed','Undo Uncommitted'])],
    [/indexing|b\+.?tree|b-tree/, /data and file|database/, () => treeDiagram('B+ tree index', 'Root Keys', ['Leaf Page','Leaf Page','Leaf Page'], 'Leaves are linked for fast range scans')],
    [/query processing|query optimization/, null, () => flowDiagram('Query processing', ['SQL Query','Parser','Optimizer','Executor','Result'])],
    [/relational algebra|join operation|types of join/, null, () => flowDiagram('Joining two tables', ['Table R','Match on Key','Table S','Joined Rows'])],
    [/distributed database|fragmentation|replication/, /database/, () => nodesDiagram('Distributed database sites', ['Site 1','Site 2','Site 3','Site 4','Site 5'], 'Data is fragmented/replicated across sites')],
    [/data warehouse|etl|olap|star schema|snowflake/, null, () => flowDiagram('Data warehouse flow', ['Sources','ETL','Warehouse','OLAP / Reports'])],
    [/data mining|classification|clustering|association rule|decision tree/, /mining|artificial|machine/, () => flowDiagram('Knowledge discovery', ['Raw Data','Clean','Mine Patterns','Useful Knowledge'])],
    [/nosql|mongodb|cassandra|document database/, null, () => vsDiagram('Relational vs NoSQL', ['Relational',['Fixed schema','Tables + joins','Strong ACID']], ['NoSQL',['Flexible schema','Documents / key-value','Scales out']])],
    [/\bsets?\b|venn|subset|union|intersection/, /discrete/, () => gridDiagram('Set operations', ['A only','A ∩ B','B only','Outside A ∪ B'], 'Union, intersection and complement regions')],
    [/relation|equivalence|partial order|hasse|lattice|poset/, /discrete/, () => treeDiagram('Hasse diagram (partial order)', 'Top Element', ['Middle A','Middle B'], 'Lines show covering relations, bottom joins below')],
    [/function|injective|surjective|bijective|mapping/, /discrete/, () => flowDiagram('Function mapping', ['Domain x','f(x) Rule','Codomain y'], 'Each input maps to exactly one output')],
    [/permutation|combination|pigeonhole|counting|binomial/, /discrete/, () => treeDiagram('Counting choices', 'First Choice', ['Option A','Option B','Option C'], 'Multiply choices along each path')],
    [/proposition|logic|truth table|tautology|predicate/, /discrete/, () => gridDiagram('Truth values', ['P=T, Q=T','P=T, Q=F','P=F, Q=T','P=F, Q=F'], 'Evaluate the compound statement row by row')],
    [/group|ring|field|algebraic structure|semigroup|monoid/, /discrete/, () => layerDiagram('Algebraic structures', ['Field','Ring','Group','Semigroup'], 'Each level adds more axioms')],
    [/recurrence|recursive/, /discrete|algorithm/, () => treeDiagram('Recursion tree', 'T(n)', ['T(n/2)','T(n/2)'], 'Cost = work at each level × number of levels')],
    [/boolean algebra|boolean expression|k-?map|logic gate/, /discrete|computation/, () => flowDiagram('Logic gates', ['Inputs A, B','AND / OR / NOT','Output'], 'Boolean expressions become gate circuits')],
    [/modular|gcd|euclid|number theory|congruence/, null, () => flowDiagram('Euclidean algorithm', ['a, b','a mod b','Repeat','GCD'], 'Remainders shrink until one becomes zero')],
    [/\bjvm\b|java virtual|bytecode|class loader/, null, () => flowDiagram('Java execution', ['Source .java','Compiler','Bytecode .class','JVM','Any OS'])],
    [/garbage collection|\bgc\b/, /java/, () => layerDiagram('Heap generations', ['Young Generation','Old Generation','Metaspace'], 'Short-lived objects die young; survivors are promoted')],
    [/exception/, /java|python/, () => treeDiagram('Exception hierarchy', 'Throwable', ['Error','Checked Exception','Runtime Exception'], 'Catch specific exceptions before general ones')],
    [/collection|arraylist|hashmap|linkedlist in java/, /java/, () => treeDiagram('Collections hierarchy', 'Collection', ['List','Set','Queue'], 'Map is a separate hierarchy of key-value pairs')],
    [/thread life|thread states/, null, () => cycleDiagram('Thread lifecycle', ['New','Runnable','Running','Blocked / Waiting','Terminated'])],
    [/jdbc/, null, () => flowDiagram('JDBC architecture', ['Java App','JDBC API','Driver','Database'])],
    [/servlet|jsp/, null, () => flowDiagram('Servlet request cycle', ['Browser','Web Server','Servlet','Response'])],
    [/stream api|lambda/, /java/, () => flowDiagram('Stream pipeline', ['Source','Filter','Map','Collect'], 'Intermediate operations are lazy; terminal runs the pipeline')],
    [/file handling|input.output|io stream|reader|writer/, /java|python/, () => flowDiagram('Stream I/O', ['Program','Input Stream','File / Device','Output Stream'])],
    [/class and object|classes and objects|constructor/, null, () => treeDiagram('Class creates objects', 'Class (blueprint)', ['Object 1','Object 2','Object 3'], 'Each object has its own state')],
    [/interface|abstract class/, /java|object/, () => treeDiagram('Interface implementation', 'Interface', ['Class A','Class B'], 'Classes promise to implement every method')],
    [/creating.*package|package.*access protection|packages in java/, /java/, () => treeDiagram('Package structure', 'com.company', ['app','util','model'], 'Packages organise classes and control access')],
    [/string pool|string handling/, /java/, () => flowDiagram('String pool', ['Literal "Java"','String Pool','Shared Reference'], 'Equal literals share one pooled object')],
    [/list|tuple|dictionary|\bset\b|data types/, /python/, () => vsDiagram('Python collections', ['List / Dict',['Mutable','Ordered / key-value']], ['Tuple / Set',['Immutable tuple','Unique set items']])],
    [/\bmvc\b|model.view.controller/, null, () => cycleDiagram('MVC pattern', ['Model','View','Controller'], 'Controller updates model; view shows model data')],
    [/\brest\b|web service|api\b/, /web|full stack|service/, () => flowDiagram('REST API call', ['Client','HTTP Request','API / Server','JSON Response'])],
    [/\bdom\b|document object/, null, () => treeDiagram('DOM tree', 'document', ['head','body'], 'Elements nest as parent and child nodes')],
    [/activity life|android.*life|mobile app.*life/, null, () => cycleDiagram('Activity lifecycle', ['Created','Started','Resumed','Paused','Stopped'])],
    [/widget/, /flutter/, () => treeDiagram('Widget tree', 'MaterialApp', ['Scaffold','AppBar','Body'], 'UI is built by nesting widgets')],
    [/react component|components in react|component tree|react architecture|definition of react|react library|jsx/, /full stack|web/, () => treeDiagram('Component tree', 'App', ['Header','Main','Footer'], 'Props flow down; state lives in components')],
    [/node|event loop|express/, /full stack|web/, () => cycleDiagram('Node event loop', ['Call Stack','Web APIs','Callback Queue','Event Loop'])],
    [/linked list/, null, () => flowDiagram('Linked list', ['Head → Node','Node','Node','NULL'], 'Each node stores data and the next address')],
    [/\barray\b/, /data and file|python|java/, () => gridDiagram('Array in memory', ['a[0]','a[1]','a[2]','a[3]'], 'Contiguous cells, O(1) access by index')],
    [/\bheap\b|priority queue/, null, () => treeDiagram('Heap (max at root)', '90', ['70','80'], 'Parent is always larger than its children')],
    [/hash/, /data and file|algorithm|database/, () => treeDiagram('Hash table with chaining', 'Hash Function', ['Bucket 0','Bucket 1','Bucket 2'], 'Collisions chain in the same bucket')],
    [/sorting|bubble|merge sort|quick sort|insertion sort|selection sort|heap sort/, null, () => barsDiagram('Sorting bars into order', ['30','10','50','20','40'], 'Compare and swap until ascending')],
    [/binary search|searching/, null, () => flowDiagram('Binary search', ['Sorted Array','Check Middle','Discard Half','Found'], 'Each step halves the search space: O(log n)')],
    [/\btrie\b/, null, () => treeDiagram('Trie of words', 'Root', ['c → cat','d → dog','b → bat'], 'Shared prefixes share nodes')],
    [/disjoint set|union.find/, null, () => treeDiagram('Disjoint sets', 'Representative', ['Member','Member','Member'], 'Union merges sets; find returns the representative')],
    [/divide and conquer/, null, () => treeDiagram('Divide and conquer', 'Problem', ['Subproblem','Subproblem'], 'Divide, solve recursively, combine')],
    [/dynamic programming|knapsack|memoization/, null, () => gridDiagram('DP table', ['dp[0][0]','dp[0][1]','dp[1][0]','dp[1][1]'], 'Fill subproblem answers once, reuse them')],
    [/greedy/, null, () => flowDiagram('Greedy choice', ['All Options','Pick Best Local','Repeat','Final Solution'], 'Never reconsidering earlier choices')],
    [/backtracking|branch and bound|state space/, null, () => treeDiagram('State-space tree', 'Start', ['Choice 1','Choice 2','Choice 3'], 'Prune branches that cannot beat the best')],
    [/complexity|asymptotic|big.?o|growth of functions/, null, () => barsDiagram('Growth rates compared', ['O(1)','log n','n','n log n','n²'], 'Higher curves grow much faster with input size')],
    [/huffman/, null, () => treeDiagram('Huffman tree', 'Root (100)', ['0-branch','1-branch'], 'Frequent symbols get shorter codes')],
    [/string matching|kmp|rabin|pattern matching/, null, () => flowDiagram('Pattern matching', ['Text','Slide Pattern','Compare','Match / Shift'])],
    [/\bmst\b|kruskal|prim.{0,3}algorithm|dijkstra|floyd|bellman/, null, () => nodesDiagram('Weighted graph paths', ['A','B','C','D','E'], 'Algorithms pick cheapest edges/paths step by step')],
    [/np-complete|np hard|p and np|complexity class/, null, () => layerDiagram('Complexity classes', ['NP-Complete','NP','P'], 'P problems are solvable fast; NP answers verify fast')],
    [/finite automata|dfa|nfa|automata/, null, () => cycleDiagram('Finite automaton states', ['q0 Start','q1','q2 Accept'], 'Input symbols move between states')],
    [/regular expression|regular language|regular grammar/, null, () => flowDiagram('Regular language', ['Pattern','DFA','Accept / Reject String'])],
    [/context.free|grammar|cfg/, /computation|compiler/, () => treeDiagram('Parse tree', 'S', ['NP','VP'], 'Grammar rules expand non-terminals into the sentence')],
    [/pushdown/, null, () => flowDiagram('Pushdown automaton', ['Input','Finite Control','Stack'], 'The stack gives memory beyond finite states')],
    [/turing machine/, null, () => flowDiagram('Turing machine', ['Tape Cells','Read/Write Head','State Control'], 'Head moves left/right following transition rules')],
    [/compiler phases|lexical analysis|syntax analysis|semantic analysis|code generation|code optimization|intermediate code/, /compiler|computation/, () => flowDiagram('Compiler phases', ['Source','Lexer','Parser','Semantic','Code Gen'], 'Each phase transforms the program further')],
    [/symbol table/, null, () => gridDiagram('Symbol table', ['name','type','scope','address'], 'One row per identifier declared')],
    [/neural|perceptron|deep learning|ann\b/, null, () => layerDiagram('Neural network layers', ['Input Layer','Hidden Layer(s)','Output Layer'], 'Weights are learned by backpropagation')],
    [/k-means|clustering/, /artificial|machine|mining/, () => nodesDiagram('Clusters of similar points', ['C1','C2','C3','C4','C5'], 'Points group around cluster centres')],
    [/svm|support vector|logistic|linear regression|regression/, /artificial|machine|statistics/, () => flowDiagram('Decision boundary', ['Class A Points','Boundary Line','Class B Points'], 'The model separates or fits the data')],
    [/bayes|naive bayes|bayesian/, null, () => flowDiagram('Bayes theorem flow', ['Prior P(A)','Evidence P(B|A)','Posterior P(A|B)'])],
    [/genetic algorithm/, null, () => cycleDiagram('Genetic algorithm', ['Population','Selection','Crossover','Mutation','Fitness'])],
    [/fuzzy/, null, () => flowDiagram('Fuzzy membership', ['Crisp Input','Membership 0–1','Rules','Crisp Output'], 'Partial truth instead of only true/false')],
    [/expert system/, null, () => flowDiagram('Expert system', ['Knowledge Base','Inference Engine','User Interface'])],
    [/reinforcement learning/, /artificial|machine|soft/, () => cycleDiagram('Reinforcement learning', ['Agent','Action','Environment','Reward / State'])],
    [/confusion matrix|precision and recall|accuracy methods/, /artificial|machine|statistics|mining/, () => gridDiagram('Confusion matrix', ['True Positive','False Positive','False Negative','True Negative'])],
    [/tokeniz|stemming|lemmatiz|part.of.speech|sentiment|nlp|natural language/, null, () => flowDiagram('NLP pipeline', ['Raw Text','Tokens','Clean / Stem','Features','Model Output'])],
    [/transformation|translation|rotation|scaling|reflection/, /graphics/, () => flowDiagram('Geometric transformation', ['Original Shape','Matrix Multiply','Transformed Shape'])],
    [/clipping|window|viewport/, /graphics/, () => gridDiagram('Clipping window', ['Inside: Keep','Crossing: Clip','Outside: Reject','Viewport Map'])],
    [/projection/, /graphics/, () => flowDiagram('Projection', ['3D Object','Projector Rays','2D Image Plane'])],
    [/bresenham|dda|line drawing|circle drawing|raster/, null, () => gridDiagram('Raster pixels', ['Pixel','Pixel','Pixel','Pixel'], 'Algorithms choose pixels closest to the true shape')],
    [/color model|rgb|cmyk/, null, () => gridDiagram('Colour models', ['Red','Green','Blue','Mixed Colour'], 'RGB adds light; CMYK subtracts ink')],
    [/animation/, /graphics|multimedia/, () => flowDiagram('Animation frames', ['Frame 1','Frame 2','Frame 3','Motion'], 'Rapid frames create the illusion of movement')],
    [/image processing|filtering|enhancement|segmentation|histogram|edge detection/, null, () => flowDiagram('Image processing', ['Input Image','Filter / Enhance','Segment','Output / Features'])],
    [/compression|jpeg|mpeg|codec|encoding.*video|audio.*format/, null, () => flowDiagram('Compression flow', ['Raw Media','Transform','Quantize','Entropy Code','Small File'])],
    [/cpu|datapath|control unit|alu|register/, /architecture|microprocessor/, () => treeDiagram('CPU organisation', 'CPU', ['ALU','Control Unit','Registers'], 'Control directs data through the ALU')],
    [/pipelin/, /architecture/, () => flowDiagram('Instruction pipeline', ['Fetch','Decode','Execute','Memory','Write Back'], 'Overlapping stages raise throughput')],
    [/cache|memory hierarchy/, null, () => layerDiagram('Memory hierarchy', ['Registers','Cache','RAM','Disk'], 'Faster and smaller at the top')],
    [/instruction cycle|fetch.*decode|machine cycle/, null, () => cycleDiagram('Instruction cycle', ['Fetch','Decode','Execute','Store'])],
    [/interrupt|dma/, null, () => flowDiagram('Interrupt handling', ['Device Signal','Save Context','Service Routine','Resume'])],
    [/risc|cisc/, null, () => vsDiagram('RISC vs CISC', ['RISC',['Simple instructions','Many registers']], ['CISC',['Complex instructions','Fewer instructions']])],
    [/flynn|parallel computer models|types of parallelism|multiprocessor|multicore/, /parallel|architecture/, () => gridDiagram('Flynn taxonomy', ['SISD','SIMD','MISD','MIMD'], 'Single/multiple instruction and data streams')],
    [/embedded/, null, () => flowDiagram('Embedded system', ['Sensors','Microcontroller','Actuators'], 'Sense, decide, act — in real time')],
    [/sensor network|wsn/, null, () => treeDiagram('Sensor network', 'Sink / Base Station', ['Sensor Node','Sensor Node','Sensor Node'], 'Nodes forward readings hop by hop')],
    [/internet of things|\biot\b/, null, () => layerDiagram('IoT architecture', ['Application','Cloud / Platform','Gateway','Things / Sensors'])],
    [/service models|saas|paas|iaas|cloud computing|cloud services|deployment models/, null, () => layerDiagram('Cloud service models', ['SaaS — applications','PaaS — platform','IaaS — infrastructure'])],
    [/distributed system|consensus|logical clock|mutual exclusion.*distributed|leader election/, null, () => nodesDiagram('Distributed nodes', ['Node 1','Node 2','Node 3','Node 4','Node 5'], 'No shared memory; messages coordinate the system')],
    [/mapreduce|hadoop|spark|big data.*(architecture|processing|technolog)/, null, () => flowDiagram('MapReduce', ['Input Splits','Map','Shuffle','Reduce','Output'])],
    [/symmetric encryption|\bdes\b|\baes\b|feistel|block cipher|stream cipher/, null, () => flowDiagram('Symmetric encryption', ['Plain Text','Same Secret Key','Cipher Text'], 'One key encrypts and decrypts')],
    [/\brsa\b|diffie|key exchange/, null, () => flowDiagram('Key exchange', ['Alice Public Value','Exchange','Shared Secret','Bob Public Value'])],
    [/digital signature|certificate|hash function|message authentication/, null, () => flowDiagram('Digital signature', ['Hash Message','Sign with Private Key','Verify with Public Key'])],
    [/vpn|tunnel/, null, () => flowDiagram('VPN tunnel', ['Your Device','Encrypted Tunnel','VPN Server','Internet'])],
    [/malware|virus|worm|trojan|ransomware/, null, () => treeDiagram('Malware types', 'Malware', ['Virus','Worm','Trojan','Ransomware'])],
    [/authentication|password|otp|biometric|access control/, /security|cyber/, () => flowDiagram('Authentication', ['User Claims Identity','Verify Proof','Grant / Deny Access'])],
    [/swot/, null, () => gridDiagram('SWOT analysis', ['Strengths','Weaknesses','Opportunities','Threats'])],
    [/marketing mix|4ps|product life cycle|segmentation.*market/, null, () => cycleDiagram('Marketing cycle', ['Product','Price','Place','Promotion'])],
    [/organization structure|organisational structure|span of control|chain of command/, /management/, () => treeDiagram('Organisation structure', 'CEO', ['Manager','Manager','Manager'], 'Authority flows down the chain of command')],
    [/maslow|motivation/, null, () => layerDiagram('Maslow hierarchy', ['Self-Actualisation','Esteem','Social','Safety','Physiological'])],
    [/management functions|planning|organizing|leading|controlling/, /management principles/, () => cycleDiagram('Management functions', ['Planning','Organising','Leading','Controlling'])],
    [/balance sheet|accounting|assets|liabilit/, null, () => flowDiagram('Accounting equation', ['Assets','=','Liabilities','+','Equity'])],
    [/cash flow|financial statement|ratio analysis/, null, () => flowDiagram('Financial statements', ['Transactions','Journal','Ledger','Statements','Analysis'])],
    [/break.?even/, null, () => flowDiagram('Break-even point', ['Fixed Cost','Revenue Line','Break-Even','Profit Zone'])],
    [/research process|research design|hypothesis|sampling/, /research/, () => flowDiagram('Research process', ['Problem','Hypothesis','Collect Data','Analyse','Conclusion'])],
    [/normal distribution|gaussian/, null, () => barsDiagram('Normal distribution', ['-2σ','-1σ','Mean','+1σ','+2σ'], 'Most values cluster near the mean')],
    [/correlation|scatter/, null, () => flowDiagram('Correlation', ['X Increases','Y Tends to Rise','Positive r'], 'r near +1 strong, near 0 weak, near −1 inverse')],
    [/linear programming|simplex|feasible/, null, () => flowDiagram('Linear programming', ['Constraints','Feasible Region','Corner Points','Optimum'], 'Optimum lies at a corner of the region')],
    [/transportation problem|assignment problem/, /operational/, () => flowDiagram('Transportation model', ['Sources / Supply','Routes + Costs','Destinations / Demand'])],
    [/queuing|queueing/, /operational/, () => flowDiagram('Queuing system', ['Arrivals','Queue','Server','Departure'], 'λ arrival rate, μ service rate')],
    [/inventory|eoq/, /operational/, () => flowDiagram('Inventory cycle', ['Order Q','Stock Falls','Reorder Point','Delivery'], 'EOQ balances ordering and holding cost')],
    [/\bpert\b|\bcpm\b|critical path|project network/, null, () => nodesDiagram('Project network', ['Start','A','B','C','Finish'], 'Longest path decides project duration')],
    [/newton|bisection|iterative method|root finding|secant|regula|convergence of/, /numerical/, () => cycleDiagram('Iterative method', ['Guess','Improve Estimate','Check Error','Converged?'])],
    [/interpolation|curve fitting/, /numerical|statistics/, () => flowDiagram('Interpolation', ['Known Points','Fit Curve','Estimate Between'])],
    [/sdlc|waterfall|software life cycle/, null, () => flowDiagram('Waterfall SDLC', ['Requirements','Design','Code','Test','Deploy'])],
    [/spiral/, /software/, () => cycleDiagram('Spiral model', ['Plan','Risk Analysis','Develop','Evaluate'])],
    [/agile|scrum|sprint/, null, () => cycleDiagram('Scrum sprint', ['Backlog','Sprint Plan','Daily Work','Review','Retrospect'])],
    [/uml|use case|class diagram|sequence diagram|activity diagram/, null, () => flowDiagram('UML modelling', ['Actors / Classes','Relationships','System Behaviour'], 'Diagrams show structure and behaviour')],
    [/data flow diagram|\bdfd\b/, null, () => flowDiagram('Data flow diagram', ['External Entity','Process','Data Store','Output'])],
    [/testing levels|unit testing|integration testing|system testing|acceptance testing/, null, () => layerDiagram('Testing pyramid', ['Acceptance Tests','System Tests','Integration Tests','Unit Tests'], 'Many fast unit tests, few slow end-to-end tests')],
    [/black box|white box/, null, () => vsDiagram('Black box vs white box', ['Black Box',['Tests behaviour','No code knowledge']], ['White Box',['Tests internal paths','Code coverage']])],
    [/gantt/, null, () => barsDiagram('Gantt chart tasks', ['Task A','Task B','Task C','Task D'], 'Bars show start, duration and overlap')],
    [/risk management/, null, () => cycleDiagram('Risk management', ['Identify','Analyse','Plan Response','Monitor'])],
    [/quality|iso|cmm|six sigma/, /quality/, () => layerDiagram('Quality maturity levels', ['Optimising','Managed','Defined','Repeatable','Initial'])],
    [/service oriented|\bsoa\b|esb|microservice|soap/, null, () => flowDiagram('Service-oriented architecture', ['Consumer','Service Bus / API','Services','Data'])],
    [/e-?business|e-?commerce|b2b|b2c/, null, () => gridDiagram('E-business models', ['B2B','B2C','C2C','B2G'], 'Who sells to whom online')],
    [/\bmis\b|management information|decision support|\bdss\b|\berp\b|\bcrm\b/, null, () => flowDiagram('MIS flow', ['Raw Data','Process','Information','Manager Decision'])],
    [/e-?content|learning management|instructional design/, /e-content/, () => flowDiagram('E-content flow', ['Objectives','Content','Activities','Assessment','Feedback'])],
    [/mobile application architecture|android architecture|android os|app architecture|mobile app development life/, /mobile/, () => layerDiagram('Mobile app layers', ['UI Screens','Business Logic','Local Storage / API'])],
    [/compiler design/, null, () => flowDiagram('Compiler phases', ['Source','Lexer','Parser','Semantic','Code Gen'])],
    [/operating system/, /operating/, () => layerDiagram('Operating system layers', ['User / Applications','Shell & System Calls','Kernel','Hardware'])],
  ];
  for (const [re, guard, make] of R) {
    if (re.test(t) && (!guard || guard.test(subj))) return make();
  }
  return '';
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
  if (/process state|process concept|scheduling criteria|scheduling algorithm/.test(t) && /operating/.test(subj) && !/disk/.test(t)) {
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
  return extraDiagram(t, subj);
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
  return `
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

  const readCount = Object.keys(PROGRESS).filter(k=>k.startsWith('read:')).length;
  const exam = USER ? examInfo(readCount,totalTopics) : null;
  const target = USER ? Number(settingVal('dailyTarget',5))||5 : 5;
  const lastTopic = PREF.get('lastTopic',null);
  const recentSearches = PREF.get('recentSearches',[]);
  app.innerHTML = `
  ${USER?`<section class="today-strip">
    <div><b>🔥 ${streakCount()}-day streak</b><span>Today: ${todayActivity()}/${target} activities</span>
      <span class="mini-bar wide"><i style="width:${Math.min(100,todayActivity()/target*100)}%"></i></span></div>
    ${exam?`<div><b>🎓 Exam in ${exam.days} day${exam.days===1?'':'s'}</b><span>${exam.left.toLocaleString('en-IN')} topics left • ~${exam.perDay}/day to finish</span></div>`
          :`<div><b>🎓 Exam date not set</b><span><a href="#/profile">Set it in your dashboard</a> for a study plan</span></div>`}
    ${lastTopic?`<div><b>▶ Continue reading</b><span><a href="${esc(lastTopic.href)}">${esc(lastTopic.title)}</a></span></div>`:''}
  </section>`:''}
  <section class="hero">
    <div>
      <h1>Learn MCA, <em>Subject by Subject</em></h1>
      <p>Proper notes for every syllabus topic, previous-year questions with point-wise answers, and timed mock tests — all in one free platform.</p>
      <form class="hero-search" id="heroSearch">
        <input id="heroSearchInput" type="search" placeholder="Search a topic — try &quot;TCP handshake&quot;, &quot;deadlock&quot;…" autocomplete="off" aria-label="Search a topic">
        <button type="submit">Search</button>
      </form>
      <div class="hero-chips">
        ${(recentSearches.length?recentSearches:['Deadlock','TCP','Normalization','Semaphore','Graph','Inheritance']).map(t=>`<a href="#/search?q=${encodeURIComponent(t)}">${recentSearches.length?'↺ ':''}${esc(t)}</a>`).join('')}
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
    if (q) { rememberSearch(q); location.hash = '#/search?q=' + encodeURIComponent(q); } };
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
  if (!USER) { requireLogin(kind==='read' ? 'mark this topic as read' : 'bookmark this topic', location.hash, {itemKey:key, kind}); return; }
  const remove = !!PROGRESS[key];
  await api('/api/progress',{method:'POST',body:JSON.stringify({itemKey:key,kind,remove,value:true})});
  if (remove) delete PROGRESS[key]; else { PROGRESS[key]={item_key:key,kind}; recordActivity(1); }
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
      <span class="read-tools">
        <button class="btn small secondary" id="fontDown" title="Smaller text">A−</button>
        <button class="btn small secondary" id="fontUp" title="Bigger text">A+</button>
        <button class="btn small secondary" id="shareBtn">🔗 Share</button>
        <button class="btn small secondary" id="printBtn">🖨 Print</button>
      </span>
    </div>
    <div id="noteBody"><div class="card">Loading notes…</div></div>
    <div class="row spread">
      ${prev?`<a class="btn secondary" href="#/topic/${code}/${prev[0]}/${prev[1]}">← Previous Topic</a>`:'<span></span>'}
      ${next?`<a class="btn" href="#/topic/${code}/${next[0]}/${next[1]}">Next Topic →</a>`:''}
    </div>`;
  document.getElementById('readBtn').onclick=()=>toggleProgress(readKey,'read');
  document.getElementById('bmBtn').onclick=()=>toggleProgress(bmKey,'bookmark');
  PREF.set('lastTopic',{href:location.hash,title:topic.t});
  const setFs=d=>{ PREF.set('fontSize',Math.min(22,Math.max(14,PREF.get('fontSize',16)+d))); applyFontSize(); };
  document.getElementById('fontDown').onclick=()=>setFs(-1);
  document.getElementById('fontUp').onclick=()=>setFs(1);
  document.getElementById('printBtn').onclick=()=>window.print();
  document.getElementById('shareBtn').onclick=async()=>{
    const url='https://mca-study-wala.vercel.app/topic/'+code+'/'+ui+'/'+ti;
    try{ if(navigator.share){ await navigator.share({title:topic.t+' — MCA Study Wala',url}); }
      else { await navigator.clipboard.writeText(url); toast('🔗 Link copied — share it with your friends!'); } }
    catch{}
  };
  window.scrollTo(0,0);
  const hashAtStart = location.hash;
  loadNotes(code).then(()=>{
    if (location.hash!==hashAtStart) return;
    const el=document.getElementById('noteBody');
    if (el) { el.innerHTML=topicNotes(s, unit, topic, ui); setupPolish(); }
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
function pyqYears(q){ return [...new Set(((q.q||'')+' '+(q.source||'')).match(/20\d\d/g)||[])]; }
function viewPyqList(code) {
  const s=subjectByCode(code); if(!s||!DATA.pyqs[code])return viewNotFound();
  const years=[...new Set(DATA.pyqs[code].flatMap(pyqYears))].sort().reverse();
  const topicCounts={};
  DATA.pyqs[code].forEach(q=>{ if(q.topic) topicCounts[q.topic]=(topicCounts[q.topic]||0)+1; });
  const renderList = year => {
    const items = DATA.pyqs[code].map((q,i)=>({q,i})).filter(({q})=>!year||pyqYears(q).includes(year));
    document.getElementById('pyqItems').innerHTML = items.length ? items.map(({q,i})=>{
      const yrs=pyqYears(q);
      const repeated = yrs.length>=2 || (q.topic && topicCounts[q.topic]>1);
      return `<li style="margin:12px 0"><a href="#/pyq/${code}/${i}">${esc(q.q)}</a>
        ${repeated?'<span class="badge hot">🔁 Repeated</span>':''}
        ${yrs.map(y=>`<span class="badge">${y}</span>`).join(' ')}
        <br><span class="muted" style="font-size:13px">${esc(q.source)}</span></li>`;
    }).join('') : '<li class="muted">No questions found for this year.</li>';
  };
  app.innerHTML = `${backLink('#/pyq','PYQ subjects')}<span class="code">${code}</span><h1>${esc(s.name)} — PYQs</h1>
    <p class="muted">${DATA.pyqs[code].length} questions. 🔁 Repeated = asked in more than one year/paper — revise these first.</p>
    ${years.length?`<div class="filter-row" id="pyqYearFilter">
      <button class="filter-btn active" data-year="">All Years</button>
      ${years.map(y=>`<button class="filter-btn" data-year="${y}">${y}</button>`).join('')}
    </div>`:''}
    <ol id="pyqItems"></ol>`;
  renderList('');
  app.querySelectorAll('#pyqYearFilter .filter-btn').forEach(b=>b.onclick=()=>{
    app.querySelectorAll('#pyqYearFilter .filter-btn').forEach(x=>x.classList.toggle('active',x===b));
    renderList(b.dataset.year);
  });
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
  const recent=PREF.get('recentSearches',[]);
  app.innerHTML = `${backLink('#/','home')}<h1>Search results for "${esc(q)}"</h1>
    <div class="hero-chips" style="margin:10px 0 4px">
      ${['Deadlock','TCP Handshake','Normalization','Semaphore','Inheritance','Graph'].map(t=>`<a href="#/search?q=${encodeURIComponent(t)}">🔥 ${t}</a>`).join('')}
    </div>
    ${recent.length?`<p class="muted" style="margin:6px 0">Recent: ${recent.map(t=>`<a href="#/search?q=${encodeURIComponent(t)}">${esc(t)}</a>`).join(' • ')}
      <button class="link-btn" id="clearRecent">Clear</button></p>`:''}
    <p class="muted">${results.length} result(s) found. Tap any result to open it directly.</p>
    ${results.slice(0,200).map(r=>`<div class="card" style="margin:10px 0"><span class="badge">${r.type}</span>
      <a href="${r.href}" style="font-weight:700"> ${esc(r.title)}</a><div class="muted">${esc(r.sub)}</div></div>`).join('') || '<div class="card">No results. Try a shorter keyword like "TCP", "semaphore" or "graph".</div>'}`;
  const cr=document.getElementById('clearRecent');
  if(cr) cr.onclick=()=>{ PREF.set('recentSearches',[]); router(); };
}
function viewMockHome() {
  const totalMcq = Object.values(DATA.mcqCounts||{}).reduce((a,v)=>a+v,0);
  app.innerHTML = `${backLink('#/','home')}<h1>Mock Tests</h1>
    <p class="muted">Real concept-based questions for every subject (${totalMcq} questions in total) • Exactly 1 minute per question • 1 mark per question • +1 for correct • 0 for wrong/skipped (no negative marking) • instant result with unit-wise analysis and review. Retakes give fresh questions.</p>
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
async function startWeakPractice(code) {
  if (!requireLogin('practice your weak questions', '#/profile')) return;
  app.innerHTML = '<div class="card">Loading your weak questions…</div>';
  let attempts=[];
  try { attempts=(await api('/api/attempts')).attempts; } catch(e){ app.innerHTML=`<div class="error">${esc(e.message)}</div>`; return; }
  const ids=[...new Set(weakTopicsFrom(attempts).filter(w=>w.code===code).flatMap(w=>w.ids))];
  if(!ids.length){ toast('No weak questions saved for this subject yet.'); location.hash='#/profile'; return; }
  startTest(code, Math.min(ids.length,45), ids);
}
async function startTest(code, count, onlyIds) {
  if (!requireLogin('take a mock test', '#/mock/'+code)) return;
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
  let fresh;
  if (onlyIds && onlyIds.length) fresh = shuffled(pool.filter(q=>onlyIds.includes(q.id)));
  else {
    fresh = shuffled(pool.filter(q=>!prevIds.includes(q.id)));
    if (fresh.length < count) fresh = fresh.concat(shuffled(pool.filter(q=>prevIds.includes(q.id))));
  }
  const questions = fresh.slice(0,count).map(q=>{
    const order = shuffled(q.options.map((_,i)=>i));
    return {...q, options: order.map(i=>q.options[i]), answer: order.indexOf(q.answer)};
  });
  testState = {code, questions, answers:{}, marked:{}, current:0, secondsLeft:questions.length*60, startedAt:Date.now(), timeSpent:{}, qSince:Date.now(), weak:!!onlyIds};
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
function bankQuestionTime(t){
  if(t && t.qSince){ t.timeSpent[t.current]=(t.timeSpent[t.current]||0)+Math.round((Date.now()-t.qSince)/1000); t.qSince=Date.now(); }
}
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
  app.querySelectorAll('.palette button').forEach(b=>b.onclick=()=>{bankQuestionTime(t);t.current=Number(b.dataset.i);renderTest();});
  app.querySelectorAll('[data-opt]').forEach(b=>b.onclick=()=>{t.answers[t.current]=Number(b.dataset.opt);renderTest();});
  const on=(id,fn)=>{const e=document.getElementById(id);if(e)e.onclick=fn;};
  on('prevBtn',()=>{bankQuestionTime(t);t.current--;renderTest();});
  on('nextBtn',()=>{bankQuestionTime(t);t.current++;renderTest();});
  on('markBtn',()=>{t.marked[t.current]=!t.marked[t.current];renderTest();});
  on('clearBtn',()=>{delete t.answers[t.current];renderTest();});
  on('submitBtn',()=>{if(confirm('Submit the test now?'))submitTest(false);});
}
async function submitTest(auto) {
  clearInterval(timerId);
  const t=testState; if(!t)return;
  bankQuestionTime(t);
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
  const wrongList=t.questions.map((q,i)=>({q,i})).filter(({q,i})=>t.answers[i]!==q.answer)
    .map(({q})=>({id:q.id,topic:q.topic,unit:q.unit}));
  unitStats._wrong=wrongList;
  const totalTimeSec=Object.values(t.timeSpent||{}).reduce((a,b)=>a+b,0);
  const avgTime=total?Math.round(totalTimeSec/total):0;
  localStorage.setItem('lastAttempt:'+t.code, JSON.stringify(ids));
  let savedMsg = USER ? '' : 'Login to save this attempt in your history.';
  if (USER) {
    try { await api('/api/attempts',{method:'POST',body:JSON.stringify({subjectCode:t.code,total,correct,wrong,skipped,unitStats,questionIds:ids})});
      savedMsg='Attempt saved to your account history.'; recordActivity(2); }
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
      <div class="stat"><b>${fmtTime(totalTimeSec)}</b>Time Taken</div>
      <div class="stat"><b>${avgTime}s</b>Avg / Question</div>
    </div>
    ${wrongList.length?`<section class="note-section exam-focus"><h2>🎯 Weak Topics to Revise</h2>
      <ul>${[...new Set(wrongList.map(w=>w.topic))].map(tp=>`<li>${esc(tp)}</li>`).join('')}</ul>
      <p class="muted">These are saved in your dashboard — practice only these questions again anytime.</p></section>`:''}
    <p class="muted">${esc(savedMsg)}</p>
    <section class="note-section"><h2>Unit-wise Performance</h2>
    <table><tr><th>Unit</th><th>Total</th><th>Correct</th><th>Wrong</th><th>Skipped</th></tr>
    ${Object.entries(unitStats).sort().map(([u,v])=>`<tr><td>Unit ${roman(Number(u))}</td><td>${v.total}</td><td>${v.correct}</td><td>${v.wrong}</td><td>${v.skipped}</td></tr>`).join('')}</table></section>
    <div class="row"><button class="btn" id="retakeBtn">Retake (Fresh Questions)</button>
    ${wrongList.length?'<button class="btn secondary" id="weakBtn">🎯 Practice Weak Questions</button>':''}
    <a class="btn secondary" href="#/subject/${t.code}">Revise Topics</a>
    ${USER?'<a class="btn secondary" href="#/profile">View History</a>':''}</div>
    <h2>Answer Review</h2>
    ${t.questions.map((q,i)=>`<div class="card" style="margin:12px 0">
      <p class="muted">Q${i+1} • Unit ${roman(q.unit)} • ${esc(q.topic)} • ${t.answers[i]===undefined?'Skipped':t.answers[i]===q.answer?'Correct (+1)':'Wrong (0)'} • ⏱ ${t.timeSpent[i]||0}s</p>
      <strong>${esc(q.q)}</strong>
      ${q.options.map((o,j)=>`<div class="option ${j===q.answer?'correct':(t.answers[i]===j?'wrong':'')}">${'ABCD'[j]}. ${esc(o)}${j===q.answer?' ✓':''}</div>`).join('')}
      <p class="muted">${esc(q.explanation)}</p></div>`).join('')}`;
  document.getElementById('retakeBtn').onclick=()=>startTest(t.code,total);
  const wb=document.getElementById('weakBtn');
  if(wb) wb.onclick=()=>startTest(t.code, Math.min(wrongList.length,45), wrongList.map(w=>w.id));
  testState=null; window.scrollTo(0,0);
}
function viewAuth(mode) {
  const isSignup = mode==='signup';
  if (USER && !isSignup) { location.hash='#/profile'; return; }
  const side = isSignup ? {
    badge: '🎓 Join 50 Subjects, Free Forever',
    title: 'Join MCA Study Wala,<br><em>start learning today.</em>',
    sub: 'One free account for notes, PYQs, mock tests and your saved progress — on phone, tablet and computer.',
    perks: [
      ['▤','A-to-Z Topic Notes','2,951 topics across 50 subjects — definition, example, diagram, exam focus.'],
      ['◷','Timed Mock Tests','5,120 real MCQs, 1 minute per question, no negative marking, fresh retakes.'],
      ['★','Bookmarks & Weak Topics','Save important topics and practise only the questions you got wrong.']],
    steps: ['Create your free account','Get your auto-generated username','Start notes, PYQs and mock tests']
  } : {
    badge: '👋 Welcome Back, Learner',
    title: 'Welcome back to<br><em>MCA Study Wala</em>',
    sub: 'Login to continue exactly where you left — your notes, mock history and streak are waiting for you.',
    perks: [
      ['🔥','Your Streak Is Waiting','Keep your daily study streak alive and finish today\u2019s target.'],
      ['◎','Progress That Stays','Mock history, read topics and bookmarks saved in your account on any device.'],
      ['▶','Continue Reading','Jump straight back to the last topic you were reading.']],
    steps: ['Login with username, email or phone','See your dashboard and best scores','Continue your preparation']
  };
  app.innerHTML = `<div class="auth-wrap auth-${isSignup?'signup':'login'}">
    <section class="auth-side">
      <span class="auth-orb orb-a" aria-hidden="true"></span>
      <span class="auth-orb orb-b" aria-hidden="true"></span>
      <img class="auth-logo" src="/logo.svg" alt="MCA Study Wala logo">
      <span class="auth-badge">${side.badge}</span>
      <h1>${side.title}</h1>
      <p class="auth-sub">${side.sub}</p>
      <div class="auth-perks">${side.perks.map((p,i)=>`<div class="auth-perk" style="animation-delay:${0.12+i*0.12}s"><span>${p[0]}</span><div><b>${p[1]}</b><small>${p[2]}</small></div></div>`).join('')}</div>
      <ol class="auth-steps">${side.steps.map((t,i)=>`<li style="animation-delay:${0.45+i*0.12}s"><i>${i+1}</i>${t}</li>`).join('')}</ol>
    </section>
    <form class="auth-card" id="authForm" novalidate>
      <div class="auth-tabs ${isSignup?'tab-signup':'tab-login'}" role="tablist">
        <span class="auth-tab-pill" aria-hidden="true"></span>
        <a href="#/login" class="${isSignup?'':'active'}">Login</a>
        <a href="#/signup" class="${isSignup?'active':''}">Sign Up</a>
      </div>
      <h2>${isSignup?'Create Your Free Account':'Login to Your Account'}</h2>
      <p class="muted auth-hint">${isSignup?'A unique username is generated automatically when you register — save it for next login.':'Use your username, Gmail/email or phone number with your password.'}</p>
      <div id="authMsg" aria-live="polite">${pendingNotice?`<div class="error">${esc(pendingNotice)}</div>`:''}</div>
      ${isSignup?`<div class="field"><label for="f-name">Full Name</label>
        <input id="f-name" type="text" name="name" required autocomplete="name" placeholder="e.g. Rajender Mohan Verma">
        <small class="field-err" data-err="name"></small></div>`:''}
      <div class="field"><label for="f-id">${isSignup?'Gmail / Email or Phone Number':'Username, Email or Phone'}</label>
        <input id="f-id" type="text" name="identifier" required autocomplete="username" autocapitalize="none"
          placeholder="${isSignup?'you@gmail.com or 9876543210':'e.g. rajender123 or you@gmail.com'}">
        <small class="field-err" data-err="identifier"></small></div>
      <div class="field"><label for="f-pass">Password</label>
        <div class="pass-wrap">
          <input id="f-pass" type="password" name="password" required autocomplete="${isSignup?'new-password':'current-password'}" placeholder="${isSignup?'Minimum 6 characters':'Your password'}">
          <button type="button" class="pass-toggle" id="passToggle" aria-label="Show password">Show</button>
        </div>
        ${isSignup?'<div class="pass-meter"><i id="passBar"></i></div><small class="muted" id="passHint">Use at least 6 characters.</small>':''}
        <small class="field-err" data-err="password"></small></div>
      <button class="btn auth-submit" type="submit" id="authSubmit">${isSignup?'Create Free Account':'Login'} →</button>
      <p class="auth-switch">${isSignup?'Already have an account? <a href="#/login">Login</a>':'New to MCA Study Wala? <a href="#/signup">Create a Free Account</a>'}</p>
      <p class="auth-note">🔒 Your password is stored securely (hashed) — never in plain text. Login stays active for 30 days on this device.</p>
    </form>
  </div>`;
  const form = document.getElementById('authForm');
  const pass = document.getElementById('f-pass');
  const toggle = document.getElementById('passToggle');
  toggle.onclick = () => {
    const show = pass.type==='password';
    pass.type = show ? 'text' : 'password';
    toggle.textContent = show ? 'Hide' : 'Show';
    toggle.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
    pass.focus();
  };
  if (isSignup) pass.oninput = () => {
    const v = pass.value;
    let score = 0;
    if (v.length>=6) score++; if (v.length>=10) score++;
    if (/[a-z]/.test(v) && /[A-Z]/.test(v)) score++;
    if (/\d/.test(v)) score++; if (/[^A-Za-z0-9]/.test(v)) score++;
    const bar = document.getElementById('passBar'), hint = document.getElementById('passHint');
    const labels = ['Too short','Weak','Okay','Good','Strong','Very strong'];
    const colors = ['#dc2626','#dc2626','#e08a1e','#2f8d46','#14532d','#14532d'];
    bar.style.width = (v ? Math.max(12, score/5*100) : 0) + '%';
    bar.style.background = colors[score];
    hint.textContent = v ? labels[score] + (v.length<6 ? ' — minimum 6 characters.' : '') : 'Use at least 6 characters.';
  };
  const setErr = (name, text) => {
    const el = form.querySelector(`[data-err="${name}"]`);
    if (el) el.textContent = text || '';
    const input = form.elements[name];
    if (input) input.classList.toggle('invalid', !!text);
  };
  form.onsubmit = async e => {
    e.preventDefault();
    const fd = new FormData(form), msg = document.getElementById('authMsg');
    const name = String(fd.get('name')||'').trim();
    const identifier = String(fd.get('identifier')||'').trim();
    const password = String(fd.get('password')||'');
    let ok = true;
    if (isSignup) {
      const bad = name.length<2; setErr('name', bad?'Please enter your full name.':''); ok = ok && !bad;
      const idOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(identifier) || /^[+0-9][0-9\s-]{7,14}$/.test(identifier);
      setErr('identifier', idOk?'':'Enter a valid Gmail/email address or phone number.'); ok = ok && idOk;
      const pBad = password.length<6; setErr('password', pBad?'Password must be at least 6 characters.':''); ok = ok && !pBad;
    } else {
      setErr('identifier', identifier?'':'Enter your username, email or phone.'); ok = ok && !!identifier;
      setErr('password', password?'':'Enter your password.'); ok = ok && !!password;
    }
    if (!ok) { msg.innerHTML=''; return; }
    const btn = document.getElementById('authSubmit');
    btn.disabled = true; btn.textContent = isSignup ? 'Creating account…' : 'Logging in…';
    msg.innerHTML='';
    try {
      const data = isSignup
        ? await api('/api/signup',{method:'POST',body:JSON.stringify({name,identifier,password})})
        : await api('/api/login',{method:'POST',body:JSON.stringify({login:identifier,password})});
      USER=data.user; renderAuth(); await loadUser();
      const pending = peekPostLogin();
      if (isSignup) {
        app.innerHTML=`<div class="auth-wrap single"><div class="auth-card center">
          <img class="auth-logo" src="/logo.svg" alt="MCA Study Wala logo">
          <div class="success">🎉 Account created successfully!</div>
          <h2>Your Username</h2>
          <p class="username-big" id="newUsername">@${esc(data.username)}</p>
          <button class="btn secondary small" id="copyUser" type="button">Copy Username</button>
          <p class="muted">Save this username. Next time you can login with <strong>username + password</strong> — your email/phone also works. Your mock history, read topics and bookmarks stay tied to this account.</p>
          <p><button class="btn" id="continueBtn" type="button">${pending?'Continue Where You Left →':'Go to My Dashboard →'}</button></p>
          <p><a href="#/">Start Studying</a></p></div></div>`;
        document.getElementById('continueBtn').onclick = () => finishPostLogin();
        document.getElementById('copyUser').onclick = async ev => {
          try { await navigator.clipboard.writeText(data.username); ev.target.textContent='Copied ✓'; }
          catch { ev.target.textContent='Copy failed — note it manually'; }
        };
      } else await finishPostLogin();
    } catch(err){
      btn.disabled=false; btn.textContent = isSignup ? 'Create Free Account →' : 'Login →';
      const friendly = /invalid login/i.test(err.message)
        ? 'Invalid login details. Check your username/email/phone and password, then try again.'
        : err.message;
      msg.innerHTML=`<div class="error">⚠ ${esc(friendly)}</div>`;
    }
  };
  const first = form.querySelector('input'); if (first) first.focus({preventScroll:true});
}
async function viewProfile() {
  if (!USER) { requireLogin('view your dashboard and history', '#/profile'); return; }
  app.innerHTML='<div class="card dash-loading">Loading your dashboard…</div>';
  let attempts=[];
  try { attempts=(await api('/api/attempts')).attempts; } catch(e){ app.innerHTML=`<div class="error">${esc(e.message)}</div>`; return; }
  const entries = Object.entries(PROGRESS)
    .sort((a,b)=>String(b[1].updated_at||'').localeCompare(String(a[1].updated_at||'')));
  const bookmarks = entries.filter(([k])=>k.startsWith('bookmark:')).map(([k])=>k);
  const reads = entries.filter(([k])=>k.startsWith('read:')).map(([k])=>k);
  const totalTopics = DATA.subjects.reduce((a,s)=>a+topicCount(s),0);
  const avg = attempts.length ? Math.round(attempts.reduce((x,a)=>x+a.correct/a.total*100,0)/attempts.length) : 0;
  const best = attempts.length ? Math.max(...attempts.map(a=>Math.round(a.correct/a.total*100))) : 0;
  const subjectsAttempted = new Set(attempts.map(a=>a.subject_code)).size;
  const readPct = totalTopics ? Math.min(100, Math.round(reads.length/totalTopics*100)) : 0;
  const initials = USER.name.replace(/[^A-Za-z ]/g,'').split(' ').filter(Boolean).slice(0,2).map(w=>w[0]).join('').toUpperCase() || 'M';
  const topicInfo = key => { const [,code,ui,ti]=key.split(':'); const s=subjectByCode(code);
    const t=s&&s.units[ui]&&s.units[ui].topics[ti];
    return t ? {code, ui, ti, s, t} : null; };
  const topicRow = key => { const info=topicInfo(key); if(!info) return '';
    return `<a class="dash-topic" href="#/topic/${info.code}/${info.ui}/${info.ti}">
      <span class="dash-topic-ico" style="background:${paletteFor(info.code)}">${initialsFor(info.s.name)}</span>
      <span class="dash-topic-main"><b>${esc(info.t.t)}</b><small>${esc(info.s.name)} • Unit ${roman(Number(info.ui)+1)}</small></span>
      <span class="dash-topic-go">→</span></a>`; };
  const continueKeys = [...new Set([...reads, ...bookmarks])].slice(0,5);
  const subjectStats = [...attempts.reduce((m,a)=>{
      const cur = m.get(a.subject_code) || {code:a.subject_code, n:0, pct:0, best:0};
      const pct = a.correct/a.total*100;
      cur.n++; cur.pct+=pct; cur.best=Math.max(cur.best,Math.round(pct));
      m.set(a.subject_code,cur); return m;
    }, new Map()).values()].sort((a,b)=>b.n-a.n);
  const statCard = (ico, value, label, sub='') =>
    `<div class="dash-stat"><span class="dash-stat-ico">${ico}</span><b>${value}</b><span>${label}</span>${sub?`<small>${sub}</small>`:''}</div>`;
  app.innerHTML = `
  <section class="dash-head">
    <div class="dash-avatar">${esc(initials)}</div>
    <div class="dash-head-main">
      <p class="dash-eyebrow">My Dashboard</p>
      <h1>Namaste, ${esc(USER.name.split(' ')[0])}! 👋</h1>
      <p class="dash-id"><strong>@${esc(USER.username)}</strong>${USER.email?' • '+esc(USER.email):''}${USER.phone?' • '+esc(USER.phone):''}</p>
    </div>
    <div class="dash-head-actions">
      <a class="btn" href="#/mock">◷ Take a Mock Test</a>
      <a class="btn secondary" href="#/">Continue Studying</a>
    </div>
  </section>
  <div class="dash-stats">
    ${statCard('◷', attempts.length, 'Mock Attempts', subjectsAttempted?`across ${subjectsAttempted} subject${subjectsAttempted>1?'s':''}`:'')}
    ${statCard('◎', avg+'%', 'Average Score', attempts.length?`best ${best}%`:'')}
    ${statCard('▤', reads.length, 'Topics Read', `of ${totalTopics.toLocaleString('en-IN')} topics`)}
    ${statCard('★', bookmarks.length, 'Bookmarks')}
  </div>
  <section class="dash-card">
    <div class="dash-card-head"><h2>📈 Your Progress</h2><span class="code">${readPct}% of syllabus read</span></div>
    <div class="progress-bar"><i style="width:${readPct}%"></i></div>
    <p class="muted">${reads.length?`You have read ${reads.length} topic${reads.length>1?'s':''}. Keep going — one topic a day finishes a unit fast.`:'Mark topics as read while studying and your progress will show here.'}</p>
    <div class="quick-links">
      <a href="#/"><span>▦</span>All Subjects</a>
      <a href="#/pyq"><span>▤</span>PYQs</a>
      <a href="#/mock"><span>◷</span>Mock Tests</a>
      <a href="#/search?q=deadlock"><span>⌕</span>Search Topics</a>
    </div>
  </section>
  ${continueKeys.length?`<section class="dash-card">
    <div class="dash-card-head"><h2>▶ Continue Reading</h2></div>
    <div class="dash-topics">${continueKeys.map(topicRow).join('')}</div>
  </section>`:''}
  ${subjectStats.length?`<section class="dash-card">
    <div class="dash-card-head"><h2>🎯 Subject-wise Mock Performance</h2></div>
    <div class="subj-stats">${subjectStats.map(x=>{const s=subjectByCode(x.code);const a=Math.round(x.pct/x.n);
      return `<a class="subj-stat" href="#/mock/${esc(x.code)}">
        <span class="dash-topic-ico" style="background:${paletteFor(x.code)}">${s?initialsFor(s.name):'?'}</span>
        <span class="subj-stat-main"><b>${esc(s?s.name:x.code)}</b><small>${x.n} attempt${x.n>1?'s':''} • best ${x.best}%</small>
        <span class="mini-bar"><i style="width:${a}%"></i></span></span>
        <strong class="subj-stat-avg">${a}%</strong></a>`;}).join('')}</div>
  </section>`:''}
  <section class="dash-card">
    <div class="dash-card-head"><h2>🔥 Daily Streak &amp; Study Plan</h2><span class="code">${streakCount()}-day streak</span></div>
    <p class="muted">Today: <strong>${todayActivity()}/${Number(settingVal('dailyTarget',5))||5}</strong> activities (read, bookmark or mock). Study daily to keep the streak alive.</p>
    <div class="progress-bar"><i style="width:${Math.min(100,todayActivity()/(Number(settingVal('dailyTarget',5))||5)*100)}%"></i></div>
    <div class="plan-grid">
      <label>Daily target (activities)
        <select id="targetSel">${[3,5,10,15,20].map(n=>`<option value="${n}" ${Number(settingVal('dailyTarget',5))===n?'selected':''}>${n} / day</option>`).join('')}</select></label>
      <label>Exam date
        <input type="date" id="examDate" value="${esc(settingVal('examDate',''))}"></label>
      <button class="btn small" id="savePlan" type="button">Save Plan</button>
    </div>
    ${(()=>{const ex=examInfo(reads.length,totalTopics); return ex?`<p class="plan-note">🎓 Exam on <strong>${esc(ex.dateStr)}</strong> — <strong>${ex.days} days</strong> left, ${ex.left.toLocaleString('en-IN')} topics unread. Read about <strong>${ex.perDay} topics/day</strong> to finish the syllabus in time.</p>`:'<p class="muted">Set your exam date and we will calculate how many topics to read daily.</p>';})()}
  </section>
  ${(()=>{const weak=weakTopicsFrom(attempts); if(!weak.length) return '';
    const byCode=[...new Set(weak.map(w=>w.code))];
    return `<section class="dash-card">
      <div class="dash-card-head"><h2>🎯 Weak Topics — Revise These</h2><span class="code">${weak.length} topics</span></div>
      <p class="muted">Topics where your mock answers went wrong or were skipped. Practice only those questions again.</p>
      <div class="dash-topics">${weak.slice(0,12).map(w=>{const s=subjectByCode(w.code);
        return `<div class="dash-topic"><span class="dash-topic-ico" style="background:${paletteFor(w.code)}">${s?initialsFor(s.name):'?'}</span>
        <span class="dash-topic-main"><b>${esc(w.topic)}</b><small>${esc(s?s.name:w.code)} • Unit ${roman(w.unit)} • missed ${w.count}×</small></span></div>`;}).join('')}</div>
      <div class="row" style="margin-top:12px">${byCode.map(c=>`<button class="btn small secondary" data-weak="${esc(c)}">🎯 Practice ${esc(c)} Weak Questions</button>`).join('')}</div>
    </section>`;})()}
  ${attempts.length?`<section class="dash-card">
    <div class="dash-card-head"><h2>🏆 Your Best Scores</h2></div>
    <div class="dash-topics">${attempts.slice().sort((a,b)=>(b.correct/b.total)-(a.correct/a.total)).slice(0,5).map((a,i)=>{const s=subjectByCode(a.subject_code);
      return `<div class="dash-topic"><span class="dash-topic-ico" style="background:${paletteFor(a.subject_code)}">${['🥇','🥈','🥉','4','5'][i]}</span>
      <span class="dash-topic-main"><b>${esc(s?s.name:a.subject_code)} — ${a.correct}/${a.total} (${Math.round(a.correct/a.total*100)}%)</b>
      <small>${new Date(a.created_at).toLocaleDateString('en-IN',{day:'numeric',month:'short',year:'numeric'})}</small></span></div>`;}).join('')}</div>
  </section>`:''}
  <section class="dash-card">
    <div class="dash-card-head"><h2>⚙️ Account Settings</h2></div>
    <div class="plan-grid">
      <label>Your name <input type="text" id="editName" value="${esc(USER.name)}" maxlength="60"></label>
      <button class="btn small" id="saveName" type="button">Save Name</button>
    </div>
    <div class="plan-grid" style="margin-top:10px">
      <label>Current password <input type="password" id="curPass" autocomplete="current-password"></label>
      <label>New password <input type="password" id="newPass" autocomplete="new-password" placeholder="Minimum 6 characters"></label>
      <button class="btn small secondary" id="changePass" type="button">Change Password</button>
    </div>
    <p class="muted" id="settingsMsg" aria-live="polite"></p>
  </section>
  <section class="dash-card">
    <div class="dash-card-head"><h2>🕘 Mock Test History</h2>
      ${attempts.length?`<label class="hist-filter">Subject
        <select id="histFilter"><option value="">All Subjects</option>${[...new Set(attempts.map(a=>a.subject_code))].map(c=>`<option value="${esc(c)}">${esc(c)} ${esc(subjectByCode(c)?.name||'')}</option>`).join('')}</select></label>`:''}
    </div>
    <p class="muted">Saved in your account — it stays here after logout/login and on any device. Score = correct answers (1 mark per question, no negative marking).</p>
    ${attempts.length?'<div id="histList"></div>'
      :`<div class="dash-empty"><p>No mock attempts yet.</p><a class="btn" href="#/mock">Take Your First Mock Test →</a></div>`}
  </section>
  <div class="dash-two">
    <section class="dash-card">
      <div class="dash-card-head"><h2>★ Bookmarked Topics</h2><span class="code">${bookmarks.length}</span></div>
      ${bookmarks.length?`<div class="dash-topics">${bookmarks.slice(0,20).map(topicRow).join('')}</div>`
        :'<p class="muted">No bookmarks yet. Tap ☆ Bookmark on any topic to save it here.</p>'}
    </section>
    <section class="dash-card">
      <div class="dash-card-head"><h2>✓ Recently Read</h2><span class="code">${reads.length}</span></div>
      ${reads.length?`<div class="dash-topics">${reads.slice(0,20).map(topicRow).join('')}</div>`
        :'<p class="muted">No topics marked read yet.</p>'}
    </section>
  </div>`;
  const sp=document.getElementById('savePlan');
  if(sp) sp.onclick=async()=>{ try{
      await saveSetting('dailyTarget',Number(document.getElementById('targetSel').value));
      await saveSetting('examDate',document.getElementById('examDate').value);
      toast('✅ Study plan saved.'); router();
    }catch(e){ toast('Could not save plan: '+e.message); } };
  app.querySelectorAll('[data-weak]').forEach(b=>b.onclick=()=>startWeakPractice(b.dataset.weak));
  const sn=document.getElementById('saveName');
  if(sn) sn.onclick=async()=>{ const msg=document.getElementById('settingsMsg');
    try{ const d=await api('/api/profile',{method:'POST',body:JSON.stringify({name:document.getElementById('editName').value})});
      USER=d.user; renderAuth(); msg.textContent='✅ Name updated.'; toast('✅ Name updated.');
    }catch(e){ msg.textContent='⚠ '+e.message; } };
  const cp=document.getElementById('changePass');
  if(cp) cp.onclick=async()=>{ const msg=document.getElementById('settingsMsg');
    try{ await api('/api/profile',{method:'POST',body:JSON.stringify({
        currentPassword:document.getElementById('curPass').value,
        newPassword:document.getElementById('newPass').value})});
      document.getElementById('curPass').value=''; document.getElementById('newPass').value='';
      msg.textContent='✅ Password changed.'; toast('✅ Password changed.');
    }catch(e){ msg.textContent='⚠ '+e.message; } };
  if (attempts.length){ renderHistory(attempts,''); const f=document.getElementById('histFilter'); if(f) f.onchange=()=>renderHistory(attempts,f.value); }
  window.scrollTo(0,0);
}

function renderHistory(attempts, filterCode) {
  const list = filterCode ? attempts.filter(a=>a.subject_code===filterCode) : attempts;
  const el = document.getElementById('histList'); if(!el) return;
  if(!list.length){ el.innerHTML='<p class="muted">No attempts for this subject yet.</p>'; return; }
  const avg = Math.round(list.reduce((x,a)=>x+a.correct/a.total*100,0)/list.length);
  el.innerHTML = `<p class="muted">${list.length} attempt(s) • Average score ${avg}%</p>` + list.map(a=>{
    const s = subjectByCode(a.subject_code);
    const pct = Math.round(a.correct/a.total*100);
    const units = a.unit_stats && typeof a.unit_stats==='object' ? Object.entries(a.unit_stats).filter(([u])=>/^\d+$/.test(u)) : [];
    return `<details class="attempt-card">
      <summary>
        <span class="dash-topic-ico" style="background:${paletteFor(a.subject_code)}">${s?initialsFor(s.name):'?'}</span>
        <span class="attempt-main"><b>${esc(s?s.name:a.subject_code)}</b>
          <small>${esc(a.subject_code)} • ${new Date(a.created_at).toLocaleString('en-IN',{day:'numeric',month:'short',hour:'numeric',minute:'2-digit'})}</small></span>
        <span class="attempt-score"><b>${a.correct}/${a.total}</b><small>${pct}%</small></span>
      </summary>
      <div class="attempt-body">
        <div class="attempt-nums">
          <span class="num ok"><b>${a.correct}</b>Correct</span>
          <span class="num bad"><b>${a.wrong}</b>Wrong</span>
          <span class="num skip"><b>${a.skipped}</b>Skipped</span>
          <span class="num"><b>${a.accuracy}%</b>Accuracy</span>
        </div>
        <div class="progress-bar small"><i style="width:${pct}%"></i></div>
        ${units.length?`<div class="table-wrap"><table><tr><th>Unit</th><th>Total</th><th>Correct</th><th>Wrong</th><th>Skipped</th></tr>${units.sort().map(([u,v])=>`<tr><td>Unit ${roman(Number(u))}</td><td>${v.total}</td><td>${v.correct}</td><td>${v.wrong}</td><td>${v.skipped}</td></tr>`).join('')}</table></div>`:''}
        <p><a class="btn secondary small" href="#/mock/${esc(a.subject_code)}">Retake This Subject →</a></p>
      </div></details>`;
  }).join('');
}
function viewBookmarks() {
  if (!USER) { requireLogin('view your bookmarks', '#/bookmarks'); return; }
  const entries = Object.entries(PROGRESS)
    .sort((a,b)=>String(b[1].updated_at||'').localeCompare(String(a[1].updated_at||'')));
  const bookmarks = entries.filter(([k])=>k.startsWith('bookmark:')).map(([k])=>k);
  const reads = entries.filter(([k])=>k.startsWith('read:')).map(([k])=>k);
  const row = key => { const [,code,ui,ti]=key.split(':'); const s=subjectByCode(code);
    const t=s&&s.units[ui]&&s.units[ui].topics[ti]; if(!t) return '';
    return `<a class="dash-topic" href="#/topic/${code}/${ui}/${ti}">
      <span class="dash-topic-ico" style="background:${paletteFor(code)}">${initialsFor(s.name)}</span>
      <span class="dash-topic-main"><b>${esc(t.t)}</b><small>${esc(s.name)} • Unit ${roman(Number(ui)+1)}</small></span>
      <span class="dash-topic-go">→</span></a>`; };
  app.innerHTML = `${backLink('#/profile','my dashboard')}<h1>★ My Bookmarks &amp; Reading</h1>
    <section class="dash-card"><div class="dash-card-head"><h2>★ Bookmarked Topics</h2><span class="code">${bookmarks.length}</span></div>
      ${bookmarks.length?`<div class="dash-topics">${bookmarks.map(row).join('')}</div>`
        :'<p class="muted">No bookmarks yet. Open any topic and tap ☆ Bookmark to save it here for revision.</p>'}</section>
    <section class="dash-card"><div class="dash-card-head"><h2>✓ Recently Read</h2><span class="code">${reads.length}</span></div>
      ${reads.length?`<div class="dash-topics">${reads.slice(0,50).map(row).join('')}</div>`
        :'<p class="muted">No topics marked read yet.</p>'}</section>`;
  window.scrollTo(0,0);
}
/* ---------- new pages: syllabus / study material / about / contact ---------- */
function totals() {
  return {
    subjects: DATA.subjects.length,
    topics: DATA.subjects.reduce((a,s)=>a+topicCount(s),0),
    pyqs: Object.values(DATA.pyqs).reduce((a,v)=>a+v.length,0),
    mcqs: Object.values(DATA.mcqCounts||{}).reduce((a,v)=>a+v,0)
  };
}
function viewSyllabus() {
  const t = totals();
  app.innerHTML = `${backLink('#/','home')}
  <section class="page-hero">
    <span class="code">Full MCA Syllabus</span>
    <h1>MCA <em>Syllabus</em></h1>
    <p>This is the full MCA syllabus in one PDF — all subjects and all units, semester by semester. You can read it right here on this page, open it in a new tab, or download it and keep it on your phone. It is free, like everything on MCA Study Wala.</p>
    <div class="row">
      <a class="btn big" href="/MCA-Syllabus.pdf" download="MCA-Syllabus.pdf">⬇ Download Syllabus PDF</a>
      <a class="btn big secondary" href="/MCA-Syllabus.pdf" target="_blank" rel="noopener">Open PDF in New Tab</a>
    </div>
    <div class="page-stats">
      <div><b>204</b><span>Pages in PDF</span></div>
      <div><b>2.2 MB</b><span>PDF Size</span></div>
      <div><b>${t.subjects}</b><span>Theory Subjects</span></div>
      <div><b>${t.topics.toLocaleString('en-IN')}</b><span>Topics with Notes</span></div>
    </div>
  </section>

  <section class="section" style="margin-top:0">
    ${sectionHead('Read the Syllabus Here','Scroll inside the box below to read every page. On a phone, you can also pinch to zoom.')}
    <div class="pdf-viewer">
      <iframe src="/MCA-Syllabus.pdf#view=FitH" title="MCA Syllabus PDF — read online" loading="lazy"></iframe>
      <div class="pdf-fallback">
        <span>If the PDF does not open in the box above, use these buttons:</span>
        <span class="row">
          <a class="btn small" href="/MCA-Syllabus.pdf" target="_blank" rel="noopener">Open PDF</a>
          <a class="btn small secondary" href="/MCA-Syllabus.pdf" download="MCA-Syllabus.pdf">⬇ Download</a>
        </span>
      </div>
    </div>
  </section>

  ${[1,2,3].map(sem=>`<section class="section">
    ${sectionHead('Semester '+sem+' Subjects', DATA.subjects.filter(s=>s.sem===sem).length+' theory subjects — tap any subject to read its notes unit by unit.')}
    <div class="syllabus-list">
    ${DATA.subjects.filter(s=>s.sem===sem).map(s=>`<a class="syllabus-row" href="#/subject/${s.code}">
      <span class="syllabus-ico" style="background:${paletteFor(s.code)}">${initialsFor(s.name)}</span>
      <span class="syllabus-main"><b>${esc(s.name)}</b>
      <small>${s.code} • ${s.units.length} units • ${topicCount(s)} topics${DATA.pyqs[s.code]?` • ${DATA.pyqs[s.code].length} PYQs`:''}${DATA.mcqCounts&&DATA.mcqCounts[s.code]?` • ${DATA.mcqCounts[s.code]} mock MCQs`:''}</small></span>
      <span class="syllabus-go">→</span></a>`).join('')}
    </div>
  </section>`).join('')}

  <section class="section">
    ${sectionHead('Semester 4','')}
    <div class="card"><strong>Dissertation (Major Project)</strong>
    <p class="muted" style="margin-bottom:0">Semester 4 has no theory subjects and no written exams — it is only the dissertation (major project). That is why this website has notes for Semesters 1 to 3.</p></div>
  </section>`;
  window.scrollTo(0,0);
}
function materialCard(s) {
  const pyq = DATA.pyqs[s.code], mock = DATA.mcqCounts && DATA.mcqCounts[s.code];
  return `<div class="material-card" data-sem="${s.sem}" data-search="${esc((s.name+' '+s.code).toLowerCase())}">
    <a class="thumb" href="#/subject/${s.code}" style="background:${paletteFor(s.code)}" aria-label="${esc(s.name)} notes"><span class="thumb-init">${initialsFor(s.name)}</span><span class="thumb-code">${s.code}</span></a>
    <div class="material-body">
      <h3><a href="#/subject/${s.code}">${esc(s.name)}</a></h3>
      <div class="course-meta"><span>▤ ${topicCount(s)} topics</span><span>▦ ${s.units.length} units</span>${mock?`<span>◷ ${mock} MCQs</span>`:''}</div>
      <div class="course-tags"><span class="code">Semester ${s.sem}</span>${pyq?`<span class="badge">${pyq.length} PYQs</span>`:''}<span class="badge">Free Notes</span></div>
      <div class="material-actions">
        <a class="btn" href="#/subject/${s.code}">Notes</a>
        ${pyq?`<a class="btn secondary" href="#/pyq/${s.code}">PYQs</a>`:`<span class="btn-disabled" title="PYQs are available for Semester 1 subjects right now">No PYQ Yet</span>`}
        ${mock?`<a class="btn secondary" href="#/mock/${s.code}">Mock Test</a>`:''}
      </div>
    </div></div>`;
}
function viewStudyMaterial() {
  const t = totals();
  app.innerHTML = `${backLink('#/','home')}
  <section class="page-hero">
    <span class="code">All Subjects in One Place</span>
    <h1>Study <em>Material</em></h1>
    <p>Everything for your MCA exams is here: easy notes for all ${t.subjects} subjects, previous-year questions (PYQs) with answers, and mock tests. Notes and PYQs are free to read — no login needed. Mock tests need a free login so your scores stay saved.</p>
    <div class="page-stats">
      <div><b>${t.subjects}</b><span>Theory Subjects</span></div>
      <div><b>${t.topics.toLocaleString('en-IN')}</b><span>Topic Notes</span></div>
      <div><b>${t.pyqs}</b><span>PYQs Answered</span></div>
      <div><b>${t.mcqs.toLocaleString('en-IN')}</b><span>Mock MCQs</span></div>
    </div>
  </section>
  <div class="material-search">
    <input id="materialSearch" type="search" placeholder="Search a subject — try &quot;Java&quot;, &quot;DBMS&quot;, &quot;MCA-103&quot;…" autocomplete="off" aria-label="Search subjects">
  </div>
  <div class="filter-row" id="materialSemFilter">
    ${[0,1,2,3].map(n=>`<button class="filter-btn ${n===0?'active':''}" data-sem="${n}">${n===0?'All Semesters':'Semester '+n}</button>`).join('')}
  </div>
  <p class="muted" id="materialCount"></p>
  <div id="materialSections">
  ${[1,2,3].map(sem=>`<section class="section" data-sem-block="${sem}" style="margin-top:26px">
    ${sectionHead('Semester '+sem, DATA.subjects.filter(s=>s.sem===sem).length+' subjects')}
    <div class="grid">${DATA.subjects.filter(s=>s.sem===sem).map(materialCard).join('')}</div>
  </section>`).join('')}
  </div>
  <div class="card hidden" id="materialEmpty"><strong>No subject found.</strong>
  <p class="muted" style="margin-bottom:0">Try a shorter word, like "Java" or "Network", or choose "All Semesters" above.</p></div>
  <section class="section">
    ${sectionHead('Semester 4','')}
    <div class="card"><strong>Dissertation (Major Project)</strong>
    <p class="muted" style="margin-bottom:0">Semester 4 has no theory subjects — it is dissertation only, so there is no study material for it here.</p></div>
  </section>`;
  let semFilter = '0';
  const applyFilter = () => {
    const q = document.getElementById('materialSearch').value.trim().toLowerCase();
    let shown = 0;
    app.querySelectorAll('.material-card').forEach(card => {
      const ok = (semFilter==='0' || card.dataset.sem===semFilter) && (!q || card.dataset.search.includes(q));
      card.style.display = ok ? '' : 'none';
      if (ok) shown++;
    });
    app.querySelectorAll('[data-sem-block]').forEach(block => {
      const any = [...block.querySelectorAll('.material-card')].some(c=>c.style.display!=='none');
      block.style.display = any ? '' : 'none';
    });
    document.getElementById('materialEmpty').classList.toggle('hidden', shown>0);
    document.getElementById('materialCount').textContent =
      shown + ' of ' + t.subjects + ' subjects shown' + (q ? ' for "' + q + '"' : '');
  };
  document.getElementById('materialSearch').addEventListener('input', applyFilter);
  app.querySelectorAll('#materialSemFilter .filter-btn').forEach(b => b.onclick = () => {
    app.querySelectorAll('#materialSemFilter .filter-btn').forEach(x=>x.classList.toggle('active', x===b));
    semFilter = b.dataset.sem;
    applyFilter();
  });
  applyFilter();
  window.scrollTo(0,0);
}
function viewAbout() {
  const t = totals();
  app.innerHTML = `${backLink('#/','home')}
  <section class="page-hero">
    <span class="code">About This Website</span>
    <h1>About MCA Study <em>Wala</em></h1>
    <p>MCA Study Wala is a free study website made for MCA students. Many students find MCA books hard to read, so here every topic is written in very simple words — even if you are reading a subject for the first time, you can understand it step by step.</p>
    <div class="row">
      <a class="btn big" href="#/study-material">Start Studying</a>
      <a class="btn big secondary" href="#/syllabus">See the Syllabus</a>
    </div>
    <div class="page-stats">
      <div><b>${t.subjects}</b><span>Theory Subjects</span></div>
      <div><b>${t.topics.toLocaleString('en-IN')}</b><span>Topic Notes</span></div>
      <div><b>${t.pyqs}</b><span>PYQs Answered</span></div>
      <div><b>${t.mcqs.toLocaleString('en-IN')}</b><span>Mock MCQs</span></div>
    </div>
  </section>

  <section class="section" style="margin-top:0">
    ${sectionHead('Who Is This For?','')}
    <div class="card"><p style="margin:0">This website is for MCA students of Semester 1, 2 and 3 who want to prepare for exams in a simple way. You do not need to buy any book or course. Open your subject, read the topics one by one, see the questions asked in past exams (PYQs), and then test yourself with a mock test. Semester 4 is only a dissertation (major project), so it has no theory subjects here.</p></div>
  </section>

  <section class="section">
    ${sectionHead('What You Get Here','Everything is free. Notes and PYQs open without login.')}
    <div class="feature-grid">
      <div class="feature"><div class="f-ico">▤</div><h3>Easy Notes for ${t.subjects} Subjects</h3><p>${t.topics.toLocaleString('en-IN')} topics in simple language, unit by unit — definition, point-wise explanation, example, advantages and limitations.</p></div>
      <div class="feature"><div class="f-ico">✎</div><h3>${t.pyqs} PYQs with Answers</h3><p>Questions asked in previous exams, with full point-wise answers. Questions asked again and again are marked, so you revise them first.</p></div>
      <div class="feature"><div class="f-ico">◷</div><h3>${t.mcqs.toLocaleString('en-IN')} Mock Test MCQs</h3><p>Timed tests with 1 minute per question and no negative marking. Every retake gives you fresh questions.</p></div>
      <div class="feature"><div class="f-ico">◎</div><h3>Your Progress Stays Saved</h3><p>With a free account, your mock scores, read topics, bookmarks and daily study streak stay saved on any device.</p></div>
      <div class="feature"><div class="f-ico">★</div><h3>Bookmarks &amp; Weak Topics</h3><p>Save hard topics for revision, and practise only the questions you got wrong in past mock tests.</p></div>
      <div class="feature"><div class="f-ico">▦</div><h3>Dark Mode &amp; Installable App</h3><p>Read comfortably at night with dark mode, or install MCA Study Wala on your phone like a normal app.</p></div>
    </div>
  </section>

  <section class="section">
    ${sectionHead('How to Study Here','Three simple steps.')}
    <div class="about-steps">
      <div class="about-step"><div class="step-n">1</div><h3>Read the Notes</h3><p>Pick your semester and subject from <a href="#/study-material">Study Material</a>, then read the topics one by one. Mark topics as read as you finish them.</p></div>
      <div class="about-step"><div class="step-n">2</div><h3>See Past Exam Questions</h3><p>Open the <a href="#/pyq">PYQs</a> of your subject and read the answers. This tells you what kind of questions come in the real exam.</p></div>
      <div class="about-step"><div class="step-n">3</div><h3>Give a Mock Test</h3><p>Take a timed <a href="#/mock">mock test</a>, see your score unit by unit, and revise the topics where you lost marks.</p></div>
    </div>
  </section>

  <section class="section">
    ${sectionHead('Who Made This?','')}
    <div class="maker-card">
      <div class="maker-avatar" aria-hidden="true">RV</div>
      <div class="maker-main">
        <h3>Rajender Mohan Verma</h3>
        <p>An MCA student who made this website so that he and other MCA students can study every subject in simple words, in one free place. The full code of this website is open for everyone to see on GitHub.</p>
      </div>
      <div class="row">
        <a class="btn" href="https://github.com/RajenderMohanVerma/mca-study-wala" target="_blank" rel="noopener">View on GitHub</a>
        <a class="btn secondary" href="#/contact">Contact</a>
      </div>
    </div>
  </section>`;
  window.scrollTo(0,0);
}
function viewContact() {
  app.innerHTML = `${backLink('#/','home')}
  <section class="page-hero">
    <span class="code">Send Us a Message</span>
    <h1>Contact <em>Us</em></h1>
    <p>Found a wrong answer? Want a new subject or feature? Or just want to say thank you? You can reach us in the simple ways below. Fill the form below and your message will reach us directly by email. You can also reach us on GitHub or LinkedIn.</p>
  </section>

  <div class="contact-grid">
    <a class="contact-card" href="https://github.com/RajenderMohanVerma/mca-study-wala/issues" target="_blank" rel="noopener">
      <div class="f-ico">✎</div><h3>Report a Problem / Give a Suggestion</h3>
      <p>Open a GitHub issue for a wrong answer, a bug, or a new feature idea. This is the best way to contact us.</p>
      <span class="go">Open GitHub Issues →</span></a>
    <a class="contact-card" href="https://github.com/RajenderMohanVerma/mca-study-wala" target="_blank" rel="noopener">
      <div class="f-ico">⌘</div><h3>GitHub Repository</h3>
      <p>See the full code of MCA Study Wala. Students who code can also help improve it.</p>
      <span class="go">View the Code →</span></a>
    <a class="contact-card" href="https://www.linkedin.com/in/rajender-mohan-verma-10418432a" target="_blank" rel="noopener">
      <div class="f-ico">in</div><h3>LinkedIn</h3>
      <p>Connect with Rajender Mohan Verma, the maker of MCA Study Wala, on LinkedIn.</p>
      <span class="go">Open LinkedIn Profile →</span></a>
  </div>

  <section class="section">
    ${sectionHead('Write Your Message Here','Fill this small form and press Send. Your message will come to us by email, and we can reply to the email address you write below.')}
    <form class="contact-form" id="contactForm" novalidate>
      <label for="contactName">Your name *</label>
      <input type="text" id="contactName" placeholder="Example: Rahul Kumar" autocomplete="name" maxlength="80">
      <label for="contactEmail">Your email *</label>
      <input type="email" id="contactEmail" placeholder="Example: rahul@gmail.com" autocomplete="email" maxlength="120">
      <label for="contactType">What is your message about?</label>
      <select id="contactType">
        <option>Wrong answer / mistake in notes</option>
        <option>Problem in the website (bug)</option>
        <option>New feature suggestion</option>
        <option>Request for a new subject or PYQs</option>
        <option>Other</option>
      </select>
      <label for="contactSubject">Subject / topic name (if any)</label>
      <input type="text" id="contactSubject" placeholder="Example: Computer Networks — TCP topic" autocomplete="off">
      <label for="contactMessage">Your message *</label>
      <textarea id="contactMessage" maxlength="3000" placeholder="Write your message in simple words. If an answer is wrong, please write the topic name and what is wrong." required></textarea>
      <input type="text" id="contactHoney" name="_honey" tabindex="-1" autocomplete="off" aria-hidden="true" style="display:none">
      <p class="field-err" id="contactError" role="alert"></p>
      <p class="contact-ok" id="contactSuccess" role="status" style="display:none"></p>
      <button class="btn big" type="submit" id="contactSend" style="margin-top:10px">Send Message →</button>
      <p class="muted" style="margin:12px 0 0;font-size:14px">Your message is sent by email to the MCA Study Wala team. Please write your correct email so we can reply to you.</p>
    </form>
  </section>

  <section class="section">
    ${sectionHead('Common Questions','Quick answers before you write to us.')}
    <div class="faq-list">
      <details><summary>Is MCA Study Wala really free?</summary>
      <p>Yes, fully free. Notes, PYQs and mock tests cost nothing. A free account only saves your scores, bookmarks and reading progress.</p></details>
      <details><summary>Do I need to log in to read notes?</summary>
      <p>No. Notes and PYQs open without login. Login is needed only for mock tests, Mark as Read and Bookmark, so that your progress stays saved in your account.</p></details>
      <details><summary>Why do only some subjects have PYQs?</summary>
      <p>Right now PYQs with answers are ready for the 5 Semester 1 subjects. Notes and mock tests are ready for all subjects, and more PYQs will be added over time.</p></details>
      <details><summary>Is there negative marking in mock tests?</summary>
      <p>No. Every question is 1 mark: +1 for a correct answer, 0 for wrong or skipped. You get exactly 1 minute per question.</p></details>
      <details><summary>Can I install this website as an app?</summary>
      <p>Yes. Open the website on your phone and tap "Install App" at the top. It will come on your home screen like a normal app.</p></details>
    </div>
  </section>`;
  document.getElementById('contactForm').onsubmit = async e => {
    e.preventDefault();
    const name = document.getElementById('contactName').value.trim();
    const email = document.getElementById('contactEmail').value.trim();
    const type = document.getElementById('contactType').value;
    const subject = document.getElementById('contactSubject').value.trim();
    const message = document.getElementById('contactMessage').value.trim();
    const honey = document.getElementById('contactHoney').value;
    const err = document.getElementById('contactError');
    const ok = document.getElementById('contactSuccess');
    const btn = document.getElementById('contactSend');
    ok.style.display = 'none';
    if (honey) return; // spam bot trap
    if (name.length < 2) { err.textContent = 'Please write your name.'; return; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) { err.textContent = 'Please write a correct email address, like rahul@gmail.com.'; return; }
    if (message.length < 10) { err.textContent = 'Please write your message in a little more detail (at least 10 characters).'; return; }
    err.textContent = '';
    btn.disabled = true; btn.textContent = 'Sending…';
    try {
      const res = await fetch('https://formsubmit.co/ajax/rajendramohan7800@gmail.com', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
        body: JSON.stringify({
          name: name,
          email: email,
          'Message Type': type,
          'Subject / Topic': subject || '-',
          message: message,
          _subject: 'MCA Study Wala Contact: [' + type + ']' + (subject ? ' ' + subject : '') + ' — from ' + name,
          _template: 'table',
          _captcha: 'false',
          _honey: honey
        })
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && String(data.success) === 'true') {
        ok.textContent = '✅ Thank you, ' + name + '! Your message has been sent. We will reply to ' + email + ' soon.';
        ok.style.display = 'block';
        e.target.reset();
        toast('✅ Message sent successfully!');
      } else {
        throw new Error(data.message || 'send failed');
      }
    } catch (ex) {
      err.textContent = 'Sorry, your message could not be sent right now. Please try again in a few minutes, or contact us on GitHub / LinkedIn above.';
    } finally {
      btn.disabled = false; btn.textContent = 'Send Message →';
    }
  };
  window.scrollTo(0,0);
}
function viewNotFound(){ app.innerHTML=`${backLink('#/','home')}<div class="card"><h1>Page Not Found</h1><p>The page you are looking for does not exist.</p></div>`; }

/* ---------- animations & interactive polish ---------- */
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
let revealObserver = null;
const revealPending = new Set();
let revealSweepQueued = false;
function revealElement(el, delay = 0) {
  if (!el || !el.isConnected) { revealPending.delete(el); return; }
  el.style.transitionDelay = delay ? delay + 'ms' : '';
  el.classList.add('revealed');
  if (delay) setTimeout(() => { if (el.isConnected) el.style.transitionDelay = ''; }, delay + 650);
  revealPending.delete(el);
  if (revealObserver) revealObserver.unobserve(el);
}
function sweepReveal() {
  revealSweepQueued = false;
  if (!revealPending.size) return;
  const vh = window.innerHeight || document.documentElement.clientHeight || 800;
  const vw = window.innerWidth || document.documentElement.clientWidth || 400;
  let shown = 0;
  [...revealPending].forEach(el => {
    if (!el.isConnected) { revealPending.delete(el); return; }
    const r = el.getBoundingClientRect();
    // Any part in (or just below) the viewport must become visible. This is
    // deliberately independent of IntersectionObserver: very tall mobile
    // sections can never reach a percentage threshold, which previously
    // left the whole semester-wise subject list blank while scrolling.
    if (r.bottom > -80 && r.top < vh + 140 && r.right > -80 && r.left < vw + 80) {
      revealElement(el, Math.min(shown++ * 35, 210));
    }
  });
}
function queueRevealSweep() {
  if (revealSweepQueued) return;
  revealSweepQueued = true;
  requestAnimationFrame(sweepReveal);
}
window.addEventListener('scroll', queueRevealSweep, {passive:true});
window.addEventListener('resize', queueRevealSweep, {passive:true});
window.addEventListener('click', () => setTimeout(sweepReveal, 60), {passive:true});
window.addEventListener('hashchange', () => setTimeout(sweepReveal, 80), {passive:true});
window.addEventListener('orientationchange', () => setTimeout(sweepReveal, 80), {passive:true});
function animateCounters(scope) {
  if (reduceMotion) return;
  scope.querySelectorAll('.hero-stats b, .dash-stat b').forEach(el => {
    const raw = el.textContent.trim();
    const target = parseInt(raw.replace(/[^0-9]/g,''), 10);
    if (!target || target < 5) return;
    const suffix = raw.replace(/[0-9,]/g,'');
    const dur = 900, t0 = performance.now();
    const tick = now => {
      const p = Math.min(1, (now-t0)/dur), eased = 1-Math.pow(1-p,3);
      el.textContent = Math.round(target*eased).toLocaleString('en-IN') + suffix;
      if (p < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
}
function setupPolish() {
  // marquee strip on home, right below hero
  const hero = app.querySelector('.hero');
  if (hero && DATA && !app.querySelector('.marquee')) {
    const names = DATA.subjects.filter(s=>s.sem===1).map(s=>s.name)
      .concat(['Previous Year Questions','Mock Tests','A-to-Z Notes','No Negative Marking','Free Forever']);
    const items = names.map(n=>`<span>✦ ${esc(n)}</span>`).join('');
    const bar = document.createElement('div');
    bar.className = 'marquee'; bar.setAttribute('aria-hidden','true');
    bar.innerHTML = `<div class="marquee-track">${items}${items}</div>`;
    hero.after(bar);
  }
  // Scroll-reveal only small cards/blocks. Never hide a whole .section:
  // on a phone the All Subjects section is many screens tall, so a
  // percentage-based observer threshold may never be reached and the
  // section (including every semester-wise card inside it) stays blank.
  if (revealObserver) revealObserver.disconnect();
  revealObserver = null;
  revealPending.clear();
  const targets = app.querySelectorAll('.course-card, .cat-tile, .feature, .note-section, .dash-card, .dash-stat, .auth-perk, .topic-list li, .material-card, .contact-card, .about-step');
  if (reduceMotion || !('IntersectionObserver' in window)) {
    targets.forEach(el => el.classList.add('revealed'));
  } else {
    revealObserver = new IntersectionObserver(entries => {
      let shown = 0;
      entries.forEach(en => {
        if (en.isIntersecting || en.intersectionRatio > 0) {
          revealElement(en.target, Math.min(shown++ * 40, 240));
        }
      });
    }, {threshold: 0, rootMargin: '80px 80px 140px 80px'});
    const vh = window.innerHeight || document.documentElement.clientHeight || 800;
    targets.forEach(el => {
      // A block taller than the screen (history, bookmarks, long notes,
      // related-topic lists) is content, not a decorative card: show it
      // immediately instead of risking a blank page if observation fails.
      if (el.getBoundingClientRect().height > vh * 1.2) {
        el.classList.add('revealed');
        return;
      }
      el.classList.add('reveal');
      revealPending.add(el);
      revealObserver.observe(el);
    });
    // Reveal what is already on screen now, then keep checking on scroll.
    // Timers also cover mobile browsers that restore scroll position or
    // delay observer callbacks after a route/filter change.
    sweepReveal();
    setTimeout(sweepReveal, 120);
    setTimeout(sweepReveal, 700);
  }
  animateCounters(app);
}
// back-to-top button
(function(){
  const b = document.createElement('button');
  b.id = 'toTop'; b.type = 'button'; b.textContent = '↑';
  b.setAttribute('aria-label','Back to top');
  document.body.appendChild(b);
  b.onclick = () => window.scrollTo({top:0, behavior: reduceMotion ? 'auto' : 'smooth'});
  let ticking = false;
  window.addEventListener('scroll', () => {
    if (ticking) return; ticking = true;
    requestAnimationFrame(() => { b.classList.toggle('show', window.scrollY > 600); ticking = false; });
  }, {passive:true});
})();
function setPageMeta(title, desc, canonicalPath) {
  document.title = title;
  const set = (sel, val) => { const el=document.querySelector(sel); if(el&&val) el.setAttribute('content', val); };
  set('meta[name=description]', desc);
  set('meta[property="og:title"]', title);
  set('meta[property="og:description"]', desc);
  set('meta[name="twitter:title"]', title);
  set('meta[name="twitter:description"]', desc);
  const can = 'https://mca-study-wala.vercel.app' + (canonicalPath || '/');
  const link=document.querySelector('link[rel=canonical]'); if(link) link.setAttribute('href', can);
  set('meta[property="og:url"]', can);
}
function router() {
  clearInterval(timerId);
  updateSideMenuActive();
  const hash = location.hash || '#/';
  const [pathPart, queryPart] = hash.slice(1).split('?');
  const parts = pathPart.split('/').filter(Boolean);
  const query = new URLSearchParams(queryPart||'');
  if (!parts.length) { setPageMeta('MCA Study Wala — MCA Notes, PYQs & Mock Tests (Semester-wise, Free)',
      'Free MCA notes for 50 subjects and 2,951 topics, PYQs with answers and timed mock tests with no negative marking.', '/'); viewHome(); }
  else if (parts[0]==='subject' && parts[1]) { const s=subjectByCode(parts[1]);
    if(s) setPageMeta(`${s.name} (${s.code}) Notes — MCA Semester ${s.sem} | MCA Study Wala`,
      `${s.name} complete unit-wise notes with examples, PYQs and mock tests. Free MCA study material.`, '/subject/'+s.code);
    viewSubject(parts[1]); }
  else if (parts[0]==='topic') { const s=subjectByCode(parts[1]);
    const t=s&&s.units[Number(parts[2])]&&s.units[Number(parts[2])].topics[Number(parts[3])];
    if(s&&t) setPageMeta(`${t.t} — ${s.name} Notes (${s.code}) | MCA Study Wala`,
      `${t.t} explained with definition, example, advantages and limitations for MCA ${s.name}.`,
      `/topic/${parts[1]}/${parts[2]}/${parts[3]}`);
    const r=viewTopic(parts[1], Number(parts[2]), Number(parts[3])); if (r&&r.then) { r.then(setupPolish); return; } }
  else if (parts[0]==='pyq' && !parts[1]) { setPageMeta('MCA Previous Year Questions (PYQs) with Answers | MCA Study Wala',
      'MCA PYQs with detailed point-wise answers for Semester 1 subjects.', '/#/pyq'); viewPyqHome(); }
  else if (parts[0]==='pyq' && parts[2]===undefined) viewPyqList(parts[1]);
  else if (parts[0]==='pyq') viewPyq(parts[1], Number(parts[2]));
  else if (parts[0]==='mock') { const s=parts[1]&&subjectByCode(parts[1]);
    setPageMeta(s?`${s.name} Mock Test — No Negative Marking | MCA Study Wala`:'MCA Mock Tests — No Negative Marking | MCA Study Wala',
      'Timed MCA mock tests: 1 minute per question, 1 mark each, no negative marking, fresh questions on retake.',
      s?'/mock/'+s.code:'/#/mock');
    if (!requireLogin('take a mock test', hash)) return; if (!parts[1]) viewMockHome(); else viewMockSetup(parts[1]); }
  else if (parts[0]==='syllabus') { setPageMeta('MCA Syllabus — Read Online & Download Full Syllabus PDF | MCA Study Wala',
      'Full MCA syllabus PDF: read it online on this page or download it free. Semester-wise subject list for Semesters 1 to 3 with units and topics.', '/syllabus'); viewSyllabus(); }
  else if (parts[0]==='study-material') { setPageMeta('MCA Study Material — Notes, PYQs & Mock Tests for All Subjects | MCA Study Wala',
      'Free MCA study material for all 50 subjects: easy notes, PYQs with answers and timed mock tests, organised semester-wise.', '/study-material'); viewStudyMaterial(); }
  else if (parts[0]==='about') { setPageMeta('About MCA Study Wala — Free MCA Notes in Simple Language',
      'MCA Study Wala is a free website for MCA students: 50 subjects, simple-language notes, PYQs with answers and mock tests with no negative marking.', '/about'); viewAbout(); }
  else if (parts[0]==='contact') { setPageMeta('Contact MCA Study Wala — Report a Problem or Give a Suggestion',
      'Contact MCA Study Wala on GitHub or LinkedIn. Report a wrong answer, suggest a feature, or request new study material.', '/contact'); viewContact(); }
  else if (parts[0]==='search') viewSearch(query.get('q')||'');
  else if (parts[0]==='login') viewAuth('login');
  else if (parts[0]==='signup') viewAuth('signup');
  else if (parts[0]==='bookmarks') viewBookmarks();
  else if (parts[0]==='profile') { viewProfile().then(setupPolish); return; }
  else viewNotFound();
  setupPolish();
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
