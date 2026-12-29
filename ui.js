// The look-and-feel layer: springs, liquid glass, sheets, push navigation, gestures, icons and drawn graphics.
// It knows nothing about the study data. app.js calls it through the global `UI`.
const UI=(()=>{
const RM=matchMedia("(prefers-reduced-motion: reduce)"),WIDE=matchMedia("(min-width: 900px)");
const still=()=>RM.matches||document.hidden;
const $=id=>document.getElementById(id);
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));

/* ---------- springs ---------- */
const SP={
  snappy:"linear(0,.0222,.0782,.1548,.2421,.3331,.4227,.5078,.5861,.6566,.7188,.7728,.819,.8579,.8903,.9168,.9384,.9556,.9691,.9796,.9875,.9935,.9978,1.0008,1.0028,1.0041,1.0047,1.005,1.005,1.0047,1.0044,1.004,1.0035,1.0031,1.0026,1.0022,1)",
  bouncy:"linear(0,.0336,.1191,.236,.3677,.5017,.6286,.7426,.84,.9194,.9811,1.0261,1.0564,1.0744,1.0825,1.083,1.078,1.0695,1.0591,1.0479,1.0369,1.0267,1.0177,1.0103,1.0043,.9998,.9966,.9945,.9934,.993,.9932,.9938,.9946,.9955,.9964,.9973,1)"
};
const LIN=CSS.supports("transition-timing-function","linear(0,1)");
const ease=n=>LIN?SP[n]:"cubic-bezier(.22,1,.36,1)";
// run a keyframe animation; resolves when it ends (at once when motion is reduced)
function anim(el,kf,o={}){
  if(!el||still())return Promise.resolve();
  const{spring:s,...r}=o;
  return el.animate(kf,{duration:520,easing:ease(s||"snappy"),...r}).finished.catch(()=>{});
}
// physics spring for things a finger can grab: set(x,v) runs every frame, and stop() hands over position and speed
function spring({from,to,v=0,k=380,c=36,eps=.3,set,done}){
  const s={x:from,v,live:true,stop(){s.live=false;cancelAnimationFrame(id)}};let id,t0=performance.now();
  if(still()){s.live=false;s.x=to;set(to,0);done&&done();return s}
  const step=t=>{
    if(!s.live)return;
    // a short hitch is absorbed; after a long gap (a throttled tab) the spring catches up with the clock
    const g=Math.max(0,(t-t0)/1000),dt=g>.25?Math.min(g,1.2):Math.min(g,.04),n=Math.max(1,Math.ceil(dt/.006)),h=dt/n;t0=t;
    for(let i=0;i<n;i++){s.v+=(-k*(s.x-to)-c*s.v)*h;s.x+=s.v*h}
    if(Math.abs(s.x-to)<eps&&Math.abs(s.v)<eps*25){s.live=false;s.x=to;set(to,0);done&&done()}
    else{set(s.x,s.v);id=requestAnimationFrame(step)}
  };
  id=requestAnimationFrame(step);return s;
}

/* ---------- small feedback ---------- */
function tap(){ // a light haptic tick: vibration on Android, the switch-control tick on iPhone
  try{if(navigator.vibrate){navigator.vibrate(8);return}const l=$("hap");l&&matchMedia("(pointer:coarse)").matches&&l.click()}catch(e){}
}
let toastT=null;
function toast(text,icon="check"){
  const t=$("toast");if(!t)return;clearTimeout(toastT);
  t.innerHTML=ic(icon)+"<span></span>";t.lastChild.textContent=text;t.hidden=false;
  anim(t,[{transform:"translate(-50%,-90px) scale(.5)",opacity:0},{transform:"translate(-50%,0) scale(1)",opacity:1}],{spring:"bouncy",duration:720});
  toastT=setTimeout(()=>{anim(t,[{transform:"translate(-50%,0) scale(1)",opacity:1},{transform:"translate(-50%,-70px) scale(.7)",opacity:0}],{duration:300,easing:"cubic-bezier(.5,0,.8,.4)"}).then(()=>{t.hidden=true})},2400);
}

