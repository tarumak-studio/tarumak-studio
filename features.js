/* TARUMAK STUDIO — features.js
   UI helpers loaded before app.js.
   Contains buildGrid, buildTabs, counts, and setActiveNav — DO NOT
   re-declare in app.js. toggleFav calls buildTabs/buildGrid at
   RUNTIME only — fine since app.js (or the /tools page's own boot
   script) loads before any user interaction. */

const arrowSvg='<svg class="arrow" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';
const heartSvg='<svg viewBox="0 0 24 24"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>';

/* counts() and buildTabs() — moved here from app.js so the /tools
   directory page (which loads features.js but not the homepage-only
   app.js) has everything it needs to render the tabs + grid without
   pulling in unrelated homepage code. */
function counts(){const c={all:TOOLS.length,image:0,pdf:0,converter:0,marketing:0,developer:0};TOOLS.forEach(t=>c[t[2]]++);return c;}

/* buildTabs — deliberately reduced to just All + Saved. The
   5 category tabs that used to live here were functionally
   redundant with the "Browse by Category" cards on the homepage:
   clicking a category card already sets activeCat and filters this
   exact grid — so a visitor arriving via a category card would see
   the same 5 options twice in a row. "All" (reset) and "Saved"
   (favourites, which has no other entry point) are the only two
   that do something a category card can't. */
function buildTabs(){
  if(!tabsEl)return;
  const c=counts(),fv=getFavs().size;
  const catKeys=['image','pdf','developer','marketing','converter'];
  const catTabs=catKeys.map(k=>
    '<button class="tab'+(activeCat===k?' active':'')+'" data-cat="'+k+'">'+CAT[k]+' <span class="ct">'+c[k]+'</span></button>'
  ).join('');
  tabsEl.innerHTML='<button class="tab'+(activeCat==='all'?' active':'')+'" data-cat="all">All <span class="ct">'+c['all']+'</span></button>'
  +catTabs
  +'<button class="tab t-saved'+(activeCat==='favs'?' active':'')+'" data-cat="favs">&#9829; Saved <span class="ct">'+fv+'</span></button>';
}

/* ══════════════════════════════════════════════════
   FAVOURITES — localStorage-backed saved tools
   ══════════════════════════════════════════════════ */
const FK='tmk_favs';
function getFavs(){try{return new Set(JSON.parse(localStorage.getItem(FK)||'[]'));}catch(e){return new Set();}}
function isFav(slug){return getFavs().has(slug);}
function toggleFav(slug,e){
  if(e){e.stopPropagation();e.preventDefault();}
  const favs=getFavs();const t=bySlug(slug);
  if(favs.has(slug)){favs.delete(slug);toast((t?t[1]:'Tool')+' removed from saved','info');}
  else{favs.add(slug);toast((t?t[1]:'Tool')+' saved ♥','ok');}
  localStorage.setItem(FK,JSON.stringify([...favs]));
  const active=favs.has(slug);
  /* update all grid hearts for this slug */
  $$('.fav-btn[data-slug="'+slug+'"]').forEach(b=>b.classList.toggle('active',active));
  /* update tool-page header heart */
  const th=$('.th-fav');if(th&&th.dataset.slug===slug)th.classList.toggle('active',active);
  /* refresh grid if on saved tab */
  if(tabsEl&&gridEl){if(activeCat==='favs'){/* buildTabs/buildGrid called by route() in app.js */}else buildTabs();}
}

/* ══════════════════════════════════════════════════
   USAGE COUNTER — seed + per-user increment
   ══════════════════════════════════════════════════ */
