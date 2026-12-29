// App logic. Data comes from data/log.js (WEEKS, LOG, QZ) and data/tests.js (TESTS): the built-in subject.
// ui.js holds the look and feel (springs, glass, sheets, gestures, drawn graphics).
// Subjects uploaded in the app (a JSON file, see SUBJECTS.md) swap their own WEEKS/LOG/QZ/TESTS in.
const CP_BASE={weeks:WEEKS,log:LOG,qz:QZ,tests:TESTS};
{
let WEEKS,LOG,QZ,TESTS;   // the current subject's data (set by useSubject)

/* ---------- storage ---------- */
const ld=(k,d)=>{try{const v=JSON.parse(localStorage.getItem(k));return v??d}catch(e){return d}};
const sv=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}};
// profiles: each person studying gets their own progress. "main" keeps the original keys.
const cleanProfiles=l=>{l=(Array.isArray(l)?l:[]).filter(p=>p&&/^[a-z0-9]{1,16}$/.test(p.id)&&typeof p.name==="string").map(p=>{const o={id:p.id,name:p.name.slice(0,30)};if(p.log)o.log=1;if(typeof p.pw==="string"&&/^[0-9a-f]{64}$/.test(p.pw))o.pw=p.pw;return o});if(!l.length)l=[{id:"main",name:"Drejk"}];
  // the concept log in data/log.js is one student's own mistakes: only the profile marked log:1 sees it (the original "main" profile, by default)
  if(!l.some(p=>p.log)){const o=l.find(p=>p.id==="main")||l[0];o.log=1}
  l.forEach(p=>{if(p.log&&p.name==="Me")p.name="Drejk"});return l};
let profiles=cleanProfiles(ld("cp-profiles",null)),profAt=ld("cp-profiles-at",0);
let pid=ld("cp-profile","main");if(!profiles.some(p=>p.id===pid))pid=profiles[0].id;
const KP=(id,k)=>id==="main"?k:"cp-"+id+k.slice(2);
// subjects: "cp" is the built-in one and keeps the original keys; others add "~<subject id>" after the profile
const BASE="cp",BASE_NAME="Comparative Politics";
let subjects=ld("cp-subjects",{});if(!subjects||typeof subjects!=="object"||Array.isArray(subjects))subjects={};
let sub=ld("cp-subject",BASE);if(sub!==BASE&&!(subjects[sub]&&!subjects[sub].del))sub=BASE;
const KS=(id,s,k)=>s===BASE?KP(id,k):"cp-"+id+"~"+s+k.slice(2);
const K=k=>KS(pid,sub,k);   // "cp-missed" → "cp-p1a2b-missed" → "cp-p1a2b~macro-missed"
const pname=()=>(profiles.find(p=>p.id===pid)||{name:"Drejk"}).name;
const L=()=>sub!==BASE||(profiles.find(p=>p.id===pid)||{}).log?LOG:[];   // this profile's concept log (indices match LOG); an uploaded subject's concepts are for everyone
const isOwner=id=>!!(profiles.find(p=>p.id===id)||{}).log;    // the owner profile: sees the concept log and everyone's stats
const isLocked=id=>{const p=profiles.find(x=>x.id===id)||{};return!!(p.pw||p.log)};   // needs a password to open
let unlocked=ld("cp-unlocked",null);                           // id of the locked profile this device opened (until it leaves it)
if(unlocked===true)unlocked=(profiles.find(p=>p.log)||{}).id||null;if(typeof unlocked!=="string")unlocked=null;
const isOpen=id=>!isLocked(id)||unlocked===id;
let known,missed,scores,run,alog,at,resetAt;    // known titles · missed refs "testId:index" · testId→[{d,s,n}] · test in progress · every answer · last change · last stats reset
function loadState(){known=ld(K("cp-mistakes-known"),[]);missed=ld(K("cp-missed"),[]).filter(r=>getQ(r));scores=ld(K("cp-scores"),{});run=ld(K("cp-run"),null);alog=ld(K("cp-answers"),[]);at=ld(K("cp-at"),0);resetAt=ld(K("cp-reset"),0)}
let dev=ld("cp-dev",null);if(!dev){dev=Math.random().toString(36).slice(2,10);sv("cp-dev",dev)}
const persist=()=>{sv(K("cp-mistakes-known"),known);sv(K("cp-missed"),missed);sv(K("cp-scores"),scores);sv(K("cp-run"),run);sv(K("cp-answers"),alog);sv(K("cp-at"),at);sv(K("cp-reset"),resetAt)};
const saveAll=()=>{at=Date.now();persist();sync.push()};
const saveProfiles=()=>{profAt=Date.now();sv("cp-profiles",profiles);sv("cp-profiles-at",profAt);sync.profiles()};
function logAns(it,s){const d=today();alog.push({d,t:Date.now(),v:dev,w:it.q.w,ok:isOk(it),s,r:it.q.ref||null,c:it.q.concept||null});if(alog.length>5000)alog=alog.slice(-5000);sv(K("cp-answers"),alog);sync.ans(d)}

const $=id=>document.getElementById(id);
const strip=h=>String(h).replace(/<[^>]+>/g,"");
const esc=s=>String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const shuf=a=>{a=a.slice();for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a};
const today=()=>{const d=new Date();return`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`};

/* ---------- subjects ---------- */
// keep only plain formatting tags in uploaded text (it is shared with everyone through the database)
const san=h=>esc(h==null?"":h).replace(/&lt;(\/?)(b|i|em|strong|u|br|sub|sup)\s*\/?&gt;/gi,"<$1$2>");
const subjName=()=>sub===BASE?BASE_NAME:(subjects[sub]||{}).name||"Subject";
const subjList=()=>[{id:BASE,name:BASE_NAME},...Object.values(subjects).filter(x=>x&&!x.del&&x.json).sort((a,b)=>a.name.localeCompare(b.name))];
// check an uploaded subject file and return its clean form, or throw an Error listing what is wrong
function readSubject(text){
  text=String(text||"").replace(/^\uFEFF/,"").trim().replace(/^```[a-z]*\s*/i,"").replace(/```\s*$/,"").trim();
  let d;try{d=JSON.parse(text)}catch(e){throw new Error("This isn't valid JSON ("+e.message+"). Ask Claude to send the file again, as plain JSON.")}
  const errs=[],bad=(at,m)=>{if(errs.length<8)errs.push(at+": "+m)},str=v=>typeof v==="string"&&v.trim()!=="";
  if(!d||typeof d!=="object"||Array.isArray(d))throw new Error("The file should be one JSON object with name, weeks, concepts and tests.");
  const name=str(d.name)?d.name.trim().slice(0,60):"";if(!name)bad("name","missing");
  const weeks={};if(d.weeks&&typeof d.weeks==="object")for(const[k,v]of Object.entries(d.weeks)){const n=+k;if(Number.isInteger(n)&&n>=0&&n<1000&&str(v))weeks[n]=v.trim().slice(0,80);else bad("weeks."+k,"keys are lecture numbers, values are short topic names")}
  const wk=(v,at)=>{const n=+v;if(!Number.isInteger(n)||n<0||n>=1000){bad(at,"\"week\" must be a lecture number");return 0}if(!(n in weeks))weeks[n]="Lecture "+n;return n};
  const opts=(o,at)=>{if(!Array.isArray(o)||o.length<2||o.length>6||!o.every(str)){bad(at,"\"options\" needs 2–6 answers, the correct one first");return null}return o.map(x=>x.trim())};
  const concepts=[],titles=new Set();
  (Array.isArray(d.concepts)?d.concepts:d.concepts==null?[]:(bad("concepts","must be a list"),[])).forEach((c,i)=>{const at=`concepts[${i}]`;
    if(!c||typeof c!=="object"){bad(at,"not an object");return}
    if(!str(c.title)){bad(at,"missing title");return}const title=c.title.trim().slice(0,120);
    if(titles.has(title.toLowerCase())){bad(at,`duplicate title “${title}”`);return}titles.add(title.toLowerCase());
    if(!str(c.definition))bad(at,"missing definition");
    const quiz=(Array.isArray(c.quiz)?c.quiz:[]).map((q,j)=>{const o=q&&opts(q.options,`${at}.quiz[${j}]`);if(!q||!str(q.q)){bad(`${at}.quiz[${j}]`,"missing \"q\"");return null}return o&&{q:q.q.trim(),options:o}}).filter(Boolean);
    concepts.push({week:wk(c.week,at),title,definition:String(c.definition||""),example:str(c.example)?c.example:"",hook:str(c.hook)?c.hook:"",quiz});
  });
  const tests=[],ids=new Set(["drill"]);
  (Array.isArray(d.tests)?d.tests:d.tests==null?[]:(bad("tests","must be a list"),[])).forEach((t,i)=>{const at=`tests[${i}]`;
    if(!t||typeof t!=="object"){bad(at,"not an object");return}
    let id=String(t.id||"").toLowerCase().replace(/[^a-z0-9_-]/g,"").slice(0,24)||"t"+(i+1);while(ids.has(id))id+="x";ids.add(id);
    const type=t.type==="tf"?"tf":t.type==="mc"||t.type==null?"mc":(bad(at,"\"type\" must be \"mc\" or \"tf\""),"mc");
    const qs=(Array.isArray(t.questions)?t.questions:[]).map((q,j)=>{const aq=`${at}.questions[${j}]`;if(!q||typeof q!=="object"){bad(aq,"not an object");return null}
      if(type==="mc"){if(!str(q.q)){bad(aq,"missing \"q\"");return null}const o=opts(q.options,aq);return o&&{week:wk(q.week,aq),q:q.q.trim(),options:o,explain:str(q.explain)?q.explain.trim():""}}
      const ss=(Array.isArray(q.statements)?q.statements:[]).filter(s=>s&&str(s.text)).map(s=>({text:s.text.trim(),isTrue:s.isTrue===true||s.isTrue===1,correction:str(s.correction)?s.correction.trim():""}));
      if(ss.length<2){bad(aq,"needs \"statements\": a list of {text, isTrue, correction}");return null}
      return{week:wk(q.week,aq),lead:str(q.lead)?q.lead.trim():"Which statements are false?",statements:ss}}).filter(Boolean);
    if(!qs.length){bad(at,"has no usable questions");return}
    tests.push({id,title:str(t.title)?t.title.trim().slice(0,80):"Test "+(i+1),sub:str(t.sub)?t.sub.trim().slice(0,160):"",type,questions:qs});
  });
  if(!concepts.length&&!tests.length)bad("file","has no concepts and no tests");
  if(errs.length)throw new Error("The file has problems:\n• "+errs.join("\n• "));
  return{format:"study-subject",version:1,name,weeks,concepts,tests};
}
// clean subject → the app's own shapes (the same as data/log.js and data/tests.js)
function buildSubject(d,date){
  const log=[],qz={};
  d.concepts.forEach(c=>{const t=san(c.title);log.push([c.week,t,"asked","",san(c.definition),san(c.example),san(c.hook),date]);if(c.quiz.length)qz[t]=c.quiz.map(q=>[san(q.q),q.options.map(san)])});
  const tests=d.tests.map(t=>({id:t.id,title:t.title,sub:t.sub,type:t.type,Q:t.questions.map(q=>t.type==="mc"?[q.week,q.q,q.options,q.explain]:[q.week,q.lead,q.statements.map(s=>[s.text,s.isTrue?1:0,s.correction])])}));
  return{weeks:d.weeks,log,qz,tests};
}
const subjId=name=>{let id=String(name).toLowerCase().normalize("NFD").replace(/[^a-z0-9]/g,"").slice(0,16)||"s"+Date.now().toString(36);if(id===BASE)id+="2";return id};
function useSubject(s){
  let b=null;
  if(s!==BASE){const r=subjects[s];try{if(r&&!r.del)b=buildSubject(readSubject(r.json),new Date(+r.at||Date.now()).toISOString().slice(0,10))}catch(e){b=null}}
  if(!b){s=BASE;b=CP_BASE}
  sub=s;WEEKS=b.weeks;LOG=b.log;QZ=b.qz;TESTS=b.tests;
  const h=$("subjn");if(h)h.textContent=subjName();document.title=subjName()+" Study";
}
useSubject(sub);
loadState();

/* ---------- questions ---------- */
// normalised question: {k:"mc"|"tf", ref, src, w, t, o|s, ex}; text is HTML-safe
function getQ(ref){
  const [tid,ix]=String(ref).split(":"),T=TESTS.find(t=>t.id===tid),q=T&&T.Q[+ix];if(!q)return null;
  return T.type==="mc"?{k:"mc",ref,src:T.title,w:q[0],t:esc(q[1]),o:q[2].map(esc),ex:esc(q[3])}
                      :{k:"tf",ref,src:T.title,w:q[0],t:esc(q[1]),s:q[2].map(s=>[esc(s[0]),s[1],s[2]?esc(s[2]):""])};
}
const conceptQs=c=>{const e=LOG.find(x=>x[1]===c);return(QZ[c]||[]).map(q=>({k:"mc",ref:null,concept:c,src:"Cards",w:e?e[0]:0,t:q[0],o:q[1],ex:`From your card “${c}”.`}))};
const item=q=>({q,ord:shuf((q.k==="mc"?q.o:q.s).map((_,i)=>i)),a:q.k==="mc"?null:[],chk:false});
const isOk=it=>it.q.k==="mc"?it.a===0:it.q.s.every((s,k)=>(!s[1])===it.a.includes(k));
const answered=it=>it.chk;