/* ---------- icons ---------- */
const IC={
  home:'<path d="M4 10.6 12 4l8 6.6V18a2 2 0 0 1-2 2h-3.2v-5.2H9.2V20H6a2 2 0 0 1-2-2z"/>',
  cards:'<rect x="3.5" y="7.5" width="12.5" height="13" rx="3"/><path d="M8 4.6 18.2 3.5a2.4 2.4 0 0 1 2.6 2.1l1 9.4"/>',
  tests:'<rect x="4" y="3.5" width="16" height="17" rx="4"/><path d="m8 9 1.4 1.4L12 7.8M8 15l1.4 1.4 2.6-2.6M15 9.4h1.6M15 15.4h1.6"/>',
  notes:'<path d="M6 3.5h8.5L19 8v10.5a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-14a1 1 0 0 1 1-1z"/><path d="M14 3.8V8.5h4.7M8.5 12.5h7M8.5 16h4.5"/>',
  stats:'<path d="M5.5 20v-6M12 20V4.5M18.5 20v-9.5" stroke-width="3.4"/>',
  sync:'<path d="M20 12a8 8 0 0 1-14 5.3M4 12a8 8 0 0 1 14-5.3"/><path d="M18 3v4h-4M6 21v-4h4"/>',
  back:'<path d="m14.5 5-7 7 7 7"/>',next:'<path d="m9.5 5 7 7-7 7"/>',down:'<path d="m6 9.5 6 6 6-6"/>',up:'<path d="m6 14.5 6-6 6 6"/>',
  x:'<path d="m6.5 6.5 11 11M17.5 6.5l-11 11"/>',check:'<path d="m5 12.8 4.6 4.6L19 7.2"/>',
  search:'<circle cx="10.8" cy="10.8" r="6.3"/><path d="m20 20-4.6-4.6"/>',
  play:'<path d="M8 5.6v12.8a1 1 0 0 0 1.5.86l10.6-6.4a1 1 0 0 0 0-1.72L9.5 4.74A1 1 0 0 0 8 5.6z" fill="currentColor"/>',
  retry:'<path d="M4.5 12a7.5 7.5 0 1 0 2.4-5.5"/><path d="M4.5 4.5v4.2h4.2"/>',
  bolt:'<path d="M13 3 5.5 13.2h5L10 21l7.7-10.4h-5.1z" fill="currentColor"/>',
  flame:'<path d="M12 21c-3.9 0-6.5-2.6-6.5-6.1 0-4.6 4.4-6.200 4.300-11.400 3.300 1.200 5 4 4.900 6.700.9-.4 1.500-1.200 1.700-2.200 1.400 1.700 2.100 3.900 2.100 6.200 0 4-2.700 6.800-6.500 6.800z" fill="currentColor" stroke="none"/>',
  bulb:'<path d="M9.2 17.200c0-1.900-3.200-3.300-3.200-7a6 6 0 0 1 12 0c0 3.700-3.200 5.100-3.200 7zM9.600 20.500h4.800"/>',
  book:'<path d="M12 6.500C10.300 5 7.700 4.500 4 4.600v13.600c3.700-.1 6.300.5 8 2 1.700-1.500 4.300-2.100 8-2V4.600c-3.700-.1-6.300.4-8 1.900zm0 0v13.400"/>',
  quote:'<path d="M4 7h16M4 12h16M4 17h9"/>',
  lock:'<rect x="5" y="10.500" width="14" height="9.500" rx="3"/><path d="M8.200 10.500V8a3.800 3.800 0 0 1 7.600 0v2.500"/>',
  key:'<circle cx="8.200" cy="15.800" r="4"/><path d="m11.200 12.800 8-8M16 8l2.600 2.600"/>',
  plus:'<path d="M12 5v14M5 12h14"/>',trash:'<path d="M4.500 7h15M9.500 7V4.500h5V7M6.500 7l.9 12a1.500 1.500 0 0 0 1.500 1.400h6.200a1.500 1.500 0 0 0 1.500-1.400l.9-12"/>',
  pencil:'<path d="m5 19 .9-4.200L16.200 4.500a1.800 1.800 0 0 1 2.600 0l.7.7a1.800 1.800 0 0 1 0 2.600L9.200 18.100z"/>',
  print:'<path d="M7 8V3.800h10V8M7 16.500H5.500a2 2 0 0 1-2-2V10a2 2 0 0 1 2-2h13a2 2 0 0 1 2 2v4.500a2 2 0 0 1-2 2H17"/><rect x="7" y="13.500" width="10" height="6.700" rx="1"/>',
  download:'<path d="M12 4v11M7.500 11l4.500 4.500 4.500-4.500M5 20h14"/>',upload:'<path d="M12 16V5M7.500 9.500 12 5l4.500 4.500M5 20h14"/>',
  copy:'<rect x="8.500" y="8.500" width="11.500" height="11.500" rx="3"/><path d="M15.500 8.500V7a3 3 0 0 0-3-3H7a3 3 0 0 0-3 3v5.500a3 3 0 0 0 3 3h1.500"/>',
  grid:'<rect x="4" y="4" width="6.500" height="6.500" rx="2"/><rect x="13.500" y="4" width="6.500" height="6.500" rx="2"/><rect x="4" y="13.500" width="6.500" height="6.500" rx="2"/><rect x="13.500" y="13.500" width="6.500" height="6.500" rx="2"/>',
  flip:'<path d="M4 9.500h13.500L14 6M20 14.500H6.500L10 18"/>',alert:'<path d="M12 7.500v6M12 17v.1"/><circle cx="12" cy="12" r="8.500"/>',
  auto:'<circle cx="12" cy="12" r="8"/><path d="M12 4a8 8 0 0 1 0 16z" fill="currentColor"/>',
  sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2.800v2M12 19.200v2M2.800 12h2M19.200 12h2M5.500 5.500l1.400 1.400M17.100 17.100l1.400 1.400M18.500 5.500l-1.400 1.400M6.900 17.100l-1.400 1.400"/>',
  moon:'<path d="M19.800 14.300A8 8 0 0 1 9.700 4.200a8 8 0 1 0 10.100 10.100z"/>'
};
const ic=n=>`<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${IC[n]||""}</svg>`;