const CK='tmk_dl',SK='tmk_seed';
function getCount(){
  if(!localStorage.getItem(SK)){
    localStorage.setItem(SK,String(10000+Math.floor(Math.random()*5000)));
  }
  return parseInt(localStorage.getItem(SK))+parseInt(localStorage.getItem(CK)||'0');
}
function fmtCount(n){return n>=1000?(n/1000).toFixed(1)+'K':String(n);}
function bumpCount(){
  localStorage.setItem(CK,String(parseInt(localStorage.getItem(CK)||'0')+1));
  const el=$('#stat-count');
  if(el){el.textContent=fmtCount(getCount());el.classList.remove('count-pop');void el.offsetWidth;el.classList.add('count-pop');}
}
/* init counter display */
(()=>{const el=$('#stat-count');if(el)el.textContent=fmtCount(getCount());})();
function buildGrid(){
  if(!gridEl)return;
  const t=term.toLowerCase(),favs=getFavs();
  let list;
  if(activeCat==='favs'){
    list=TOOLS.filter(x=>favs.has(x[0])&&(x[1].toLowerCase().includes(t)||x[3].toLowerCase().includes(t)));
    if(!list.length){gridEl.innerHTML='<div class="empty-fav"><div class="ef-ico">&#9825;</div><h3>No saved tools yet</h3><p>Hover any tool card and click the &#9825; heart to save it here.</p></div>';return;}
  } else {
    list=TOOLS.filter(x=>(activeCat==='all'||x[2]===activeCat)&&(x[1].toLowerCase().includes(t)||x[3].toLowerCase().includes(t)));
    if(!list.length){gridEl.innerHTML='<div class="empty">No tools match "'+term+'".</div>';return;}
  }
  gridEl.innerHTML=list.map(x=>{
    const faved=favs.has(x[0]);
    return '<div class="tool cat-'+x[2]+'" onclick="location.href=\'/'+x[0]+'\'">'+arrowSvg+'<button class="fav-btn'+(faved?' active':'')+'" data-slug="'+x[0]+'" onclick="toggleFav(\''+x[0]+'\',event)" aria-label="Save '+x[1]+'">'+heartSvg+'</button><div class="ico">'+ICON[x[2]]+'</div><h3><a href="/'+x[0]+'" style="color:inherit;text-decoration:none">'+x[1]+'</a></h3><p>'+x[3]+'</p><div class="chips">'+x[4].map(c=>'<span class="chip">'+c+'</span>').join('')+'</div></div>';
  }).join('');
}
if(tabsEl)tabsEl.addEventListener('click',e=>{
  const b=e.target.closest('.tab');if(!b)return;activeCat=b.dataset.cat;buildTabs();buildGrid();
});
var _gs=$('#gridSearch');
var _gsTimer=null;
if(_gs)_gs.addEventListener('input',e=>{
  term=e.target.value;buildGrid();
  if(window.trackEvent){
    clearTimeout(_gsTimer);
    var q=term;
    _gsTimer=setTimeout(()=>{if(q.trim())window.trackEvent('site_search',{search_term:q.trim().slice(0,80)});},600);
  }
});
/* grid initialised by route() boot call in app.js */

/* ---------- reusable search-input wiring ----------
   Extracted from what was previously navSearch-only logic, so the new
   command-palette modal gets the exact same matching, highlighting and
   keyboard navigation without duplicating it. Behavior for navSearch
   itself is unchanged — this is a refactor, not a rewrite. */
function wireSearchInput(inputEl,popEl){
  let activeIndex=-1;
  function render(){
    activeIndex=-1;
    const raw=inputEl.value;
    const t=raw.toLowerCase().trim();
    if(!t){popEl.classList.remove('show');popEl.innerHTML='';return;}
    const list=matchTools(raw,8);
    if(!list.length){
      const suggestions=['background-remover','image-compressor','pdf-merger','json-formatter']
        .map(s=>bySlug(s)).filter(Boolean).slice(0,4);
      popEl.innerHTML=
        '<div class="hs-noresult"><span class="hs-noresult-msg">No matches for &ldquo;'+escapeHtml(raw)+'&rdquo;</span></div>'+
        suggestions.map((x,i)=>'<a data-i="'+i+'" href="/'+x[0]+'"><span class="hsr-ico">'+ICON[x[2]]+'</span><span class="hsr-name">'+x[1]+'</span><span class="chip">'+x[4][0]+'</span></a>').join('');
    } else {
      const normTerm=normalizeSearchTerm(raw);
      popEl.innerHTML=list.map((x,i)=>'<a data-i="'+i+'" href="/'+x[0]+'"><span class="hsr-ico">'+ICON[x[2]]+'</span><span class="hsr-name">'+highlightMatch(x[1],normTerm)+'</span><span class="chip">'+x[4][0]+'</span></a>').join('');
    }
    popEl.classList.add('show');
  }
  inputEl.addEventListener('input',render);
  inputEl.addEventListener('keydown',e=>{
    const items=popEl.querySelectorAll('a[data-i]');
    if(e.key==='ArrowDown'){e.preventDefault();activeIndex=Math.min(activeIndex+1,items.length-1);items.forEach((el,i)=>el.classList.toggle('active',i===activeIndex));}
    else if(e.key==='ArrowUp'){e.preventDefault();activeIndex=Math.max(activeIndex-1,0);items.forEach((el,i)=>el.classList.toggle('active',i===activeIndex));}
    else if(e.key==='Enter'){const target=activeIndex>=0?items[activeIndex]:items[0];if(target)target.click();}
  });
  return {clear(){inputEl.value='';popEl.innerHTML='';popEl.classList.remove('show');}};
}

