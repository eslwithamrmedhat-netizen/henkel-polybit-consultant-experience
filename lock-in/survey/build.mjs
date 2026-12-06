// Builds the static survey site for Netlify: node survey/build.mjs  →  survey/site/
//   index.html    language picker + "I play or train" / "I coach"
//   workout.html  Netlify form "workout"   (one card per screen)
//   coach.html    Netlify form "coach"
//   i18n.js       translations (i18n/<lang>.json) + the language switcher
// Netlify Forms reads the <form data-netlify> in the static HTML at deploy time, so every field is
// rendered here in English. Submitted values are always the English option text whatever language
// the person reads, so results line up; the reader's language goes in `lang`, their end card in `type`.
// The first-name field has no name attribute: it is only used on screen and never submitted.
// Live address, used for the link-preview image (WhatsApp, Instagram DMs). Change it if the site is renamed.
const SITE_URL = 'https://uaemoves.netlify.app';
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { FORMS } from './questions.mjs';
import { LANGS, RTL, TYPES, UI } from './strings.mjs';

const here = path.dirname(new URL(import.meta.url).pathname);
const root = path.resolve(here, '..');
const out = path.join(here, 'site');

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
// Labels with no letters ("18–24", "5+") stay left-to-right in Arabic/Urdu so ranges don't flip.
const T = (s, tag = 'span', attrs = '') => `<${tag}${attrs ? ' ' + attrs : ''}${/\p{L}/u.test(s) ? ' data-t' : ' dir="ltr"'}>${esc(s)}</${tag}>`;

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
  // In right-to-left languages the "next" arrow points left.
  dict[code] = Object.fromEntries(en.filter((k) => d[k]).map((k) => [k, RTL.includes(code) ? d[k].replace(/→/g, '←') : d[k]]));
}

// ---------- money options in the local currency ----------
// Tier: ['upto', n] | ['under', n] | ['range', a, b] | ['plus', n]. English is the submitted value; each
// language's label is generated here, so prices need no hand translation.
const CURS = ['AED', 'SAR', 'EGP', 'EUR', 'USD'];
const CUR_WORD = { ar: { AED: 'درهم', SAR: 'ريال', EGP: 'جنيه', EUR: 'يورو', USD: 'دولار' }, ur: { AED: 'درہم', SAR: 'ریال', EGP: 'مصری پاؤنڈ', EUR: 'یورو', USD: 'ڈالر' } };
const SYM = { EUR: '€', USD: '$' };
const MONEY_T = {
  en: { upto: 'Up to {x}', under: 'Under {x}', plus: '{x}+' },
  ar: { upto: 'حتى {x}', under: 'أقل من {x}', plus: 'أكثر من {x}' },
  ur: { upto: '{x} تک', under: '{x} سے کم', plus: '{x} سے زیادہ' },
  hi: { upto: '{x} तक', under: '{x} से कम', plus: '{x} से ज़्यादा' },
  ru: { upto: 'До {x}', under: 'Меньше {x}', plus: 'Больше {x}' },
  fr: { upto: 'Jusqu’à {x}', under: 'Moins de {x}', plus: 'Plus de {x}' },
  es: { upto: 'Hasta {x}', under: 'Menos de {x}', plus: 'Más de {x}' },
};
function num(lang, n) {
  if (n < 1000) return String(n);
  if (lang === 'ru' || lang === 'fr') return String(n).replace(/\B(?=(\d{3})+$)/g, '\u00a0');
  if (lang === 'es') return String(n);
  return String(n).replace(/\B(?=(\d{3})+$)/g, ',');
}
function amount(lang, C, a, b) {
  const n = b == null ? num(lang, a) : `${num(lang, a)}–${num(lang, b)}`;
  if (CUR_WORD[lang]) return `${n} ${CUR_WORD[lang][C]}`;
  if (SYM[C] && (lang === 'en' || lang === 'hi')) return SYM[C] + n;
  return `${n}${SYM[C] ? '\u00a0' + SYM[C] : ' ' + C}`;
}
function moneyLabel(lang, C, t) {
  if (t[0] === 'range') return amount(lang, C, t[1], t[2]);
  const x = amount(lang, C, t[1]);
  return lang === 'en' && t[0] === 'plus' ? x.replace(/^(€|\$)?([\d,]+)/, '$1$2+') : MONEY_T[lang][t[0]].replace('{x}', x);
}
// English "100+ AED" / "€20+" style for the plus tier
const moneyEn = (C, t) => (t[0] === 'plus' ? (SYM[C] ? `${SYM[C]}${num('en', t[1])}+` : `${num('en', t[1])}+ ${C}`) : moneyLabel('en', C, t));
for (const f of Object.values(FORMS))
  for (const c of f.cards)
    for (const q of c.questions)
      if (q.money)
        for (const C of CURS)
          for (const t of q.money[C]) for (const code of Object.keys(dict)) dict[code][moneyEn(C, t)] = moneyLabel(code, C, t);

