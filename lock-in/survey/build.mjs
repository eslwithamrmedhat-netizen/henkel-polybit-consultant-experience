// Builds the static survey site for Netlify: node survey/build.mjs  →  survey/site/
//   index.html    language picker + "I work out" / "I coach"
//   workout.html  Netlify form "workout"
//   coach.html    Netlify form "coach"
//   i18n.js       translations (i18n/<lang>.json) + the language switcher
// Netlify Forms reads the <form data-netlify> in the static HTML at deploy time, so every field
// is rendered here, in English. Submitted values are always the English option text whatever
// language the person reads, so results line up; the chosen language is sent as `lang`.
// Optional: SITE_URL=https://x.netlify.app adds absolute link-preview tags.
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { FORMS } from './questions.mjs';
import { LANGS, UI } from './strings.mjs';

const here = path.dirname(new URL(import.meta.url).pathname);
const root = path.resolve(here, '..');
const out = path.join(here, 'site');
const SITE_URL = (process.env.SITE_URL || '').replace(/\/$/, '');

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
// Labels with no letters ("18–24", "6+") stay left-to-right in Arabic so ranges don't flip.
const T = (s, tag = 'span', cls = '') => `<${tag}${cls ? ` class="${cls}"` : ''}${/\p{L}/u.test(s) ? ' data-t' : ' dir="ltr"'}>${esc(s)}</${tag}>`;

// ---------- translations ----------
const en = JSON.parse(readFileSync(path.join(here, 'i18n/en.json'), 'utf8'));
const dict = {};
for (const [code] of LANGS.slice(1)) {
  const f = path.join(here, `i18n/${code}.json`);
  if (!existsSync(f)) {
    console.warn(`! i18n/${code}.json missing, ${code} will show English`);
    continue;
  }
  const d = JSON.parse(readFileSync(f, 'utf8'));
  const missing = en.filter((k) => !d[k]);
  if (missing.length) console.warn(`! ${code}: ${missing.length} strings missing (shown in English)`);
  dict[code] = Object.fromEntries(en.filter((k) => d[k]).map((k) => [k, d[k]]));
}

function question(q) {
  const head = `<legend><span class="qt">${T(q.title)}${q.required ? '' : ` ${T(UI.optional, 'em')}`}</span>${q.help ? T(q.help, 'span', 'qh') : ''}</legend>`;
  const attrs = `class="q${q.compact ? ' compact' : ''}" data-type="${q.type}"${q.required ? ' data-required' : ''}`;
  let body = '';
  if (q.type === 'radio') {
    body = `<div class="opts">${q.options.map((o) => `<label class="opt"><input type="radio" name="${q.id}" value="${esc(o)}">${T(o)}</label>`).join('')}</div>`;
  } else if (q.type === 'check') {
    // Unnamed boxes + one hidden field per group, so each question is one readable column in Netlify.
    body = `<input type="hidden" name="${q.id}" value=""><div class="opts">${q.options
      .map((o) => `<label class="opt box"><input type="checkbox" data-group="${q.id}" value="${esc(o)}">${T(o)}</label>`)
      .join('')}${q.other ? `<label class="opt box"><input type="checkbox" data-group="${q.id}" data-other value="Other">${T(UI.other)}</label>` : ''}</div>${
      q.other ? `<input class="field other-text" type="text" name="${q.id}_other" placeholder="${esc(UI.otherPh)}" data-tp hidden>` : ''
    }`;
  } else if (q.type === 'text') {
    body = `<input class="field" type="text" name="${q.id}" placeholder="${esc(q.placeholder || '')}"${q.placeholder ? ' data-tp' : ''} autocomplete="${q.autocomplete || 'on'}" dir="auto">`;
  } else if (q.type === 'textarea') {
    body = `<textarea class="field" name="${q.id}" rows="3" dir="auto"></textarea>`;
  } else if (q.type === 'scale') {
    const n = [];
    for (let i = q.min; i <= q.max; i++) n.push(i);
    body = `<div class="scale">${n.map((i) => `<label class="opt"><input type="radio" name="${q.id}" value="${i}"><span>${i}</span></label>`).join('')}</div><div class="ends">${T(q.labels[0])}${T(q.labels[1])}</div>`;
  } else if (q.type === 'grid') {
    body = `<div class="grid">${q.rows
      .map(
        ([id, label]) =>
          `<div class="row">${T(label, 'div', 'rl')}<div class="rc">${q.columns
            .map((c) => `<label class="opt"><input type="radio" name="${q.id}_${id}" value="${esc(c)}">${T(c)}</label>`)
            .join('')}</div></div>`,
      )
      .join('')}</div>`;
  }
  return `<fieldset ${attrs}>${head}${body}${T(UI.required, 'p', 'err')}</fieldset>`;
}