/* ---------- nav search (header trigger — opens the modal below) ---------- */
const navSearch=$('#navSearch'),navPop=$('#navPop');
wireSearchInput(navSearch,navPop);
document.addEventListener('click',e=>{if(!e.target.closest('.search'))navPop.classList.remove('show');});

/* ---------- Cmd+K command-palette modal ----------
   The header search box (#navSearch) is a read-only trigger, not a live
   input — clicking it, or pressing Cmd/Ctrl+K anywhere on the site,
   opens this instead. Real typing happens in #cmdkInput. Same matching
   engine as the header dropdown, via wireSearchInput above. */
const cmdkOverlay=$('#cmdkOverlay'),cmdkInput=$('#cmdkInput'),cmdkResults=$('#cmdkResults');
let _cmdkApi=null,_cmdkReturnFocus=null;
if(cmdkOverlay&&cmdkInput&&cmdkResults){
  _cmdkApi=wireSearchInput(cmdkInput,cmdkResults);
  function openCmdk(){
    _cmdkReturnFocus=document.activeElement;
    cmdkOverlay.classList.add('show');
    document.body.style.overflow='hidden';
    _cmdkApi.clear();
    cmdkInput.focus();
    if(window.trackEvent)window.trackEvent('search_opened',{trigger:'cmdk'});
  }
  function closeCmdk(){
    cmdkOverlay.classList.remove('show');
    document.body.style.overflow='';
    if(_cmdkReturnFocus&&_cmdkReturnFocus.focus)_cmdkReturnFocus.focus();
  }
  window._openCmdk=openCmdk; /* exposed for the keydown handler below */
  navSearch.addEventListener('click',openCmdk);
  navSearch.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();openCmdk();}});
  cmdkOverlay.addEventListener('click',e=>{if(e.target===cmdkOverlay)closeCmdk();});
  const cmdkCloseBtn=$('#cmdkClose');
  if(cmdkCloseBtn)cmdkCloseBtn.onclick=closeCmdk;
  window._closeCmdk=closeCmdk;
}

/* ---------- theme / header / menu ---------- */
const root=document.documentElement,tIcon=$('#themeIcon');
const moon='<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>',sun='<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>';
var _th=$('#theme');if(_th)_th.onclick=()=>{const l=root.getAttribute('data-theme')==='light';root.setAttribute('data-theme',l?'dark':'light');tIcon.innerHTML=l?sun:moon;_th.setAttribute('aria-label',l?'Switch to light theme':'Switch to dark theme');_th.setAttribute('aria-pressed',l?'false':'true');};
/* scroll handled in quick-win features block above */
/* Mobile drawer open/close, focus trap, backdrop, and the Tools
   accordion now live in nav-responsive.js — consolidated there as
   one coherent module rather than split across two files. */

/* ══════════════════════════════════════════════════════
   QUICK-WIN FEATURES
   ══════════════════════════════════════════════════════ */

/* 1 ─ Toast notifications ─────────────────────────── */
const toastRack=$('#toast-rack');
function toast(msg,type='ok',dur=3200){
  if(!toastRack)return;
  const el=document.createElement('div');
  el.className='toast t-'+type;
  const icons={ok:'✓',err:'✕',info:'i'};
  el.innerHTML='<em class="t-ico">'+icons[type]+'</em><span class="t-msg">'+msg+'</span><span class="t-close" onclick="this.closest(\'.toast\').remove()">×</span>';
  toastRack.appendChild(el);
  setTimeout(()=>{el.classList.add('out');el.addEventListener('animationend',()=>el.remove(),{once:true});},dur);
}