/* ---------- drawn graphics ---------- */
// every lecture gets its own flag-like emblem: [field, light, contrast, deep]
const PAL=[["#3f3db8","#b9b8ff","#ffb84d","#262477"],["#c43d8f","#ffc4e4","#ffd45c","#7d1f58"],["#2f55f5","#b7c6ff","#ff7a4a","#1b2f9e"],["#db4c25","#ffd3a8","#2b3a8f","#9c2f12"],["#7a3fe0","#d9c4ff","#ffb84d","#4a1f99"],["#c47400","#fff0c2","#e4472e","#8a4d00"],["#0d8f86","#a9ece0","#ffcf57","#075c57"],["#d42d57","#ffc2cf","#3047c9","#8c1534"],["#1f6fd6","#bfe0ff","#ff6a4d","#124488"],["#4a5a78","#cfd8e8","#ff9b52","#2b364b"],["#2f8a45","#c4efc4","#ffc840","#1a5629"],["#1488b8","#b8ebff","#ffd45c","#0b5475"]];
const pal=w=>PAL[((w%12)+12)%12];
const ART=[
  c=>`<circle class="e1" cx="62" cy="56" r="46" fill="${c[3]}"/><circle class="e2" cx="62" cy="56" r="31" fill="${c[1]}"/><circle class="e3" cx="62" cy="56" r="15" fill="${c[2]}"/>`,
  c=>`<path class="e1" d="M0 100V22a78 78 0 0 1 78 78z" fill="${c[1]}"/><path class="e2" d="M0 100V58a42 42 0 0 1 42 42z" fill="${c[3]}"/><circle class="e3" cx="74" cy="27" r="13" fill="${c[2]}"/>`,
  // methods: two halves set against each other
  c=>`<path class="e1" d="M48 14a32 32 0 0 0 0 64z" fill="${c[1]}"/><path class="e2" d="M52 24a32 32 0 0 1 0 64z" fill="${c[2]}"/><rect class="e3" x="48" y="8" width="4" height="84" fill="${c[3]}"/>`,
  // states and nations: a flag
  c=>`<rect class="e1" x="0" y="34" width="100" height="33" fill="${c[1]}"/><rect class="e2" x="0" y="67" width="100" height="33" fill="${c[3]}"/><path class="e3" d="M0 0 58 50 0 100z" fill="${c[2]}"/>`,
  // regimes: a parliament's hemicycle
  c=>`<path class="e1" d="M8 74a42 42 0 0 1 84 0H78a28 28 0 0 0-56 0z" fill="${c[1]}"/><path class="e2" d="M28 74a22 22 0 0 1 44 0H60a10 10 0 0 0-20 0z" fill="${c[2]}"/><rect class="e3" x="8" y="79" width="84" height="7" fill="${c[3]}"/>`,
  // democratisation: a sunrise over steps
  c=>`<circle class="e1" cx="50" cy="58" r="30" fill="${c[2]}"/><path class="e2" d="M0 100V82h25V72h25V62h25V52h25v48z" fill="${c[1]}"/><path class="e3" d="M50 100V86h25V76h25v24z" fill="${c[3]}"/>`,
  // political culture: overlapping circles
  c=>`<circle class="e1" cx="36" cy="38" r="26" fill="${c[1]}"/><circle class="e2" cx="65" cy="42" r="26" fill="${c[2]}" style="mix-blend-mode:multiply"/><circle class="e3" cx="49" cy="66" r="26" fill="${c[3]}" opacity=".82"/>`,
  // parties: four quarters pulling apart
  c=>`<path class="e1" d="M48 12v36H12a36 36 0 0 1 36-36z" fill="${c[1]}"/><path class="e2" d="M52 48V12h36a36 36 0 0 1-36 36z" fill="${c[2]}"/><path class="e2" d="M48 52v36H12a36 36 0 0 1 36-36z" fill="${c[3]}"/><path class="e3" d="M52 88V52h36a36 36 0 0 1-36 36z" fill="${c[1]}"/>`,
  // elections: a cross on the ballot
  c=>`<circle class="e1" cx="50" cy="50" r="38" fill="${c[1]}"/><path class="e2" d="M27 36 36 27 73 64 64 73z" fill="${c[2]}"/><path class="e3" d="M64 27 73 36 36 73 27 64z" fill="${c[3]}"/>`,
  // executives: power stacked to a point
  c=>`<path class="e1" d="M50 10 68 40H32z" fill="${c[2]}"/><path class="e2" d="M29 45h42l12 20H17z" fill="${c[1]}"/><path class="e3" d="M14 70h72l12 20H2z" fill="${c[3]}"/>`,
  // territorial politics: a map of unequal parts
  c=>`<path class="e1" d="M0 0h42v40H0z" fill="${c[1]}"/><path class="e2" d="M46 0h54v24H46zM0 44h24v56H0z" fill="${c[3]}"/><path class="e3" d="M46 28h54v34H46z" fill="${c[2]}"/><path class="e1" d="M28 66h44v34H28zM28 44h14v18H28z" fill="${c[1]}" opacity=".75"/><path class="e2" d="M76 66h24v34H76z" fill="${c[3]}"/>`,
  // globalisation: a globe
  c=>`<circle class="e1" cx="50" cy="50" r="38" fill="${c[3]}"/><g class="e2" fill="none" stroke="${c[1]}" stroke-width="4"><ellipse cx="50" cy="50" rx="17" ry="38"/><path d="M12 50h76M18 31h64M18 69h64M50 12v76"/></g><circle class="e3" cx="78" cy="24" r="12" fill="${c[2]}"/>`
];
const emblem=(w,cls="")=>{const c=pal(w);return`<span class="emb ${cls}" style="background:${c[0]}" aria-hidden="true"><svg viewBox="0 0 100 100" preserveAspectRatio="xMidYMid slice">${ART[((w%12)+12)%12](c)}</svg></span>`};
const hash=s=>[...String(s)].reduce((a,c)=>(a*31+c.charCodeAt(0))>>>0,7);