function question(q) {
  const title = q.titleBy
    ? T(q.title, 'span', 'data-vdef') + Object.entries(q.titleBy).map(([k, t]) => T(t, 'span', `data-v="${k}" hidden`)).join('')
    : T(q.title);
  const head = `<legend><span class="qt">${title}${q.required || q.local || q.needIf ? '' : ` ${T(UI.optional, 'em')}`}</span>${q.help ? T(q.help, 'span', 'class="qh"') : ''}</legend>`;
  const attrs = `class="q${q.compact ? ' compact' : ''}" data-type="${q.type}"${q.required ? ' data-required' : ''}${q.max ? ` data-max="${q.max}"` : ''}${q.only ? ` data-only="${q.only}" hidden` : ''}${q.not ? ` data-not="${q.not}"` : ''}${q.needIf ? ` data-need="${q.needIf[0]}" data-need-val="${esc(q.needIf[1])}"` : ''}`;
  let body = '';
  if (q.money) {
    const opt = (v, lbl) => `<label class="opt"><input type="radio" name="${q.id}" value="${esc(v)}">${lbl}</label>`;
    body = CURS.map((C) => `<div class="opts" data-cur="${C}"${C === 'AED' ? '' : ' hidden'}>${[...q.money.pre.map((p) => opt(p, T(p))), ...q.money[C].map((t) => opt(moneyEn(C, t), `<span data-t>${esc(moneyEn(C, t))}</span>`))].join('')}</div>`).join('');
  } else if (q.type === 'radio') {
    body = `<div class="opts">${q.options.map((o) => `<label class="opt"><input type="radio" name="${q.id}" value="${esc(o)}">${T(o)}</label>`).join('')}</div>`;
  } else if (q.type === 'check') {
    // Unnamed boxes + one hidden field per group, so each question is one readable column in Netlify.
    body = `<input type="hidden" name="${q.id}" value=""><div class="opts">${q.options
      .map((o) => `<label class="opt box"><input type="checkbox" data-group="${q.id}" value="${esc(o)}">${T(o)}</label>`)
      .join('')}${q.other ? `<label class="opt box"><input type="checkbox" data-group="${q.id}" data-other value="Other">${T(UI.other)}</label>` : ''}</div>${
      q.other ? `<input class="field other-text" type="text" name="${q.id}_other" placeholder="${esc(UI.otherPh)}" data-tp dir="auto" hidden>` : ''
    }`;
  } else if (q.type === 'text') {
    const nm = q.local ? `id="${q.id}" maxlength="24"` : `name="${q.id}"`;
    body = `<input class="field" type="text" ${nm} placeholder="${esc(q.placeholder || '')}"${q.placeholder && /\p{L}/u.test(q.placeholder) ? ' data-tp' : ''} autocomplete="${q.autocomplete || 'on'}" dir="auto">`;
  } else if (q.type === 'scale') {
    const n = [];
    for (let i = q.min; i <= q.max; i++) n.push(i);
    body = `<div class="scale">${n.map((i) => `<label class="opt"><input type="radio" name="${q.id}" value="${i}"><span>${i}</span></label>`).join('')}</div><div class="ends">${T(q.labels[0])}${T(q.labels[1])}</div>`;
  }
  return `<fieldset ${attrs}>${head}${body}${T(q.needIf ? UI.wlNeed : UI.required, 'p', 'class="err"')}</fieldset>`;
}