const CSS = `
@font-face{font-family:'Archivo';src:url(fonts/archivo.woff2) format('woff2');font-weight:100 900;font-stretch:62% 125%;font-display:swap}
@font-face{font-family:'Noto Arabic';src:url(fonts/noto-arabic.woff2) format('woff2');font-weight:100 900;font-display:swap;unicode-range:U+0600-06FF,U+0750-077F,U+0870-08FF,U+FB50-FDFF,U+FE70-FEFF,U+200C-200E}
@font-face{font-family:'Noto Devanagari';src:url(fonts/noto-devanagari.woff2) format('woff2');font-weight:100 900;font-display:swap;unicode-range:U+0900-097F,U+1CD0-1CF9,U+A8E0-A8FF,U+200C-200D,U+25CC}
:root{--bg:#0a0a0b;--panel:#121214;--chip:#17171a;--line:#232327;--line-2:#2e2e33;--text:#eeece7;--muted:#9a9893;--dim:#66645f;--red:#c4222f;--red-hi:#e0333f;color-scheme:dark}
*{box-sizing:border-box;margin:0;padding:0}
[hidden]{display:none!important}
html,body{background:var(--bg)}
body{color:var(--text);font-family:'Archivo','Noto Arabic','Noto Devanagari',system-ui,-apple-system,'Segoe UI',sans-serif;font-stretch:100%;font-size:16px;line-height:1.45;-webkit-font-smoothing:antialiased;-webkit-tap-highlight-color:transparent}
html[lang=ar] body{font-size:17px;line-height:1.6}
html[lang=hi] body{line-height:1.6}
a{color:inherit}
.wrap{max-width:540px;margin:0 auto;padding:0 20px 130px}
.word{font-family:'Archivo',sans-serif;font-stretch:72%;font-weight:830;text-transform:uppercase;letter-spacing:-.01em;line-height:.88;direction:ltr;unicode-bidi:isolate}
.top{position:sticky;top:0;z-index:5;background:var(--bg);border-bottom:1px solid var(--line)}
.top-in{max-width:540px;margin:0 auto;height:54px;padding:0 20px;display:flex;align-items:center;justify-content:space-between;gap:12px}
.top .word{font-size:20px;text-decoration:none}
.top .word b,.land .word b{color:var(--red-hi)}
.top-r{display:flex;align-items:center;gap:12px}
.count{font-size:13px;color:var(--muted);direction:ltr}
.bar{height:2px}
.bar i{display:block;height:100%;width:0;background:var(--red);transition:width .3s ease}
[dir=rtl] .bar i{margin-inline-start:0}
.lang-sel{appearance:none;-webkit-appearance:none;background:var(--chip) url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 10 6'%3E%3Cpath d='M1 1l4 4 4-4' fill='none' stroke='%239a9893' stroke-width='1.5'/%3E%3C/svg%3E") no-repeat right 10px center/10px 6px;color:var(--text);border:1px solid var(--line-2);border-radius:8px;height:32px;padding:0 28px 0 10px;font:inherit;font-size:13px}
[dir=rtl] .lang-sel{background-position:left 10px center;padding:0 10px 0 28px}
.langs{display:flex;flex-wrap:wrap;gap:6px;padding-top:22px}
.langs button{background:transparent;color:var(--muted);border:1px solid var(--line-2);border-radius:999px;height:34px;padding:0 14px;font:inherit;font-size:14px;cursor:pointer}
.langs button[aria-pressed=true]{color:#fff;border-color:var(--red-hi);background:rgba(196,34,47,.2)}
.land{padding:40px 0 0}
.land .word{font-size:clamp(88px,28vw,128px)}
[dir=rtl] .land .word{text-align:right}
.land p{margin-top:26px;font-size:18px;max-width:32ch}
.land p+p{margin-top:12px;font-size:16px;color:var(--muted)}
.pick{margin-top:34px;display:flex;flex-direction:column;gap:12px}
.choice{display:flex;align-items:center;justify-content:space-between;gap:16px;padding:20px 18px;border:1px solid var(--line-2);border-radius:14px;background:var(--panel);text-decoration:none;transition:border-color .15s,background .15s}
.choice:hover,.choice:focus-visible{border-color:var(--red-hi);outline:none}
.choice:active{background:#18181b}
.choice strong{display:block;font-size:19px;font-weight:680}
.choice small{display:block;margin-top:3px;font-size:14px;color:var(--muted)}
.choice .arrow{font-size:22px;color:var(--muted)}
[dir=rtl] .choice .arrow{transform:scaleX(-1)}
.land p.fine{margin-top:28px;font-size:13px;color:var(--dim)}
.step{animation:in .25s ease both}
@keyframes in{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}
.sh{padding:30px 0 4px}
.sh h2{font-size:30px;font-weight:740;letter-spacing:-.01em;line-height:1.15}
.sh p{margin-top:8px;color:var(--muted);font-size:15px}
fieldset.q{border:0;border-bottom:1px solid var(--line);padding:24px 0}
fieldset.q:last-child{border-bottom:0}
legend{display:contents}
.qt{display:block;font-size:17px;font-weight:620;line-height:1.35}
.qt em{font-style:normal;font-weight:400;font-size:13px;color:var(--dim);margin-inline-start:4px}
.qh{display:block;font-size:14px;color:var(--muted);margin-top:4px}
.opts{display:flex;flex-direction:column;gap:8px;margin-top:14px}
.compact .opts{flex-direction:row;flex-wrap:wrap}
.opt{position:relative;cursor:pointer;display:block}
.opt input{position:absolute;opacity:0;pointer-events:none}
.opt span{display:flex;align-items:center;min-height:46px;padding:10px 14px;border-radius:10px;background:var(--chip);border:1px solid var(--line-2);font-size:15px;transition:background .12s,border-color .12s}
.compact .opt span{min-height:42px;padding:8px 13px}
[dir=rtl] .opt span[dir=ltr]{justify-content:flex-end}
.opt input:checked+span{background:rgba(196,34,47,.2);border-color:var(--red-hi);color:#fff}
.opt input:focus-visible+span{outline:2px solid var(--red-hi);outline-offset:2px}
.box span::before{content:'';flex:none;width:15px;height:15px;margin-inline-end:10px;border-radius:4px;border:1.5px solid #4a4a50}
.box input:checked+span::before{background:var(--red-hi) url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16'%3E%3Cpath d='M4 8.5l2.5 2.5L12 5.5' fill='none' stroke='white' stroke-width='2'/%3E%3C/svg%3E") center/13px no-repeat;border-color:var(--red-hi)}
.field{width:100%;min-height:48px;margin-top:14px;padding:12px 14px;border-radius:10px;background:var(--chip);border:1px solid var(--line-2);color:var(--text);font:inherit;font-size:16px;outline:none;resize:vertical}
.field:focus{border-color:var(--red-hi)}
.field::placeholder{color:var(--dim)}
.other-text{margin-top:8px}
.scale{display:grid;grid-template-columns:repeat(auto-fit,minmax(0,1fr));gap:6px;margin-top:14px;direction:ltr}
.scale span{justify-content:center;padding:0}
.ends{display:flex;justify-content:space-between;margin-top:8px;font-size:13px;color:var(--dim);direction:ltr}
.grid{margin-top:8px}
.row{padding:14px 0;border-top:1px solid var(--line)}
.row:first-child{border-top:0}
.rl{font-size:15px}
.rc{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin-top:10px}
.rc span{justify-content:center;text-align:center;min-height:40px;padding:6px;font-size:14px}
.err{display:none;margin-top:10px;font-size:14px;color:var(--red-hi)}
.q.invalid .qt{color:var(--red-hi)}
.q.invalid .err{display:block}
.dock{position:fixed;left:0;right:0;bottom:0;z-index:5;background:var(--bg);border-top:1px solid var(--line);padding:12px 20px calc(12px + env(safe-area-inset-bottom))}
.dock-in{max-width:540px;margin:0 auto;display:flex;gap:10px;align-items:center}
.btn{flex:1;display:inline-flex;align-items:center;justify-content:center;height:52px;padding:0 20px;border-radius:12px;font:inherit;font-size:16px;font-weight:650;border:0;cursor:pointer;text-decoration:none;transition:transform .1s,opacity .2s}
.btn:active{transform:scale(.98)}
.btn-red{background:var(--red);color:#fff}
.btn-red:hover{background:#d02634}
.btn-line{background:transparent;border:1px solid var(--line-2);color:var(--text)}
.btn-back{flex:none;background:transparent;color:var(--muted);padding:0 14px}
.btn[disabled]{opacity:.55;pointer-events:none}
.btn:focus-visible{outline:2px solid var(--red-hi);outline-offset:3px}
.hp{position:absolute;inset-inline-start:0;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
.done{padding:70px 0 0}
.done h2{font-size:34px;font-weight:740;line-height:1.15}
.done p{margin-top:14px;color:var(--muted);font-size:17px;max-width:34ch}
.done .btn{width:100%;margin-top:26px}
.done .more{display:block;margin-top:18px;font-size:15px;color:var(--text)}
.fail{margin-top:14px;color:var(--red-hi);font-size:15px}
@media (prefers-reduced-motion:reduce){.step{animation:none}}
`;