/* ---------- questions on screen (used by tests and by the quiz sheet) ---------- */
const ic=UI.ic,wide=UI.wide;
const lecName=w=>`Lecture ${w}${WEEKS[w]?` · ${WEEKS[w]}`:""}`;
const lecTag=w=>`<div class="lec">${UI.emblem(w)}<span>${lecName(w)}</span></div>`;
const tick='<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path class="draw" d="m5 12.800 4.600 4.600L19 7.200"/></svg>',cross='<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path class="draw" d="m6.500 6.500 11 11M17.500 6.500l-11 11"/></svg>';
function qHTML(it,id=""){
  const q=it.q,os=q.k==="mc"?it.ord.map((o,i)=>`<button class="opt" data-o="${o}"><span class="mk">${"ABCDEF"[i]}</span><span class="t">${q.o[o]}</span></button>`)
    :it.ord.map((k,i)=>`<button class="opt" data-s="${k}" aria-pressed="${it.a.includes(k)}"><span class="mk">${it.a.includes(k)?cross:i+1}</span><span class="t">${q.s[k][0]}</span></button>`);
  return`<h2 class="qt" ${id?`id="${id}"`:""}>${q.t}</h2>${q.k==="tf"?`<p class="hint">Tap every false statement, then Check.</p>`:""}<div class="opts">${os.join("")}</div>`;
}
// paint the outcome onto the options that are already on screen, so they can animate
function reveal(root,it,live){
  const q=it.q;
  root.querySelectorAll(".opt").forEach(b=>{
    b.disabled=true;const mk=b.querySelector(".mk");let cl="dim";
    if(q.k==="mc"){const o=+b.dataset.o;if(o===0)cl="right";else if(o===it.a)cl="wrong"}
    else{const k=+b.dataset.s,s=q.s[k],on=it.a.includes(k);cl=!s[1]?(on?"right":"miss"):on?"wrong":"";
      if(!b.querySelector(".tf")){b.insertAdjacentHTML("beforeend",`<span class="tf ${s[1]?"ist":"isf"}">${s[1]?"True":"False"}</span>`);if(!s[1]&&s[2])b.querySelector(".t").insertAdjacentHTML("beforeend",`<small>${s[2]}</small>`)}}
    if(cl)b.classList.add(cl);
    if(cl==="right")mk.innerHTML=tick;else if(cl==="wrong"||cl==="miss")mk.innerHTML=cross;
    if(live&&cl==="right")b.classList.add("pop");if(live&&cl==="wrong")b.classList.add("shake");
  });
}
function fbHTML(it){
  const q=it.q,ok=isOk(it);let t=q.ex||"";
  if(q.k==="tf"){const nf=q.s.filter(s=>!s[1]).length;t=`There ${nf===1?"was 1 false statement":`were ${nf} false statements`}. The corrections are under each one.`}
  return`<div class="${ok?"yes":"no"}"><strong>${ic(ok?"check":"x")}${ok?q.k==="tf"?"All correct":"Correct":q.k==="tf"?"Not all correct":"Not quite"}</strong>${t}</div>`;
}
// change something inside an element and let its height glide to the new size
const grow=(el,fn)=>{const a=el.offsetHeight;fn();const b=el.offsetHeight;if(Math.abs(a-b)>3)UI.anim(el,[{height:a+"px",overflow:"hidden"},{height:b+"px",overflow:"hidden"}],{duration:480})};
// record an answer in the shared log: wrong test questions go in, right ones come out
function record(it){
  const r=it.q.ref;if(!r)return;
  missed=missed.filter(x=>x!==r);if(!isOk(it))missed.push(r);
}

/* ---------- tabs ---------- */
const TABS=["home","log","tests","notes","stats"],TAB={home:["home","Today"],log:["cards","Cards"],tests:["tests","Tests"],notes:["notes","Notes"],stats:["stats","Stats"]};
if(ld("cp-ui",1)!==2){sv("cp-ui",2);sv("cp-tab","home")}   // first start of 2.0 opens on Today
let tab=ld("cp-tab","home"),dockTo=()=>{};
const scr=t=>$("s-"+t),scroller=t=>scr(t).querySelector(".scroll");
// set a part's HTML only when it changed, so showing a tab again or syncing costs nothing; _new = the screen has something not seen yet
const put=(el,h)=>{if(el._h===h&&el.firstChild)return false;el._h=h;el.innerHTML=h;const s=el.closest(".screen");if(s)s._new=true;return true};
// the same for a detail page; dir = slide it in from that side
const page=(el,h,dir)=>{if(!dir&&el._h===h&&el.firstChild)return;el._h=h;el.innerHTML=`<div class="pg${dir?" turn":""}" style="--dir:${dir||1}">${h}</div>`;el.scrollTop=0};
const detailOn=t=>wide()||scr(t).classList.contains("open");   // on phones the detail page is drawn when it opens
const drawTab=()=>tab==="home"?drawH():tab==="log"?draw():tab==="tests"?drawT():tab==="notes"?drawN():drawS();
function setTab(t){
  if(!TABS.includes(t))t="home";const from=tab,same=from===t&&!scr(t).hidden;if(!same)scr(from)._new=false;tab=t;sv("cp-tab",t);
  document.body.dataset.tab=t;TABS.forEach(x=>{$("tab"+x).setAttribute("aria-selected",t===x);scr(x).hidden=x!==t});
  drawTab();dockTo(true);UI.mark();document.body.classList.toggle("scrolled",scroller(t).scrollTop>12);
  if(!same){if(scr(t)._new)UI.enter(scr(t));scr(t)._new=false;const d=Math.sign(TABS.indexOf(t)-TABS.indexOf(from));if(d)UI.anim(scr(t),[{transform:`translateX(${d*34}px)`,opacity:0},{transform:"none",opacity:1}],{duration:460})}
}
const toLearn=()=>L().filter(e=>!known.includes(e[1]));
const avatar=(name,id)=>{const c=UI.pal(UI.hash(id||name)%12);return`<span class="av" style="background:linear-gradient(150deg,${c[0]},${c[3]})">${esc([...String(name).trim()][0]||"?").toUpperCase()}</span>`};
const subjW=id=>id===BASE?4:UI.hash(id)%12;   // the emblem a subject wears
function sumLine(){
  $("whon").textContent=pname();$("who").setAttribute("aria-label",`Profile: ${pname()}`);
  const a=avatar(pname(),pid);if($("whoa").innerHTML!==a)$("whoa").innerHTML=a;
  const w=UI.emblem(subjW(sub));if($("sube").dataset.s!==sub){$("sube").dataset.s=sub;$("sube").innerHTML=w}
  const b=$("tablog").querySelector(".bdg");if(b){b.hidden=!missed.length;b.textContent=missed.length>99?"99+":missed.length;b.setAttribute("aria-label",`${missed.length} missed questions`)}
}

/* ---------- Today ---------- */
const ymd=d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
function streakN(){const days=new Set(alog.map(a=>a.d));let n=0;const d=new Date();if(!days.has(ymd(d)))d.setDate(d.getDate()-1);while(days.has(ymd(d))){n++;d.setDate(d.getDate()-1)}return n}   // today still counts as open until midnight
function drawH(){
  sumLine();
  const M=mastery(),tot=M.reduce((a,x)=>a+x.tot,0),got=M.reduce((a,x)=>a+x.got,0),mis=missed.length,rest=Math.max(0,tot-got-mis),tl=toLearn().length,nD=drillN();
  const live=run&&!run.done&&tinfo(run.id);
  const cta=live?["resume","play",`Continue ${esc(run.title)}`,`${run.its.filter(answered).length} of ${run.its.length} answered`]:nD?["drill","bolt","Start the mistakes drill",`${nD} questions, built from what you don't know`]:TESTS[0]?["first","play",`Take the ${esc(TESTS[0].title)}`,`${TESTS[0].Q.length} questions to find your gaps`]:null;
  const week=[];for(let i=6;i>=0;i--){const d=new Date();d.setDate(d.getDate()-i);const k=ymd(d);week.push({n:alog.filter(a=>a.d===k).length,l:d.toLocaleDateString("en-GB",{weekday:"short"}).slice(0,2),now:!i})}
  const mx=Math.max(1,...week.map(x=>x.n)),st=streakN(),wt=week.reduce((a,x)=>a+x.n,0);
  const deckN=tl||mis,c3=(tl?toLearn().map(e=>e[0]):missed.map(r=>getQ(r)?.w)).slice(-3);while(c3.length<3)c3.push(Object.keys(WEEKS)[c3.length]||c3.length);
  if(put($("home"),`<div class="wrap"><header><p class="date">${new Date().toLocaleDateString("en-GB",{weekday:"long",day:"numeric",month:"long"})}</p><h1 class="lt" style="margin:0">Today</h1></header>
  <section class="hero rise"><div class="parlw">${UI.parliament([[got,"on","mastered"],[rest,"mid","still open"],[mis,"off","missed"]])}<div class="pnum" data-n="${pct(got,tot)}" data-s="%">${pct(got,tot)}%</div></div>
  <div><div class="leg"><span><i></i>${got} mastered</span><span><i class="mid"></i>${rest} open</span>${mis?`<span><i class="off"></i>${mis} missed</span>`:""}</div>${cta?`<button class="gbtn glass" id="h${cta[0]}" style="margin-top:${wide()?0:18}px"><i>${ic(cta[1])}</i><span><b>${cta[2]}</b><small>${cta[3]}</small></span></button>`:""}</div></section>
  <section><h2 class="st">Lectures</h2><div class="car hs">${M.map((x,i)=>`<button class="tile press rise" style="--i:${i+2}" data-lw="${x.w}">${UI.emblem(x.w)}<span class="tl glass"><small>Lecture ${x.w}</small><b>${WEEKS[x.w]}</b><span class="pb" style="display:block"><i style="width:${pct(x.got,x.tot)}%;--i:${i}"></i></span></span></button>`).join("")}</div></section>
  <section class="bento">
  <button class="card press w2 rise" style="--i:4" data-go="stats"><div class="hd"><span>${wt?`${wt} answer${wt===1?"":"s"} this week`:"No answers this week yet"}</span>${st?`<span class="streak">${ic("flame")}${st} day${st===1?"":"s"}</span>`:""}</div><div class="week">${week.map((x,i)=>`<div class="${x.n?"":"z"}${x.now?" now":""}" title="${x.n} answers"><i style="height:${x.n?Math.max(14,x.n/mx*100):8}%;--i:${i}"></i>${x.l}</div>`).join("")}</div></button>
  <button class="card bc press rise" style="--i:5" id="hdeck" ${deckN?"":"disabled"}><span class="art"><span class="fan">${c3.map(w=>UI.emblem(+w)).join("")}</span></span><b>Flashcards</b><span class="muted">${tl?`${tl} to flip through`:mis?`${mis} missed questions`:"Nothing left to learn"}</span></button>
  <button class="card bc press rise" style="--i:6" data-go="notes"><span class="art"><span class="sheetart"><i></i><i></i><i></i></span></span><b>Notes</b><span class="muted">Only what you don't know yet</span></button>
  </section></div>`))$("home").querySelectorAll(".gbtn").forEach(b=>UI.bend(b,{rim:18,pull:46,blur:2}));
}
// one lecture at a glance
let gm=null;   // which small sheet is open: {kind:"lec",w} | {kind:"map"}
function sheetShow(html,locked){UI.sheet.show(html,locked)}
function closeGm(){gm=null;UI.sheet.hide()}
const xBtn=id=>`<button class="rb" id="${id}" aria-label="Close">${ic("x")}</button>`;
function openLec(w){
  const x=mastery().find(m=>m.w===w);if(!x)return;gm={kind:"lec",w};UI.sheet.dismiss=closeGm;
  const as=alog.filter(a=>a.w===w),mi=missed.filter(r=>getQ(r).w===w).length,n=L().filter(e=>e[0]===w).length;
  sheetShow(`<div class="lch" style="background:${UI.pal(w)[0]}">${UI.emblem(w)}<h2 id="mq"><small>Lecture ${w}</small>${WEEKS[w]}</h2></div>
  <div class="facts"><div><b>${x.ct?`${x.ck}/${x.ct}`:"–"}</b><small>cards known</small></div><div><b>${x.qt?`${x.qm}/${x.qt}`:"–"}</b><small>questions mastered</small></div><div><b>${as.length?pct(as.filter(a=>a.ok).length,as.length)+"%":"–"}</b><small>answers right</small></div></div>
  ${mi?`<p class="msg" style="margin:4px 4px 0">${mi} missed question${mi===1?"":"s"} from this lecture ${mi===1?"is":"are"} waiting in Cards.</p>`:""}
  <div class="mf">${n?`<button class="btn pri" id="gdeck">${ic("flip")}Flip through ${n} card${n===1?"":"s"}</button>`:""}${n||mi?`<button class="btn" id="gcards">Show in Cards</button>`:""}${n||mi?"":`<p class="muted">No cards from this lecture yet. Questions you miss in tests show up here.</p>`}</div>`);
}

/* ---------- Cards: concepts to learn, known ones, and questions missed in tests ---------- */
let view="learn",cur=null,lf="";   // lf = lecture filter ("" = all)
function items(v=view,all=false){
  const t=all?"":$("q").value.trim().toLowerCase(),s=$("sort").value,inL=w=>all||lf===""||w===+lf;
  if(v==="tests"){
    let es=missed.map((r,i)=>({r,q:getQ(r),i})).filter(x=>x.q&&inL(x.q.w)&&(!t||strip([x.q.t,x.q.ex||"",(x.q.o||[]).join(" "),(x.q.s||[]).map(s=>s[0]+" "+s[2]).join(" "),x.q.src,WEEKS[x.q.w]].join(" ")).toLowerCase().includes(t)));
    es.sort(s==="az"?(a,b)=>strip(a.q.t).localeCompare(strip(b.q.t)):s==="wk"?(a,b)=>a.q.w-b.q.w||a.i-b.i:(a,b)=>b.i-a.i);
    return es.map(x=>({id:x.r,q:x.q}));
  }
  let es=L().map((e,i)=>({e,i})).filter(({e})=>inL(e[0])&&(v==="known")===known.includes(e[1])).filter(({e})=>!t||strip([e[1],e[4],e[5],e[6],WEEKS[e[0]]].join(" ")).toLowerCase().includes(t));
  es.sort(s==="az"?(a,b)=>a.e[1].localeCompare(b.e[1]):s==="wk"?(a,b)=>a.e[0]-b.e[0]||a.i-b.i:(a,b)=>b.e[7].localeCompare(a.e[7])||b.i-a.i);
  return es.map(x=>({id:x.i,e:x.e}));
}
let segTo=()=>{};
function draw(dir){drawList();drawDetail(dir)}
function drawList(swap){
  sumLine();
  const nk=L().filter(e=>known.includes(e[1])).length,cnt={learn:L().length-nk,known:nk,tests:missed.length};
  $("seg").querySelectorAll("button").forEach(b=>{b.setAttribute("aria-pressed",view===b.dataset.v);b.lastElementChild.textContent=cnt[b.dataset.v]});segTo(true);
  const ws=Object.keys(WEEKS).map(Number);if(lf!==""&&!ws.includes(+lf))lf="";
  put($("lec"),`<option value="">All lectures</option>`+ws.map(w=>`<option value="${w}" ${lf!==""&&w===+lf?"selected":""}>${w} · ${WEEKS[w]}</option>`).join(""));
  const es=items();if(cur===null||!es.some(x=>x.id===cur))cur=es.length?es[0].id:null;
  put($("flip"),ic("flip")+"Flip through");$("flip").disabled=!es.length;
  const l=$("list");l.classList.remove("swap");
  const ch=put(l,es.map((x,i)=>{const w=x.e?x.e[0]:x.q.w;return`<button class="item" style="--i:${i}" data-i="${x.id}">${UI.emblem(w)}<span><b class="${x.e?"":"clip"}">${x.e?x.e[1]:x.q.t}</b><small>${x.e?lecName(w):`Lecture ${w} · ${esc(x.q.src)}`}</small></span>${ic("next")}</button>`}).join("")
    ||`<p class="empty">${$("q").value?"No matches.":lf!==""?`Nothing here from lecture ${lf}.`:view==="known"?"Nothing marked as known yet. Pass a card's 3-question quiz and it moves here.":view==="tests"?"No missed questions. Wrong answers from Tests land here with the right answer.":L().length?"Everything is marked as known. Well done.":"This profile starts empty. Take a test, and the questions you miss show up under Missed."}</p>`);
  l.querySelectorAll(".item").forEach(b=>b.setAttribute("aria-current",b.dataset.i===String(cur)));
  if(swap&&ch){void l.offsetWidth;l.classList.add("swap")}
}
const conceptHTML=e=>`<section class="sec"><h3>${ic("quote")}Definition</h3><p>${e[4]}</p></section>${e[5]?`<section class="sec"><h3>${ic("book")}Example</h3><p>${e[5]}</p></section>`:""}${e[6]?`<section class="sec hook"><h3>${ic("bulb")}Remember it</h3><p>${e[6]}</p></section>`:""}`;
const stList=q=>`<ul class="stl">${q.s.map(s=>`<li><span class="tf ${s[1]?"ist":"isf"}">${s[1]?"True":"False"}</span><span>${s[0]}${s[1]||!s[2]?"":`<small>${s[2]}</small>`}</span></li>`).join("")}</ul>`;
const band=(w,sub)=>`<div class="dh" style="background:${UI.pal(w)[0]}">${UI.emblem(w)}<p><small>${sub}</small>${WEEKS[w]||""}</p></div>`;
function drawDetail(dir,force){
  const d=$("detail"),bar=$("lbar");if(!force&&!detailOn("log"))return;
  if(cur===null){page(d,`<p class="empty">${view==="known"?"Cards you mark as known appear here, and you can bring them back any time.":view==="tests"?"Every question you get wrong in a test is saved here. Answer it right later and it leaves the list.":"Nothing to show."}</p>`);put(bar,"");return}
  const es=items(),pos=es.findIndex(x=>x.id===cur),x=es[pos];let body,main;
  if(x.q){const q=x.q;body=band(q.w,`Lecture ${q.w} · ${esc(q.src)}`)+`<h2 class="dt q">${q.t}</h2>`+(q.k==="mc"?`<section class="sec good"><h3>${ic("check")}Correct answer</h3><p>${q.o[0]}</p></section>${q.ex?`<section class="sec"><h3>${ic("quote")}Why</h3><p>${q.ex}</p></section>`:""}`:`<section class="sec"><h3>${ic("tests")}Statements</h3>${stList(q)}</section>`);
    main=`<button class="cta glass" id="retry">${ic("retry")}Retry it</button>`}
  else{const e=x.e,k=known.includes(e[1]);body=band(e[0],`Lecture ${e[0]}`)+`<h2 class="dt">${e[1]}</h2>`+conceptHTML(e);
    main=`<button class="cta glass${k?" alt":""}" id="kn">${k?ic("retry")+"Bring back":ic("check")+"I know this"}</button>`}
  page(d,body,dir);
  // keep the bar's buttons in place between cards, so presses can finish their animation
  if(put(bar,`<button class="glass rb" id="prev" aria-label="Previous" ${pos<=0?"disabled":""}>${ic("back")}</button>${main}<button class="glass rb" id="next" aria-label="Next" ${pos>=es.length-1?"disabled":""}>${ic("next")}</button>`))bendBar(bar);
}
const bendBar=b=>b.querySelectorAll(".glass").forEach(x=>UI.bend(x,{rim:15,pull:36,blur:3}));
function select(id,dir){cur=id;document.querySelectorAll("#list .item").forEach(b=>{const on=b.dataset.i===String(id);b.setAttribute("aria-current",on);if(on&&dir)b.scrollIntoView({block:"nearest",behavior:UI.still()?"auto":"smooth"})});drawDetail(dir,true)}
function toggle(c){
  const es=items(),p=es.findIndex(x=>x.e&&x.e[1]===c),here=p>=0&&es[p].id===cur,nx=es[p+1]||es[p-1],was=known.includes(c);
  known=was?known.filter(x=>x!==c):[...known,c];saveAll();if(here)cur=nx?nx.id:null;
  UI.toast(was?"Back in To learn":"Marked as known",was?"retry":"check");UI.tap();
  if(tab==="log"){drawList(true);drawDetail(1);if(cur===null)UI.pop(scr("log"))}else drawTab();
}
function go(d){const es=items(),p=es.findIndex(x=>x.id===cur),n=es[p+d];if(n)select(n.id,d)}