const CSS = `
[hidden]{display:none!important}
@font-face{font-family:'Archivo';src:url(fonts/archivo.woff2) format('woff2');font-weight:100 900;font-stretch:62% 125%;font-display:swap}
@font-face{font-family:'Noto Arabic';src:url(fonts/noto-arabic.woff2) format('woff2');font-weight:100 900;font-display:swap;unicode-range:U+0600-06FF,U+0750-077F,U+0870-08FF,U+FB50-FDFF,U+FE70-FEFF,U+200C-200E}
@font-face{font-family:'Noto Devanagari';src:url(fonts/noto-devanagari.woff2) format('woff2');font-weight:100 900;font-display:swap;unicode-range:U+0900-097F,U+1CD0-1CF9,U+A8E0-A8FF,U+200C-200D,U+25CC}
:root{--bg:#0a0a0b;--panel:#121214;--chip:#17171a;--line:#232327;--line-2:#2e2e33;--text:#eeece7;--muted:#9a9893;--dim:#66645f;--red:#c4222f;--red-hi:#e0333f;color-scheme:dark}
*{box-sizing:border-box;margin:0;padding:0}
[hidden]{display:none!important}
html,body{background:var(--bg)}
body{color:var(--text);font-family:'Archivo','Noto Arabic','Noto Devanagari',system-ui,-apple-system,'Segoe UI',sans-serif;font-stretch:100%;font-size:16px;line-height:1.45;-webkit-font-smoothing:antialiased;-webkit-tap-highlight-color:transparent;overflow-x:hidden}
html[lang=ar] body,html[lang=ur] body{font-size:17px;line-height:1.65}
html[lang=hi] body{line-height:1.6}
a{color:inherit}
.wrap{max-width:540px;margin:0 auto;padding:0 20px 120px}
.disp{font-stretch:75%;font-weight:800;text-transform:uppercase;letter-spacing:-.01em;line-height:.92}
html[lang=ar] .disp,html[lang=ur] .disp,html[lang=hi] .disp{line-height:1.25;letter-spacing:0}
html[lang=ar] .land h1,html[lang=ur] .land h1,html[lang=hi] .land h1{font-size:clamp(40px,11.5vw,60px)}
.dot{color:var(--red-hi)}
/* top bar */
.top{position:sticky;top:0;z-index:5;background:var(--bg)}
.top-in{max-width:540px;margin:0 auto;height:54px;padding:0 20px;display:flex;align-items:center;justify-content:space-between;gap:12px}
.brand{font-size:14px;font-weight:700;text-decoration:none;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.top-r{display:flex;align-items:center;gap:12px;flex:none}
.count{font-size:13px;color:var(--muted);direction:ltr;min-width:3.2em;text-align:end}
.bar{height:3px;background:var(--line)}
.bar i{display:block;height:100%;width:0;background:var(--red);transition:width .35s ease}
.lang-sel{appearance:none;-webkit-appearance:none;background:var(--chip) url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 10 6'%3E%3Cpath d='M1 1l4 4 4-4' fill='none' stroke='%239a9893' stroke-width='1.5'/%3E%3C/svg%3E") no-repeat right 10px center/10px 6px;color:var(--text);border:1px solid var(--line-2);border-radius:8px;height:32px;padding:0 28px 0 10px;font:inherit;font-size:13px}
[dir=rtl] .lang-sel{background-position:left 10px center;padding:0 10px 0 28px}
/* landing */
.langs{display:flex;flex-wrap:wrap;gap:6px;padding-top:20px}
.langs button{background:transparent;color:var(--muted);border:1px solid var(--line-2);border-radius:999px;height:34px;padding:0 13px;font:inherit;font-size:14px;cursor:pointer}
.langs button[aria-pressed=true]{color:#fff;border-color:var(--red-hi);background:rgba(196,34,47,.2)}
.land{padding:36px 0 0}
.land h1{font-size:clamp(56px,17vw,88px)}
.land .lead{margin-top:22px;font-size:19px;max-width:32ch}
.land .sub{margin-top:10px;font-size:16px;color:var(--muted);max-width:36ch}
.tease{margin-top:26px;display:flex;align-items:center;gap:14px;padding:14px 16px;border:1px dashed var(--line-2);border-radius:14px}
.tease b{flex:none;display:grid;place-items:center;width:44px;height:52px;border-radius:8px;background:linear-gradient(160deg,#3a1015,#17171a);border:1px solid #5a1a22;font-size:26px;color:var(--red-hi)}
.tease{align-items:flex-start}
.tease strong{display:block;font-size:15px;font-weight:700;margin:2px 0 10px}
.tchips{display:flex;flex-wrap:wrap;gap:6px}
.tchips span{font-size:12px;padding:4px 10px;border-radius:999px;border:1px solid var(--line-2);color:var(--muted)}
.early{margin-top:14px;font-size:13px;font-weight:650;color:var(--red-hi)}
.pick{margin-top:22px;display:flex;flex-direction:column;gap:12px}
.choice{display:flex;align-items:center;justify-content:space-between;gap:16px;padding:20px 18px;border:1px solid var(--line-2);border-radius:14px;background:var(--panel);text-decoration:none;transition:border-color .15s,transform .1s}
.choice:hover,.choice:focus-visible{border-color:var(--red-hi);outline:none}
.choice:active{transform:scale(.99)}
.choice strong{display:block;font-size:19px;font-weight:700}
.choice small{display:block;margin-top:3px;font-size:14px;color:var(--muted)}
.choice .arrow{font-size:22px;color:var(--muted)}
[dir=rtl] .choice .arrow{transform:scaleX(-1)}
.fine{margin-top:26px;font-size:13px;color:var(--dim);max-width:44ch}
/* cards */
.card{min-height:calc(100svh - 190px);padding-top:34px}
.card.in{animation:up .32s cubic-bezier(.2,.8,.3,1) both}
.card.in-back{animation:down .32s cubic-bezier(.2,.8,.3,1) both}
@keyframes up{from{opacity:0;transform:translateY(22px)}to{opacity:1;transform:none}}
@keyframes down{from{opacity:0;transform:translateY(-22px)}to{opacity:1;transform:none}}
.kick{font-size:14px;font-weight:600;color:var(--red-hi);letter-spacing:.02em;margin-bottom:10px}
fieldset.q{border:0;padding:0}
.multi fieldset.q{padding:18px 0;border-bottom:1px solid var(--line)}
.multi fieldset.q:last-child{border-bottom:0}
legend{display:contents}
.qt{display:block;font-size:17px;font-weight:650;line-height:1.3}
.single .qt{font-size:clamp(25px,7vw,30px);font-weight:750;line-height:1.18;letter-spacing:-.01em}
.qt em{font-style:normal;font-weight:400;font-size:13px;color:var(--dim);margin-inline-start:6px;letter-spacing:0;vertical-align:middle}
.qh{display:block;font-size:14px;color:var(--muted);margin-top:6px}
.opts{display:flex;flex-direction:column;gap:8px;margin-top:16px}
.single .opts{margin-top:22px;gap:10px}
.compact .opts{flex-direction:row;flex-wrap:wrap}
.opt{position:relative;cursor:pointer;display:block}
.opt input{position:absolute;opacity:0;pointer-events:none}
.opt span{display:flex;align-items:center;min-height:46px;padding:10px 15px;border-radius:12px;background:var(--chip);border:1px solid var(--line-2);font-size:15px;transition:background .12s,border-color .12s,transform .12s}
.single .opt span{min-height:54px;font-size:16px}
.compact .opt span,.single .compact .opt span{min-height:42px;padding:8px 14px;font-size:15px}
[dir=rtl] .opt span[dir=ltr]{justify-content:flex-end}
.opt:active span{transform:scale(.98)}
.opt input:checked+span{background:rgba(196,34,47,.2);border-color:var(--red-hi);color:#fff}
.opt input:focus-visible+span{outline:2px solid var(--red-hi);outline-offset:2px}
.box span::before{content:'';flex:none;width:15px;height:15px;margin-inline-end:10px;border-radius:4px;border:1.5px solid #4a4a50}
.box input:checked+span::before{background:var(--red-hi) url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16'%3E%3Cpath d='M4 8.5l2.5 2.5L12 5.5' fill='none' stroke='white' stroke-width='2'/%3E%3C/svg%3E") center/13px no-repeat;border-color:var(--red-hi)}
.field{width:100%;min-height:52px;margin-top:18px;padding:12px 15px;border-radius:12px;background:var(--chip);border:1px solid var(--line-2);color:var(--text);font:inherit;font-size:17px;outline:none}
.field:focus{border-color:var(--red-hi)}
.field::placeholder{color:var(--dim)}
.other-text{margin-top:10px}
.scale{display:grid;grid-template-columns:repeat(5,1fr);gap:8px;margin-top:22px;direction:ltr}
.scale span{justify-content:center;padding:0;min-height:54px;font-size:18px}
.ends{display:flex;justify-content:space-between;margin-top:8px;font-size:13px;color:var(--dim);direction:ltr}
.err{display:none;margin-top:12px;font-size:14px;color:var(--red-hi)}
.q.invalid .err{display:block}
.q.invalid .opts,.q.shake .opts{animation:shake .3s}
@keyframes shake{25%{transform:translateX(-5px)}75%{transform:translateX(5px)}}
/* dock */
.dock{position:fixed;left:0;right:0;bottom:0;z-index:5;background:linear-gradient(transparent,var(--bg) 30%);padding:22px 20px calc(14px + env(safe-area-inset-bottom))}
.dock-in{max-width:540px;margin:0 auto;display:flex;gap:10px;align-items:center}
.btn{flex:1;display:inline-flex;align-items:center;justify-content:center;height:54px;padding:0 20px;border-radius:14px;font:inherit;font-size:16px;font-weight:700;border:0;cursor:pointer;text-decoration:none;transition:transform .1s,opacity .2s,background .2s}
.btn:active{transform:scale(.98)}
.btn-red{background:var(--red);color:#fff}
.btn-red:hover{background:#d02634}
.btn-red.ghost{background:var(--chip);color:var(--muted);border:1px solid var(--line-2)}
.btn-line{background:transparent;border:1px solid var(--line-2);color:var(--text)}
.btn-back{flex:none;background:transparent;color:var(--muted);padding:0 14px}
.btn[disabled]{opacity:.55;pointer-events:none}
.btn:focus-visible{outline:2px solid var(--red-hi);outline-offset:3px}
.hp{position:absolute;inset-inline-start:0;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
.fail{margin-top:16px;color:var(--red-hi);font-size:15px}
/* ending */
.done{padding:40px 0 40px;text-align:center}
.thanks-h{font-size:clamp(40px,12vw,58px);opacity:0;animation:rise .55s ease .05s forwards}
html[lang=ar] .thanks-h,html[lang=ur] .thanks-h,html[lang=hi] .thanks-h{font-size:clamp(34px,10vw,48px)}
.tcard{position:relative;overflow:hidden;margin:22px auto 0;max-width:360px;min-height:330px;display:flex;flex-direction:column;text-align:start;padding:24px 22px;border-radius:22px;background:repeating-radial-gradient(circle at 100% 0%,transparent 0 26px,rgba(255,255,255,.055) 26px 27.5px) top right/100% 62% no-repeat,radial-gradient(120% 80% at 85% 0%,rgba(224,51,63,.45),transparent 60%),radial-gradient(90% 70% at 0% 100%,rgba(196,34,47,.22),transparent 60%),#111113;border:1px solid #3a1a1e;box-shadow:0 30px 80px -30px rgba(224,51,63,.55);animation:pop .8s cubic-bezier(.2,1.25,.35,1) .35s both}
.tcard::after{content:'';position:absolute;inset:-40%;background:linear-gradient(105deg,transparent 42%,rgba(255,255,255,.14) 50%,transparent 58%);transform:translateX(-60%);animation:shine 1.6s ease 1.1s forwards}
@keyframes pop{from{opacity:0;transform:translateY(40px) scale(.9) rotate(-3deg)}to{opacity:1;transform:none}}
@keyframes shine{to{transform:translateX(60%)}}
@keyframes rise{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:none}}
.tc-top{display:flex;justify-content:space-between;align-items:center;font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:.14em;color:rgba(238,236,231,.65)}
html[lang=ar] .tc-top,html[lang=ur] .tc-top,html[lang=hi] .tc-top{letter-spacing:0;font-size:13px}
.tc-top i{width:10px;height:10px;border-radius:50%;background:var(--red-hi);box-shadow:0 0 12px var(--red-hi)}
.tcard h2{margin-top:auto;font-size:clamp(38px,11vw,50px)}
.tcard .tl{margin-top:12px;font-size:16px;line-height:1.4;color:#d9d6cf}
.tc-foot{margin-top:22px;display:flex;justify-content:space-between;font-size:12px;color:rgba(238,236,231,.45)}
.done .after{opacity:0;animation:rise .5s ease 1.2s forwards}
.done .dt{margin:24px auto 0;font-size:17px;color:var(--muted);max-width:32ch}
.done .ask{margin:28px auto 0;font-size:15px;font-weight:650}
.share{margin:12px auto 0;max-width:360px;display:grid;grid-template-columns:repeat(3,1fr);gap:10px}
.share>*{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;min-height:84px;border-radius:16px;background:var(--chip);border:1px solid var(--line-2);color:var(--text);font:inherit;font-size:14px;font-weight:600;text-decoration:none;cursor:pointer;transition:border-color .15s,transform .1s}
.share>*:hover,.share>*:focus-visible{border-color:var(--red-hi);outline:none}
.share>*:active{transform:scale(.97)}
.share svg{width:26px;height:26px}
.wl{margin:26px auto 0;max-width:360px;text-align:start;padding:20px;border-radius:18px;border:1px solid #3a1a1e;background:linear-gradient(180deg,rgba(196,34,47,.14),rgba(23,23,26,.7))}
.wl-done{display:flex;gap:12px;align-items:flex-start}
.wl-done b{flex:none;width:30px;height:30px;border-radius:50%;background:var(--red);display:grid;place-items:center;font-size:15px}
.wl-done strong{display:block;font-size:17px}
.wl-done p{margin-top:4px;font-size:14px;color:var(--muted)}
.toast{position:fixed;left:50%;bottom:calc(24px + env(safe-area-inset-bottom));transform:translate(-50%,20px);max-width:calc(100% - 40px);padding:12px 16px;border-radius:12px;background:#eeece7;color:#0a0a0b;font-size:14px;font-weight:600;opacity:0;pointer-events:none;transition:opacity .2s,transform .2s;z-index:7}
.toast.on{opacity:1;transform:translate(-50%,0)}
.fx{position:fixed;inset:0;pointer-events:none;overflow:hidden;z-index:6}
.fx i{position:absolute;top:-24px;width:7px;height:16px;border-radius:2px;animation:fall var(--d) cubic-bezier(.25,.6,.35,1) var(--w) forwards}
@keyframes fall{to{transform:translate3d(var(--x),112vh,0) rotate(var(--r))}}
@media (prefers-reduced-motion:reduce){*,*::before,*::after{animation:none!important;transition:none!important}.thanks-h,.done .after{opacity:1}.fx{display:none}}
`;