// a parliament: one seat per item (or per few items, for big subjects), parties = groups of [count, class]
function parliament(groups){
  const real=groups.reduce((a,g)=>a+g[0],0),n=Math.min(real,220);if(!n)return"";
  const R=n<30?3:n<70?4:n<120?5:n<180?6:7,rad=i=>.52+.48*i/(R-1),sum=Array.from({length:R},(_,i)=>rad(i)).reduce((a,b)=>a+b,0);
  const per=Array.from({length:R},(_,i)=>Math.max(2,Math.round(n*rad(i)/sum)));per[R-1]+=n-per.reduce((a,b)=>a+b,0);
  const p=[];per.forEach((m,i)=>{for(let j=0;j<m;j++){const a=Math.PI*(m>1?j/(m-1):.5);p.push({a,i,x:100-93*rad(i)*Math.cos(a),y:98-93*rad(i)*Math.sin(a)})}});
  p.sort((a,b)=>a.a-b.a||b.i-a.i);
  const size=Math.min(93*.48/(R-1),Math.PI*93/Math.max(1,per[R-1]-1))*.39;
  // largest-remainder split of the seats between the groups, so a small group never vanishes
  const q=groups.map(g=>g[0]*n/real),k=q.map((v,i)=>groups[i][0]?Math.max(1,Math.floor(v)):0);
  let left=n-k.reduce((a,b)=>a+b,0);const by=q.map((v,i)=>[v-Math.floor(v),i]).filter(([,i])=>groups[i][0]).sort((a,b)=>b[0]-a[0]);
  for(let i=0;left>0;i++,left--)k[by[i%by.length][1]]++;while(left<0){k[k.indexOf(Math.max(...k))]--;left++}
  const cls=[];k.forEach((c,i)=>{for(let j=0;j<c;j++)cls.push(groups[i][1])});
  return`<svg class="parl" viewBox="0 0 200 104" role="img" aria-label="${groups.map(g=>g[0]+" "+g[2]).join(", ")}">${Array.from({length:12},(_,k)=>`<g style="--i:${k/11}">${p.map((s,i)=>Math.min(11,Math.floor(s.a/Math.PI*12))===k?`<circle class="${cls[i]}" cx="${s.x.toFixed(1)}" cy="${s.y.toFixed(1)}" r="${size.toFixed(2)}"/>`:"").join("")}</g>`).join("")}</svg>`;   // twelve blocks fan out, not every seat on its own: far fewer animations at once
}
// progress ring; p is 0..1 or null
function ring(p,size=52,w=6,inner="",cls=""){
  const r=(size-w)/2,L=2*Math.PI*r,o=L*(1-clamp(p||0,0,1));
  return`<span class="ring ${cls}" style="width:${size}px;height:${size}px"><svg viewBox="0 0 ${size} ${size}" aria-hidden="true"><circle class="rt" cx="${size/2}" cy="${size/2}" r="${r}" stroke-width="${w}"/>${p?`<circle class="rv" cx="${size/2}" cy="${size/2}" r="${r}" stroke-width="${w}" stroke-dasharray="${L.toFixed(1)}" style="--L:${L.toFixed(1)};stroke-dashoffset:${o.toFixed(1)}"/>`:""}</svg><span>${inner}</span></span>`;
}
function confetti(){
  if(still())return;const c=document.createElement("canvas");c.className="conf";document.body.appendChild(c);
  const d=Math.min(2,devicePixelRatio||1),W=innerWidth,H=innerHeight;c.width=W*d;c.height=H*d;const x=c.getContext("2d");x.scale(d,d);
  const cols=PAL.flatMap(p=>[p[0],p[1],p[2]]),ps=Array.from({length:130},(_,i)=>({x:W/2+(Math.random()-.5)*90,y:H*.36,vx:(Math.random()-.5)*W*1.5,vy:-H*(.35+Math.random()*.85),r:Math.random()*6.3,s:(Math.random()-.5)*12,z:5+Math.random()*7,k:i%3,c:cols[Math.random()*cols.length|0]}));
  let t0=performance.now();const s0=t0;
  (function f(t){const h=Math.min(.034,Math.max(0,(t-t0)/1000));t0=t;const a=t-s0;x.clearRect(0,0,W,H);x.globalAlpha=clamp((2600-a)/600,0,1);
    ps.forEach(p=>{p.vy+=H*1.7*h;p.vx*=1-1.6*h;p.vy*=1-.7*h;p.x+=p.vx*h;p.y+=p.vy*h;p.r+=p.s*h;x.save();x.translate(p.x,p.y);x.rotate(p.r);x.scale(1,Math.cos(p.r*1.7));x.fillStyle=p.c;x.beginPath();
      if(p.k===0)x.rect(-p.z,-p.z*.55,p.z*2,p.z*1.1);else if(p.k===1)x.arc(0,0,p.z*.8,0,Math.PI);else{x.moveTo(-p.z,p.z*.8);x.lineTo(p.z,p.z*.8);x.lineTo(0,-p.z)}x.fill();x.restore()});
    a<2600?requestAnimationFrame(f):c.remove()})(t0);
}
// numbers marked data-n count up while their screen is entering
function countUp(root){
  if(still())return;const es=[...root.querySelectorAll("[data-n]")].filter(e=>+e.dataset.n);if(!es.length)return;
  const t0=performance.now(),D=800;let lt=-99;
  // one loop for all of them, about 25 steps a second: every changed number costs a layout
  (function f(t){const p=clamp((t-t0)/D,0,1);if(p<1&&t-lt<38){requestAnimationFrame(f);return}lt=t;
    es.forEach(e=>{e.textContent=Math.round(e.dataset.n*(1-Math.pow(1-p,4)))+(e.dataset.s||"")});if(p<1)requestAnimationFrame(f)})(t0);
}
// entrance animations only play while the root has .enter, so background redraws (sync) stay calm
function enter(root){if(!root)return;root.classList.remove("enter");if(still())return;void root.offsetWidth;root.classList.add("enter");clearTimeout(root._e);root._e=setTimeout(()=>root.classList.remove("enter"),1700);countUp(root)}