/* 2 ─ Active nav state ────────────────────────────── */
function setActiveNav(key){
  $$('.nav-links a[data-nav]').forEach(a=>a.classList.toggle('nav-active',a.dataset.nav===key));
}

/* 3 ─ Recently used tools ─────────────────────────── */
const RK='tmk_recent';
/* normalizeRecentEntry \u2014 accepts either a legacy plain slug
   string or a {slug,ts} object and always returns {slug,ts}
   (ts:null for legacy entries with no recorded time). Used by
   every reader/writer of the RK localStorage key so the storage
   format can evolve without ever breaking a returning visitor's
   existing history. */
function normalizeRecentEntry(entry){
  if(typeof entry==='string')return {slug:entry,ts:null};
  return entry&&entry.slug?entry:{slug:null,ts:null};
}

/* timeAgo \u2014 small relative-time humaniser. No timestamp
   (legacy entry) falls back to a neutral, still-true label rather
   than guessing or showing an implausible "0 minutes ago". */
function timeAgo(ts){
  if(!ts)return 'Recently';
  var s=Math.floor((Date.now()-ts)/1000);
  if(s<60)return 'Just now';
  var m=Math.floor(s/60);
  if(m<60)return m+' minute'+(m===1?'':'s')+' ago';
  var h=Math.floor(m/60);
  if(h<24)return h+' hour'+(h===1?'':'s')+' ago';
  var d=Math.floor(h/24);
  if(d<7)return d+' day'+(d===1?'':'s')+' ago';
  var w=Math.floor(d/7);
  if(w<5)return w+' week'+(w===1?'':'s')+' ago';
  return 'A while ago';
}

/* saveRecent now stores {slug, ts} objects instead of plain slug
   strings, so "recently used" can show relative time ("2 hours
   ago"). normalizeRecentEntry (shared, see app.js) transparently
   upgrades any OLD plain-string entries already sitting in a
   visitor's localStorage — existing history is never lost or
   reset by this change. */
function saveRecent(slug){
  try{
    let r=JSON.parse(localStorage.getItem(RK)||'[]');
    r=r.map(normalizeRecentEntry).filter(e=>e.slug!==slug);
    r=[{slug:slug,ts:Date.now()},...r].slice(0,5);
    localStorage.setItem(RK,JSON.stringify(r));
  }catch(e){}
}
function buildRecent(){
  const row=$('#recent-row'),list=$('#recent-list');if(!row||!list)return;
  try{
    const r=JSON.parse(localStorage.getItem(RK)||'[]');
    const valid=r.map(s=>bySlug(s)).filter(Boolean);
    if(!valid.length){row.style.display='none';return;}
    row.style.display='';
    list.innerHTML=valid.map(t=>'<div class="recent-pill" onclick="location.href=\'/'+t[0]+'\'"><span class="rp-ico">'+ICON[t[2]]+'</span>'+t[1]+'</div>').join('');
  }catch(e){row.style.display='none';}
}

/* 4 ─ Scroll-to-top ───────────────────────────────── */
const topBtn=$('#top-btn');
addEventListener('scroll',()=>{
  $('#header').classList.toggle('scrolled',scrollY>20);
  if(topBtn)topBtn.classList.toggle('show',scrollY>300);
},{ passive:true });
if(topBtn)topBtn.onclick=()=>scrollTo({top:0,behavior:'smooth'});

/* 5 ─ Cmd+K / Ctrl+K search shortcut ─────────────── */
document.addEventListener('keydown',e=>{
  if((e.ctrlKey||e.metaKey)&&e.key==='k'){
    e.preventDefault();
    if(window._openCmdk)window._openCmdk();
  }
  if(e.key==='Escape'){
    if(cmdkOverlay&&cmdkOverlay.classList.contains('show')){if(window._closeCmdk)window._closeCmdk();return;}
    navPop.classList.remove('show');
    const ns=$('#navSearch');if(ns&&ns===document.activeElement)ns.blur();
  }
});

/* 6 ─ Page fade-in helper ─────────────────────────── */
function fadeIn(el){el.classList.remove('fade-in');void el.offsetWidth;el.classList.add('fade-in');}

