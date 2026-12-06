// Builds the static survey site for Netlify: node survey/build.mjs  →  survey/site/
//   index.html    pick "I work out" or "I coach"
//   workout.html  Netlify form "workout"
//   coach.html    Netlify form "coach"
// Netlify Forms reads the <form data-netlify> in the static HTML at deploy time, so every field
// is rendered here. Optional: SITE_URL=https://x.netlify.app adds absolute link-preview tags.
import { copyFileSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { FORMS } from './questions.mjs';

const here = path.dirname(new URL(import.meta.url).pathname);
const root = path.resolve(here, '..');
const out = path.join(here, 'site');
const SITE_URL = (process.env.SITE_URL || '').replace(/\/$/, '');

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function question(q) {
  const head = `<legend><span class="qt">${esc(q.title)}${q.required ? '' : ' <em>optional</em>'}</span>${q.help ? `<span class="qh">${esc(q.help)}</span>` : ''}</legend>`;
  const attrs = `class="q${q.compact ? ' compact' : ''}" data-type="${q.type}"${q.required ? ' data-required' : ''}`;
  let body = '';
  if (q.type === 'radio') {
    body = `<div class="opts">${q.options.map((o) => `<label class="opt"><input type="radio" name="${q.id}" value="${esc(o)}"><span>${esc(o)}</span></label>`).join('')}</div>`;
  } else if (q.type === 'check') {
    // Unnamed boxes + one hidden field per group, so each question is one readable column in Netlify.
    body = `<input type="hidden" name="${q.id}" value=""><div class="opts">${q.options
      .map((o) => `<label class="opt box"><input type="checkbox" data-group="${q.id}" value="${esc(o)}"><span>${esc(o)}</span></label>`)
      .join('')}${q.other ? `<label class="opt box"><input type="checkbox" data-group="${q.id}" data-other value="Other"><span>Other</span></label>` : ''}</div>${
      q.other ? `<input class="field other-text" type="text" name="${q.id}_other" placeholder="Other…" hidden>` : ''
    }`;
  } else if (q.type === 'text') {
    body = `<input class="field" type="text" name="${q.id}" placeholder="${esc(q.placeholder || '')}" autocomplete="${q.autocomplete || 'on'}">`;
  } else if (q.type === 'textarea') {
    body = `<textarea class="field" name="${q.id}" rows="3"></textarea>`;
  } else if (q.type === 'scale') {
    const n = [];
    for (let i = q.min; i <= q.max; i++) n.push(i);
    body = `<div class="scale">${n.map((i) => `<label class="opt"><input type="radio" name="${q.id}" value="${i}"><span>${i}</span></label>`).join('')}</div><div class="ends"><span>${esc(q.labels[0])}</span><span>${esc(q.labels[1])}</span></div>`;
  } else if (q.type === 'grid') {
    body = `<div class="grid">${q.rows
      .map(
        ([id, label]) =>
          `<div class="row"><div class="rl">${esc(label)}</div><div class="rc">${q.columns
            .map((c) => `<label class="opt"><input type="radio" name="${q.id}_${id}" value="${esc(c)}"><span>${esc(c)}</span></label>`)
            .join('')}</div></div>`,
      )
      .join('')}</div>`;
  }
  return `<fieldset ${attrs}>${head}${body}<p class="err" role="alert">Please answer this one</p></fieldset>`;
}

const CSS = `
@font-face{font-family:'Archivo';src:url(fonts/archivo.woff2) format('woff2');font-weight:100 900;font-stretch:62% 125%;font-display:swap}
:root{--bg:#0a0a0b;--panel:#121214;--chip:#17171a;--line:#232327;--line-2:#2e2e33;--text:#eeece7;--muted:#9a9893;--dim:#66645f;--red:#c4222f;--red-hi:#e0333f;color-scheme:dark}
*{box-sizing:border-box;margin:0;padding:0}
[hidden]{display:none!important}
html,body{background:var(--bg)}
body{color:var(--text);font-family:'Archivo',system-ui,-apple-system,sans-serif;font-stretch:100%;font-size:16px;line-height:1.45;-webkit-font-smoothing:antialiased;-webkit-tap-highlight-color:transparent}
a{color:inherit}
.wrap{max-width:540px;margin:0 auto;padding:0 20px 130px}
.word{font-stretch:72%;font-weight:830;text-transform:uppercase;letter-spacing:-.01em;line-height:.88}
.top{position:sticky;top:0;z-index:5;background:var(--bg);border-bottom:1px solid var(--line)}
.top-in{max-width:540px;margin:0 auto;height:54px;padding:0 20px;display:flex;align-items:center;justify-content:space-between}
.top .word{font-size:20px;text-decoration:none}
.top .word b{color:var(--red-hi)}
.count{font-size:13px;color:var(--muted)}
.bar{height:2px}
.bar i{display:block;height:100%;width:0;background:var(--red);transition:width .3s ease}
.land{padding:64px 0 0}
.land .word{font-size:clamp(88px,28vw,128px)}
.land .word b{color:var(--red-hi)}
.land p{margin-top:26px;font-size:18px;max-width:32ch}
.land p+p{margin-top:12px;font-size:16px;color:var(--muted)}
.pick{margin-top:34px;display:flex;flex-direction:column;gap:12px}
.choice{display:flex;align-items:center;justify-content:space-between;gap:16px;padding:20px 18px;border:1px solid var(--line-2);border-radius:14px;background:var(--panel);text-decoration:none;transition:border-color .15s,background .15s}
.choice:hover,.choice:focus-visible{border-color:var(--red-hi);outline:none}
.choice:active{background:#18181b}
.choice strong{display:block;font-size:19px;font-weight:680}
.choice small{display:block;margin-top:3px;font-size:14px;color:var(--muted)}
.choice .arrow{font-size:22px;color:var(--muted)}
.fine{margin-top:28px;font-size:13px;color:var(--dim)}
.land p.fine{font-size:13px;color:var(--dim)}
.step{animation:in .25s ease both}
@keyframes in{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}
.sh{padding:30px 0 4px}
.sh h2{font-size:30px;font-weight:740;letter-spacing:-.01em;line-height:1.1}
.sh p{margin-top:8px;color:var(--muted);font-size:15px}
fieldset.q{border:0;border-bottom:1px solid var(--line);padding:24px 0}
fieldset.q:last-child{border-bottom:0}
legend{display:contents}
.qt{display:block;font-size:17px;font-weight:620;line-height:1.3}
.qt em{font-style:normal;font-weight:400;font-size:13px;color:var(--dim);margin-left:4px}
.qh{display:block;font-size:14px;color:var(--muted);margin-top:4px}
.opts{display:flex;flex-direction:column;gap:8px;margin-top:14px}
.compact .opts{flex-direction:row;flex-wrap:wrap}
.opt{position:relative;cursor:pointer;display:block}
.opt input{position:absolute;opacity:0;pointer-events:none}
.opt span{display:flex;align-items:center;min-height:46px;padding:10px 14px;border-radius:10px;background:var(--chip);border:1px solid var(--line-2);font-size:15px;transition:background .12s,border-color .12s}
.compact .opt span{min-height:42px;padding:8px 13px}
.opt input:checked+span{background:rgba(196,34,47,.2);border-color:var(--red-hi);color:#fff}
.opt input:focus-visible+span{outline:2px solid var(--red-hi);outline-offset:2px}
.box span::before{content:'';flex:none;width:15px;height:15px;margin-right:10px;border-radius:4px;border:1.5px solid #4a4a50}
.box input:checked+span::before{background:var(--red-hi) url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16'%3E%3Cpath d='M4 8.5l2.5 2.5L12 5.5' fill='none' stroke='white' stroke-width='2'/%3E%3C/svg%3E") center/13px no-repeat;border-color:var(--red-hi)}
.field{width:100%;min-height:48px;margin-top:14px;padding:12px 14px;border-radius:10px;background:var(--chip);border:1px solid var(--line-2);color:var(--text);font:inherit;font-size:16px;outline:none;resize:vertical}
.field:focus{border-color:var(--red-hi)}
.field::placeholder{color:var(--dim)}
.other-text{margin-top:8px}
.scale{display:grid;grid-template-columns:repeat(auto-fit,minmax(0,1fr));gap:6px;margin-top:14px}
.scale span{justify-content:center;padding:0}
.ends{display:flex;justify-content:space-between;margin-top:8px;font-size:13px;color:var(--dim)}
.grid{margin-top:8px}
.row{padding:14px 0;border-top:1px solid var(--line)}
.row:first-child{border-top:0}
.rl{font-size:15px}
.rc{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin-top:10px}
.rc span{justify-content:center;min-height:40px;padding:6px;font-size:14px}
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
.hp{position:absolute;left:-9999px}
.done{padding:70px 0 0}
.done h2{font-size:34px;font-weight:740;line-height:1.1}
.done p{margin-top:14px;color:var(--muted);font-size:17px;max-width:34ch}
.done .btn{width:100%;margin-top:26px}
.done .more{display:block;margin-top:18px;font-size:15px;color:var(--text)}
.fail{margin-top:14px;color:var(--red-hi);font-size:15px}
@media (prefers-reduced-motion:reduce){.step{animation:none}}
`;

const head = (title, desc) => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="theme-color" content="#0a0a0b">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:type" content="website">
${SITE_URL ? `<meta property="og:image" content="${SITE_URL}/og.png"><meta name="twitter:card" content="summary_large_image">` : ''}
<link rel="icon" href="favicon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="apple-touch-icon.png">
<link rel="preload" href="fonts/archivo.woff2" as="font" type="font/woff2" crossorigin>
<style>${CSS}</style>
</head>
<body>`;

const DESC = 'A short survey for people who train in the UAE, and for coaches.';

const landing = `${head('LOCK IN · survey', DESC)}
<main class="wrap">
<section class="land">
  <h1 class="word">Lock<br>in<b>.</b></h1>
  <p>I'm building an app for people who train in the UAE, to help you stay consistent and find people to train with.</p>
  <p>Before I build more, I want to hear how it actually is for you. It takes about 5 minutes.</p>
  <div class="pick">
    <a class="choice" href="workout.html"><div><strong>I work out</strong><small>Gym, running, padel, fighting, anything. Or you want to start.</small></div><span class="arrow">→</span></a>
    <a class="choice" href="coach.html"><div><strong>I coach</strong><small>PT, classes, teams or online. About 4 minutes.</small></div><span class="arrow">→</span></a>
  </div>
  <p class="fine">Anonymous unless you leave your number at the end. I only use the answers for this research and delete them if you ask.</p>
</section>
</main>
</body>
</html>
`;

function formPage(f) {
  const steps = f.steps
    .map(
      (s, i) => `<section class="step" data-i="${i}"${i ? ' hidden' : ''}>
  <header class="sh"><h2>${esc(s.title)}</h2>${s.note ? `<p>${esc(s.note)}</p>` : ''}</header>
  ${s.questions.map(question).join('\n  ')}
</section>`,
    )
    .join('\n');
  const other =
    f.name === 'coach'
      ? '<a class="more" href="workout.html">Do you train yourself too? Fill in the workout one →</a>'
      : '<a class="more" href="coach.html">Coach as well? There’s a short one for coaches →</a>';
  const js = `
(function(){
  var form=document.getElementById('f'),steps=[].slice.call(form.querySelectorAll('.step'));
  var back=document.getElementById('back'),next=document.getElementById('next'),bar=document.querySelector('.bar i'),count=document.getElementById('count');
  var i=0,N=steps.length;
  function show(n){i=n;steps.forEach(function(s,k){s.hidden=k!==n});bar.style.width=((n+1)/N*100)+'%';count.textContent=(n+1)+' / '+N;back.hidden=n===0;next.textContent=n===N-1?'Send':'Next';window.scrollTo(0,0)}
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
    next.disabled=true;next.textContent='Sending…';document.getElementById('fail').hidden=true;
    fetch('/',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams(new FormData(form)).toString()})
      .then(function(r){if(!r.ok)throw 0;form.hidden=true;document.querySelector('.dock').hidden=true;document.querySelector('.top').hidden=true;document.getElementById('done').hidden=false;window.scrollTo(0,0)})
      .catch(function(){document.getElementById('fail').hidden=false;next.disabled=false;next.textContent='Try again'});
  }
  document.getElementById('share').addEventListener('click',function(){var u=location.origin+'/';if(navigator.share)navigator.share({title:'LOCK IN',text:'Quick survey for people who train in the UAE',url:u}).catch(function(){});else if(navigator.clipboard)navigator.clipboard.writeText(u).then(function(){document.getElementById('share').textContent='Link copied'})});
  show(0);
})();`;
  return `${head(`LOCK IN · ${f.title.toLowerCase()}`, DESC)}