const entering=()=>document.body.classList.contains("boot")||!!document.querySelector(".screen.enter");
// the first screen: keep it out of sight until fonts, glass and scripts are done, then let it enter on a free main thread
function boot(s,ready){
  const b=document.body;if(still()){enter(s);return}
  b.classList.add("boot");let on=true;const go=()=>{if(!on)return;on=false;enter(s);b.classList.remove("boot")};
  setTimeout(go,1400);   // never wait longer than this
  Promise.race([ready,new Promise(r=>setTimeout(r,800))]).then(()=>{let calm=0,l=performance.now();
    (function f(t){if(!on)return;calm=t-l<30?calm+1:0;l=t;calm>=3?go():requestAnimationFrame(f)})(l)});
}
// when the person last touched, scrolled or typed anything
let touched=0;["pointerdown","touchmove","wheel","scroll","keydown"].forEach(e=>document.addEventListener(e,()=>{touched=performance.now()},{passive:true,capture:true}));

/* ---------- liquid glass ---------- */
// Chromium can bend what is behind an element (an SVG displacement map as backdrop-filter): real refraction at the rim.
// Safari and Firefox get the frosted version from styles.css.
const BEND=/Chrome\/\d/.test(navigator.userAgent)&&(navigator.hardwareConcurrency||8)>4&&(navigator.deviceMemory||8)>=4&&!matchMedia("(prefers-reduced-transparency: reduce)").matches;
let gid=0,defs=null;const lenses={};   // size -> filter id, so equal buttons share one
function bend(el,{rim=16,pull=34,blur=2.5}={}){
  if(!BEND||!el||!window.ResizeObserver)return;
  if(!defs){const s=document.createElementNS("http://www.w3.org/2000/svg","svg");s.setAttribute("style","position:absolute;width:0;height:0");s.setAttribute("aria-hidden","true");document.body.appendChild(s);defs=s}
  let last="";
  const make=()=>{
    const w=Math.round(el.offsetWidth),h=Math.round(el.offsetHeight);if(w<20||h<20||w*h>400000||w+"x"+h===last)return;last=w+"x"+h;
    const r=Math.min(parseFloat(getComputedStyle(el).borderTopLeftRadius)||0,w/2,h/2),b=Math.min(rim,h/2,w/2);
    const key=[last,r,rim,pull,blur].join();let id=lenses[key];const use=()=>{el.style.backdropFilter=`url(#${id}) saturate(1.7)`;el.classList.add("bent")};
    if(id){use();return}id=lenses[key]="lg"+(++gid);
    const c=document.createElement("canvas");const W=Math.ceil(w/2),H=Math.ceil(h/2);c.width=W;c.height=H;const x=c.getContext("2d"),im=x.createImageData(W,H),D=im.data;   // half size: the map is smooth, and this is 4x less work
    for(let j=0;j<H;j++)for(let i=0;i<W;i++){
      const px=(i+.5)*w/W-w/2,py=(j+.5)*h/H-h/2,qx=Math.abs(px)-(w/2-r),qy=Math.abs(py)-(h/2-r);
      const ox=Math.max(qx,0),oy=Math.max(qy,0),l=Math.hypot(ox,oy),d=r-l-Math.min(Math.max(qx,qy),0);  // distance to the rim
      let nx=0,ny=0;if(l>0){nx=ox/l;ny=oy/l}else if(qx>qy)nx=1;else ny=1;
      const t=clamp(d/b,0,1),m=Math.pow(1-t,2.2),k=(j*W+i)*4;
      D[k]=128-127*nx*Math.sign(px)*m;D[k+1]=128-127*ny*Math.sign(py)*m;D[k+2]=128;D[k+3]=255;
    }
    x.putImageData(im,0,0);
    const g=document.createElement("div");
    g.innerHTML=`<svg xmlns="http://www.w3.org/2000/svg"><filter id="${id}" x="0" y="0" width="${w}" height="${h}" filterUnits="userSpaceOnUse" primitiveUnits="userSpaceOnUse" color-interpolation-filters="sRGB"><feGaussianBlur in="SourceGraphic" stdDeviation="${blur}" result="s"/><feImage href="${c.toDataURL()}" x="0" y="0" width="${w}" height="${h}" result="m"/><feDisplacementMap in="s" in2="m" scale="${pull}" xChannelSelector="R" yChannelSelector="G"/></filter></svg>`;
    defs.appendChild(g.firstChild.firstChild);
    use();
  };
  let to;new ResizeObserver(()=>{clearTimeout(to);to=setTimeout(make,last?160:0)}).observe(el);
}
// light follows the finger across glass
document.addEventListener("pointerdown",e=>{const g=e.target.closest&&e.target.closest(".glass,.press");if(!g)return;const r=g.getBoundingClientRect();g.style.setProperty("--mx",e.clientX-r.left+"px");g.style.setProperty("--my",e.clientY-r.top+"px")},{passive:true});
document.addEventListener("touchstart",()=>{},{passive:true});   // lets :active work on iPhone