/* ══════════════════════════════════════════════════
   COOKIE CONSENT BANNER
   ══════════════════════════════════════════════════ */

/* One banner text for every page. Pages built without the banner
   markup (articles, 404) get it injected, so every visitor can opt in
   or out. The choice is applied by window.tmkConsent (config.js):
   in the EU/EEA, UK and Switzerland analytics only load after Accept;
   elsewhere they load by default and the banner is not shown. window.tmkCookieSettings() reopens
   the banner (used by the Cookie Policy page). */
(()=>{
  const TEXT='We’d like to use Google Analytics cookies to count visits and see which tools are used. Choose Accept to allow them or Decline to keep them off. Your files are never uploaded. <a href="/cookie-policy">Cookie Policy</a> · <a href="/privacy-policy">Privacy Policy</a>';
  function ensureBar(){
    let bar=$('#cookie-bar');
    if(!bar){
      bar=document.createElement('div');
      bar.id='cookie-bar';bar.setAttribute('role','region');bar.setAttribute('aria-label','Cookie consent');
      bar.innerHTML='<p></p><div class="cb-btns"><button class="cb-decline" id="cb-decline" type="button">Decline</button><button class="cb-accept" id="cb-accept" type="button">Accept</button></div>';
      document.body.appendChild(bar);
      /* Fallback styling for pages whose CSS has no #cookie-bar rule */
      if(getComputedStyle(bar).position!=='fixed'){
        const st=document.createElement('style');
        st.textContent='#cookie-bar{position:fixed;left:0;right:0;bottom:0;z-index:8500;display:flex;flex-wrap:wrap;gap:12px 20px;align-items:center;padding:14px 20px;background:var(--bg-2,#0e1226);color:var(--text-dim,#9aa3c4);border-top:1px solid var(--border,rgba(255,255,255,.09));transform:translateY(100%);transition:transform .4s}#cookie-bar.show{transform:none}#cookie-bar p{flex:1;min-width:200px;margin:0;font-size:13.5px}#cookie-bar a{color:var(--p1,#22d3ee)}#cookie-bar .cb-btns{display:flex;gap:10px}#cookie-bar button{font:inherit;font-size:13px;padding:8px 16px;border-radius:10px;border:1px solid var(--border-2,rgba(255,255,255,.14));background:transparent;color:inherit;cursor:pointer}#cookie-bar .cb-accept{background:var(--p1,#22d3ee);color:#06121a;border-color:transparent;font-weight:600}';
        document.head.appendChild(st);
      }
    }
    const p=bar.querySelector('p');if(p)p.innerHTML=TEXT;
    bar.style.display='';
    return bar;
  }
  function open(){
    const bar=ensureBar();
    function dismiss(accepted){
      bar.classList.remove('show');
      if(window.tmkConsent)window.tmkConsent.set(accepted);
      else{try{localStorage.setItem('tmk_cookie',accepted?'1':'0');}catch(e){}}
      setTimeout(()=>{bar.style.display='none';},420);
    }
    const ca=bar.querySelector('#cb-accept'),cd=bar.querySelector('#cb-decline');
    if(ca)ca.onclick=()=>{dismiss(true);toast('Analytics enabled — thank you','ok',2000);};
    if(cd)cd.onclick=()=>{dismiss(false);toast('Analytics are off','ok',2000);};
    requestAnimationFrame(()=>bar.classList.add('show'));
  }
  window.tmkCookieSettings=open;
  let choice=null;try{choice=localStorage.getItem('tmk_cookie');}catch(e){}
  /* Outside the EU/EEA, UK and Switzerland the banner is not shown;
     analytics can still be turned off on the Cookie Policy page. */
  const cm=document.querySelector('meta[name="tmk-consent"]');
  const required=window.tmkConsent?window.tmkConsent.required!==false:!(cm&&cm.getAttribute('content')==='optional');
  if(choice||!required){const bar=$('#cookie-bar');if(bar)bar.style.display='none';return;}
  /* Show after 1.2s so the page settles first */
  setTimeout(open,1200);
})();