/* ---------- flashcards: a deck you flip and throw ---------- */
let dk=null;   // {ids:[{id,e|q}], i}
const dkKey=x=>x.e?x.e[1]:x.id;
function openDeck(list){
  if(!list.length)return;dk={all:list,i:0,n:list.length};UI.cover.dismiss=closeDeck;
  UI.cover.show(`<header class="rh"><button class="glass rb" id="dx" aria-label="Close flashcards">${ic("x")}</button><div class="mid"><span class="cnt" id="dcnt"></span><div class="track" id="dtrack"></div></div><span style="width:46px"></span></header><div class="deckw" id="deck"></div><footer class="df" id="dbtn"></footer>`,"deck");
  drawDeck();
}
function closeDeck(){dk=null;UI.cover.hide();drawTab()}
function fcHTML(x,cls){
  const w=x.e?x.e[0]:x.q.w,c=UI.pal(w),q=x.q;
  const back=x.e?`<h3>${x.e[1]}</h3><p>${x.e[4]}</p>${x.e[5]?`<p><span class="kx">Example</span>${x.e[5]}</p>`:""}${x.e[6]?`<p class="hk"><span class="kx">Remember it</span>${x.e[6]}</p>`:""}`
    :q.k==="mc"?`<h3>${q.o[0]}</h3><p><span class="kx">Why</span>${q.ex}</p>`:stList(q);
  return`<div class="fc ${cls}"><div class="fi"><div class="ff fr" style="background:${c[0]}">${UI.emblem(w)}<div style="background:${c[0]}"><small>${lecName(w)}</small><b class="${x.q?"lq":""}">${x.e?x.e[1]:q.t}</b><em>${ic("flip")}Tap to flip</em></div></div><div class="ff bk">${back}</div></div></div>`;
}
const dkAt=k=>dk.all[(dk.i+k)%dk.all.length];
function drawDeck(){
  const n=dk.all.length;$("deck").innerHTML=(n>2?fcHTML(dkAt(2),"b2"):"")+(n>1?fcHTML(dkAt(1),"b1"):"")+fcHTML(dkAt(0),"top");dkBar();
}
function dkBar(){
  const n=dk.all.length,x=dkAt(0),k=x.e&&known.includes(x.e[1]);
  $("dcnt").textContent=`${dk.i+1} of ${n}`;$("dtrack").innerHTML=`<i style="flex:none;border-radius:4px;width:${(dk.i+1)/n*100}%;background:var(--tint)"></i>`;
  $("dbtn").innerHTML=`<button class="glass rb" id="dprev" aria-label="Previous card" ${n<2?"disabled":""}>${ic("back")}</button>${k?`<button class="cta alt glass" id="dflip">${ic("flip")}Flip</button>`:`<button class="cta glass" id="dknow">${ic(x.e?"check":"retry")}${x.e?"I know this":"Retry it"}</button>`}<button class="glass rb" id="dnext" aria-label="Next card" ${n<2?"disabled":""}>${ic("next")}</button>`;
}
const dkTop=()=>$("deck")&&$("deck").querySelector(".fc.top");
function dkFlip(){const c=dkTop();if(c){c.classList.toggle("flipped");UI.tap()}}
// throw the top card away and let the next one rise
function dkNext(dir=-1,vx=0,drop=false){
  const c=dkTop();if(!c||!dk)return;const n=dk.all.length;if(n<2&&!drop)return;
  c.classList.remove("top");c.style.pointerEvents="none";
  const m=new DOMMatrix(getComputedStyle(c).transform),x0=m.m41,y0=m.m42,X=dir*(innerWidth*.6+300);
  UI.anim(c,[{transform:`translate(${x0}px,${y0}px) rotate(${x0/20}deg)`},{transform:`translate(${X}px,${y0+30}px) rotate(${dir*24}deg)`}],{duration:Math.max(240,430-Math.abs(vx)*90),easing:"cubic-bezier(.3,.3,.6,1)",fill:"forwards"}).then(()=>c.remove());
  if(drop){dk.all.splice(dk.i,1);if(!dk.all.length){closeDeck();UI.toast("Deck finished");return}dk.i%=dk.all.length}else dk.i=(dk.i+1)%n;
  const D=$("deck"),b1=D.querySelector(".b1"),b2=D.querySelector(".b2");
  if(b1){b1.classList.add("top");requestAnimationFrame(()=>b1.classList.remove("b1"))}else D.insertAdjacentHTML("afterbegin",fcHTML(dkAt(0),"top"));
  if(b2){b2.classList.replace("b2","b1")}
  const m2=dk.all.length;if(m2>2)D.insertAdjacentHTML("afterbegin",fcHTML(dkAt(2),"b2"));else if(m2===2&&!D.querySelector(".b1"))D.insertAdjacentHTML("afterbegin",fcHTML(dkAt(1),"b1"));
  dkBar();
}
function dkPrev(){
  const n=dk.all.length;if(n<2)return;dk.i=(dk.i-1+n)%n;drawDeck();const c=dkTop();
  UI.anim(c,[{transform:`translate(${-innerWidth*.6-300}px,30px) rotate(-22deg)`},{transform:"none"}],{duration:620});
}
// after a quiz opened from the deck: a card that is now known, or a question that is no longer missed, leaves the deck
function dkCheck(){if(!dk)return;const x=dkAt(0);if(x.e?known.includes(x.e[1])&&!x.was:!missed.includes(x.id))dkNext(1,0,true);else dkBar()}
(()=>{let t=null;
  document.addEventListener("pointerdown",e=>{const c=e.target.closest&&e.target.closest(".fc.top");if(!c||!dk||e.button)return;t={c,x:e.clientX,y:e.clientY,id:e.pointerId,on:false,lx:e.clientX,lt:e.timeStamp,v:0,dx:0}});
  document.addEventListener("pointermove",e=>{if(!t||e.pointerId!==t.id)return;const dx=e.clientX-t.x,dy=e.clientY-t.y;
    if(!t.on){if(Math.hypot(dx,dy)<8)return;t.on=true;t.c.style.transition="none";try{t.c.setPointerCapture(t.id)}catch(x){}if(t.sp)t.sp.stop()}
    t.v=.7*(e.clientX-t.lx)/Math.max(1,e.timeStamp-t.lt)+.3*t.v;t.lx=e.clientX;t.lt=e.timeStamp;t.dx=dx;t.c.style.transform=`translate(${dx}px,${dy*.45}px) rotate(${dx/20}deg)`;t.dy=dy*.45});
  const end=e=>{if(!t||e.pointerId!==t.id)return;const s=t;t=null;
    if(!s.on){if(e.type==="pointerup"&&!e.target.closest("a"))dkFlip();return}
    if(dk&&dk.all.length>1&&e.type==="pointerup"&&(Math.abs(s.dx)>100||Math.abs(s.v)>.55&&Math.abs(s.dx)>24)){UI.tap();dkNext(Math.sign(s.dx),s.v);return}
    UI.spring({from:1,to:0,k:240,c:20,eps:.002,v:0,set:p=>{s.c.style.transform=p?`translate(${s.dx*p}px,${s.dy*p}px) rotate(${s.dx*p/20}deg)`:""},done:()=>{s.c.style.transition=""}})};
  document.addEventListener("pointerup",end);document.addEventListener("pointercancel",end);
})();

/* ---------- quiz sheet (prove a concept, or retry one missed question) ---------- */
let mq=null;
function openModal(kind,key){
  const qs=kind==="concept"?conceptQs(key):[getQ(key)];
  mq={kind,key,k:0,its:qs.map(item)};UI.sheet.dismiss=closeModal;drawM();
}
function closeModal(){const redo=mq&&mq.kind==="retry"&&mq.k>=mq.its.length;mq=null;UI.sheet.hide();if(dk)dkCheck();else if(redo){drawTab();if(tab==="log"&&cur===null)UI.pop(scr("log"))}const k=$("kn")||$("retry");k&&k.focus({preventScroll:true})}
const pipsHTML=()=>`<span class="pips">${mq.its.map((it,i)=>`<i class="${!it.chk?(i===mq.k?"cur":""):isOk(it)?"ok":"bad"}"></i>`).join("")}</span>`;
function drawM(){
  const n=mq.its.length,title=mq.kind==="concept"?mq.key:"Retry";
  if(mq.k>=n){
    const r=mq.its.filter(isOk).length,pass=r===n;let h;
    if(mq.kind==="concept")h=`<div class="mt"><h2>${title}</h2>${xBtn("qclose")}</div><p class="big" id="mq">${r}/${n}</p><p class="cen">${pass?"All correct. You can move it to Known.":"Not yet. It stays in To learn so you can review it first."}</p>${pass?"":`<ul class="ml" style="margin-top:16px">${mq.its.filter(it=>!isOk(it)).map(it=>`<li>${it.q.t}<br><em>${it.q.o[0]}</em></li>`).join("")}</ul>`}<div class="mf">${pass?`<button class="btn pri" id="qmark">${ic("check")}Mark as known</button>`:`<button class="btn" id="qclose2">Back to the card</button><button class="btn pri" id="qretry">Try again</button>`}</div>`;
    else h=`<div class="mt"><h2 id="mq">${pass?"Got it":"Not yet"}</h2>${xBtn("qclose")}</div><p class="muted">${pass?"It leaves your missed list.":"It stays in your missed list, with the right answer."}</p><div class="mf"><button class="btn pri" id="qclose2">Done</button></div>`;
    sheetShow(h);if(pass){UI.confetti();UI.tap()}$("modal").querySelector(".pri").focus({preventScroll:true});return;
  }
  const it=mq.its[mq.k];
  sheetShow(`<div class="mt"><h2 style="font-size:17px;letter-spacing:0">${mq.kind==="concept"?title:lecName(it.q.w)}</h2>${pipsHTML()}${xBtn("qcancel")}</div>${qHTML(it,"mq")}<div class="fb" id="qfb"></div><div class="mf" id="qmf">${it.q.k==="tf"?`<button class="btn pri" id="qcheck" ${it.a.length?"":"disabled"}>Check</button>`:""}</div>`);
  if(it.chk)paintM(false);
}
function paintM(live){ // the answer is in: colour the options, explain, offer the next step
  const it=mq.its[mq.k],m=$("modal");
  const f=()=>{reveal(m,it,live);m.querySelector(".pips").outerHTML=pipsHTML();$("qfb").innerHTML=fbHTML(it);$("qmf").innerHTML=`<button class="btn pri" id="qnext">${mq.k===mq.its.length-1?"See result":"Next"}</button>`};
  live?grow(m,f):f();UI.tap();$("qnext").focus({preventScroll:true});
}
function finishModal(){if(mq.kind==="retry"){mq.its.forEach(record);saveAll();sumLine()}}
// mark or unmark a false statement without redrawing
function pickTF(root,it,el,btn){const k=+el.dataset.s,on=it.a.includes(k);el.setAttribute("aria-pressed",on);const i=it.ord.indexOf(k);el.querySelector(".mk").innerHTML=on?cross:i+1;const b=$(btn);if(b)b.disabled=!it.a.length;UI.tap()}