/* ---------- sliding lens (tab bar, segmented controls) ---------- */
function lens(box,sel,pick){
  const l=box.querySelector(".lens");let cur=null,sp=null,drag=null,swallow=false;
  const rect=b=>({x:b.offsetLeft,y:b.offsetTop,w:b.offsetWidth,h:b.offsetHeight});
  const put=(r,st=0,vert=false)=>{if(!cur||cur.w!==r.w||cur.h!==r.h){l.style.width=r.w+"px";l.style.height=r.h+"px"}cur=r;const a=1+st,b=1-st*.45;l.style.transform=`translate(${r.x}px,${r.y}px) scale(${vert?b:a},${vert?a:b})`};
  function move(animate=true){
    const b=sel();if(!b||!b.offsetWidth)return;const to=rect(b);l.hidden=false;
    if(sp)sp.stop();
    if(!cur||!animate||still()){put(to);return}
    const a={...cur},dx=to.x-a.x,dy=to.y-a.y,vert=Math.abs(dy)>Math.abs(dx),d=Math.max(Math.abs(dx),Math.abs(dy));
    sp=spring({from:0,to:1,k:300,c:25,eps:.002,set:(p,v)=>put({x:a.x+dx*p,y:a.y+dy*p,w:a.w+(to.w-a.w)*p,h:a.h+(to.h-a.h)*p},Math.min(.42,Math.abs(v)*d/(vert?to.h:to.w)*.045),vert)});
  }
  const btns=()=>[...box.querySelectorAll("button")],near=x=>{const r=box.getBoundingClientRect();return btns().reduce((a,b)=>{const c=b.offsetLeft+b.offsetWidth/2,d=Math.abs(c-(x-r.left));return!a||d<a.d?{b,d}:a},null).b};
  box.addEventListener("pointerdown",e=>{if(e.button||btns().length<2||btns()[0].offsetTop!==btns()[btns().length-1].offsetTop)return;drag={x:e.clientX,id:e.pointerId,on:false}});
  box.addEventListener("pointermove",e=>{
    if(!drag||e.pointerId!==drag.id)return;
    if(!drag.on){if(Math.abs(e.clientX-drag.x)<7)return;drag.on=true;box.classList.add("held");try{box.setPointerCapture(drag.id)}catch(x){}if(sp)sp.stop()}
    const r=box.getBoundingClientRect(),n=near(e.clientX),w=n.offsetWidth;
    put({...rect(n),x:clamp(e.clientX-r.left-w/2,btns()[0].offsetLeft-4,btns()[btns().length-1].offsetLeft+4)},.12);
    if(drag.n!==n){drag.n=n;tap();btns().forEach(b=>b.classList.toggle("over",b===n))}
  });
  const end=e=>{if(!drag)return;const d=drag;drag=null;if(!d.on)return;box.classList.remove("held");btns().forEach(b=>b.classList.remove("over"));swallow=true;setTimeout(()=>{swallow=false},60);if(e.type==="pointerup"&&d.n&&d.n!==sel())pick(d.n);else move()};
  box.addEventListener("pointerup",end);box.addEventListener("pointercancel",end);
  box.addEventListener("click",e=>{if(swallow){e.stopPropagation();e.preventDefault()}},true);
  if(window.ResizeObserver)new ResizeObserver(()=>{if(!drag)move(false)}).observe(box);
  return move;
}

