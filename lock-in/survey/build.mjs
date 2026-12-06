// Builds the static survey site for Netlify: node survey/build.mjs  →  survey/site/
// Netlify Forms reads the <form data-netlify> in the static HTML at deploy time, so every
// field is rendered here (no client-side templating). Optional: SITE_URL=https://x.netlify.app
// adds absolute Open Graph image URLs for nicer WhatsApp / Instagram link previews.
import { copyFileSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { STEPS } from './questions.mjs';

const here = path.dirname(new URL(import.meta.url).pathname);
const root = path.resolve(here, '..');
const out = path.join(here, 'site');
const SITE_URL = (process.env.SITE_URL || '').replace(/\/$/, '');
const FORM = 'lockin-survey';

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const opt = (o) => (Array.isArray(o) ? { label: o[0], branch: o[1] } : { label: o });

let qn = 0;
function question(q) {
  qn += 1;
  const head = `<legend><span class="qn">Q${String(qn).padStart(2, '0')}${q.required ? '' : ' · optional'}</span><span class="qt">${esc(q.title)}</span>${q.help ? `<span class="qh">${esc(q.help)}</span>` : ''}</legend>`;
  const attrs = `class="q${q.compact ? ' compact' : ''}" data-q="${q.id}" data-type="${q.type}"${q.required ? ' data-required' : ''}`;
  let body = '';
  if (q.type === 'radio') {
    body = `<div class="opts">${q.options
      .map(opt)
      .map((o) => `<label class="opt"><input type="radio" name="${q.id}" value="${esc(o.label)}"${o.branch ? ` data-branch="${o.branch}"` : ''}><span>${esc(o.label)}</span></label>`)
      .join('')}</div>`;
  } else if (q.type === 'check') {
    // Unnamed boxes + one hidden field per group: Netlify gets a single readable column.
    body = `<input type="hidden" name="${q.id}" value=""><div class="opts">${q.options
      .map(opt)
      .map((o) => `<label class="opt"><input type="checkbox" data-group="${q.id}" value="${esc(o.label)}"><span>${esc(o.label)}</span></label>`)
      .join('')}${q.other ? `<label class="opt other"><input type="checkbox" data-group="${q.id}" data-other value="Other"><span>Other</span></label>` : ''}</div>${
      q.other ? `<input class="field other-text" type="text" name="${q.id}_other" placeholder="Other: type it here" hidden>` : ''
    }`;
  } else if (q.type === 'text') {
    body = `<input class="field" type="text" name="${q.id}" placeholder="${esc(q.placeholder || '')}" autocomplete="${q.autocomplete || 'on'}">`;
  } else if (q.type === 'textarea') {
    body = `<textarea class="field" name="${q.id}" rows="3" placeholder="Type here…"></textarea>`;
  } else if (q.type === 'scale') {
    const n = [];
    for (let i = q.min; i <= q.max; i++) n.push(i);
    body = `<div class="scale">${n.map((i) => `<label class="opt num"><input type="radio" name="${q.id}" value="${i}"><span>${i}</span></label>`).join('')}</div><div class="scale-labels"><span>${esc(q.labels[0])}</span><span>${esc(q.labels[1])}</span></div>`;
  } else if (q.type === 'grid') {
    body = `<div class="grid">${q.rows
      .map(
        ([id, label]) =>
          `<div class="grow"><div class="glabel">${esc(label)}</div><div class="gcols">${q.columns
            .map((c, i) => `<label class="opt g${i}"><input type="radio" name="${q.id}_${id}" value="${esc(c)}"><span>${esc(c)}</span></label>`)
            .join('')}</div></div>`,
      )
      .join('')}</div>`;
  }
  return `<fieldset ${attrs}>${head}${body}<p class="err" role="alert">Pick an answer to continue</p></fieldset>`;
}

const steps = STEPS.map(
  (s) => `<section class="step" data-step="${s.id}" hidden>
  <header class="sh"><div class="eyebrow">${esc(s.eyebrow)}</div><h2 class="display">${esc(s.title)}</h2>${s.help ? `<p class="lead">${esc(s.help)}</p>` : ''}</header>
  ${s.questions.map(question).join('\n  ')}
</section>`,
).join('\n');

const og = SITE_URL ? `<meta property="og:image" content="${SITE_URL}/og.png"><meta name="twitter:image" content="${SITE_URL}/og.png">` : '';

const CSS = `
@font-face{font-family:'Archivo';src:url(fonts/archivo.woff2) format('woff2');font-weight:100 900;font-stretch:62% 125%;font-display:swap}
@font-face{font-family:'JBM';src:url(fonts/jbm.woff2) format('woff2');font-weight:100 800;font-display:swap}
:root{--bg:#08080a;--surface:#101012;--surface-2:#151518;--surface-3:#1c1c20;--line:rgba(255,255,255,.065);--line-2:rgba(255,255,255,.12);--text:#eeece7;--muted:#8f8d89;--dim:#5c5b58;--accent:#c4222f;--accent-hi:#e0333f;--accent-soft:rgba(196,34,47,.14);--accent-glow:rgba(196,34,47,.35);--go:#4cae7e;color-scheme:dark}
*{box-sizing:border-box;margin:0;padding:0}
[hidden]{display:none!important}
html,body{background:var(--bg);min-height:100%}
body{color:var(--text);font-family:'Archivo',ui-sans-serif,system-ui,sans-serif;font-stretch:100%;-webkit-font-smoothing:antialiased;-webkit-tap-highlight-color:transparent;font-feature-settings:'ss01','tnum';line-height:1.45}
body::before{content:'';position:fixed;inset:0;pointer-events:none;background-image:linear-gradient(to right,rgba(255,255,255,.018) 1px,transparent 1px),linear-gradient(to bottom,rgba(255,255,255,.018) 1px,transparent 1px);background-size:48px 48px;mask-image:radial-gradient(ellipse at 50% 0%,#000 0%,transparent 75%);-webkit-mask-image:radial-gradient(ellipse at 50% 0%,#000 0%,transparent 75%)}
body::after{content:'';position:fixed;left:50%;top:-420px;width:900px;height:900px;margin-left:-450px;border-radius:50%;background:radial-gradient(circle,rgba(196,34,47,.16),transparent 62%);pointer-events:none}
.wrap{position:relative;z-index:1;max-width:560px;margin:0 auto;padding:0 16px 140px}
.display{font-stretch:72%;font-weight:820;text-transform:uppercase;letter-spacing:-.01em;line-height:.9}
.eyebrow,.qn,.mono{font-family:'JBM',ui-monospace,monospace}
.eyebrow{font-size:10.5px;font-weight:500;letter-spacing:.16em;text-transform:uppercase;color:var(--muted)}
.red{color:var(--accent-hi)}
/* top bar */
.top{position:sticky;top:0;z-index:5;background:rgba(8,8,10,.78);backdrop-filter:blur(18px) saturate(140%);-webkit-backdrop-filter:blur(18px) saturate(140%);border-bottom:1px solid var(--line)}
.top-in{max-width:560px;margin:0 auto;height:52px;padding:0 16px;display:flex;align-items:center;justify-content:space-between}
.mark{display:flex;align-items:center;gap:9px;font-stretch:72%;font-weight:840;font-size:19px;letter-spacing:.01em}
.mark i{width:9px;height:9px;border-radius:50%;background:var(--accent-hi);box-shadow:0 0 14px var(--accent-glow)}
.count{font-family:'JBM',monospace;font-size:11px;letter-spacing:.14em;color:var(--muted)}
.bar{height:2px;background:var(--line)}
.bar i{display:block;height:100%;width:0;background:linear-gradient(90deg,var(--accent),var(--accent-hi));box-shadow:0 0 12px var(--accent-glow);transition:width .35s ease}
/* hero */
.hero{padding:56px 0 8px}
.hero h1{font-size:clamp(84px,27vw,132px);margin-top:18px}
.hero .lead{font-size:17px;color:var(--text);max-width:30ch;margin-top:22px}
.meta{display:flex;gap:8px;flex-wrap:wrap;margin-top:22px}
.chip{display:inline-flex;align-items:center;height:26px;padding:0 10px;border-radius:999px;border:1px solid var(--line-2);font-family:'JBM',monospace;font-size:10.5px;letter-spacing:.12em;text-transform:uppercase;color:var(--muted)}
.card{background:linear-gradient(180deg,rgba(255,255,255,.028),rgba(255,255,255,.008)),var(--surface);border:1px solid var(--line);border-radius:18px;box-shadow:inset 0 1px 0 rgba(255,255,255,.04),0 20px 40px -24px rgba(0,0,0,.8)}
.consent{padding:16px;margin-top:28px;font-size:13.5px;color:var(--muted)}
.consent p+p{margin-top:8px}
.consent label{display:flex;gap:12px;align-items:flex-start;margin-top:14px;color:var(--text);font-size:14.5px;cursor:pointer}
.box{flex:none;width:22px;height:22px;border-radius:7px;border:1.5px solid var(--line-2);background:var(--surface-3);display:grid;place-items:center;margin-top:1px}
.consent input{position:absolute;opacity:0;pointer-events:none}
.consent input:checked+.box{background:var(--accent);border-color:var(--accent-hi)}
.consent input:checked+.box::after{content:'';width:10px;height:5px;border:2px solid #fff;border-top:0;border-right:0;transform:rotate(-45deg) translate(1px,-1px)}
.consent input:focus-visible+.box{outline:2px solid var(--accent-hi);outline-offset:2px}
/* steps */
.step{animation:in .35s ease both}
@keyframes in{from{opacity:0;transform:translateY(14px)}to{opacity:1;transform:none}}
.sh{padding:34px 0 6px}
.sh h2{font-size:clamp(52px,15vw,72px);margin-top:12px}
.lead{color:var(--muted);font-size:15px;margin-top:12px}
fieldset.q{border:1px solid var(--line);border-radius:18px;padding:18px 16px 16px;margin-top:14px;background:linear-gradient(180deg,rgba(255,255,255,.028),rgba(255,255,255,.008)),var(--surface);box-shadow:inset 0 1px 0 rgba(255,255,255,.04);transition:border-color .2s}
legend{display:contents}
.qn{display:block;font-size:10px;letter-spacing:.16em;text-transform:uppercase;color:var(--dim)}
.qt{display:block;font-size:17px;font-weight:620;margin-top:6px;line-height:1.3}
.qh{display:block;font-size:13px;color:var(--muted);margin-top:4px}
.opts{display:flex;flex-direction:column;gap:8px;margin-top:14px}
.compact .opts{flex-direction:row;flex-wrap:wrap}
.opt{position:relative;cursor:pointer;display:block}
.opt input{position:absolute;opacity:0;pointer-events:none}
.opt span{display:flex;align-items:center;min-height:46px;padding:10px 14px;border-radius:12px;background:var(--surface-3);border:1px solid var(--line-2);font-size:14.5px;transition:background .15s,border-color .15s,color .15s}
.compact .opt span{min-height:42px;padding:8px 14px}
.opt:active span{transform:scale(.985)}
.opt input:checked+span{background:rgba(196,34,47,.24);border-color:var(--accent-hi);color:#fff;box-shadow:0 0 0 1px var(--accent) inset}
.opt input:focus-visible+span{outline:2px solid var(--accent-hi);outline-offset:2px}
.opts .opt:not(.other) input[type=checkbox]+span::before,.opts .other input+span::before{content:'';flex:none;width:16px;height:16px;margin-right:11px;border-radius:5px;border:1.5px solid var(--line-2)}
.opts input[type=checkbox]:checked+span::before{background:var(--accent-hi) url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16'%3E%3Cpath d='M4 8.5l2.5 2.5L12 5.5' fill='none' stroke='white' stroke-width='2'/%3E%3C/svg%3E") center/14px no-repeat;border-color:var(--accent-hi)}
.field{width:100%;min-height:48px;margin-top:14px;padding:12px 14px;border-radius:12px;background:var(--surface-3);border:1px solid var(--line-2);color:var(--text);font:inherit;font-size:16px;outline:none;resize:vertical}
.field:focus{border-color:var(--accent-hi);box-shadow:0 0 0 3px var(--accent-soft)}
.field::placeholder{color:var(--dim)}
.other-text{margin-top:8px}
.scale{display:grid;grid-auto-flow:column;grid-auto-columns:1fr;gap:6px;margin-top:14px}
.num span{justify-content:center;font-family:'JBM',monospace;font-size:16px;min-height:48px;padding:0}
.scale-labels{display:flex;justify-content:space-between;margin-top:8px;font-family:'JBM',monospace;font-size:10px;letter-spacing:.12em;text-transform:uppercase;color:var(--dim)}
.grid{display:flex;flex-direction:column;gap:14px;margin-top:14px}
.glabel{font-size:14px;color:var(--text)}
.gcols{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin-top:8px}
.gcols span{justify-content:center;text-align:center;min-height:38px;padding:6px 4px;font-size:12px;font-family:'JBM',monospace;letter-spacing:.06em;text-transform:uppercase}
.grow+.grow{padding-top:14px;border-top:1px solid var(--line)}
.err{display:none;margin-top:10px;font-family:'JBM',monospace;font-size:11px;letter-spacing:.1em;text-transform:uppercase;color:var(--accent-hi)}
.q.invalid,.consent.invalid{border-color:var(--accent-hi)}
.consent.invalid .err{display:block}
.q.invalid .err{display:block}
/* bottom bar */
.dock{position:fixed;left:0;right:0;bottom:0;z-index:5;background:rgba(8,8,10,.82);backdrop-filter:blur(18px) saturate(140%);-webkit-backdrop-filter:blur(18px) saturate(140%);border-top:1px solid var(--line);padding:12px 16px calc(12px + env(safe-area-inset-bottom))}
.dock-in{max-width:560px;margin:0 auto;display:grid;grid-template-columns:auto 1fr;gap:10px}
.btn{display:inline-flex;align-items:center;justify-content:center;gap:10px;height:54px;padding:0 22px;border-radius:14px;font:inherit;font-stretch:112%;font-weight:760;letter-spacing:.08em;text-transform:uppercase;font-size:14px;border:0;cursor:pointer;transition:transform .12s,opacity .2s;text-decoration:none}
.btn:active{transform:scale(.975)}
.btn-primary{background:linear-gradient(180deg,var(--accent-hi),var(--accent));color:#fff;box-shadow:inset 0 1px 0 rgba(255,255,255,.25),0 12px 30px -12px var(--accent-glow)}
.btn-ghost{background:var(--surface-2);border:1px solid var(--line-2);color:var(--text)}
.btn[disabled]{opacity:.5;pointer-events:none}
.btn:focus-visible{outline:2px solid var(--accent-hi);outline-offset:3px}
.dock .solo{grid-column:1/-1}
.hp{position:absolute;left:-9999px}
/* done */
.done{padding:72px 0 0;text-align:left}
.done h2{font-size:clamp(84px,26vw,128px);margin-top:16px}
.done p{color:var(--muted);font-size:16px;margin-top:18px;max-width:34ch}
.done .btn{margin-top:28px;width:100%}
.done .fine{margin-top:16px;font-size:12.5px;color:var(--dim)}
.fail{display:none;margin-top:12px;color:var(--accent-hi);font-size:14px}
@media (prefers-reduced-motion:reduce){.step{animation:none}.bar i{transition:none}}
`;

const JS = `
(function(){
  var form=document.getElementById('f');
  var steps=[].slice.call(document.querySelectorAll('.step'));
  var byId={};steps.forEach(function(s){byId[s.dataset.step]=s});
  var back=document.getElementById('back'),next=document.getElementById('next');
  var bar=document.querySelector('.bar i'),count=document.getElementById('count');
  var cur='intro';
  function val(name){var c=form.querySelector('input[name="'+name+'"]:checked');return c?c:null}
  function path(){
    var role=val('role'),cont=val('c_continue');
    var coach=role&&role.dataset.branch==='coach';
    var athlete=['training','consistency','people','apps'];
    var p=['intro','about'];
    if(coach){p.push('coach');if(cont&&cont.dataset.branch==='yes')p=p.concat(athlete)}
    else p=p.concat(athlete);
    p.push('last');return p;
  }
  function show(id){
    cur=id;steps.forEach(function(s){s.hidden=s.dataset.step!==id});
    var p=path(),i=p.indexOf(id);
    bar.style.width=(i/(p.length-1)*100)+'%';
    count.textContent=id==='done'?'DONE':String(i).padStart(2,'0')+' / '+String(p.length-1).padStart(2,'0');
    back.hidden=i<=0||id==='done';next.classList.toggle('solo',i<=0);
    next.textContent=id==='intro'?'Start  →':id==='last'?'Submit  →':'Next  →';
    document.querySelector('.dock').hidden=id==='done';
    window.scrollTo(0,0);
    try{history.replaceState(null,'','#'+id)}catch(e){}
  }
  function answered(q){
    var t=q.dataset.type;
    if(t==='radio'||t==='scale')return !!q.querySelector('input:checked');
    if(t==='check')return !!q.querySelector('input[type=checkbox]:checked');
    if(t==='text'||t==='textarea')return !!q.querySelector('.field').value.trim();
    return true;
  }
  function check(){
    var s=byId[cur],bad=null;
    if(cur==='intro'){var c=document.getElementById('consent');var ok=c.checked;document.getElementById('consent-card').classList.toggle('invalid',!ok);if(!ok)bad=document.getElementById('consent-card')}
    [].forEach.call(s.querySelectorAll('.q[data-required]'),function(q){var ok=answered(q);q.classList.toggle('invalid',!ok);if(!ok&&!bad)bad=q});
    if(bad){bad.scrollIntoView({behavior:'smooth',block:'center'});return false}
    return true;
  }
  form.addEventListener('change',function(e){
    var q=e.target.closest('.q');if(q&&answered(q))q.classList.remove('invalid');
    if(e.target.id==='consent')document.getElementById('consent-card').classList.remove('invalid');
    if(e.target.dataset.other!==undefined){var box=q.querySelector('.other-text');box.hidden=!e.target.checked;if(e.target.checked)box.focus()}
    if(e.target.dataset.group){var g=e.target.dataset.group;form.querySelector('input[type=hidden][name="'+g+'"]').value=[].map.call(form.querySelectorAll('input[data-group="'+g+'"]:checked'),function(x){return x.value}).join(' | ')}
    if(e.target.name==='role'||e.target.name==='c_continue')show(cur);
  });
  back.addEventListener('click',function(){var p=path(),i=p.indexOf(cur);if(i>0)show(p[i-1])});
  next.addEventListener('click',function(){
    if(!check())return;
    var p=path(),i=p.indexOf(cur);
    if(cur==='last')return submit();
    show(p[i+1]);
  });
  function submit(){
    next.disabled=true;next.textContent='Sending…';document.getElementById('fail').style.display='none';
    var data=new URLSearchParams(new FormData(form)).toString();
    fetch('/',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:data})
      .then(function(r){if(!r.ok)throw new Error(r.status);show('done')})
      .catch(function(){document.getElementById('fail').style.display='block';next.disabled=false;next.textContent='Try again  →'});
  }
  var share=document.getElementById('share');
  share.addEventListener('click',function(){
    var url=location.origin+location.pathname;
    if(navigator.share)navigator.share({title:'LOCK IN',text:'A 6-minute survey for people who train in the UAE.',url:url}).catch(function(){});
    else if(navigator.clipboard)navigator.clipboard.writeText(url).then(function(){share.textContent='Link copied ✓'});
  });
  show('intro');
})();
`;

const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="theme-color" content="#08080a">
<title>LOCK IN — Training &amp; community in the UAE</title>
<meta name="description" content="A 6-minute survey for people who train (or want to) in the UAE, and for coaches. Your answers decide what gets built.">
<meta property="og:title" content="LOCK IN — Training & community in the UAE">
<meta property="og:description" content="6 minutes. Mostly taps. Your answers decide what gets built.">
<meta property="og:type" content="website">
<meta name="twitter:card" content="summary_large_image">
${og}
<link rel="icon" href="favicon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="apple-touch-icon.png">
<link rel="preload" href="fonts/archivo.woff2" as="font" type="font/woff2" crossorigin>
<style>${CSS}</style>
</head>
<body>
<div class="top"><div class="top-in"><div class="mark"><i></i>LOCK IN</div><div class="count" id="count">00 / 06</div></div><div class="bar"><i></i></div></div>
<main class="wrap">
<form id="f" name="${FORM}" method="POST" action="/thanks.html" data-netlify="true" netlify-honeypot="bot-field" novalidate>
<input type="hidden" name="form-name" value="${FORM}">
<p class="hp"><label>Leave this empty <input name="bot-field" tabindex="-1" autocomplete="off"></label></p>

<section class="step" data-step="intro">
  <div class="hero">
    <div class="eyebrow">UAE · Training &amp; community survey</div>
    <h1 class="display">LOCK<br>IN</h1>
    <p class="lead">Staying consistent is hard. Finding people to train with here is harder. Tell us how it really is for you.</p>
    <div class="meta"><span class="chip">≈ 6 min</span><span class="chip">Mostly taps</span><span class="chip">Anonymous</span></div>
  </div>
  <div class="card consent" id="consent-card">
    <p>For anyone who trains, or wants to, anywhere in the UAE, and for coaches. Your answers decide what gets built.</p>
    <p>Anonymous unless you leave a contact at the end. Used only for this research, never sold, and deleted on request.</p>
    <label><input type="checkbox" id="consent" name="consent" value="yes"><span class="box"></span><span>I agree my answers can be used anonymously for this research</span></label>
    <p class="err" role="alert" style="margin-top:12px">Tick to continue</p>
  </div>
</section>

${steps}

<section class="step done" data-step="done" hidden>
  <div class="eyebrow red">Received</div>
  <h2 class="display">LOCKED<br>IN.</h2>
  <p>Thank you, that's genuinely useful. If you left a contact and said yes to a test session, you'll get a message with dates.</p>
  <button type="button" class="btn btn-ghost" id="share">Send this to someone who trains</button>
  <p class="fine">Changed your mind about your answers? Message the person who sent you this link and they'll be deleted.</p>
</section>
</form>
<p class="fail" id="fail">Couldn't send. Check your connection and tap Submit again.</p>
</main>
<div class="dock"><div class="dock-in"><button type="button" class="btn btn-ghost" id="back" hidden>←</button><button type="button" class="btn btn-primary solo" id="next">Start  →</button></div></div>
<script>${JS}</script>
</body>
</html>
`;

const thanks = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>LOCK IN — Thank you</title><link rel="icon" href="favicon.svg"><style>${CSS}</style></head><body><main class="wrap"><section class="done"><div class="eyebrow red">Received</div><h2 class="display">LOCKED<br>IN.</h2><p>Thank you, that's genuinely useful. If you left a contact and said yes to a test session, you'll get a message with dates.</p><a class="btn btn-ghost" href="/">Back</a></section></main></body></html>`;

rmSync(out, { recursive: true, force: true });
mkdirSync(path.join(out, 'fonts'), { recursive: true });
writeFileSync(path.join(out, 'index.html'), html);
writeFileSync(path.join(out, 'thanks.html'), thanks);
copyFileSync(path.join(root, 'node_modules/@fontsource-variable/archivo/files/archivo-latin-wdth-normal.woff2'), path.join(out, 'fonts/archivo.woff2'));
copyFileSync(path.join(root, 'node_modules/@fontsource-variable/jetbrains-mono/files/jetbrains-mono-latin-wght-normal.woff2'), path.join(out, 'fonts/jbm.woff2'));
copyFileSync(path.join(root, 'public/favicon.svg'), path.join(out, 'favicon.svg'));
copyFileSync(path.join(root, 'public/icons/apple-touch-icon.png'), path.join(out, 'apple-touch-icon.png'));
writeFileSync(path.join(out, '_headers'), '/*\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: strict-origin-when-cross-origin\n/fonts/*\n  Cache-Control: public, max-age=31536000, immutable\n');
console.log(`survey/site built · ${qn} questions · ${STEPS.length + 2} screens${SITE_URL ? ' · og ' + SITE_URL : ''}`);