/* ---------- Tests ---------- */
let tsel=ld("cp-tsel","drill"),tview="intro";  // intro | run (the full-screen cover)
if(tsel!=="drill"&&!TESTS.some(t=>t.id===tsel))tsel="drill";
const drillL=()=>toLearn().filter(e=>QZ[e[1]]);
const drillN=()=>{const m=missed.length,n=drillL().length;return Math.min(Math.max(20,m),m+n)};
function drillItems(){
  const m=shuf(missed).map(getQ).filter(Boolean);
  const c=shuf(drillL().map(e=>shuf(conceptQs(e[1]))[0]));
  return [...m,...c].slice(0,Math.max(20,m.length)).map(item);
}
const tinfo=id=>id==="drill"?{id,title:"Mistakes drill",sub:"Your missed test questions plus one question for each concept you're still learning. Built fresh every time",type:"mix"}:TESTS.find(t=>t.id===id);
function lastScore(id){const h=hist(id);return h.length?h[h.length-1]:null}
const isLive=id=>!!(run&&run.id===id&&!run.done);
const scoreRing=(id,size=50)=>{const l=lastScore(id),p=l?l.s/l.n:null;return isLive(id)?UI.ring(run.its.filter(answered).length/run.its.length,size,5,ic("play")):UI.ring(p,size,5,l?Math.round(p*100):"–",p===null?"":p>=.8?"ok":p<.6?"lo":"")};
const DART='<svg class="dart" viewBox="0 0 100 100" aria-hidden="true"><circle class="e1" cx="50" cy="50" r="46" fill="#b8341c"/><circle class="e2" cx="50" cy="50" r="33" fill="#ffd3a8"/><circle class="e2" cx="50" cy="50" r="20" fill="#d8472b"/><circle class="e3" cx="50" cy="50" r="8.500" fill="#fff"/></svg>';
function drawT(dir){
  sumLine();
  const nL=drillL().length,n0=drillN();
  put($("tlist"),`<button class="drill press" data-t="drill">${DART}<span><b>Mistakes drill</b><small>${n0?`${missed.length} missed question${missed.length===1?"":"s"} and ${nL} concept${nL===1?"":"s"} to learn`:"Nothing to drill yet. Take a test first."}</small><i class="chip glass" style="font-style:normal">${ic(isLive("drill")?"play":"bolt")}${isLive("drill")?"Continue":n0?`${n0} questions`:"Empty"}</i></span></button>
  <h2 class="st">Practice tests</h2><div class="list">${TESTS.map((t,i)=>{const l=lastScore(t.id);return`<button class="item" style="--i:${i+1}" data-t="${t.id}">${scoreRing(t.id)}<span><b>${esc(t.title)}</b><small>${isLive(t.id)?`In progress, ${run.its.filter(answered).length} of ${run.its.length}`:l?`Last ${l.s}/${l.n} · ${l.d}`:`${t.Q.length} questions · not taken yet`}</small></span>${ic("next")}</button>`}).join("")}</div>`);
  $("tlist").querySelectorAll(".item").forEach(b=>b.setAttribute("aria-current",b.dataset.t===tsel));
  if(!dir&&!detailOn("tests"))return;
  const T=tinfo(tsel),h=hist(tsel),n=tsel==="drill"?n0:T.Q.length,best=h.length?Math.max(...h.map(x=>x.s/x.n)):null,mine=isLive(tsel),other=run&&!run.done&&!mine;
  const w=tsel==="drill"?null:UI.hash(T.id+sub)%12;
  page($("tdetail"),`${w===null?`<div class="dh" style="background:#d8472b"><span class="emb">${DART.replace('class="dart"',"")}</span><p><small>${n} questions</small>From your mistakes</p></div>`:`<div class="dh" style="background:${UI.pal(w)[0]}">${UI.emblem(w)}<p><small>${n} questions</small>${T.type==="tf"?"True or false":"Multiple choice"}</p></div>`}
  <h2 class="dt">${esc(T.title)}</h2><p class="lead">${esc(T.sub)}.</p>
  <div class="facts"><div><b>${n}</b><small>questions</small></div><div><b>${best===null?"–":Math.round(best*100)+"%"}</b><small>best score</small></div><div><b>${h.length}</b><small>time${h.length===1?"":"s"} taken</small></div></div>
  ${h.length?`<section class="sec"><h3>${ic("stats")}Your scores</h3><div class="hbars">${h.slice(-6).map((x,i)=>`<div title="${x.old?"Before the app":x.d}"><span>${x.s}/${x.n}</span><i style="height:${Math.max(5,x.s/x.n*70)}%;--i:${i}"></i><small>${x.d.slice(8)}.${+x.d.slice(5,7)}.</small></div>`).join("")}</div></section>`:""}
  <section class="sec hook"><h3>${ic("bulb")}Wrong answers are saved</h3><p>Every question you miss goes to <b>Cards → Missed</b> with the right answer. Get it right later, in any test or with Retry, and it leaves the list.</p></section>
  ${other?`<p class="muted" style="padding:4px 6px">Starting replaces your unfinished “${esc(run.title)}”.</p>`:""}`,dir);
  if(put($("tbar"),mine?`<button class="cta alt glass" id="tstart">Start over</button><button class="cta glass" id="tresume">${ic("play")}Continue ${run.its.filter(answered).length}/${run.its.length}</button>`:`<button class="cta glass" id="tstart" ${n?"":"disabled"}>${n?ic("play")+"Start":"Nothing to drill yet"}</button>`))bendBar($("tbar"));
}
function pickTest(id){tsel=id;sv("cp-tsel",id);drawT(1);UI.push(scr("tests"))}
function startRun(id){
  const T=tinfo(id);tsel=id;sv("cp-tsel",id);
  const its=id==="drill"?drillItems():T.Q.map((_,i)=>item(getQ(id+":"+i)));if(!its.length)return;
  run={id,title:T.title,its,cur:0,done:false};saveAll();openRun();
}
function openRun(){
  if(!run)return;tsel=run.id;sv("cp-tsel",tsel);tview="run";UI.cover.dismiss=closeRun;
  UI.cover.show(`<header class="rh"><button class="glass rb" id="rx" aria-label="Close, progress is saved">${ic("x")}</button><div class="mid"><span>${esc(run.title)} <span class="cnt" id="rcnt" style="color:var(--mute)"></span></span><div class="track" id="rtrack"></div></div><button class="glass rb" id="rmap" aria-label="All questions">${ic("grid")}</button></header><div class="rs" id="rs"></div><footer class="rf" id="rf"><div class="panel glass"><div class="fb" id="rfb"></div><div class="rnav" id="rnav"></div></div></footer>`,"run");
  if(run.done)drawResults();else drawRun(0);
}
function closeRun(){tview="intro";UI.cover.hide();drawTab()}
const nextOpen=()=>{const n=run.its.findIndex((x,i)=>i>run.cur&&!x.chk);return n>=0?n:run.its.findIndex((x,i)=>i!==run.cur&&!x.chk)};
function drawRun(dir=0){
  if(run.done){drawResults();return}
  const it=run.its[run.cur],rs=$("rs"),old=rs.lastElementChild;
  const p=document.createElement("div");p.className="qp";p.innerHTML=`<div>${lecTag(it.q.w)}${qHTML(it)}</div>`;rs.appendChild(p);
  if(it.chk)reveal(p,it,false);
  if(old){old.style.pointerEvents="none";old.setAttribute("aria-hidden","true");if(dir)UI.anim(old,[{transform:"none",opacity:1},{transform:`translateX(${-dir*34}%) scale(.96)`,opacity:0}],{duration:360}).then(()=>old.remove());else old.remove()}
  if(dir)UI.anim(p,[{transform:`translateX(${dir*62}%)`,opacity:.2},{transform:"none",opacity:1}],{duration:560});
  runBar(false);
}
function runBar(live){
  const n=run.its.length,it=run.its[run.cur],na=run.its.filter(answered).length;
  $("rcnt").textContent=`${run.cur+1}/${n}`;
  $("rtrack").innerHTML=run.its.map((x,i)=>`<i class="${x.chk?(isOk(x)?"ok":"bad"):i===run.cur?"cur":""}"></i>`).join("");
  const pn=$("rf").firstElementChild,f=()=>{
    $("rfb").innerHTML=it.chk?fbHTML(it):"";
    $("rnav").innerHTML=`<button class="btn" id="tprev" aria-label="Previous question" ${run.cur?"":"disabled"}>${ic("back")}</button>`+(it.chk?na===n?`<button class="btn pri" id="tfin">See results</button>`:`<button class="btn pri" id="tnext">Next</button>`
      :it.q.k==="tf"?`<button class="btn pri" id="tcheck" ${it.a.length?"":"disabled"}>Check</button>`:nextOpen()>=0?`<button class="btn" id="tskip" style="flex:1">Skip for now</button>`:`<span></span>`)};
  live?grow(pn,f):f();
  const p=$("rs").lastElementChild;if(p)p.style.paddingBottom=$("rf").offsetHeight+22+"px";
}
function answerRun(){ // the current question was just answered
  const it=run.its[run.cur],p=$("rs").lastElementChild;reveal(p,it,true);runBar(true);UI.tap();saveAll();
  const b=$("tnext")||$("tfin");b&&b.focus({preventScroll:true});
  const w=p.querySelector(".wrong,.right,.miss");w&&w.scrollIntoView({block:"nearest",behavior:"smooth"});
}
function jump(i){if(i<0||i===run.cur)return;const d=i>run.cur?1:-1;run.cur=i;saveAll();drawRun(d)}
function openMap(){
  gm={kind:"map"};UI.sheet.dismiss=closeGm;
  sheetShow(`<div class="mt"><h2 id="mq">Questions</h2>${xBtn("gclose")}</div><p class="muted">${run.its.filter(answered).length} of ${run.its.length} answered. Tap a number to jump there.</p><div class="qmap">${run.its.map((x,i)=>`<button class="${x.chk?isOk(x)?"ok":"bad":""}${i===run.cur?" cur":""}" data-p="${i}" aria-label="Question ${i+1}${x.chk?isOk(x)?", right":", wrong":""}">${i+1}</button>`).join("")}</div>`);
}
function drawResults(){
  const its=run.its,n=its.length,r=its.filter(isOk).length,p=r/n,wrong=its.filter(x=>!isOk(x));
  const wks=[...new Set(its.map(x=>x.q.w))].sort((a,b)=>a-b);
  const rows=wks.map((w,i)=>{const xs=its.filter(x=>x.q.w===w),k=xs.filter(isOk).length;return lrow(w,k/xs.length,`${k}/${xs.length}`,"",i)}).join("");
  const ml=wrong.map(x=>`<li><small>${lecName(x.q.w)}</small>${x.q.t}<br>${x.q.k==="mc"?`<em>${x.q.o[0]}</em>`:x.q.s.filter(s=>!s[1]).map(s=>`False: ${s[0]}<br><em>${s[2]}</em>`).join("<br>")}</li>`).join("");
  const added=wrong.filter(x=>x.q.ref).length,shaky=[...new Set(wrong.filter(x=>x.q.concept).map(x=>x.q.concept))];
  const h=hist(run.id),prev=h.length>1?h[h.length-2]:null,df=prev?Math.round((p-prev.s/prev.n)*100):null;
  $("rcnt").textContent="results";$("rtrack").innerHTML=its.map(x=>`<i class="${isOk(x)?"ok":"bad"}"></i>`).join("");$("rmap").style.visibility="hidden";
  $("rf").hidden=true;
  $("rs").innerHTML=`<div class="qp"><div><div class="res">${UI.ring(p,190,17,`<span><span data-n="${Math.round(p*100)}" data-s="%">${Math.round(p*100)}%</span><small>${r} of ${n}</small></span>`,p>=.8?"ok":p<.6?"lo":"")}
  <h2>${p===1?"Every single one":p>=.8?"Strong round":p>=.6?"Getting there":"Good thing this was practice"}</h2>
  <p>${df===null?"":df===0?"Same score as last time. ":`${Math.abs(df)} points ${df>0?"better":"lower"} than last time. `}${added?`<b>${added}</b> question${added===1?" is":"s are"} saved under Missed in Cards.`:"Nothing new for your missed list."}${shaky.length?` Still shaky: ${shaky.map(esc).join(", ")}.`:""}</p>
  <div class="btns"><button class="btn pri" id="tagain">${ic("retry")}Retake</button>${added?`<button class="btn" id="tgolog">Open missed</button>`:""}<button class="btn" id="tcopy">${ic("copy")}Copy</button></div><p class="msg" id="tcmsg" aria-live="polite"></p></div>
  <section class="card" style="margin-bottom:14px"><div class="hd" style="margin-bottom:6px">By lecture</div>${rows}</section>${ml?`<section class="card"><div class="hd" style="margin-bottom:12px">What you missed</div><ul class="ml">${ml}</ul></section>`:""}</div></div>`;
  UI.enter($("rs"));if(p>=.8)UI.confetti();
}
function finishRun(){
  run.done=true;run.its.forEach(record);
  (scores[run.id]=scores[run.id]||[]).push({d:today(),s:run.its.filter(isOk).length,n:run.its.length});
  saveAll();drawResults();sumLine();
}
function summary(){
  const its=run.its,wks=[...new Set(its.map(x=>x.q.w))].sort((a,b)=>a-b);
  const lines=wks.map(w=>{const xs=its.filter(x=>x.q.w===w);return`L${w} ${WEEKS[w]}: ${xs.filter(isOk).length}/${xs.length}`});
  const m=its.filter(x=>!isOk(x)).map(x=>`- L${x.q.w}: ${strip(x.q.t)}`);
  return`${run.title} results: ${its.filter(isOk).length}/${its.length}\n${lines.join("\n")}${m.length?"\nMissed:\n"+m.join("\n"):""}`;
}