/* ---------- layers: the browser's Back button (and the phone's back swipe) closes the top one ---------- */
let guard=false,ignore=false,ht=null;
const layers=()=>(sheet.on&&!sheet.locked?1:0)+(cover.on?1:0)+(pushed()?1:0);
function hist(){clearTimeout(ht);ht=setTimeout(()=>{if(ignore)return;try{
  if(layers()&&!guard){history.pushState({layer:1},"");guard=true}
  else if(!layers()&&guard){guard=false;ignore=true;history.back();setTimeout(()=>{if(ignore){ignore=false;hist()}},400)}}catch(e){}},80)}
addEventListener("popstate",e=>{
  if(ignore){ignore=false;hist();return}if(!guard)return;guard=false;
  if(sheet.on&&!sheet.locked)sheet.dismiss();else if(cover.on)cover.dismiss();else if(pushed())pop(pushed(),e.hasUAVisualTransition);
  hist();
});

/* ---------- sheet ---------- */
const sheet={on:false,locked:false,dismiss(){},p:0,sp:null,
  put(p){sheet.p=p;const m=$("modal");$("scrim").style.opacity=clamp(p,0,1);   // own layers only: nothing here may touch the page behind
    if(WIDE.matches){m.style.transform=`translateY(${(1-p)*26}px) scale(${.9+.1*p})`;m.style.opacity=clamp(p*1.4,0,1)}
    else{m.style.opacity="";m.style.transform=`translateY(calc(${(1-p)*100}% + ${(1-p)*40}px))`}},
  go(to,v=0,done){if(sheet.sp)sheet.sp.stop();sheet.sp=spring({from:sheet.p,to,v,k:to?330:420,c:to?31:44,eps:.002,set:sheet.put,done})},
  show(html,locked=false){const o=$("ov");sheet.locked=locked;o.classList.toggle("lock",locked);
    if(sheet.on){sheet.set(html);return}
    sheet.on=true;$("modal").innerHTML=html;$("modal").scrollTop=0;if(o.hidden){sheet.p=0;o.hidden=false}sheet.put(sheet.p);sheet.go(1);hist()},
  set(html){const m=$("modal"),a=m.offsetHeight;m.innerHTML=html;const b=m.offsetHeight;m.scrollTop=0;
    if(sheet.on&&Math.abs(a-b)>4)anim(m,[{height:a+"px"},{height:b+"px"}],{duration:480})},
  hide(){if(!sheet.on)return;sheet.on=false;sheet.locked=false;sheet.go(0,0,()=>{if(!sheet.on){$("ov").hidden=true;$("ov").classList.remove("lock");$("modal").innerHTML=""}});hist()}
};
// drag the sheet down to close it (touch)
(()=>{let t=null;
  document.addEventListener("touchstart",e=>{t=null;if(!sheet.on||WIDE.matches||e.touches.length>1)return;const m=e.target.closest("#modal");if(!m||e.target.closest("textarea,input,.seg"))return;t={y:e.touches[0].clientY,x:e.touches[0].clientX,top:m.scrollTop<=0,on:false,ly:0,lt:0,v:0}},{passive:true});
  document.addEventListener("touchmove",e=>{if(!t)return;const y=e.touches[0].clientY,d=y-t.y;
    if(!t.on){if(Math.abs(d)<6)return;if(d<0||!t.top||Math.abs(e.touches[0].clientX-t.x)>d){t=null;return}t.on=true;t.y=y;if(sheet.sp)sheet.sp.stop()}
    e.preventDefault();const h=$("modal").offsetHeight+40,k=y-t.y,now=e.timeStamp;t.v=(y-t.ly)/Math.max(1,now-t.lt);t.ly=y;t.lt=now;
    sheet.put(1-(k>0?(sheet.locked?k*.2:k):k*.12)/h)},{passive:false});
  const end=()=>{if(!t||!t.on){t=null;return}const v=t.v,k=1-sheet.p;t=null;const h=$("modal").offsetHeight+40;if(!sheet.locked&&(v>.5||k>.38))sheet.dismiss();else sheet.go(1,-v*1000/h)};
  document.addEventListener("touchend",end);document.addEventListener("touchcancel",end);
})();