// Shared runtime: picks the language (?lang=, saved choice, then browser), swaps every
// [data-t] text and [data-tp] placeholder, sets dir=rtl for Arabic/Urdu, keeps links on the same language.
const I18N_JS = `window.SURVEY_DICT=${JSON.stringify(dict)};
// ?ref=club-or-friend-code is remembered for this visit and sent with every form
(function(){try{var r=new URLSearchParams(location.search).get('ref');if(r){r=r.toLowerCase().replace(/[^a-z0-9_-]/g,'').slice(0,40);if(r)sessionStorage.setItem('survey-ref',r)}}catch(e){}})();
(function(){
  var D=window.SURVEY_DICT,CODES=${JSON.stringify(LANGS.map((l) => l[0]))},RTL=${JSON.stringify(RTL)},cur='en';
  function pick(){
    var q=null;try{q=new URLSearchParams(location.search).get('lang')}catch(e){}
    if(q&&CODES.indexOf(q)>=0)return q;
    try{var s=localStorage.getItem('survey-lang');if(s&&CODES.indexOf(s)>=0)return s}catch(e){}
    var n=(navigator.language||'en').slice(0,2).toLowerCase();return CODES.indexOf(n)>=0?n:'en';
  }
  function t(s){return cur==='en'||!D[cur]?s:(D[cur][s]||s)}
  function apply(code){
    cur=code;try{localStorage.setItem('survey-lang',code)}catch(e){}
    var h=document.documentElement;h.lang=code;h.dir=RTL.indexOf(code)>=0?'rtl':'ltr';
    [].forEach.call(document.querySelectorAll('[data-t]'),function(el){if(el._en==null)el._en=el.textContent;el.textContent=t(el._en)});
    [].forEach.call(document.querySelectorAll('[data-tp]'),function(el){if(el._en==null)el._en=el.getAttribute('placeholder');el.setAttribute('placeholder',t(el._en))});
    document.title=t(${JSON.stringify(UI.title)})+(h.dataset.title?' · '+t(h.dataset.title):'');
    [].forEach.call(document.querySelectorAll('a[data-keep]'),function(a){a.href=a.getAttribute('data-keep')+(code==='en'?'':'?lang='+code)});
    [].forEach.call(document.querySelectorAll('.langs button'),function(b){b.setAttribute('aria-pressed',b.value===code)});
    var sel=document.getElementById('lang');if(sel)sel.value=code;
    [].forEach.call(document.querySelectorAll('input[name=lang]'),function(h){h.value=code});
    document.dispatchEvent(new Event('langchange'));
  }
  window.SURVEY={t:t,apply:apply,get lang(){return cur}};
  document.addEventListener('DOMContentLoaded',function(){
    [].forEach.call(document.querySelectorAll('.langs button'),function(b){b.addEventListener('click',function(){apply(b.value)})});
    var sel=document.getElementById('lang');if(sel)sel.addEventListener('change',function(){apply(sel.value)});
    apply(pick());
  });
})();
`;