<div class="top"><div class="top-in"><a class="word" href="index.html">Lock in<b>.</b></a><span class="count" id="count">1 / ${f.steps.length}</span></div><div class="bar"><i></i></div></div>
<main class="wrap">
<form id="f" name="${f.name}" method="POST" action="/thanks.html" data-netlify="true" netlify-honeypot="bot-field" novalidate>
<input type="hidden" name="form-name" value="${f.name}">
<p class="hp"><label>Leave this empty <input name="bot-field" tabindex="-1" autocomplete="off"></label></p>
${steps}
<p class="fail" id="fail" hidden>That didn't send. Check your connection and try again.</p>
</form>
<section class="done" id="done" hidden>
  <h2>Thank you.</h2>
  <p>That really helps. If you said yes to a session and left your number, I'll message you with dates.</p>
  <button type="button" class="btn btn-line" id="share">Send it to a friend who trains</button>
  ${other}
</section>
</main>
<div class="dock"><div class="dock-in"><button type="button" class="btn btn-back" id="back" hidden>Back</button><button type="button" class="btn btn-red" id="next">Next</button></div></div>
<script>${js}</script>
</body>
</html>
`;
}

const thanks = `${head('LOCK IN · thank you', DESC)}<main class="wrap"><section class="done"><h2>Thank you.</h2><p>That really helps. If you said yes to a session and left your number, I'll message you with dates.</p><a class="btn btn-line" href="index.html">Back to start</a></section></main></body></html>`;

rmSync(out, { recursive: true, force: true });
mkdirSync(path.join(out, 'fonts'), { recursive: true });
writeFileSync(path.join(out, 'index.html'), landing);
for (const f of Object.values(FORMS)) writeFileSync(path.join(out, `${f.name}.html`), formPage(f));
writeFileSync(path.join(out, 'thanks.html'), thanks);
copyFileSync(path.join(root, 'node_modules/@fontsource-variable/archivo/files/archivo-latin-wdth-normal.woff2'), path.join(out, 'fonts/archivo.woff2'));
copyFileSync(path.join(root, 'public/favicon.svg'), path.join(out, 'favicon.svg'));
copyFileSync(path.join(root, 'public/icons/apple-touch-icon.png'), path.join(out, 'apple-touch-icon.png'));
writeFileSync(path.join(out, '_headers'), '/*\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: strict-origin-when-cross-origin\n/fonts/*\n  Cache-Control: public, max-age=31536000, immutable\n');
const count = (f) => f.steps.reduce((n, s) => n + s.questions.length, 0);
console.log(`survey/site built · workout ${count(FORMS.workout)} questions / ${FORMS.workout.steps.length} steps · coach ${count(FORMS.coach)} / ${FORMS.coach.steps.length}`);