/* ---------- Stats ---------- */
// results from before this app existed (taken as separate pages)
const PAST={diag:[{d:"2026-12-06",s:15,n:30,old:1}],w25a:[{d:"2026-12-06",s:20,n:24,old:1}],w25b:[{d:"2026-12-06",s:16,n:24,old:1}]};
const hist=id=>scores[id]||[];
const imported=()=>Object.values(scores).some(h=>h.some(x=>x.old));
function mastery(){
  const last={};alog.forEach(a=>{if(a.r)last[a.r]=a.ok});
  const allQ=[];TESTS.forEach(T=>T.Q.forEach((q,i)=>allQ.push({r:T.id+":"+i,w:q[0]})));
  return Object.keys(WEEKS).map(Number).map(w=>{
    const cs=L().filter(e=>e[0]===w),ck=cs.filter(e=>known.includes(e[1])).length;
    const qs=allQ.filter(q=>q.w===w),qm=qs.filter(q=>last[q.r]===true&&!missed.includes(q.r)).length;
    return{w,ct:cs.length,ck,qt:qs.length,qm,tot:cs.length+qs.length,got:ck+qm};
  });
}
const pct=(a,b)=>b?Math.round(a/b*100):0;
// a lecture (or a person) with a bar: p is 0..1 or null, hi/lo colour it
const lrow=(w,p,v,sub,i,cls)=>`<div class="srow ${cls??(p===null?"":p>=.8?"hi":p<.6?"lo":"")}">${UI.emblem(w)}<b>${WEEKS[w]||"Lecture "+w}</b><span class="v">${v}</span><div class="rb2"><i style="width:${Math.max(0,(p||0)*100)}%;--i:${i}"></i></div>${sub?`<small>${sub}</small>`:""}</div>`;
// owner only: how everyone else is doing
function othersBox(){
  const E=sync.everyone();
  const rows=E.map((x,i)=>{const acc=x.n?pct(x.ok,x.n):null,T=x.lastT&&tinfo(x.lastT.id);
    return`<div class="orow"><div class="srow ${acc===null?"":acc>=80?"hi":acc<60?"lo":""}">${avatar(x.name).replace('class="av"','class="av" ').replace("style=\"","style=\"grid-row:span 2;")}<b>${esc(x.name)}</b><span class="v">${acc===null?"–":acc+"%"}</span><div class="rb2"><i style="width:${acc||0}%;--i:${i}"></i></div>
    <small>${x.n?`${x.n} answers · `:"No answers yet · "}${x.tests} test${x.tests===1?"":"s"} finished${T?` · last: ${esc(T.title)} ${+x.lastT.s||0}/${+x.lastT.n||0}`:""} · ${x.missed} open mistake${x.missed===1?"":"s"}${x.known?` · ${x.known} known`:""}${x.lastDay?` · active ${esc(x.lastDay)}`:""}</small></div></div>`}).join("");
  return`<section class="box card rise"><h3>Everyone's progress</h3>${rows||`<p class="muted">No other profiles yet. Friends add theirs with the profile button.</p>`}<p class="muted foot">${sync.on()?"Live from the shared database.":"From this browser only. Friends' progress on their own devices shows up once sync works."} Only you see this.</p></section>`;
}
function drawS(){
  sumLine();
  const n=alog.length,ok=alog.filter(a=>a.ok).length,nk=L().filter(e=>known.includes(e[1])).length;
  const runs=Object.values(scores).reduce((a,h)=>a+h.length,0),days=new Set(alog.map(a=>a.d)),streak=streakN();
  const M=mastery(),mt=M.reduce((a,x)=>a+x.tot,0),mg=M.reduce((a,x)=>a+x.got,0),qT=M.reduce((a,x)=>a+x.qt,0),qM=M.reduce((a,x)=>a+x.qm,0),mp=pct(mg,mt);
  const num=(v,s="")=>`<b data-n="${v}" data-s="${s}">${v}${s}</b>`,tile=(l,v,s,i)=>`<div class="stt rise" style="--i:${i}"><small>${l}</small>${v}<span>${s}</span></div>`;
  const tiles=`<div class="stt mast rise">${UI.ring(mg/Math.max(1,mt),104,12,`<span data-n="${mp}" data-s="%">${mp}%</span>`)}<div><b>Mastered</b><span>${mg} of ${mt} cards and questions</span></div></div>`
    +tile("Accuracy",n?num(pct(ok,n),"%"):"<b>–</b>",`${ok} right, ${n-ok} wrong`,1)+tile("Answers",num(n),`on ${days.size} day${days.size===1?"":"s"}`,2)
    +tile("Cards known",num(nk),`of ${L().length}`,3)+tile("Questions mastered",num(qM),`of ${qT}`,4)+tile("Missed, still open",num(missed.length),"waiting in Cards",5)+tile("Tests finished",num(runs),`${streak}-day streak`,6);
  const wk=Object.keys(WEEKS).map(Number).map(w=>{const xs=alog.filter(a=>a.w===w),k=xs.filter(a=>a.ok).length;return{w,n:xs.length,k,p:xs.length?k/xs.length:null}});
  const weak=wk.filter(x=>x.n>=3).sort((a,b)=>a.p-b.p).slice(0,3).filter(x=>x.p<.8);
  const dd=[];for(let i=13;i>=0;i--){const d=new Date();d.setDate(d.getDate()-i);const s=ymd(d),xs=alog.filter(a=>a.d===s);dd.push({lab:d.getDate()+"."+(d.getMonth()+1)+".",n:xs.length,k:xs.filter(a=>a.ok).length})}
  const mx=Math.max(1,...dd.map(x=>x.n));
  const th=["drill",...TESTS.map(t=>t.id)].map(id=>{const h=hist(id),T=tinfo(id);if(!h.length)return`<div class="trow"><span><b>${esc(T.title)}</b><br><span class="muted">not taken yet</span></span><span></span>${UI.ring(null,46,5,"–")}</div>`;
    const best=Math.max(...h.map(x=>x.s/x.n));
    return`<div class="trow"><span><b>${esc(T.title)}</b><br><span class="muted">${h.length} attempt${h.length>1?"s":""} · best ${Math.round(best*100)}%</span></span><span class="th" aria-label="Score history">${h.slice(-8).map(x=>`<i style="height:${Math.max(8,x.s/x.n*100)}%" title="${x.d}: ${x.s}/${x.n}${x.old?" (before the app)":""}"></i>`).join("")}</span>${scoreRing(id,46)}</div>`}).join("");
  const cnt={};alog.filter(a=>!a.ok&&a.r).forEach(a=>cnt[a.r]=(cnt[a.r]||0)+1);
  const top=Object.entries(cnt).filter(([r])=>getQ(r)).sort((a,b)=>b[1]-a[1]).slice(0,6);
  const cc={};alog.filter(a=>!a.ok&&a.c).forEach(a=>cc[a.c]=(cc[a.c]||0)+1);
  const topc=Object.entries(cc).sort((a,b)=>b[1]-a[1]).slice(0,6);
  put($("sapp"),`<div class="wrap"><h1 class="lt" style="margin:0">Stats</h1><div class="tiles">${tiles}</div>
  ${n?"":`<p class="muted">Every answer in a test, the drill, a retry or a card quiz counts from now on.</p>`}
  <section class="box card rise" style="--i:4"><h3>Last 14 days</h3><div class="cols">${dd.map((x,i)=>`<div title="${x.lab}: ${x.n} answers, ${x.k} right"><i style="height:${x.n?Math.max(6,x.n/mx*100):0}%;--i:${i}"></i></div>`).join("")}</div><div class="cx">${dd.map(x=>`<span>${x.lab}</span>`).join("")}</div><p class="muted">${dd.reduce((a,x)=>a+x.n,0)} answers, ${dd[13].n} of them today.</p></section>
  ${isOwner(pid)?othersBox():""}
  <div class="two"><section class="box card"><h3>Mastery by lecture</h3>${M.map((x,i)=>lrow(x.w,x.tot?x.got/x.tot:0,pct(x.got,x.tot)+"%",`${x.ck}/${x.ct} cards · ${x.qm}/${x.qt} questions`,i,x.tot&&x.got/x.tot>=.8?"hi":"")).join("")}<p class="muted foot">Cards you've marked as known, plus questions whose last answer was right. Green is 80% or more.</p></section>
  <section class="box card"><h3>Accuracy by lecture</h3>${wk.map((x,i)=>lrow(x.w,x.p,x.n?pct(x.k,x.n)+"%":"–",x.n?`${x.k} of ${x.n} right`:"no answers yet",i)).join("")}<p class="muted foot">${weak.length?`Weakest: ${weak.map(x=>`${WEEKS[x.w]} (${pct(x.k,x.n)}%)`).join(", ")}. `:""}Red is under 60%.</p></section>
  <section class="box card"><h3>Test scores</h3>${th}</section>
  <section class="box card"><h3>Most missed</h3>${top.length||topc.length?`<ul class="ql">${top.map(([r,c])=>`<li><span>${getQ(r).t}</span><span>${c}×</span></li>`).join("")}${topc.map(([c,k])=>`<li><span>Card quiz: ${esc(c)}</span><span>${k}×</span></li>`).join("")}</ul>`:`<p class="muted">Nothing missed yet.</p>`}</section></div>
  ${sub!==BASE||imported()||!L().length?"":`<section class="box card"><h3>Earlier results</h3><p class="muted">Took the tests before this app existed? Add those scores to your history: Diagnostic 15/30, Weeks 2–5 test 20/24 and round 2 16/24 (6 Dec).</p><div class="btns" style="margin-top:14px"><button class="btn sm" id="simport">Add my earlier scores</button></div></section>`}
  <div class="btns"><button class="btn sm txt del" id="sreset">${ic("trash")}Reset stats</button></div></div>`);
}

/* ---------- Notes: only what you don't know yet ----------
   Concepts still in "To learn" + questions in "Missed", grouped by lecture. They drop out as you learn them. */
let nopt=Object.assign({c:true,q:true,w:"all"},ld("cp-notes",{}));
const txt=h=>new DOMParser().parseFromString(String(h).replace(/<br\s*\/?>/gi," "),"text/html").body.textContent.replace(/\s+/g," ").trim();
function notesData(){
  const cs=toLearn(),qs=missed.map(getQ).filter(Boolean);
  const ws=[...new Set([...cs.map(e=>e[0]),...qs.map(q=>q.w)])].sort((a,b)=>a-b);
  const w=nopt.w!=="all"&&ws.includes(+nopt.w)?+nopt.w:null;
  const gs=ws.filter(x=>w===null||x===w).map(x=>({w:x,cs:nopt.c?cs.filter(e=>e[0]===x):[],qs:nopt.q?qs.filter(q=>q.w===x):[]})).filter(g=>g.cs.length||g.qs.length);
  return{cs,qs,ws,w,gs,nc:gs.reduce((a,g)=>a+g.cs.length,0),nq:gs.reduce((a,g)=>a+g.qs.length,0)};
}
const falseS=q=>q.s.filter(s=>!s[1]);
function drawN(){
  sumLine();
  const D=notesData(),off=D.gs.length?"":"disabled";
  const tools=`<div class="ntools"><div class="row"><label class="chk"><input type="checkbox" id="nc" ${nopt.c?"checked":""}><i>${ic("check")}</i>Cards to learn <b>${D.cs.length}</b></label><label class="chk"><input type="checkbox" id="nq" ${nopt.q?"checked":""}><i>${ic("check")}</i>Missed <b>${D.qs.length}</b></label>
  <span class="sel"><select id="nw" aria-label="Lecture"><option value="all">All lectures</option>${D.ws.map(w=>`<option value="${w}" ${D.w===w?"selected":""}>${w} · ${WEEKS[w]||""}</option>`).join("")}</select></span></div>
  <div class="row"><button class="pill" id="nprint" ${off}>${ic("print")}Print or PDF</button><button class="btn sm" style="background:var(--card);min-height:40px" id="ndl" ${off}>${ic("download")}Download</button><button class="btn sm" style="background:var(--card);min-height:40px" id="ncopy" ${off}>${ic("copy")}Copy</button></div><p class="muted" id="nmsg" aria-live="polite"></p></div>`;
  const con=e=>`<div class="nc"><h4>${e[1]}</h4><p>${e[4]}</p>${e[5]?`<p><span class="nk">Example</span>${e[5]}</p>`:""}${e[6]?`<p class="nh"><span class="nk">Remember it</span>${e[6]}</p>`:""}</div>`;
  const que=q=>q.k==="mc"?`<div class="nq"><p class="nqq"><span class="nk">Missed</span>${q.t}</p><p class="na">${q.o[0]}</p>${q.ex?`<p class="nx">${q.ex}</p>`:""}</div>`
    :`<div class="nq"><p class="nqq"><span class="nk">Missed</span>${q.t}</p><ul class="nf">${falseS(q).map(s=>`<li><s>${s[0]}</s>${s[2]?`<span class="na">${s[2]}</span>`:""}</li>`).join("")}</ul><p class="nx">${falseS(q).length===1?"That one is false; the rest are true.":"Those are false; the rest are true."}</p></div>`;
  const body=D.gs.map(g=>`<section class="nl"><h3>${UI.emblem(g.w)}<span>${lecName(g.w)}</span></h3>${g.cs.map(con).join("")}${g.qs.map(que).join("")}</section>`).join("");
  const empty=!D.cs.length&&!D.qs.length?(L().length?"Nothing left to note: every card is marked as known and no question is missed. Well done.":"Nothing to note yet. Take a test: every question you get wrong shows up here with the right answer.")
    :"Nothing selected. Tick cards or missed questions above.";
  if(!put($("napp"),`<div class="wrap" style="max-width:860px;gap:20px"><h1 class="lt" style="margin:0">Notes</h1>${tools}<article class="card nsheet rise"><p class="date">${esc(subjName())} · ${today()}</p><h2>What I still need to learn</h2>
  <p class="muted">${D.gs.length?`${D.nc} card${D.nc===1?"":"s"} and ${D.nq} missed question${D.nq===1?"":"s"}${D.w!==null?`, lecture ${D.w} only`:""}. `:""}Mark a card as known or answer a question right, and it leaves these notes.</p>
  ${body||`<p class="empty">${empty}</p>`}</article></div>`))$("nmsg").textContent="";
}
function notesText(){
  const D=notesData(),o=[`# What I still need to learn: ${txt(subjName())}`,`${today()} · ${D.nc} concepts · ${D.nq} missed questions`];
  D.gs.forEach(g=>{o.push("",`## Lecture ${g.w}: ${txt(WEEKS[g.w]||"")}`);
    g.cs.forEach(e=>{o.push("",`### ${txt(e[1])}`,txt(e[4]));if(e[5])o.push(`- Example: ${txt(e[5])}`);if(e[6])o.push(`- Remember it: ${txt(e[6])}`)});
    g.qs.forEach(q=>{o.push("",`**Missed question:** ${txt(q.t)}`);
      if(q.k==="mc"){o.push(`- Answer: ${txt(q.o[0])}`);if(q.ex)o.push(`- Why: ${txt(q.ex)}`)}
      else{falseS(q).forEach(s=>o.push(`- False: ${txt(s[0])}${s[2]?` → ${txt(s[2])}`:""}`));o.push("- The other statements are true.")}});
  });
  return o.join("\n")+"\n";
}
function notesMsg(t){const m=$("nmsg");if(m)m.textContent=t}
function downloadNotes(){
  const a=document.createElement("a");a.href=URL.createObjectURL(new Blob([notesText()],{type:"text/markdown"}));
  a.download=`Notes - ${txt(subjName()).replace(/[\\/:*?"<>|]/g,"")} - ${today()}.md`;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
  notesMsg("Downloaded. Open it in any text editor, Notion or Obsidian.");UI.toast("Notes downloaded","download");
}
// copy, or show the text to copy by hand when the browser blocks it
function copyText(t,msg,label){navigator.clipboard.writeText(t).then(()=>UI.toast(label||"Copied","copy"),()=>{msg.textContent="Copy was blocked. Select and copy this instead:";const pre=document.createElement("pre");pre.style.cssText="white-space:pre-wrap;text-align:left;user-select:text;-webkit-user-select:text";pre.textContent=t;msg.after(pre)})}
document.addEventListener("change",ev=>{
  const id=ev.target.id;
  if(id==="sort"||id==="lec"){if(id==="lec")lf=ev.target.value;cur=null;drawList(true);drawDetail();return}
  if(!["nc","nq","nw"].includes(id))return;
  if(id==="nc")nopt.c=ev.target.checked;if(id==="nq")nopt.q=ev.target.checked;if(id==="nw")nopt.w=ev.target.value;
  sv("cp-notes",nopt);
  if(id==="nw"){drawN();return}
  // let the tick finish its animation before the sheet below is rebuilt
  setTimeout(()=>{if(tab==="notes"){drawN();const el=$(id);el&&el.focus({preventScroll:true})}},UI.still()?0:200);
});