// Shared runtime: picks the language (?lang=, saved choice, then browser), swaps every
// [data-t] text and [data-tp] placeholder, sets dir=rtl for Arabic, keeps links on the same language.
const I18N_JS = `window.LOCKIN_DICT=${JSON.stringify(dict)};
(function(){
  var D=window.LOCKIN_DICT,CODES=${JSON.stringify(LANGS.map((l) => l[0]))},cur='en';
  function pick(){
    var q=null;try{q=new URLSearchParams(location.search).get('lang')}catch(e){}
    if(q&&CODES.indexOf(q)>=0)return q;
    try{var s=localStorage.getItem('lockin-lang');if(s&&CODES.indexOf(s)>=0)return s}catch(e){}
    var n=(navigator.language||'en').slice(0,2).toLowerCase();return CODES.indexOf(n)>=0?n:'en';
  }
  function t(s){return cur==='en'||!D[cur]?s:(D[cur][s]||s)}
  function apply(code){
    cur=code;try{localStorage.setItem('lockin-lang',code)}catch(e){}
    var h=document.documentElement;h.lang=code;h.dir=code==='ar'?'rtl':'ltr';
    [].forEach.call(document.querySelectorAll('[data-t]'),function(el){if(el._en==null)el._en=el.textContent;el.textContent=t(el._en)});
    [].forEach.call(document.querySelectorAll('[data-tp]'),function(el){if(el._en==null)el._en=el.getAttribute('placeholder');el.setAttribute('placeholder',t(el._en))});
    if(h.dataset.title)document.title='LOCK IN · '+t(h.dataset.title);
    [].forEach.call(document.querySelectorAll('a[data-keep]'),function(a){a.href=a.getAttribute('data-keep')+(code==='en'?'':'?lang='+code)});
    [].forEach.call(document.querySelectorAll('.langs button'),function(b){b.setAttribute('aria-pressed',b.value===code)});
    var sel=document.getElementById('lang');if(sel)sel.value=code;
    var hid=document.querySelector('input[name=lang]');if(hid)hid.value=code;
    document.dispatchEvent(new Event('langchange'));
  }
  window.LOCKIN={t:t,apply:apply,get lang(){return cur}};
  document.addEventListener('DOMContentLoaded',function(){
    [].forEach.call(document.querySelectorAll('.langs button'),function(b){b.addEventListener('click',function(){apply(b.value)})});
    var sel=document.getElementById('lang');if(sel)sel.addEventListener('change',function(){apply(sel.value)});
    apply(pick());
  });
})();
`;