/* ---------- full-screen cover (a running test, the flashcard deck) ---------- */
const cover={on:false,p:0,sp:null,dismiss(){},
  put(p){cover.p=p;const c=$("cover");c.style.transform=p===1?"":`translateY(${(1-p)*102}%)`;c.style.borderRadius=p===1?"":"44px 44px 0 0";const s=$("stage");s.style.transform=p>0&&p<1?`scale(${1-.07*p})`:"";s.style.opacity=p?1-.5*p:""},
  show(html,cls=""){const c=$("cover");c.className="cover "+cls;c.innerHTML=html;if(cover.on)return;cover.on=true;c.hidden=false;document.body.classList.add("covered");cover.put(cover.p);if(cover.sp)cover.sp.stop();cover.sp=spring({from:cover.p,to:1,k:260,c:30,eps:.0015,set:cover.put});hist()},
  hide(){if(!cover.on)return;cover.on=false;document.body.classList.remove("covered");if(cover.sp)cover.sp.stop();cover.sp=spring({from:cover.p,to:0,k:300,c:36,eps:.002,set:cover.put,done(){if(!cover.on){$("cover").hidden=true;$("cover").innerHTML=""}}});hist()}
};

/* ---------- push navigation inside a two-pane screen (phones; on wide screens both panes show) ---------- */
const panes=s=>[s.querySelector(".lp"),s.querySelector(".dp")];
const pushed=()=>WIDE.matches?null:document.querySelector(".split.open:not([hidden])");
const mark=()=>{document.body.classList.toggle("pushed",!!pushed());hist()};
function slide(s,x){const[a,b]=panes(s);s._x=x;if(WIDE.matches||x===0){a.style.transform=a.style.opacity=b.style.transform="";s.classList.toggle("sliding",false);return}
  s.classList.toggle("sliding",x<1);a.style.transform=`translateX(${-x*28}%)`;a.style.opacity=1-.45*clamp(x,0,1);b.style.transform=`translateX(${Math.max(0,(1-x)*100)}%)`}
function run(s,to,v=0){if(s._s)s._s.stop();s._s=spring({from:s._x||0,to,v,k:300,c:33,eps:.0015,set:x=>slide(s,x),done:()=>slide(s,to)})}
function push(s){if(s.classList.contains("open"))return;s.classList.add("open");if(!WIDE.matches){slide(s,Math.max(s._x||0,.001));run(s,1)}mark()}
function pop(s,now=false,v=0){if(!s||!s.classList.contains("open"))return;s.classList.remove("open");if(WIDE.matches)slide(s,0);else if(now){if(s._s)s._s.stop();slide(s,0)}else{s.classList.add("sliding");run(s,0,v)}mark();s.dispatchEvent(new CustomEvent("popped"))}
WIDE.addEventListener("change",()=>{document.querySelectorAll(".split").forEach(s=>{if(s._s)s._s.stop();slide(s,s.classList.contains("open")?1:0)});if(sheet.on)sheet.put(1);mark()});
// swipe right anywhere on a pushed page to go back
(()=>{let t=null;
  document.addEventListener("touchstart",e=>{t=null;if(sheet.on||cover.on||e.touches.length>1)return;const s=pushed();if(!s||!e.target.closest(".dp")||e.target.closest("input,.hs"))return;t={s,x:e.touches[0].clientX,y:e.touches[0].clientY,w:s.offsetWidth,on:false,lx:0,lt:0,v:0}},{passive:true});
  document.addEventListener("touchmove",e=>{if(!t)return;const X=e.touches[0].clientX,d=X-t.x,dy=e.touches[0].clientY-t.y;
    if(!t.on){if(Math.abs(d)<9&&Math.abs(dy)<9)return;if(d<0||Math.abs(dy)*1.3>d){t=null;return}t.on=true;t.x=X;if(t.s._s)t.s._s.stop()}
    e.preventDefault();const now=e.timeStamp;t.v=(X-t.lx)/Math.max(1,now-t.lt);t.lx=X;t.lt=now;slide(t.s,clamp(1-(X-t.x)/t.w,0,1))},{passive:false});
  const end=()=>{if(!t||!t.on){t=null;return}const{s,v,w}=t;t=null;if(v>.35||s._x<.58)pop(s,false,-v*1000/w);else run(s,1,-v*1000/w)};
  document.addEventListener("touchend",end);document.addEventListener("touchcancel",end);
})();

return{still,wide:()=>WIDE.matches,clamp,anim,spring,tap,toast,ic,pal,emblem,hash,parliament,ring,confetti,countUp,enter,boot,entering,idleFor:()=>performance.now()-touched,bend,lens,sheet,cover,push,pop,mark,slide};
})();