const head = (titleKey) => `<!doctype html>
<html lang="en"${titleKey ? ` data-title="${esc(titleKey)}"` : ''}>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="theme-color" content="#0a0a0b">
<title>${esc(UI.title)}</title>
<meta name="description" content="${esc(UI.shareText)}">
<meta property="og:title" content="${esc(UI.title)}">
<meta property="og:description" content="${esc(UI.shareText)}">
<meta property="og:type" content="website">
<meta property="og:image" content="${SITE_URL}/og.jpg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:url" content="${SITE_URL}/">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="favicon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="apple-touch-icon.png">
<link rel="preload" href="fonts/archivo.woff2" as="font" type="font/woff2" crossorigin>
<style>${CSS}</style>
<script src="i18n.js"></script>
</head>
<body>`;

const langButtons = `<div class="langs" role="group" aria-label="Language">${LANGS.map(([c, n]) => `<button type="button" value="${c}" lang="${c}" aria-pressed="${c === 'en'}">${n}</button>`).join('')}</div>`;
const langSelect = `<select id="lang" class="lang-sel" aria-label="Language">${LANGS.map(([c, n]) => `<option value="${c}" lang="${c}">${n}</option>`).join('')}</select>`;

const landing = `${head('')}
<main class="wrap">
${langButtons}
<section class="land">
  <h1 class="disp">${T(UI.title)}<span class="dot">.</span></h1>
  ${T(UI.intro, 'p', 'class="lead"')}
  ${T(UI.intro2, 'p', 'class="sub"')}
  ${T(UI.outside, 'p', 'class="sub out"')}
  <div class="tease"><b>?</b><div>${T(UI.typesAsk, 'strong')}<div class="tchips">${['machine', 'explorer', 'wolf', 'captain', 'comeback', 'allrounder'].map((k) => T(TYPES[k][0])).join('')}</div></div></div>
  ${T(UI.early, 'p', 'class="early"')}
  <div class="pick">
    <a class="choice" href="workout.html" data-keep="workout.html"><div>${T(UI.workout, 'strong')}${T(UI.workoutSub, 'small')}</div><span class="arrow">→</span></a>
    <a class="choice" href="coach.html" data-keep="coach.html"><div>${T(UI.coach, 'strong')}${T(UI.coachSub, 'small')}</div><span class="arrow">→</span></a>
  </div>
  ${T(UI.fine, 'p', 'class="fine"')}
</section>
</main>
</body>
</html>
`;