const head = (titleKey) => `<!doctype html>
<html lang="en" data-title="${esc(titleKey)}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="theme-color" content="#0a0a0b">
<title>LOCK IN · ${esc(titleKey)}</title>
<meta name="description" content="${esc(UI.shareText)}">
<meta property="og:title" content="LOCK IN">
<meta property="og:description" content="${esc(UI.shareText)}">
<meta property="og:type" content="website">
${SITE_URL ? `<meta property="og:image" content="${SITE_URL}/og.png"><meta name="twitter:card" content="summary_large_image">` : ''}
<link rel="icon" href="favicon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="apple-touch-icon.png">
<link rel="preload" href="fonts/archivo.woff2" as="font" type="font/woff2" crossorigin>
<style>${CSS}</style>
<script src="i18n.js"></script>
</head>
<body>`;

const langButtons = `<div class="langs" role="group" aria-label="Language">${LANGS.map(([c, n]) => `<button type="button" value="${c}" lang="${c}" aria-pressed="${c === 'en'}">${n}</button>`).join('')}</div>`;
const langSelect = `<select id="lang" class="lang-sel" aria-label="Language">${LANGS.map(([c, n]) => `<option value="${c}" lang="${c}">${n}</option>`).join('')}</select>`;

const landing = `${head('Survey')}
<main class="wrap">
${langButtons}
<section class="land">
  <h1 class="word">Lock<br>in<b>.</b></h1>
  ${T(UI.intro, 'p')}
  ${T(UI.intro2, 'p')}
  <div class="pick">
    <a class="choice" href="workout.html" data-keep="workout.html"><div>${T(UI.workout, 'strong')}${T(UI.workoutSub, 'small')}</div><span class="arrow">→</span></a>
    <a class="choice" href="coach.html" data-keep="coach.html"><div>${T(UI.coach, 'strong')}${T(UI.coachSub, 'small')}</div><span class="arrow">→</span></a>
  </div>
  ${T(UI.fine, 'p', 'fine')}
</section>
</main>
</body>
</html>
`;