/* ---------- appearance (this device only) ---------- */
let theme=ld("cp-theme","auto");
function setTheme(t){theme=t;sv("cp-theme",t);const r=document.documentElement;if(t==="auto")delete r.dataset.theme;else r.dataset.theme=t;
  document.querySelectorAll('meta[name="theme-color"]').forEach((m,i)=>{m.content=(t==="auto"?i===1:t==="dark")?"#06070c":"#eef0f6"})}
setTheme(theme);

/* ---------- events ---------- */
function pick(it,el,src){
  if(it.chk)return false;
  if(it.q.k==="mc"){it.a=+el.dataset.o;it.chk=true;logAns(it,src);return true}
  const k=+el.dataset.s,x=it.a.indexOf(k);x>=0?it.a.splice(x,1):it.a.push(k);return true;
}
document.addEventListener("click",ev=>{
  if(!ev.target.closest||ev.target.closest("#hap"))return;
  const btn=ev.target.closest("button"),onOv=ev.target.id==="ov";
  // sheets first: they sit on top of everything
  if(gm){
    if(onOv){closeGm();return}
    if(!btn)return;
    if(btn.dataset.p!==undefined){const i=+btn.dataset.p;closeGm();jump(i);return}
    if(btn.id==="gclose")closeGm();
    if(btn.id==="gdeck"){const w=gm.w,all=[...items("learn",true),...items("known",true)].filter(x=>x.e[0]===w);closeGm();openDeck(all)}
    if(btn.id==="gcards"){const w=gm.w;closeGm();lf=String(w);view=toLearn().some(e=>e[0]===w)?"learn":missed.some(r=>getQ(r).w===w)?"tests":"known";cur=null;$("q").value="";setTab("log")}
    return;
  }
  if(sm){
    if(onOv){closeSub();return}
    if(!btn)return;if(btn.dataset.sid){pickSubject(btn.dataset.sid);return}
    if(btn.id==="sclose")closeSub();
    if(btn.id==="scopy")copyPrompt();
    if(btn.id==="sdl")downloadPrompt();
    if(btn.id==="sup")$("sfile").click();
    if(btn.id==="spaste"){smPaste=!smPaste;drawSub();if(smPaste)$("stext").focus()}
    if(btn.id==="sdel")removeSubject(btn);
    return;
  }
  if(pm){
    if(onOv){closeProf();return}
    if(!btn)return;if(btn.dataset.pid){pickProfile(btn.dataset.pid);return}
    if(btn.dataset.th){setTheme(btn.dataset.th);$("modal").querySelectorAll("[data-th]").forEach(b=>b.setAttribute("aria-pressed",b.dataset.th===theme));thTo(true);return}
    if(btn.id==="pclose")closeProf();
    if(btn.id==="pback"){pwFor=null;pf=null;drawP()}
    if(btn.id==="paddb"){pf="add";drawP()}
    if(btn.id==="prenb"){pf="ren";drawP()}
    if(btn.id==="pchg"){pf="pw";drawP()}
    if(btn.id==="pwrm")savePassword(true);
    if(btn.id==="pdel")deleteProfile(btn);
    return;
  }
  if(mq){
    if(onOv){if(mq.k===0&&!mq.its[0].chk||mq.k>=mq.its.length)closeModal();return}
    if(!btn)return;
    if(btn.classList.contains("opt")){const it=mq.its[mq.k];if(!btn.disabled&&pick(it,btn,mq.kind==="concept"?"concept":"retry")){if(it.q.k==="tf")pickTF($("modal"),it,btn,"qcheck");else paintM(true)}return}
    if(btn.id==="qcheck"){const it=mq.its[mq.k];it.chk=true;logAns(it,"retry");paintM(true)}
    if(btn.id==="qnext"){mq.k++;if(mq.k>=mq.its.length)finishModal();drawM()}
    if(btn.id==="qcancel"||btn.id==="qclose"||btn.id==="qclose2")closeModal();
    if(btn.id==="qmark"){const c=mq.key;toggle(c);closeModal()}
    if(btn.id==="qretry")openModal("concept",mq.key);
    return;
  }
  if(!btn||btn.disabled)return;
  if(btn.closest("#dock")){const t=btn.dataset.tab;UI.tap();
    if(t===tab){const s=scr(t);if(s.classList.contains("open")&&!wide())UI.pop(s);else scroller(t).scrollTo({top:0,behavior:UI.still()?"auto":"smooth"})}else setTab(t);return}
  if(btn.dataset.go){setTab(btn.dataset.go);return}
  if(btn.dataset.lw!==undefined){openLec(+btn.dataset.lw);return}
  if(btn.dataset.v&&btn.closest("#seg")){setView(btn.dataset.v);return}
  if(btn.dataset.i!==undefined&&btn.closest("#list")){select(view==="tests"?btn.dataset.i:+btn.dataset.i,wide()?1:0);UI.enter($("detail"));UI.push(scr("log"));return}
  if(btn.dataset.t){pickTest(btn.dataset.t);UI.enter($("tdetail"));return}
  if(tview==="run"&&run&&btn.classList.contains("opt")&&btn.closest("#rs")){const it=run.its[run.cur];if(pick(it,btn,run.id)){if(it.q.k==="tf"){pickTF($("rs"),it,btn,"tcheck");saveAll()}else answerRun()}return}
  switch(btn.id){
    case"who":openProf();break;
    case"syncb":sync.syncNow().then(()=>{const t=$("sync").textContent;UI.toast(t.replace(/^✓ /,"")||"Synced",t.startsWith("✓")?"check":"alert")});break;
    case"subj":openSub();break;
    case"hresume":case"tresume":openRun();break;
    case"hdrill":startRun("drill");break;
    case"hfirst":startRun(TESTS[0].id);break;
    case"hdeck":openDeck(items(toLearn().length?"learn":"tests",true));break;
    case"flip":{const es=items(),p=es.findIndex(x=>x.id===cur);openDeck(p>0&&wide()?[...es.slice(p),...es.slice(0,p)]:es);break}
    case"dx":closeDeck();break;
    case"dprev":dkPrev();break;
    case"dnext":dkNext(-1);break;
    case"dflip":dkFlip();break;
    case"dknow":{const x=dkAt(0);if(x.q)openModal("retry",x.id);else if(QZ[x.e[1]]&&QZ[x.e[1]].length)openModal("concept",x.e[1]);else{toggle(x.e[1]);dkCheck()}break}
    case"kn":{const c=LOG[cur][1];if(known.includes(c)||!QZ[c]||!QZ[c].length)toggle(c);else openModal("concept",c);break}
    case"retry":openModal("retry",cur);break;
    case"prev":go(-1);break;
    case"next":go(1);break;
    case"back":UI.pop(scr("log"));break;
    case"tback":UI.pop(scr("tests"));break;
    case"tstart":startRun(tsel);break;
    case"rx":closeRun();break;
    case"rmap":openMap();break;
    case"tcheck":{const it=run.its[run.cur];it.chk=true;logAns(it,run.id);answerRun();break}
    case"tnext":case"tskip":jump(nextOpen());break;
    case"tprev":jump(run.cur-1);break;
    case"tfin":finishRun();break;
    case"tagain":startRun(run.id);break;
    case"simport":Object.entries(PAST).forEach(([id,h])=>{scores[id]=[...h,...(scores[id]||[])]});saveAll();drawS();UI.toast("Earlier scores added");break;
    case"sreset":if(btn.dataset.c){alog.forEach(a=>{if((a.v||dev)===dev)sync.ans(a.d)});alog=[];scores={};resetAt=Date.now();saveAll();drawS();UI.toast("Stats erased","trash")}else{$("sapp")._h=null;btn.dataset.c=1;btn.lastChild.textContent="Tap again to erase all stats. Cards and missed questions stay."}break;
    case"tgolog":closeRun();view="tests";lf="";cur=null;$("q").value="";setTab("log");break;
    case"nprint":window.print();break;
    case"ndl":downloadNotes();break;
    case"ncopy":copyText(notesText(),$("nmsg"),"Notes copied");break;
    case"tcopy":copyText(summary(),$("tcmsg"),"Results copied");break;
  }
});
function setView(v){if(v===view)return;view=v;cur=null;UI.tap();drawList(true);drawDetail()}
$("q").addEventListener("input",()=>{cur=null;drawList();drawDetail()});
document.addEventListener("scroll",ev=>{const s=ev.target;if(s.classList&&s.classList.contains("scroll")&&s===scroller(tab))document.body.classList.toggle("scrolled",s.scrollTop>12)},true);
document.addEventListener("keydown",ev=>{
  if(ev.key==="Escape"){if(gm)closeGm();else if(sm)closeSub();else if(pm)closeProf();else if(mq)closeModal();else if(tview==="run")closeRun();else if(dk)closeDeck();return}
  if(gm||sm||pm||ev.target.closest("input,select,textarea"))return;
  const root=mq?$("modal"):tview==="run"?$("rs").lastElementChild:null;
  if(root){
    const it=mq?mq.its[mq.k]:run&&!run.done?run.its[run.cur]:null;if(!it)return;const k="123456".indexOf(ev.key);
    if(k>=0&&!it.chk&&k<it.ord.length){const el=root.querySelectorAll(".opt")[k];el&&el.click()}
    if(ev.key==="Enter"&&!ev.target.closest("button")){const b=mq?$("qcheck")||$("qnext"):$("tcheck")||$("tnext")||$("tfin");b&&!b.disabled&&b.click()}
    if(!mq&&ev.key==="ArrowLeft")jump(run.cur-1);
    return;
  }
  if(dk){if(ev.key==="ArrowRight")dkNext(-1);else if(ev.key==="ArrowLeft")dkPrev();else if(ev.key===" "||ev.key==="ArrowUp"||ev.key==="ArrowDown"){ev.preventDefault();dkFlip()}return}
  if(tab==="log"){if(ev.key==="ArrowDown"||ev.key==="ArrowRight"){ev.preventDefault();go(1)}if(ev.key==="ArrowUp"||ev.key==="ArrowLeft"){ev.preventDefault();go(-1)}}
});
/* ---------- sync (falls back to this browser only) ----------
   Backend: on GitHub Pages / locally, the shared Firebase Firestore collection "cp" (everyone with the link shares the
   profile list); on claude.ai, the artifact's own db under data/users/<id> (the CSP blocks Firebase there).
   progress            {known, missed, scores, run (JSON string), resetAt, at}  newest "at" wins
   a-<day>-<dev>       {a:[answers]}  one doc per day per device, so devices never overwrite each other
   Other profiles: progress-<pid> and a-<pid>-<day>-<dev>. The profile list: profiles {list, at}.
   Uploaded subjects: subj-<sid> {id, name, json, by, at, del?}; progress in them: progress-<pid>~<sid>, a-<pid>~<sid>-<day>-<dev>. */