function formPage(f) {
  const cards = f.cards
    .map((c, i) => {
      const single = c.questions.length === 1;
      const auto = single && ['radio', 'scale'].includes(c.questions[0].type);
      const kick = c.nameKicker ? T(c.nameKicker, 'p', 'class="kick" data-name hidden') : c.kicker ? T(c.kicker, 'p', 'class="kick"') : '';
      return `<section class="card ${single ? 'single' : 'multi'}" data-i="${i}"${auto ? ' data-auto' : ''}${i ? ' hidden' : ''}>${kick}
  ${c.questions.map(question).join('\n  ')}
</section>`;
    })
    .join('\n');
  const isCoach = f.name === 'coach';
  const types = Object.fromEntries(Object.entries(TYPES).map(([k, [n, l]]) => [k, { n, l }]));
  const js = `
(function(){
  var L=window.SURVEY,form=document.getElementById('f'),cards=[].slice.call(form.querySelectorAll('.card'));
  var back=document.getElementById('back'),next=document.getElementById('next'),bar=document.querySelector('.bar i'),count=document.getElementById('count');
  var nick=document.getElementById('nickname'),i=0,N=cards.length,sending=false,moving=false,name='';
  var UI=${JSON.stringify({ title: UI.title, yourType: UI.yourType, storyAsk: UI.storyAsk, storyCta: UI.storyCta, storySaved: UI.storySaved, fail: UI.fail, next: UI.next, skip: UI.skip, finish: UI.finish, back: UI.back, sending: UI.sending, retry: UI.retry, shareText: UI.shareText, copied: UI.copied, igCopied: UI.igCopied, doneThanks: UI.doneThanks, thanks: UI.thanks })};
  var TYPES=${JSON.stringify(types)},COACH=${isCoach};
  // code: this person's share code (their friends arrive with ?ref=code). ref: who sent them.
  var code='',ref='';try{code=sessionStorage.getItem('survey-code')||'';ref=sessionStorage.getItem('survey-ref')||''}catch(e){}
  if(!code){code=Math.random().toString(36).slice(2,8);try{sessionStorage.setItem('survey-code',code)}catch(e){}}
  form.elements.code.value=code;form.elements.ref.value=ref;
  function val(n){var e=form.elements[n];return e?(e.value||''):''}
  // Where they live decides which questions, wordings and currency they see. Hidden inputs are disabled, so they aren't sent.
  var REG={'UAE':['uae','AED'],'Saudi Arabia':['gulf','SAR'],'Another Gulf country':['gulf','AED'],'Egypt':['egypt','EGP'],'Europe':['europe','EUR'],'Somewhere else':['other','USD']};
  function region(){
    var r=REG[val('country')]||REG.UAE;
    [].forEach.call(form.querySelectorAll('.q[data-only],.q[data-not]'),function(q){var on=q.dataset.only?q.dataset.only.split(' ').indexOf(r[0])>=0:q.dataset.not.split(' ').indexOf(r[0])<0;q.hidden=!on;[].forEach.call(q.querySelectorAll('input'),function(x){x.disabled=!on})});
    [].forEach.call(form.querySelectorAll('.opts[data-cur]'),function(g){var on=g.dataset.cur===r[1];g.hidden=!on;[].forEach.call(g.querySelectorAll('input'),function(x){x.disabled=!on;if(!on)x.checked=false})});
    [].forEach.call(form.querySelectorAll('.qt'),function(t){var hit=false;[].forEach.call(t.querySelectorAll('[data-v]'),function(v){var on=v.dataset.v.split(' ').indexOf(r[0])>=0;v.hidden=!on;if(on)hit=true});var d=t.querySelector('[data-vdef]');if(d)d.hidden=hit});
  }
  region();
  function iso(s){return '\\u2068'+s+'\\u2069'}
  function fillNames(){[].forEach.call(document.querySelectorAll('[data-name]'),function(el){if(el._en==null)el._en=el.textContent;el.hidden=!name;if(name)el.textContent=L.t(el._en).replace('{name}',iso(name))})}
  try{name=sessionStorage.getItem('survey-name')||''}catch(e){}
  if(nick){nick.value=name;nick.addEventListener('input',function(){name=nick.value.trim();try{sessionStorage.setItem('survey-name',name)}catch(e){}label()})}
  function answered(q){var t=q.dataset.type;if(t==='check')return !!q.querySelector('input[type=checkbox]:checked');if(t==='radio'||t==='scale')return !!q.querySelector('input:checked');var f=q.querySelector('.field');return f?!!f.value.trim():true}
  function touched(c){return [].some.call(c.querySelectorAll('.q'),answered)}
  function optional(c){return !c.querySelector('.q[data-required]')}
  function label(){
    back.textContent=L.t(UI.back);if(sending)return;
    var c=cards[i],last=i===N-1,skip=optional(c)&&!touched(c)&&!last;
    next.textContent=L.t(last?UI.finish:skip?UI.skip:UI.next);next.classList.toggle('ghost',skip);
  }
  function show(n,dir){
    i=n;cards.forEach(function(c,k){c.hidden=k!==n;c.classList.remove('in','in-back')});
    void cards[n].offsetWidth;cards[n].classList.add(dir<0?'in-back':'in');
    bar.style.width=(n/N*100)+'%';count.textContent=(n+1)+' / '+N;back.hidden=n===0;label();window.scrollTo(0,0);
  }
  function check(){var bad=null;[].forEach.call(cards[i].querySelectorAll('.q[data-required],.q[data-need]'),function(q){if(q.hidden)return;var ok=answered(q)||(q.dataset.need&&val(q.dataset.need)!==q.dataset.needVal);q.classList.toggle('invalid',!ok);if(!ok&&!bad)bad=q});if(bad)bad.scrollIntoView({behavior:'smooth',block:'center'});return !bad}
  function go(){if(moving||sending)return;if(!check())return;if(document.activeElement)document.activeElement.blur();if(i<N-1){fillNames();show(i+1,1)}else send()}
  form.addEventListener('change',function(e){
    if(navigator.vibrate&&(e.target.type==='radio'||e.target.type==='checkbox'))try{navigator.vibrate(8)}catch(_){}
    var q=e.target.closest('.q');
    if(q&&q.dataset.max&&e.target.checked&&q.querySelectorAll('input[type=checkbox]:checked').length>+q.dataset.max){e.target.checked=false;q.classList.remove('shake');void q.offsetWidth;q.classList.add('shake')}
    if(q&&answered(q))q.classList.remove('invalid');
    if(e.target.name==='country')region();
    if(e.target.dataset.other!==undefined){var b=q.querySelector('.other-text');b.hidden=!e.target.checked;if(e.target.checked)b.focus()}
    var g=e.target.dataset.group;if(g)form.querySelector('input[type=hidden][name="'+g+'"]').value=[].map.call(form.querySelectorAll('input[data-group="'+g+'"]:checked'),function(x){return x.value}).join(' | ');
    label();
    if(e.target.type==='radio'&&cards[i].hasAttribute('data-auto')){moving=true;setTimeout(function(){moving=false;go()},300)}
  });
  form.addEventListener('input',label);
  form.addEventListener('keydown',function(e){if(e.key==='Enter'&&e.target.tagName==='INPUT'){e.preventDefault();go()}});
  back.addEventListener('click',function(){if(i>0)show(i-1,-1)});
  next.addEventListener('click',go);
  function pickType(){
    if(COACH){var hst=val('c_host'),cl=val('c_clients');if(hst==='Yes')return 'builder';if(cl==='16–30'||cl==='30+')return 'engine';return 'rising'}
    var s=val('status'),h=val('sc_heat'),c=val('circle'),cx=val('sc_cancel'),kg=val('keeps_going'),n=val('activities').split(' | ').filter(Boolean).length;
    if(s.indexOf('I stopped')===0||s.indexOf('Haven')===0)return 'comeback';
    if(h==='I go anyway'&&s.indexOf('Consistent')===0)return 'machine';
    if(cx==='Go alone anyway'&&(c==='None'||c==='1–2'))return 'wolf';
    if(c==='3–5'||c==='6+'||kg==='The people around me')return 'captain';
    if(n>=3)return 'explorer';
    return 'allrounder';
  }
  // shrink the type name until its longest word fits the card (e.g. long Russian words); needs the card visible
  function fitName(){
    var tn=document.getElementById('t-name'),probe=document.createElement('span'),size;
    tn.style.fontSize='';size=parseFloat(getComputedStyle(tn).fontSize);
    probe.style.cssText='position:absolute;visibility:hidden;white-space:nowrap';
    probe.textContent=tn.textContent.split(' ').reduce(function(x,y){return x.length>=y.length?x:y});
    tn.appendChild(probe);while(probe.offsetWidth>tn.clientWidth&&size>22){size-=2;tn.style.fontSize=size+'px'}probe.remove();
  }
  function renderDone(){
    var k=form.elements.type.value;
    document.getElementById('d-thanks').textContent=name?L.t(UI.doneThanks).replace('{name}',iso(name)):L.t(UI.thanks);
    document.getElementById('t-name').textContent=L.t(TYPES[k].n);
    if(!document.getElementById('done').hidden)fitName();
    document.getElementById('t-line').textContent=L.t(TYPES[k].l);
    makeStory().then(function(f){storyFile=f}).catch(function(){storyFile=null});
    document.getElementById('wa').href='https://wa.me/?text='+encodeURIComponent(L.t(UI.shareText)+' '+link());
  }
  function link(){return location.origin+'/?ref='+code}
  // Story image (1080×1920) of the type card, drawn ahead of time so the share sheet opens straight from the tap.
  var storyFile=null;
  function wrap(x,text,maxW){var out=[],cur='';text.split(' ').forEach(function(w){var t=cur?cur+' '+w:w;if(x.measureText(t).width>maxW&&cur){out.push(cur);cur=w}else cur=t});if(cur)out.push(cur);return out}
  function makeStory(){
    var k=form.elements.type.value,rtl=document.documentElement.dir==='rtl',W=1080,H=1920,P=90,FAM="'Archivo','Noto Arabic','Noto Devanagari',sans-serif";
    var nm=L.t(TYPES[k].n).toUpperCase(),ln=L.t(TYPES[k].l),txt=[nm,ln,L.t(UI.title),L.t(UI.yourType),L.t(UI.storyAsk),L.t(UI.storyCta)].join(' ');
    return Promise.all(['800 100px '+FAM,'500 40px '+FAM].map(function(f){return document.fonts.load(f,txt).catch(function(){})})).then(function(){
      var c=document.createElement('canvas');c.width=W;c.height=H;var x=c.getContext('2d'),X=rtl?W-P:P;
      function font(w,px,cond){x.font=w+' '+px+'px '+FAM;if('fontStretch' in x)x.fontStretch=cond?'condensed':'normal'}
      x.fillStyle='#0a0a0b';x.fillRect(0,0,W,H);
      var g=x.createRadialGradient(W*.88,H*.16,0,W*.88,H*.16,W);g.addColorStop(0,'rgba(224,51,63,.55)');g.addColorStop(1,'rgba(224,51,63,0)');x.fillStyle=g;x.fillRect(0,0,W,H);
      g=x.createRadialGradient(0,H,0,0,H,W);g.addColorStop(0,'rgba(196,34,47,.3)');g.addColorStop(1,'rgba(196,34,47,0)');x.fillStyle=g;x.fillRect(0,0,W,H);
      x.strokeStyle='rgba(255,255,255,.06)';x.lineWidth=3;for(var r=90;r<1500;r+=72){x.beginPath();x.arc(rtl?0:W,0,r,0,Math.PI*2);x.stroke()}
      x.direction=rtl?'rtl':'ltr';x.textAlign=rtl?'right':'left';
      x.fillStyle='#eeece7';font(700,44);x.fillText(L.t(UI.title),X,200);
      x.fillStyle='#e0333f';x.beginPath();x.arc(rtl?P+14:W-P-14,186,14,0,Math.PI*2);x.fill();
      x.fillStyle='rgba(238,236,231,.6)';font(700,36);x.fillText(L.t(UI.yourType).toUpperCase(),X,820);
      var size=180,lines;font(800,size,true);
      while(size>70){font(800,size,true);lines=wrap(x,nm,W-2*P);if(lines.every(function(l){return x.measureText(l).width<=W-2*P}))break;size-=6}
      x.fillStyle='#ffffff';var y=820+30;lines.forEach(function(l){y+=size*.92;x.fillText(l,X,y)});
      x.fillStyle='#d9d6cf';font(500,50);y+=70;wrap(x,ln,W-2*P).forEach(function(l){y+=66;x.fillText(l,X,y)});
      x.fillStyle='#e0333f';font(800,96,true);x.fillText(L.t(UI.storyAsk),X,1610);
      x.fillStyle='#eeece7';font(600,46);x.fillText(L.t(UI.storyCta),X,1690);
      x.fillStyle='#9a9893';font(500,40);x.direction='ltr';x.fillText(location.host,X,1752);
      return new Promise(function(res){c.toBlob(function(b){res(new File([b],'my-sport-type.png',{type:'image/png'}))},'image/png')});
    });
  }
  var toastT;function toast(msg){var t=document.getElementById('toast');t.textContent=msg;t.classList.add('on');clearTimeout(toastT);toastT=setTimeout(function(){t.classList.remove('on')},2600)}
  function copy(){var u=link();
    if(navigator.clipboard&&navigator.clipboard.writeText)return navigator.clipboard.writeText(u).catch(fallback);return Promise.resolve(fallback());
    function fallback(){var ta=document.createElement('textarea');ta.value=u;ta.setAttribute('readonly','');ta.style.position='fixed';ta.style.opacity='0';document.body.appendChild(ta);ta.select();try{document.execCommand('copy')}catch(e){}ta.remove()}}
  document.getElementById('copy').addEventListener('click',function(){copy().then(function(){toast(L.t(UI.copied))})});
  // Instagram: share the story image (the phone's share sheet offers Instagram Stories); otherwise save it. The link is copied for the link sticker.
  document.getElementById('ig').addEventListener('click',function(){
    copy();var f=storyFile;
    if(f&&navigator.canShare&&navigator.canShare({files:[f]})){navigator.share({files:[f]}).then(function(){toast(L.t(UI.igCopied))}).catch(function(){})}
    else if(f){var a=document.createElement('a');a.href=URL.createObjectURL(f);a.download=f.name;document.body.appendChild(a);a.click();a.remove();toast(L.t(UI.storySaved))}
    else{toast(L.t(UI.igCopied));window.open('https://www.instagram.com/','_blank','noopener')}
  });
  function burst(){
    var fx=document.createElement('div');fx.className='fx';document.body.appendChild(fx);
    var colors=['#e0333f','#c4222f','#eeece7','#9a9893','#ff6b74'];
    for(var j=0;j<46;j++){var b=document.createElement('i');b.style.left=(Math.random()*100)+'%';b.style.background=colors[j%colors.length];
      b.style.setProperty('--x',((Math.random()-.5)*160)+'px');b.style.setProperty('--r',(Math.random()*900-450)+'deg');
      b.style.setProperty('--d',(1.6+Math.random()*1.6)+'s');b.style.setProperty('--w',(Math.random()*.5)+'s');fx.appendChild(b)}
    setTimeout(function(){fx.remove()},4200);
  }
  function send(){
    sending=true;next.disabled=true;next.textContent=L.t(UI.sending);document.getElementById('fail').hidden=true;
    form.elements.type.value=pickType();
    fetch('/',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams(new FormData(form)).toString()})
      .then(function(r){if(!r.ok)throw 0;bar.style.width='100%';document.getElementById('wl').hidden=val(COACH?'c_waitlist':'waitlist')!=='Yes, add me to the waitlist';renderDone();
        setTimeout(function(){form.hidden=true;document.querySelector('.dock').hidden=true;document.querySelector('.top').hidden=true;document.getElementById('done').hidden=false;fitName();window.scrollTo(0,0);burst()},250)})
      .catch(function(){sending=false;document.getElementById('fail').hidden=false;next.disabled=false;next.textContent=L.t(UI.retry)});
  }
  document.addEventListener('langchange',function(){label();fillNames();if(!document.getElementById('done').hidden)renderDone()});
  fillNames();show(0,1);
})();`;
  return `${head(isCoach ? UI.titleCoach : UI.titleWorkout)}
<div class="top"><div class="top-in"><a class="brand" href="index.html" data-keep="index.html">${T(UI.title)}<span class="dot">.</span></a><div class="top-r">${langSelect}<span class="count" id="count">1 / ${f.cards.length}</span></div></div><div class="bar"><i></i></div></div>
<main class="wrap">
<form id="f" name="${f.name}" method="POST" action="/thanks.html" data-netlify="true" netlify-honeypot="bot-field" novalidate>
<input type="hidden" name="form-name" value="${f.name}">
<input type="hidden" name="lang" value="en">
<input type="hidden" name="type" value="">
<input type="hidden" name="code" value="">
<input type="hidden" name="ref" value="">
<p class="hp"><label>Leave this empty <input name="bot-field" tabindex="-1" autocomplete="off"></label></p>
${cards}
${T(UI.fail, 'p', 'class="fail" id="fail" hidden')}
</form>
<section class="done" id="done" hidden>
  <h1 class="disp thanks-h" id="d-thanks"></h1>
  <div class="tcard">
    <div class="tc-top">${T(UI.yourType)}<i></i></div>
    <h2 class="disp" id="t-name"></h2>
    <p class="tl" id="t-line"></p>
    <div class="tc-foot">${T(UI.title)}<span dir="ltr">UAE · ${new Date().getFullYear()}</span></div>
  </div>
  <div class="after">
    ${T(UI.doneLine, 'p', 'class="dt"')}
    <div class="wl" id="wl" hidden><div class="wl-done"><b>✓</b><div>${T(UI.wlDone, 'strong')}${T(UI.wlDone2, 'p')}</div></div></div>
    ${T(UI.shareAsk, 'p', 'class="ask"')}
    <div class="share">
      <button type="button" id="ig"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4.2"/><circle cx="17.4" cy="6.6" r="1.1" fill="currentColor" stroke="none"/></svg><span>Instagram</span></button>
      <a id="wa" href="https://wa.me/" target="_blank" rel="noopener"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><path d="M3.6 20.4l1.2-4.1A8.4 8.4 0 1 1 8 19.3z"/><path d="M9 8.6c.3 2.9 2.5 5.4 5.6 6.3l1.2-1.4-1.7-.9-.8.8c-1.2-.5-2.2-1.5-2.7-2.7l.8-.8-.9-1.7z" fill="currentColor" stroke="none"/></svg><span>WhatsApp</span></a>
      <button type="button" id="copy"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M10 14a4.2 4.2 0 0 0 6 0l3-3a4.2 4.2 0 0 0-6-6l-1 1"/><path d="M14 10a4.2 4.2 0 0 0-6 0l-3 3a4.2 4.2 0 0 0 6 6l1-1"/></svg>${T(UI.copyLink)}</button>
    </div>
  </div>
  <p class="toast" id="toast" role="status" aria-live="polite"></p>
</section>
</main>
<div class="dock"><div class="dock-in"><button type="button" class="btn btn-back" id="back" hidden>Back</button><button type="button" class="btn btn-red" id="next">Next</button></div></div>
<script>${js}</script>
</body>
</html>
`;
}