function formPage(f) {
  const steps = f.steps
    .map(
      (s, i) => `<section class="step" data-i="${i}"${i ? ' hidden' : ''}>
  <header class="sh">${T(s.title, 'h2')}${s.note ? T(s.note, 'p') : ''}</header>
  ${s.questions.map(question).join('\n  ')}
</section>`,
    )
    .join('\n');
  const other = f.name === 'coach' ? `<a class="more" href="workout.html" data-keep="workout.html" data-t>${esc(UI.toWorkout)}</a>` : `<a class="more" href="coach.html" data-keep="coach.html" data-t>${esc(UI.toCoach)}</a>`;
  const js = `
(function(){
  var L=window.LOCKIN,form=document.getElementById('f'),steps=[].slice.call(form.querySelectorAll('.step'));
  var back=document.getElementById('back'),next=document.getElementById('next'),bar=document.querySelector('.bar i'),count=document.getElementById('count');
  var i=0,N=steps.length,sending=false;
  function label(){back.textContent=L.t(${JSON.stringify(UI.back)});if(!sending)next.textContent=L.t(i===N-1?${JSON.stringify(UI.send)}:${JSON.stringify(UI.next)})}
  function show(n){i=n;steps.forEach(function(s,k){s.hidden=k!==n});bar.style.width=((n+1)/N*100)+'%';count.textContent=(n+1)+' / '+N;back.hidden=n===0;label();window.scrollTo(0,0)}
  function answered(q){var t=q.dataset.type;if(t==='check')return !!q.querySelector('input[type=checkbox]:checked');if(t==='radio'||t==='scale')return !!q.querySelector('input:checked');var f=q.querySelector('.field');return f?!!f.value.trim():true}
  function check(){var bad=null;[].forEach.call(steps[i].querySelectorAll('.q[data-required]'),function(q){var ok=answered(q);q.classList.toggle('invalid',!ok);if(!ok&&!bad)bad=q});if(bad)bad.scrollIntoView({behavior:'smooth',block:'center'});return !bad}
  form.addEventListener('change',function(e){
    var q=e.target.closest('.q');if(q&&answered(q))q.classList.remove('invalid');
    if(e.target.dataset.other!==undefined){var b=q.querySelector('.other-text');b.hidden=!e.target.checked;if(e.target.checked)b.focus()}
    var g=e.target.dataset.group;if(g)form.querySelector('input[type=hidden][name="'+g+'"]').value=[].map.call(form.querySelectorAll('input[data-group="'+g+'"]:checked'),function(x){return x.value}).join(' | ');
  });
  back.addEventListener('click',function(){if(i>0)show(i-1)});
  next.addEventListener('click',function(){if(!check())return;if(i<N-1)return show(i+1);send()});
  function send(){
    sending=true;next.disabled=true;next.textContent=L.t(${JSON.stringify(UI.sending)});document.getElementById('fail').hidden=true;
    fetch('/',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams(new FormData(form)).toString()})
      .then(function(r){if(!r.ok)throw 0;form.hidden=true;document.querySelector('.dock').hidden=true;document.querySelector('.top').hidden=true;document.getElementById('done').hidden=false;window.scrollTo(0,0)})
      .catch(function(){sending=false;document.getElementById('fail').hidden=false;next.disabled=false;next.textContent=L.t(${JSON.stringify(UI.retry)})});
  }
  document.getElementById('share').addEventListener('click',function(){var b=this,u=location.origin+'/';if(navigator.share)navigator.share({title:'LOCK IN',text:L.t(${JSON.stringify(UI.shareText)}),url:u}).catch(function(){});else if(navigator.clipboard)navigator.clipboard.writeText(u).then(function(){b.textContent=L.t(${JSON.stringify(UI.copied)})})});
  document.addEventListener('langchange',label);
  show(0);
})();`;
  return `${head(f.name === 'coach' ? UI.titleCoach : UI.titleWorkout)}
<div class="top"><div class="top-in"><a class="word" href="index.html" data-keep="index.html">Lock in<b>.</b></a><div class="top-r">${langSelect}<span class="count" id="count">1 / ${f.steps.length}</span></div></div><div class="bar"><i></i></div></div>
<main class="wrap">
<form id="f" name="${f.name}" method="POST" action="/thanks.html" data-netlify="true" netlify-honeypot="bot-field" novalidate>
<input type="hidden" name="form-name" value="${f.name}">
<input type="hidden" name="lang" value="en">
<p class="hp"><label>Leave this empty <input name="bot-field" tabindex="-1" autocomplete="off"></label></p>
${steps}
${T(UI.fail, 'p', 'fail').replace('<p class="fail"', '<p class="fail" id="fail" hidden')}
</form>
<section class="done" id="done" hidden>
  ${T(UI.thanks, 'h2')}
  ${T(UI.thanksText, 'p')}
  <button type="button" class="btn btn-line" id="share" data-t>${esc(UI.share)}</button>
  ${other}
</section>
</main>
<div class="dock"><div class="dock-in"><button type="button" class="btn btn-back" id="back" hidden>Back</button><button type="button" class="btn btn-red" id="next">Next</button></div></div>
<script>${js}</script>
</body>
</html>
`;
}