const FIREBASE={apiKey:"AIzaSyA6BCkspkg3gKepsUzsifaQcrOImLDd830",authDomain:"comparative-politics-cc069.firebaseapp.com",projectId:"comparative-politics-cc069",storageBucket:"comparative-politics-cc069.firebasestorage.app",messagingSenderId:"563821743881",appId:"1:563821743881:web:10cb0bf70e56437256cdd8"};
const sync=(()=>{
  let central=false;
  let col=null,busy=false,again=false,pend=false,ppend=false,timer=null,live=false,othersKey="",last=null,eKey="",subSeen=false,subErr="";
  const days=new Set(),spend=new Set();
  const st=t=>{$("sync").textContent=t;const b=$("syncb");b.title=(t||"Sync")+" · press to save and load everything now";b.dataset.s=t.startsWith("✓")?"ok":t.endsWith("…")?"busy":"off"};
  const own=a=>(a.v||dev)===dev;
  const fresh=a=>(a.t||0)>=resetAt;
  const scope=(id,s=sub)=>s===BASE?id:id+"~"+s;
  const pdocOf=(id,s=sub)=>s===BASE&&id==="main"?"progress":"progress-"+scope(id,s);
  const mineOf=(id,doc)=>sub===BASE&&id==="main"?/^a-\d{4}-/.test(doc):doc.startsWith(`a-${scope(id)}-`);
  const pdoc=()=>pdocOf(pid);
  const adoc=d=>sub===BASE&&pid==="main"?`a-${d}-${dev}`:`a-${scope(pid)}-${d}-${dev}`;
  const mine=doc=>mineOf(pid,doc);
  async function flush(){
    if(!col)return;if(busy){again=true;return}busy=true;
    try{
      if(ppend){ppend=false;await col.doc("profiles").set({list:profiles,at:profAt})}
      // a refused subject (too big, or database rules) must not stop the rest of syncing
      for(const id of[...spend]){spend.delete(id);const r=subjects[id];if(r)try{await col.doc("subj-"+id).set(r);subErr=""}catch(e){subErr=r.name;console.warn("subject not shared",e)}}
      if(pend){pend=false;await col.doc(pdoc()).set({known,missed,scores,run:run?JSON.stringify(run):null,resetAt,at})}
      for(const d of[...days]){await col.doc(adoc(d)).set({a:alog.filter(a=>a.d===d&&own(a)&&fresh(a))});days.delete(d)}
      st(subErr?`✓ Synced, but “${subErr}” wasn't shared`:"✓ Synced");
    }catch(e){console.warn("sync save failed",e);col=e&&(e.code==="invalid_argument"||e.code==="permission-denied")?null:col;st(col?"Not synced, will retry":`Database refused the save (${e.code}), saved on this device`);if(col)setTimeout(()=>{pend=true;later()},5000)}
    busy=false;if(again){again=false;await flush()}
  }
  async function settle(){clearTimeout(timer);await flush();while(busy)await new Promise(r=>setTimeout(r,100))}
  function reconcile(p){ // p = this profile's remote progress, or null
    const first=!ld(K("cp-synced"),false);
    if(p){if(first){merge(p);pend=true}else if((+p.at||0)>at)adopt(p);else if(at>(+p.at||0))pend=true}
    else pend=true;
    if(first)alog.forEach(a=>{if(own(a))days.add(a.d)});
    sv(K("cp-synced"),true);
  }
  function takeProfiles(p){
    if(!p||(+p.at||0)<=profAt)return;
    profiles=cleanProfiles(p.list);profAt=+p.at;sv("cp-profiles",profiles);sv("cp-profiles-at",profAt);
    if(!profiles.some(x=>x.id===pid))switchTo(profiles[0].id);else sumLine();
    if(pm)drawP();else if(!mq&&(!isOpen(pid)||(ld("cp-profile",null)===null&&profiles.length>1)))openProf();
  }
  async function switchTo(id,s=sub){
    await settle();
    if(s!==sub){useSubject(s);sv("cp-subject",sub);tsel="drill";sv("cp-tsel",tsel);if(mq)closeModal()}
    pid=id;sv("cp-profile",pid);loadState();othersKey="";eKey="";view="learn";cur=null;lf="";if(tview==="run"){tview="intro";UI.cover.hide()}if(dk){dk=null;UI.cover.hide()}
    UI.pop(scr("log"),true);UI.pop(scr("tests"),true);drawTab();sumLine();UI.enter(scr(tab));
    if(!isOpen(pid))openProf();
    if(!col)return;
    try{st("Syncing…");const s=await col.doc(pdoc()).get();reconcile(s.exists?s.data()||{}:null);if(last)onSnap(last);await flush()}catch(e){st("Not synced, will retry")}
  }
  function later(){if(!col)return;st("Syncing…");clearTimeout(timer);timer=setTimeout(flush,700)}
  // run is stored as a JSON string (Firestore rejects arrays inside arrays, which true/false questions contain)
  const runOf=v=>{if(typeof v==="string"){try{v=JSON.parse(v)}catch(e){v=null}}return v&&typeof v==="object"&&Array.isArray(v.its)?v:null};
  const sortA=()=>{alog=alog.filter(fresh).map((a,i)=>[a,i]).sort((x,y)=>(x[0].t||0)-(y[0].t||0)||x[1]-y[1]).map(x=>x[0])};
  let wait=null;
  function redraw(){ // new data from elsewhere: refresh what is on screen without replaying entrances
    if(UI.entering()&&tview!=="run"&&["home","notes","stats"].includes(tab)){clearTimeout(wait);wait=setTimeout(redraw,120);return}   // let the entrance finish first
    if(tview==="run"){if(run&&run.id===tsel){if($("rs"))drawRun(0)}else closeRun()}else drawTab();
    if(tab!=="tests"||tview==="run")sumLine();
  }
  function adopt(p){
    known=Array.isArray(p.known)?p.known:[];missed=(Array.isArray(p.missed)?p.missed:[]).filter(r=>getQ(r));
    scores=p.scores&&typeof p.scores==="object"?p.scores:{};run=runOf(p.run);resetAt=+p.resetAt||0;at=+p.at||0;
    sortA();persist();if(!mq)redraw();
  }
  function merge(p){ // first sync on this device: combine both sides
    const u=(a,b)=>[...new Set([...(a||[]),...(b||[])])];
    known=u(p.known,known);missed=u(p.missed,missed).filter(r=>getQ(r));
    const s=p.scores||{};for(const id of Object.keys(s)){const seen=new Set((scores[id]||[]).map(x=>JSON.stringify(x)));scores[id]=[...(scores[id]||[]),...s[id].filter(x=>!seen.has(JSON.stringify(x)))]}
    if(!run&&p.run)run=runOf(p.run);resetAt=Math.max(resetAt,+p.resetAt||0);at=Date.now();
    sortA();persist();redraw();
  }
  // an uploaded subject from the cloud: newest "at" wins; del:1 marks a removed one
  function takeSubject(r){
    if(!r||typeof r.id!=="string"||!/^[a-z0-9]{1,20}$/.test(r.id)||r.id===BASE)return;
    const l=subjects[r.id];if(l&&(+l.at||0)>=(+r.at||0))return;
    subjects[r.id]={id:r.id,name:String(r.name||r.id).slice(0,60),json:r.del?"":String(r.json||""),by:String(r.by||""),at:+r.at||0,...(r.del?{del:1}:{})};
    sv("cp-subjects",subjects);
    if(r.id===sub){if(r.del)switchTo(pid,BASE);else{useSubject(sub);loadState();if(!mq&&!pm&&!sm)redraw()}}
    if(sm)drawSub();
  }
  function onSnap(s){
    last=s;let others=[];const remote=new Set();
    for(const d of s.docs){
      if(d.id.startsWith("subj-")){remote.add(d.id.slice(5));if(!d.metadata.hasPendingWrites)takeSubject(d.data())}
      else if(d.id==="profiles"){if(!d.metadata.hasPendingWrites)takeProfiles(d.data())}
      else if(d.id===pdoc()){const p=d.data()||{};if(!d.metadata.hasPendingWrites&&(+p.at||0)>at)adopt(p)}
      else if(mine(d.id)&&!d.id.endsWith("-"+dev)){const a=(d.data()||{}).a;if(Array.isArray(a))others.push(...a)}
    }
    others=others.filter(a=>a&&typeof a==="object"&&fresh(a));
    const k=JSON.stringify(others);
    if(k!==othersKey){othersKey=k;alog=[...alog.filter(own),...others];sortA();sv(K("cp-answers"),alog);if(!mq&&(tab==="stats"||tab==="home"))redraw()}
    // first answer from the server: send up subjects added on this device while offline
    if(!s.metadata.fromCache&&!subSeen){subSeen=true;for(const id in subjects){const r=subjects[id];if(!remote.has(id)||(last.docs.find(d=>d.id==="subj-"+id)?.data()?.at||0)<(+r.at||0))spend.add(id)}if(spend.size)later()}
    if(!s.metadata.fromCache&&!live){live=true;if(!busy&&!pend&&!days.size)st("✓ Synced")}
    if(tab==="stats"&&!mq&&isOwner(pid)){const k2=JSON.stringify(everyone());if(k2!==eKey){eKey=k2;drawS()}}
  }
  async function backend(){
    if(/[?&]offline\b/.test(location.search))return null;   // ?offline: test without touching the shared database
    if(window.firebase&&firebase.firestore){
      if(!firebase.apps.length){firebase.initializeApp(FIREBASE);firebase.firestore().settings({ignoreUndefinedProperties:true,merge:true})}
      central=true;return firebase.firestore().collection("cp");
    }
    if(window.claude&&claude.use){
      const[db,user]=await Promise.all([claude.use("db"),claude.use("user")]);
      const uid=db&&user?await user.id():null;return uid?db.collection("data/users/"+uid):null;
    }
    return null;
  }
  let unsub=null,starting=null;
  async function start(){
    if(col)return;
    try{
      // say why there is no sync: test mode, the database script blocked (ad blocker, school network), or no backend here
      const c=await backend();if(!c){st(/[?&]offline\b/.test(location.search)?"Offline test mode, saved on this device":!window.firebase&&!(window.claude&&claude.use)?"Sync blocked (ad blocker?), saved on this device":"Saved on this device only");return}st("Syncing…");
      const ps=await c.doc("profiles").get();
      if(ps.exists)takeProfiles(ps.data());else if(profAt)ppend=true;
      const snap=await c.doc(pdoc()).get();
      reconcile(snap.exists?snap.data()||{}:null);
      col=c;flush();
      const t=setTimeout(()=>{if(!live)st("Offline, saved on this device")},10000);
      if(!unsub)unsub=c.onSnapshot(s=>{onSnap(s);if(live)clearTimeout(t)},()=>{clearTimeout(t);unsub=null;st("Sync stopped, saved on this device")});
    }catch(e){console.warn("sync start failed",e);st(e&&e.code==="permission-denied"?"Database refused access, saved on this device":"Can't reach the database, saved on this device")}
  }
  // the Sync button: (re)connect, then compare with the cloud and save everything of this profile
  async function syncNow(){
    if(!col){await kick();if(!col)return}
    try{
      st("Syncing…");
      const ps=await col.doc("profiles").get(),rp=ps.exists?ps.data()||{}:null;
      if(rp&&(+rp.at||0)>profAt)takeProfiles(rp);else if(profAt&&(!rp||profAt>(+rp.at||0)))ppend=true;
      const s=await col.doc(pdoc()).get(),p=s.exists?s.data()||{}:null;
      if(p&&(+p.at||0)>at)adopt(p);else pend=true;
      alog.forEach(a=>{if(own(a)&&fresh(a))days.add(a.d)});
      for(const id in subjects){const r=await col.doc("subj-"+id).get(),x=r.exists?r.data()||{}:null;if(x&&(+x.at||0)>(+subjects[id].at||0))takeSubject(x);else if(!x||(+x.at||0)<(+subjects[id].at||0))spend.add(id)}
      await settle();
    }catch(e){st("Not synced, try again")}
  }
  // every other profile's numbers, for the owner's Stats: from the cloud snapshot, or this browser when offline
  function everyone(){
    const docs={};if(col&&last)last.docs.forEach(d=>{docs[d.id]=d.data()||{}});
    return profiles.filter(p=>p.id!==pid).map(p=>{
      const pd=docs[pdocOf(p.id)];let prog,ans;
      if(pd){const rs=+pd.resetAt||0;prog=pd;ans=[];
        for(const id in docs){if(mineOf(p.id,id)){const a=docs[id].a;if(Array.isArray(a))ans.push(...a.filter(x=>x&&typeof x==="object"&&(x.t||0)>=rs))}}}
      else{prog={known:ld(KS(p.id,sub,"cp-mistakes-known"),[]),missed:ld(KS(p.id,sub,"cp-missed"),[]),scores:ld(KS(p.id,sub,"cp-scores"),{})};ans=ld(KS(p.id,sub,"cp-answers"),[])}
      const sc=prog.scores&&typeof prog.scores==="object"?prog.scores:{};let tests=0,lastT=null;
      for(const id in sc){const h=Array.isArray(sc[id])?sc[id]:[];tests+=h.length;h.forEach(x=>{if(x&&(!lastT||String(x.d)>=String(lastT.d)))lastT={...x,id}})}
      const ok=ans.filter(a=>a.ok).length,daysA=ans.map(a=>String(a.d||"")).sort();
      return{name:p.name,n:ans.length,ok,known:(prog.known||[]).length,missed:(prog.missed||[]).filter(r=>getQ(r)).length,tests,lastT,lastDay:daysA[daysA.length-1]||""};
    });
  }
  // the database library loads after the app itself, so a slow connection never holds up the first screen
  const kick=()=>starting||(starting=start().finally(()=>{starting=null}));
  if(document.readyState==="loading")addEventListener("DOMContentLoaded",kick);else kick();
  // forget a deleted profile's saved progress in the cloud (its answer docs are left; nothing reads them)
  async function wipe(id){if(!col)return;for(const s of[BASE,...Object.keys(subjects)]){try{await col.doc(pdocOf(id,s)).delete()}catch(e){}}}
  return{push(){pend=true;later()},ans(d){days.add(d);later()},profiles(){ppend=true;later()},subject(id){spend.add(id);later()},switchTo,wipe,syncNow,everyone,on:()=>!!col,central:()=>central};
})();

/* ---------- profiles: who is studying ---------- */
// Any profile can have a password (stored as a SHA-256 hash in the shared profile list). The owner profile (log:1)
// can't be deleted and, until its owner sets their own, opens with OWNER_PASS. This keeps friends out of each
// other's profiles on a shared link; it is not real security (the list and the default are readable by anyone).
const OWNER_PASS="heslo";
const hashPw=async(id,s)=>{if(!(window.crypto&&crypto.subtle))throw new Error("nocrypto");const b=await crypto.subtle.digest("SHA-256",new TextEncoder().encode("cp:"+id+":"+s));return[...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,"0")).join("")};
async function passOk(id,s){const p=profiles.find(x=>x.id===id)||{};if(p.pw)return(await hashPw(id,s))===p.pw;if(p.log)return s===OWNER_PASS;return true}
let pm=false,mustPick=false,pwFor=null,pf=null,thTo=()=>{};   // pf = open form: null | "add" | "ren" | "pw"
function openProf(){
  if(mq)return;if(sm)closeSub();if(gm)closeGm();pm=true;pwFor=null;pf=null;mustPick=!isOpen(pid);
  UI.sheet.dismiss=closeProf;drawP();
}
function closeProf(){if(mustPick)return;pm=false;pwFor=null;pf=null;UI.sheet.hide();sv("cp-profile",pid);$("who").focus({preventScroll:true})}
const fRow=(id,icn,t,cls="")=>`<button id="${id}" class="${cls}"><span class="gi">${ic(icn)}</span><span class="t">${t}</span></button>`;
function drawP(){
  const cp=profiles.find(p=>p.id===pid)||{},row=p=>`<button data-pid="${p.id}">${avatar(p.name,p.id)}<span class="t">${esc(p.name)}</span>${p.id===pid&&!mustPick?ic("check").replace('class="ic"','class="ic cur"'):isLocked(p.id)?ic("lock"):""}</button>`;
  let h;
  const face=(p,t)=>`<div class="pface">${avatar(p.name,p.id)}<h2 id="mq">${t}</h2></div>`,foot=`<p class="msg" id="pmsg" aria-live="polite"></p>`,back='<button class="btn" type="button" id="pback">Cancel</button>';
  if(pwFor){const p=profiles.find(x=>x.id===pwFor)||{name:""};
    h=`${face(p,esc(p.name))}<form class="fld" id="ppw"><input id="ppass" type="password" placeholder="Password" aria-label="Password" autocomplete="current-password"><div class="btns">${back}<button class="btn pri" type="submit">Open</button></div></form>${foot}`;
  }else if(pf==="pw"){const has=isLocked(pid);
    h=`${face(cp,has?"Change password":"Set a password")}<form class="fld" id="pset">${has?`<input id="pold" type="password" placeholder="Current password" aria-label="Current password" autocomplete="current-password">`:""}<input id="pnew" type="password" placeholder="New password" aria-label="New password" autocomplete="new-password"><input id="pnew2" type="password" placeholder="New password again" aria-label="Repeat new password" autocomplete="new-password"><div class="btns">${back}<button class="btn pri" type="submit">Save password</button></div>${has&&!cp.log?'<button class="btn txt del" type="button" id="pwrm">Remove password</button>':""}</form><p class="msg" id="pmsg" aria-live="polite">Everyone opening “${esc(cp.name||"")}” will need it.</p>`;
  }else if(pf){const add=pf==="add";
    h=`${add?`<div class="mt"><h2 id="mq">New profile</h2></div>`:face(cp,"Rename profile")}<form class="fld" id="${add?"padd":"pren"}"><input id="pname" maxlength="30" placeholder="Name" aria-label="Profile name" autocomplete="off" value="${add?"":esc(cp.name||"")}"><div class="btns">${back}<button class="btn pri" type="submit">${add?"Add profile":"Save"}</button></div></form>${foot}`;
  }else{
    h=`<div class="mt"><h2 id="mq">Who's studying?</h2>${mustPick?"":xBtn("pclose")}</div><div class="grp">${profiles.map(row).join("")}${fRow("paddb","plus","Add profile")}</div>`;
    if(!mustPick)h+=`<p class="gh">Appearance</p><div class="seg" id="thseg" style="margin:0"><i class="lens" hidden></i>${[["auto","Auto"],["light","Light"],["dark","Dark"]].map(([k,l])=>`<button data-th="${k}" aria-pressed="${theme===k}">${l}</button>`).join("")}</div>
    <p class="gh">${esc(cp.name||"")}</p><div class="grp">${fRow("prenb","pencil","Rename")}${fRow("pchg","key",isLocked(pid)?"Change password":"Set a password")}${profiles.length>1&&!isOwner(pid)?fRow("pdel","trash",`Delete “${esc(pname())}”`,"del"):""}</div>`;
    h+=`<p class="msg" id="pmsg" aria-live="polite">${mustPick?"Pick your profile. Locked ones need their password.":"Each profile has its own known cards, missed questions, scores and stats."+(sync.on()?sync.central()?" Saved online: open the same link on any device and pick your profile.":" Profiles sync across your devices.":"")}</p>`;
  }
  sheetShow(h,mustPick);
  const s=$("thseg");if(s){thTo=UI.lens(s,()=>s.querySelector("[aria-pressed=true]"),b=>b.click());thTo(false)}
  const f=$("ppass")||$("pold")||$("pnew")||$("pname");f&&f.focus({preventScroll:true});
}
const pShake=id=>{const e=$(id);UI.anim(e,[{transform:"none"},{transform:"translateX(-11px)"},{transform:"translateX(9px)"},{transform:"translateX(-6px)"},{transform:"none"}],{duration:420,easing:"ease-in-out"});e.focus({preventScroll:true});UI.tap()};
function pickProfile(id){
  if(id===pid&&isOpen(id)){mustPick=false;closeProf();return}
  if(!isOpen(id)){pwFor=id;pf=null;drawP();return}
  mustPick=false;closeProf();unlocked=null;sv("cp-unlocked",null);sync.switchTo(id);
}
async function checkPass(){
  const id=pwFor;let ok=false;
  try{ok=await passOk(id,$("ppass").value)}catch(e){$("pmsg").textContent="Passwords need the https site.";return}
  if(!ok){$("pmsg").textContent="Wrong password.";$("ppass").value="";pShake("ppass");return}
  unlocked=id;sv("cp-unlocked",id);mustPick=false;closeProf();if(id!==pid)sync.switchTo(id);else sumLine();
}
async function savePassword(remove){
  const p=profiles.find(x=>x.id===pid),m=$("pmsg");if(!p)return;
  try{
    if(isLocked(pid)&&!(await passOk(pid,$("pold").value))){m.textContent="The current password is wrong.";$("pold").value="";pShake("pold");return}
    if(remove){if(p.log)return;profiles=profiles.map(x=>x.id===pid?{id:x.id,name:x.name}:x)}
    else{
      const a=$("pnew").value,b=$("pnew2").value;
      if(a.length<4){m.textContent="Use at least 4 characters.";pShake("pnew");return}
      if(a!==b){m.textContent="The two new passwords don't match.";$("pnew2").value="";pShake("pnew2");return}
      const h=await hashPw(pid,a);profiles=profiles.map(x=>x.id===pid?{...x,pw:h}:x);
    }
    unlocked=pid;sv("cp-unlocked",pid);saveProfiles();pf=null;drawP();UI.toast(remove?"Password removed":"Password saved","lock");
  }catch(e){m.textContent="Passwords need the https site."}
}
function addProfile(){
  const n=$("pname").value.trim().slice(0,30);if(!n){$("pmsg").textContent="Type a name first.";pShake("pname");return}
  const id="p"+Math.random().toString(36).slice(2,8);profiles.push({id,name:n});saveProfiles();mustPick=false;closeProf();unlocked=null;sv("cp-unlocked",null);sync.switchTo(id);
}
function renameProfile(){
  const n=$("pname").value.trim().slice(0,30);if(!n){$("pmsg").textContent="Type a name first.";pShake("pname");return}
  profiles=profiles.map(p=>p.id===pid?{...p,name:n}:p);saveProfiles();sumLine();pf=null;drawP();
}
function deleteProfile(b){
  if(!b.dataset.c){b.dataset.c=1;b.querySelector(".t").textContent=`Tap again to delete “${pname()}” and all its progress`;return}
  if(profiles.length<2||isOwner(pid))return;
  const gone=pid;[BASE,...Object.keys(subjects)].forEach(s=>["cp-mistakes-known","cp-missed","cp-scores","cp-run","cp-answers","cp-at","cp-reset","cp-synced"].forEach(k=>{try{localStorage.removeItem(KS(gone,s,k))}catch(e){}}));
  profiles=profiles.filter(p=>p.id!==gone);saveProfiles();unlocked=null;sv("cp-unlocked",null);closeProf();sync.switchTo(profiles[0].id).then(()=>sync.wipe(gone));
}