const thanks = `${head(UI.thanks)}<main class="wrap"><section class="done">${T(UI.thanks, 'h2', 'class="disp"')}${T(UI.thanksText, 'p', 'class="dt"')}<a class="btn btn-line" href="index.html" data-keep="index.html" data-t>${esc(UI.home)}</a></section></main></body></html>`;

rmSync(out, { recursive: true, force: true });
mkdirSync(path.join(out, 'fonts'), { recursive: true });
writeFileSync(path.join(out, 'index.html'), landing);
for (const f of Object.values(FORMS)) writeFileSync(path.join(out, `${f.name}.html`), formPage(f));
writeFileSync(path.join(out, 'thanks.html'), thanks);
writeFileSync(path.join(out, 'i18n.js'), I18N_JS);
copyFileSync(path.join(root, 'node_modules/@fontsource-variable/archivo/files/archivo-latin-wdth-normal.woff2'), path.join(out, 'fonts/archivo.woff2'));
copyFileSync(path.join(here, 'fonts/noto-arabic.woff2'), path.join(out, 'fonts/noto-arabic.woff2'));
copyFileSync(path.join(here, 'fonts/noto-devanagari.woff2'), path.join(out, 'fonts/noto-devanagari.woff2'));
copyFileSync(path.join(here, 'icons/favicon.svg'), path.join(out, 'favicon.svg'));
copyFileSync(path.join(here, 'icons/apple-touch-icon.png'), path.join(out, 'apple-touch-icon.png'));
copyFileSync(path.join(here, 'icons/og.jpg'), path.join(out, 'og.jpg'));
writeFileSync(path.join(out, '_headers'), '/*\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: strict-origin-when-cross-origin\n/fonts/*\n  Cache-Control: public, max-age=31536000, immutable\n');
const qs = (f) => f.cards.reduce((n, c) => n + c.questions.filter((q) => !q.local).length, 0);
console.log(`survey/site built · workout ${qs(FORMS.workout)} q / ${FORMS.workout.cards.length} screens · coach ${qs(FORMS.coach)} q / ${FORMS.coach.cards.length} · languages: en ${Object.keys(dict).join(' ')}`);