const thanks = `${head(UI.thanks)}<main class="wrap"><section class="done">${T(UI.thanks, 'h2')}${T(UI.thanksText, 'p')}<a class="btn btn-line" href="index.html" data-keep="index.html" data-t>${esc(UI.home)}</a></section></main></body></html>`;

rmSync(out, { recursive: true, force: true });
mkdirSync(path.join(out, 'fonts'), { recursive: true });
writeFileSync(path.join(out, 'index.html'), landing);
for (const f of Object.values(FORMS)) writeFileSync(path.join(out, `${f.name}.html`), formPage(f));
writeFileSync(path.join(out, 'thanks.html'), thanks);
writeFileSync(path.join(out, 'i18n.js'), I18N_JS);
copyFileSync(path.join(root, 'node_modules/@fontsource-variable/archivo/files/archivo-latin-wdth-normal.woff2'), path.join(out, 'fonts/archivo.woff2'));
copyFileSync(path.join(here, 'fonts/noto-arabic.woff2'), path.join(out, 'fonts/noto-arabic.woff2'));
copyFileSync(path.join(here, 'fonts/noto-devanagari.woff2'), path.join(out, 'fonts/noto-devanagari.woff2'));
copyFileSync(path.join(root, 'public/favicon.svg'), path.join(out, 'favicon.svg'));
copyFileSync(path.join(root, 'public/icons/apple-touch-icon.png'), path.join(out, 'apple-touch-icon.png'));
writeFileSync(path.join(out, '_headers'), '/*\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: strict-origin-when-cross-origin\n/fonts/*\n  Cache-Control: public, max-age=31536000, immutable\n');
const count = (f) => f.steps.reduce((n, s) => n + s.questions.length, 0);
console.log(`survey/site built · workout ${count(FORMS.workout)} q / ${FORMS.workout.steps.length} steps · coach ${count(FORMS.coach)} q / ${FORMS.coach.steps.length} · languages: en ${Object.keys(dict).join(' ')}`);