/* ---------- Category page filter (search + group chips, no reload) ---------- */
(()=>{
  const input=$('#catFilterInput');
  if(!input)return; /* only present on category pages */
  const chips=$$('.cat-filter-chip');
  let activeGroup='all',activeText='';
  function apply(){
    const t=activeText.trim().toLowerCase();
    $$('.cat-group').forEach(group=>{
      const inGroup=activeGroup==='all'||group.dataset.group===activeGroup;
      let anyVisible=false;
      $$('.cat-tool-card',group).forEach(card=>{
        const matchesText=!t||card.dataset.toolName.includes(t);
        const show=inGroup&&matchesText;
        card.hidden=!show;
        if(show)anyVisible=true;
      });
      group.hidden=!anyVisible;
    });
  }
  input.addEventListener('input',()=>{activeText=input.value;apply();});
  chips.forEach(chip=>{
    chip.addEventListener('click',()=>{
      activeGroup=chip.dataset.catgroup;
      chips.forEach(c=>{const on=c===chip;c.classList.toggle('active',on);c.setAttribute('aria-pressed',String(on));});
      apply();
      if(window.trackEvent)window.trackEvent('category_filter_used',{group:activeGroup});
    });
  });
})();

/* 5 ─ Quick-return rows (homepage strip + /tools rows) ──────────
   Recently used and Saved come from this device's localStorage only
   (RK / FK); nothing is sent anywhere. "Popular" is the hand-curated
   FEATURED list, labelled as such — it is not usage data. Rows with
   nothing to show are simply not rendered. */
(function(){
  function esc(s){return String(s).replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c];});}
  function recents(max){
    var raw=[];try{raw=JSON.parse(localStorage.getItem(RK)||'[]');}catch(e){}
    var seen={},out=[];
    raw.map(normalizeRecentEntry).forEach(function(e){
      if(!e.slug||seen[e.slug]||!bySlug(e.slug))return;seen[e.slug]=1;out.push(e);
    });
    return out.slice(0,max);
  }
  function chip(slug,sub){
    var t=bySlug(slug);
    return '<a class="qr-chip cat-'+t[2]+'" href="/'+t[0]+'"><span class="qr-name">'+esc(t[1])+'</span>'+(sub?'<span class="qr-sub">'+esc(sub)+'</span>':'')+'</a>';
  }
  function row(id,title,note,chips,clearable){
    return '<div class="qr-row" id="'+id+'"><div class="qr-head"><h3>'+title+'</h3>'+(note?'<span>'+note+'</span>':'')+
      (clearable?'<button type="button" class="qr-clear" data-qr-clear>Clear</button>':'')+'</div><div class="qr-chips">'+chips+'</div></div>';
  }
  function recentRow(max){
    var r=recents(max);if(!r.length)return '';
    return row('qrRecent','Continue where you left off','',r.map(function(e){return chip(e.slug,timeAgo(e.ts));}).join(''),true);
  }
  function build(){
    var home=document.getElementById('featured-section');
    var bar=document.querySelector('.toolbar');
    if(home){
      var h=recentRow(4);
      var old=document.getElementById('qrHome');if(old)old.remove();
      if(h){var s=document.createElement('section');s.className='qr-home';s.id='qrHome';s.innerHTML='<div class="wrap">'+h+'</div>';home.parentNode.insertBefore(s,home);}
    }else if(bar&&document.getElementById('grid')){
      var old2=document.getElementById('qrTools');if(old2)old2.remove();
      var html=recentRow(6).replace('Continue where you left off','Recently used');
      var fv=Array.from(getFavs()).filter(function(s){return bySlug(s);}).slice(0,6);
      if(fv.length)html+=row('qrSaved','Saved','your favourites',fv.map(function(s){return chip(s);}).join(''));
      if(typeof FEATURED!=='undefined')html+=row('qrPopular','Popular','our picks',FEATURED.filter(function(f){return bySlug(f.slug);}).slice(0,6).map(function(f){return chip(f.slug);}).join(''));
      var d=document.createElement('div');d.className='qr-tools';d.id='qrTools';d.innerHTML=html;bar.parentNode.insertBefore(d,bar);
    }
  }
  document.addEventListener('click',function(e){
    if(!e.target.closest||!e.target.closest('[data-qr-clear]'))return;
    try{localStorage.removeItem(RK);}catch(x){}
    build();
  });
  window.buildQuickReturn=build;
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',build);else build();
})();