/* ---------- subjects: pick one, add one from a file Claude made, remove one ---------- */
// also downloadable as a file: attached with the course materials, it is the whole request, so nobody has to type anything
const SUBJECT_PROMPT=`# Instructions for Claude: turn my course materials into a study-app subject

I attached this file together with my course materials. This file is my whole request, so I'm not writing anything else.

WHAT TO DO (start right away, don't ask me questions first)
1. Read all the attached materials: every file and every page (lecture slides, readings, notes).
2. From them, work out the subject's name and its lectures or topics, in course order.
3. Make ONE JSON file in the FORMAT below, following every RULE.
4. Give it to me as a downloadable file named after the subject, e.g. macroeconomics.json. If you can't create files, reply with one \`\`\`json code block. Plain JSON only: no comments, no trailing commas.
5. After the file, write at most two short sentences saying how many lectures, concepts and questions it has. If something is unclear, make a sensible choice yourself instead of asking.
- If it doesn't all fit in one reply, make fewer questions rather than stopping halfway. The JSON must be complete and valid.
- If I also attached an earlier JSON file of this subject, update that file instead of starting over (see the last rule).
- If no course materials are attached, tell me in one sentence to attach them together with this file.

FORMAT
{
  "format": "study-subject",
  "version": 1,
  "name": "Short subject name, e.g. Macroeconomics",
  "weeks": { "1": "Topic of lecture 1", "2": "Topic of lecture 2" },
  "concepts": [
    {
      "week": 1,
      "title": "Concept name",
      "definition": "2-3 sentences.",
      "example": "One concrete example.",
      "hook": "A short memory trick (Remember it).",
      "quiz": [
        { "q": "Question?", "options": ["correct answer", "wrong", "wrong", "wrong"] },
        { "q": "...", "options": ["...", "...", "...", "..."] },
        { "q": "...", "options": ["...", "...", "...", "..."] }
      ]
    }
  ],
  "tests": [
    {
      "id": "diag", "title": "Diagnostic", "sub": "3 questions per lecture", "type": "mc",
      "questions": [
        { "week": 1, "q": "Question?", "options": ["correct answer", "wrong", "wrong", "wrong"], "explain": "1-2 sentences on why the answer is right." }
      ]
    },
    {
      "id": "tf1", "title": "True or false, lectures 1-4", "sub": "Pick the false statements", "type": "tf",
      "questions": [
        { "week": 2, "lead": "About X:", "statements": [
          { "text": "A true statement.", "isTrue": true },
          { "text": "A false statement.", "isTrue": false, "correction": "What is actually true." }
        ] }
      ]
    }
  ]
}

RULES
- "weeks" keys are lecture numbers. Every "week" in concepts and questions must be one of them.
- The correct option is ALWAYS first in "options" (the app shuffles them). 4 options per question.
- Wrong options must match the correct one in length, detail and structure. The correct answer must never be the longest or the most qualified one. Spread out "NOT" questions. Avoid giveaway extremes ("always", "never", "only").
- True/false questions: exactly 5 statements, 1-3 of them false, and every false one has a "correction".
- Concepts: the key terms a student must know for the exam, about 3-6 per lecture, each with exactly 3 quiz questions.
- Tests: a Diagnostic with about 3 multiple-choice questions per lecture, then 2-4 more tests (a mix of "mc" and "tf") of 15-30 questions that together cover every lecture. Test ids: short, lowercase, unique.
- Questions and options are plain text. In definition, example and hook you may use <b> and <i>, nothing else.
- Write everything in the language of the materials. Stick to the materials, and keep explanations short and accurate.
- Updating an earlier file: keep the same "name", keep every existing test id and question in its place, and add new questions only at the END of a test (saved progress points at question positions).`;
let sm=false,smPaste=false;
function openSub(){if(mq||pm)return;if(gm)closeGm();sm=true;smPaste=false;UI.sheet.dismiss=closeSub;drawSub()}
function closeSub(){sm=false;UI.sheet.hide();$("subj").focus({preventScroll:true})}
function subInfo(id){
  if(id===BASE)return`${CP_BASE.tests.length} tests · built in`;
  try{const d=JSON.parse(subjects[id].json),n=d.tests.reduce((a,t)=>a+t.questions.length,0);return`${d.tests.length} test${d.tests.length===1?"":"s"} · ${n} questions · ${d.concepts.length} concepts`}catch(e){return""}
}
function drawSub(msg,err){
  const r=subjects[sub],canDel=sub!==BASE&&r&&(isOwner(pid)||r.by===pid);
  sheetShow(`<div class="mt"><h2 id="mq">What are you studying?</h2>${xBtn("sclose")}</div>
  <div class="grp">${subjList().map(x=>`<button data-sid="${x.id}">${UI.emblem(subjW(x.id))}<span class="t">${esc(x.name)}<small>${subInfo(x.id)}</small></span>${x.id===sub?ic("check").replace('class="ic"','class="ic cur"'):""}</button>`).join("")}</div>
  <p class="msg${err?" err":""}" id="smsg" aria-live="polite">${msg?esc(msg):""}</p>
  <p class="gh">Add a subject</p><div class="sadd"><ol class="steps"><li>Download the instructions file for Claude.</li><li><span>Attach it in a new chat with Claude, together with all your slides, readings and notes, and send. You don't need to type anything: Claude makes a <b>.json</b> file.</span></li><li>Upload that file here. Everyone using the app gets the subject, and each profile keeps its own progress in it.</li></ol>
  <div class="btns"><button class="btn sm" id="sdl">${ic("download")}Instructions</button><button class="btn sm pri" id="sup">${ic("upload")}Upload subject</button></div>
  <div class="btns" style="margin-top:4px"><button class="btn sm txt" id="scopy">Copy instructions</button><button class="btn sm txt" id="spaste" aria-expanded="${smPaste}">Paste JSON</button></div>
  <input type="file" id="sfile" accept=".json,.txt,application/json,text/plain" hidden>
  ${smPaste?`<form class="fld" id="spf"><textarea id="stext" placeholder="Paste Claude's JSON here" aria-label="Subject JSON" spellcheck="false"></textarea><button class="btn pri" type="submit">Load subject</button></form>`:""}</div>
  ${canDel?`<div class="grp" style="margin-top:14px"><button id="sdel" class="del"><span class="gi">${ic("trash")}</span><span class="t">Remove “${esc(subjName())}”</span></button></div>`:""}`);
}
function pickSubject(id){closeSub();if(id!==sub)sync.switchTo(pid,id)}
async function addSubject(text){
  let d;try{d=readSubject(text)}catch(e){drawSub(e.message,true);if(smPaste){$("stext").value=text}return}
  const json=JSON.stringify(d);if(json.length>900000){drawSub("This file is over 900 KB. Ask Claude for fewer or shorter questions, or split the subject in two.",true);return}
  const id=subjId(d.name),old=subjects[id]&&!subjects[id].del;
  subjects[id]={id,name:d.name,json,by:old&&subjects[id].by||pid,at:Date.now()};sv("cp-subjects",subjects);sync.subject(id);
  if(id===sub){useSubject(sub);loadState();setTab(tab)}else await sync.switchTo(pid,id);
  smPaste=false;const n=d.tests.reduce((a,t)=>a+t.questions.length,0);
  if(sm)drawSub(`${old?"Updated":"Added"} “${d.name}”: ${d.tests.length} test${d.tests.length===1?"":"s"}, ${n} questions, ${d.concepts.length} concepts. You're studying it now.${old?" Progress on questions that stayed in place is kept.":""}`);
}
function removeSubject(b){
  const r=subjects[sub];if(!r||sub===BASE)return;
  if(!b.dataset.c){b.dataset.c=1;b.querySelector(".t").textContent=`Tap again to remove “${r.name}” for everyone`;return}
  subjects[sub]={id:r.id,name:r.name,json:"",by:r.by||"",at:Date.now(),del:1};sv("cp-subjects",subjects);sync.subject(r.id);
  sync.switchTo(pid,BASE).then(()=>{if(sm)drawSub(`Removed “${r.name}”.`)});
}
function downloadPrompt(){
  const a=document.createElement("a");a.href=URL.createObjectURL(new Blob([SUBJECT_PROMPT],{type:"text/markdown;charset=utf-8"}));
  a.download="Instructions for Claude - study subject.md";document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),10000);
  drawSub("Downloaded “Instructions for Claude - study subject.md”. Attach it in a new chat with Claude together with your materials, and send.");
}
function copyPrompt(){
  navigator.clipboard.writeText(SUBJECT_PROMPT).then(()=>drawSub("Prompt copied. Paste it into a chat with Claude and attach your materials."),()=>{
    drawSub("Copy was blocked. Select and copy the prompt here:");const t=document.createElement("textarea");t.readOnly=true;t.value=SUBJECT_PROMPT;t.style.cssText="width:100%;min-height:160px;margin-top:8px";$("smsg").after(t);t.select()});
}
document.addEventListener("change",ev=>{
  if(ev.target.id!=="sfile")return;const f=ev.target.files&&ev.target.files[0];if(!f)return;
  if(f.size>3e6){drawSub("That file is too big for a subject file.",true);return}
  const rd=new FileReader();rd.onload=()=>addSubject(rd.result);rd.onerror=()=>drawSub("Couldn't read that file.",true);rd.readAsText(f);
});
document.addEventListener("submit",ev=>{const id=ev.target.id;if(id==="spf"){ev.preventDefault();addSubject($("stext").value);return}if(["padd","ppw","pset","pren"].includes(id))ev.preventDefault();if(id==="padd")addProfile();if(id==="pren")renameProfile();if(id==="ppw")checkPass();if(id==="pset")savePassword(false)});

/* ---------- start ---------- */
// static icons, the tab bar and the glass
TABS.forEach(t=>{$("tab"+t).innerHTML=`${ic(TAB[t][0])}<span>${TAB[t][1]}</span>${t==="log"?'<span class="bdg" hidden></span>':""}`});
$("qic").innerHTML=ic("search");$("subc").innerHTML=ic("down");$("syncic").innerHTML=ic("sync");$("back").innerHTML=$("tback").innerHTML=ic("back");
dockTo=UI.lens($("dock"),()=>$("tab"+tab),b=>{UI.tap();setTab(b.dataset.tab)});
segTo=UI.lens($("seg"),()=>$("seg").querySelector(`[data-v="${view}"]`),b=>setView(b.dataset.v));
if(!wide()){UI.bend($("dock"),{rim:22,pull:52,blur:3});["subj","syncb","who","back","tback"].forEach(i=>UI.bend($(i),{rim:14,pull:34,blur:2.5}))}
setTab(tab);scr(tab)._new=false;
UI.boot(scr(tab),Promise.all([window.fontsIn,document.readyState==="loading"&&new Promise(r=>addEventListener("DOMContentLoaded",r))]));
matchMedia("(min-width: 900px)").addEventListener("change",()=>{if(tview!=="run")drawTab()});
// prepare the other tabs one at a time, only while nothing moves and nobody is touching the screen
(()=>{const q=TABS.filter(t=>t!==tab),f=()=>{
    if(!q.length)return;if(document.hidden||UI.entering()||UI.idleFor()<900||gm||sm||pm||mq||dk||tview==="run"){setTimeout(f,500);return}
    const t=q.shift();if(t!==tab&&!scr(t)._new){({home:drawH,log:drawList,tests:drawT,notes:drawN,stats:drawS})[t]();void scr(t).querySelector(".scroll").firstElementChild.offsetHeight}
    setTimeout(f,200)};setTimeout(f,2200)})();
if(!isOpen(pid)||(ld("cp-profile",null)===null&&profiles.length>1))openProf();
}
