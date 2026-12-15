// LOCK IN · today's sessions from the 16-week build (Block 1 = weeks 1–4, from the plan PDF), a tick per session, the week strip, the block's highlights and the weather where you are.
const START = [2026, 12, 7];   // Monday of Week 1
const WX = "https://api.open-meteo.com/v1/forecast";
const S = (slot, title, line) => ({ slot, title, line });
const LIFT = (title, line) => [S("am", title, line)];
const NIGHT = (title, line) => S("pm", "Night session", line);
const REST = [];
// Mon..Sun for each week, as the plan has them
const WEEKS = [
  { name: "Establish", days: [
    [S("am", "Upper · Push", "DB Bench Press 4 × 10–12"), NIGHT(0, "Handstand walk · Four-Way")],
    LIFT("Lower · Hinge", "Deadlift 5 × 5 + Pallof"),
    [S("am", "Upper · Pull", "Weighted Pull-Up 5 × 5"), NIGHT(0, "Stroke rate · Five by Four")],
    LIFT("Lower · Squat", "Front Squat 4 × 5, tempo"), REST, LIFT("Long day", "The Yard · 45–60 min"), REST] },
  { name: "Build", days: [
    [S("am", "Upper · Push", "DB Bench 4 × 10–12, + load"), NIGHT(0, "Double-unders · Every Four")],
    LIFT("Lower · Hinge", "Deadlift 5 × 5 + bird dog"),
    [S("am", "Upper · Pull", "Weighted Pull-Up 5 × 5"), NIGHT(0, "Ski skill · Ski / Row Battle")],
    LIFT("Lower · Squat", "Front Squat 4 × 5, tempo"), REST, LIFT("Long day", "The Hundreds · 45–60 min"), REST] },
  { name: "Heaviest", days: [
    [S("am", "Upper · Push", "Incline DB Bench 4 × 10–12"), NIGHT(0, "Rope climb · Ladder Up")],
    LIFT("Lower · Hinge", "Deadlift 4 × 5 + Pallof"),
    [S("am", "Upper · Pull", "Weighted Pull-Up 4 × 5"), NIGHT(0, "Row pacing · Four by Four")],
    LIFT("Lower · Squat", "Front Squat 4 × 5, tempo"), REST, LIFT("Long day", "Jerry · 45–60 min"), REST] },
  { name: "Deload & re-tests", days: [
    [S("am", "Upper · Push", "DB press 3 × 8 · re-test"), NIGHT(0, "HSW practice · deload")],
    LIFT("Lower · Hinge", "Deadlift 2 × 5, deload"),
    [S("am", "Upper · Pull", "Pull-Up 2 × 5, deload"), NIGHT(0, "Easy row/ski · deload")],
    LIFT("Lower · Squat", "Front Squat 70% × 3 · re-test"), REST, LIFT("Long day", "2k row re-test"), REST] },
];
const SATURDAYS = ["The Yard", "The Hundreds", "Jerry", "2k row re-test"];
// Lines quoted word for word from the plan
const LINES = { train: ["Every hypertrophy set stops 1–3 reps short of failure.", "Glutes are the Block 1 emphasis — the hip thrust and kickback aren’t filler.", "Pulling is your safest place to push — use it.", "Deadlift is unrestricted: this is where you push."],
  rest: ["Maintenance. That’s what lets the A-lifts climb across the block."], deload: ["Eat at maintenance; sleep is the training this week."], saturday: ["A named long workout every week, never repeated."] };

const FULL = { maxWidth: "infinity", maxHeight: "infinity" };
const system = ({ ground = { light: "#FFFFFF", dark: "#1F1F1F" }, well = { light: "#F4F4F4", dark: "#2C2C2C" }, ink = { light: "#1A1A1A", dark: "#EFEFEF" }, gray = { light: "#1A1A1AB3", dark: "#EFEFEFB3" }, accent = ink, muted = { light: "#1A1A1A9E", dark: "#EFEFEF8C" } } = {}) => {
  const t = (s, font, weight, o = {}) => Text(String(s), { font, weight, color: ink, lineLimit: 1, ...o }), pill = (label, color, { icon, font = 15, ...o }) => HStack({ spacing: 6, clip: "capsule", ...o }, icon ? Icon(icon, { font: 17, weight: "semibold", color }) : null, t(label, font, "semibold", { color, padding: { trailing: icon ? 4 : 0 } }));
  return { ground, well, ink, gray, accent, muted, t, second: (s, font = 15, o = {}) => t(s, font, "regular", { color: gray, ...o }),
    main: (label, action, args, o = {}) => Button({ action, args }, pill(label, ground, { height: 40, padding: { horizontal: 16 }, background: ink, ...o })),
    quiet: (label, action, args, o = {}) => Button({ action, args }, pill(label, ink, { height: 32, padding: { horizontal: 12 }, border: { color: { color: ink, opacity: 0.2 }, width: 1 }, ...o })),
    round: (icon, label, action, args, o = {}) => Button({ action, args }, Icon(icon, { label, font: 17, color: gray, width: 32, height: 32, ...o })),
    tile: (name, o = {}) => Icon(name, { font: 20, color: accent, width: 36, height: 36, background: well, cornerRadius: 12, ...o }),
    hero: (label, value, font = 34, o = {}) => VStack({ align: "leading", spacing: 2 }, t(label, 15, "regular", { color: gray }), t(value, font, "bold", { contentTransition: "numericText", accentable: true, ...o })),
    pair: (title, line, font = 15, o = {}) => VStack({ align: "leading", spacing: font > 13 ? 6 : 4, maxWidth: "infinity", frameAlign: "leading" }, t(title, font, "semibold", o), line ? t(line, font, "regular", { color: gray, ...o }) : null),
    chip: (value, font = 15, o = {}) => t(value, font, "bold", { color: ground, background: accent, cornerRadius: 10, height: 36, padding: { horizontal: 8 }, ...o }),
    box: (o, ...kids) => VStack({ align: "leading", spacing: 6, padding: 12, background: well, cornerRadius: 16, ...o }, kids),
    root: { containerBackground: { linear: [ground, ground] }, tint: accent, color: ink, lineGap: 3, padding: 4, ...FULL } }; };
// from parts.js, as it is: the weather glyph
const draw = (d, w, h, paint) => Path({ d, width: w, height: h, ...paint });
const line = (color, lineWidth = 2) => ({ stroke: color, lineWidth, lineCap: "round" });
const onGrid = s => s.match(/[A-Z][^A-Z]*/g).map(c => [c[0], ...(c.slice(1).match(/[\d.]+/g) || []).map((v, i) => (c[0] === "A" && i > 2 ? +v : v / 20))]);
const SKY_GLYPHS = { low: "M5 17.4C3.3 17.4 2 16.1 2 14.4C2 12.9 3.1 11.6 4.6 11.4C5.3 9.6 7 8.4 9 8.4C11.4 8.4 13.3 10.1 13.7 12.4C14.9 12.7 15.8 13.7 15.8 14.9C15.8 16.3 14.7 17.4 13.3 17.4Z", mid: "M5.6 15.6C3.7 15.6 2.2 14.1 2.2 12.2C2.2 10.5 3.5 9 5.2 8.8C6 6.4 7.9 4.6 10.2 4.6C12.9 4.6 15.1 6.8 15.5 9.6C16.9 9.9 17.8 11.2 17.8 12.6C17.8 14.3 16.6 15.6 15 15.6Z", high: "M5.6 12.4C3.7 12.4 2.2 10.9 2.2 9C2.2 7.3 3.5 5.8 5.2 5.6C6 3.6 7.9 2.2 10.2 2.2C12.9 2.2 15.1 4.2 15.5 6.8C16.9 7.1 17.8 8.2 17.8 9.6C17.8 11.2 16.6 12.4 15 12.4Z",
  sun: "M9.4 6.8C9.9 5.2 11.4 4.2 13 4.2C15.1 4.2 16.8 5.9 16.8 8C16.8 9.1 16.3 10.1 15.6 10.8C15.3 10.7 15.1 10.6 14.9 10.6C14 8.4 11.9 6.9 9.4 6.8Z", rays: "M13 1L13 2.2M17.9 3.1L17.1 3.9M20 8L18.8 8M8.1 3.1L8.9 3.9", moon: "M10.4 6.9C10.5 4.6 11.9 2.7 13.9 2C13.5 4.9 15.6 7.6 18.6 7.7C18.1 9.3 16.9 10.5 15.4 11C15.2 10.9 15.1 10.8 14.9 10.7C14.1 8.7 12.4 7.3 10.4 6.9Z",
  rain: "M6.4 14.6L5.4 17.8M10.4 14.6L9.4 17.8M14.4 14.6L13.4 17.8", drizzle: "M6 14.8L5.7 15.8M10 16.6L9.7 17.6M14 14.8L13.7 15.8", snow: "M6 15.2L6 15.3M10 15.2L10 15.3M14 15.2L14 15.3M8 17.8L8 17.9M12 17.8L12 17.9", fog: "M4 14.9L14 14.9M6 17.6L16 17.6", storm: "M10.8 13.2L7.6 16.6L9.8 16.6L9 19.4L12.6 15.6L10.2 15.6Z" };
const skyGlyph = (kind, font, cloud, sun, wet = cloud, night = false) => { const s = font * 1.2, fill = (k, c) => draw(onGrid(SKY_GLYPHS[k]), s, s, { fill: c }), rule = (k, c, w = 13) => draw(onGrid(SKY_GLYPHS[k]), s, s, line(c, s / w));
  return kind === "clear" ? Icon(night ? "moon" : "sun", { style: "fill", font, color: sun, label: kind }) : ZStack({ width: s, height: s, label: kind }, kind === "partly" ? [fill("low", cloud), fill(night ? "moon" : "sun", sun), night ? null : rule("rays", sun, 16)] : kind === "cloud" ? fill("mid", cloud) : [fill("high", cloud), kind === "storm" ? fill(kind, sun) : rule(kind, kind === "rain" || kind === "drizzle" ? wet : cloud, kind === "snow" ? 11 : 13)]); };
const DAY = 86400000;
const dayAt = (year, month, day) => Date.UTC(year, month - 1, day) / DAY;
const FORMATS = new Map(), formatOf = (locale, options) => { const key = locale + JSON.stringify(options); if (!FORMATS.has(key)) FORMATS.set(key, new Intl.DateTimeFormat(locale, options)); return FORMATS.get(key); };
const dayOf = (when, zone) => {
  if (typeof when === "string" && /^\d{4}-\d{2}-\d{2}([T ][\d:.]+)?$/.test(when)) return dayAt(+when.slice(0, 4), +when.slice(5, 7), +when.slice(8, 10));
  if (typeof when === "number" && Math.abs(when) < 1e7) return when;
  const date = new Date(typeof when === "number" && when >= 1e9 && when < 4e9 ? when * 1000 : when ?? NaN), p = {};
  if (isNaN(date)) return NaN;
  for (const { type, value } of formatOf("en-US", { timeZone: zone, year: "numeric", month: "numeric", day: "numeric" }).formatToParts(date)) p[type] = +value;
  return dayAt(p.year, p.month, p.day);
};
const sayDay = (day, locale, options = { weekday: "short", month: "short", day: "numeric" }) => formatOf(locale, { ...options, timeZone: "UTC" }).format(new Date(day * DAY));
const count = (n, one, many = one + "s") => n + " " + (+n === 1 ? one : many);
const midnights = (now, n = 3) => Array.from({ length: n }, (_, i) => { const d = new Date(now); return { at: new Date(d.getFullYear(), d.getMonth(), d.getDate() + i + 1).getTime() + 1000, state: {} }; });

const P = (light, dark) => ({ light, dark }), LEFT = { maxWidth: "infinity", frameAlign: "leading" };
const UI = system({ ground: P("#FFD157", "#1C1710"), well: P("#FFC13A", "#2E2514"), ink: P("#2A1C00", "#FFF3D0"), gray: P("#2A1C00B3", "#FFF3D0B3"), accent: P("#2A1C00", "#FFC93C"), muted: P("#2A1C00B0", "#FFF3D082") });
const { t, second, main, quiet, pair, box, ink, gray, muted, well, accent, ground, root: base } = UI;
const FAINT = { color: ink, opacity: 0.15 };

// Weather: WMO codes of Open-Meteo, in 8 kinds
const skyKind = c => (c === 0 ? "clear" : c <= 2 ? "partly" : c === 3 ? "cloud" : c <= 48 ? "fog" : c <= 57 ? "drizzle" : c <= 67 || (c >= 80 && c <= 82) ? "rain" : c <= 77 || c === 85 || c === 86 ? "snow" : c >= 95 ? "storm" : "cloud");
const SAY = { clear: "Clear", partly: "Partly cloudy", cloud: "Cloudy", fog: "Fog", drizzle: "Drizzle", rain: "Rain", snow: "Snow", storm: "Storm" };
const num = v => (typeof v === "number" && isFinite(v) ? Math.round(v) : null);
const temp = wx => (wx ? wx.t + "°" + wx.unit : "—");
const sky = (wx, font, o = {}) => HStack({ spacing: 4, hidden: !wx, ...o }, skyGlyph(skyKind(wx?.code ?? 3), font, ink, accent, ink, wx ? !wx.day : false), t(temp(wx), font, "semibold", { monospacedDigit: true }));
const skyLine = wx => (wx ? SAY[skyKind(wx.code)] + (wx.hi != null && wx.lo != null ? " · H " + wx.hi + "° L " + wx.lo + "°" : "") : "");

// Where today falls in the plan
const plan = (now, zone) => {
  const today = dayOf(now, zone), first = dayAt(...START), i = today - first, week = Math.floor(i / 7) + 1, dow = ((i % 7) + 7) % 7;
  const wk = WEEKS[week - 1], sessions = wk ? wk.days[dow] : [];
  return { today, first, i, week, dow, wk, sessions, before: i < 0, after: week > WEEKS.length, monday: today - dow };
};
const doneOf = (ctx, day) => ctx.state.done[String(day)] ?? [];
const kind = p => (p.before ? "before" : p.after ? "after" : p.week === 4 ? "deload" : p.sessions.length === 0 ? "rest" : p.dow === 5 ? "saturday" : "train");
const lineOf = p => { const k = kind(p); return k === "train" ? LINES.train[[0, 3, 2, 1][p.dow] ?? 0] : (LINES[k] ?? [""])[0]; };   // Mon push, Tue hinge, Wed pull, Thu glutes
const nextTraining = p => { for (let d = 1; d < 8; d++) { const q = p.i + d, w = WEEKS[Math.floor(q / 7)]; const s = w ? w.days[q % 7] : null; if (s && s.length) return { day: p.today + d, s }; } return null; };
const weekName = p => (p.before ? "Starts " : "") + (p.after ? "Block 1 done" : "Week " + Math.max(p.week, 1) + " of 16");
const highlight = p => { const retest = p.first + 21, n = retest - p.today;
  return p.before ? "Week 1 starts " + sayDay(p.first, "en", { weekday: "short", month: "short", day: "numeric" }) : p.after ? "Block 2 isn’t in your plan yet" : n > 0 ? "Re-tests in " + count(n, "day") : p.week === 4 ? "Re-test week: overhead, quads, 2k row" : ""; };

widget = {
  layout: 2,
  initialState: { done: {}, last: null, wx: null }, refreshMinutes: 60,
  timeline(ctx) { return midnights(ctx.now); },
  async load(ctx) {
    let pos;
    try { pos = await location.current({ maxAge: 1800 }); } catch (e) { if (ctx.state.wx) { ctx.state.wx = null; return; } throw e; }
    const f = ctx.units.temperature === "fahrenheit";
    const url = WX + "?latitude=" + pos.latitude.toFixed(2) + "&longitude=" + pos.longitude.toFixed(2) + "&current=temperature_2m,weather_code,is_day&daily=temperature_2m_max,temperature_2m_min&forecast_days=1&timezone=auto" + (f ? "&temperature_unit=fahrenheit" : "");
    const r = await fetch(url);
    if (!r.ok) throw new Error("HTTP " + r.status + " for the weather: " + (await r.text()).slice(0, 200));
    const j = await r.json(), c = j?.current;
    if (!c || typeof c.temperature_2m !== "number") throw new Error("the weather has no current temperature");
    ctx.state.wx = { t: Math.round(c.temperature_2m), code: typeof c.weather_code === "number" ? c.weather_code : 3, day: c.is_day !== 0, hi: num(j.daily?.temperature_2m_max?.[0]), lo: num(j.daily?.temperature_2m_min?.[0]), unit: f ? "F" : "C", at: ctx.now };
  },
  leftOut: { small: ["refresh"] },
  actions: {
    async refresh(ctx) { await widget.load(ctx); },
    tick(ctx, a) { const key = String(a.day), d = ctx.state.done[key] ?? [];
      ctx.state.done[key] = d.includes(a.slot) ? d.filter(s => s !== a.slot) : [...d, a.slot];
      ctx.state.last = d.includes(a.slot) ? null : { day: a.day, slot: a.slot };
      const keep = Object.keys(ctx.state.done).filter(k => +k > a.day - 60); ctx.state.done = Object.fromEntries(keep.map(k => [k, ctx.state.done[k]])); },
  },
  render(ctx) {
    const f = ctx.family, p = plan(ctx.now, ctx.timeZone), done = doneOf(ctx, p.today), on = s => done.includes(s.slot), wx = ctx.state.wx;
    const root = { ...base, align: "leading", spacing: 0 }, gap = min => Spacer({ minLength: min });
    const dayName = sayDay(p.today, ctx.locale, { weekday: "long" }), label = dayName + " · " + weekName(p);
    const left = p.sessions.filter(s => !on(s)), next = nextTraining(p);
    const ring = s => Icon(on(s) ? "check-circle" : "circle", { style: on(s) ? "fill" : "regular", label: on(s) ? "Done" : "Not done", font: 20, color: on(s) ? ink : gray, width: 32, height: 32, frameAlign: "leading" });
    const row = (s, font, h) => HStack({ spacing: 10, height: h, ...LEFT },
      Button({ action: "tick", args: { day: p.today, slot: s.slot } }, ring(s)),
      pair(s.title, s.line, font, on(s) ? { color: muted } : {}));
    // the week strip: 7 days, training days on the well, done days solid, today ringed
    const strip = (w, h, font, wide, words) => ZStack({ label: "This week's training days" }, HStack({ spacing: 4 }, Array.from({ length: 7 }, (_, d) => {
      const q = p.i - p.dow + d, wk = WEEKS[Math.floor(q / 7)], s = wk && q >= 0 ? wk.days[q % 7] : [], day = p.monday + d;
      const all = s.length > 0 && doneOf(ctx, day).length >= s.length, isToday = d === p.dow;
      const letter = sayDay(day, ctx.locale, { weekday: "narrow" });
      const word = isToday && words ? words : letter;
      return ZStack({ width: isToday && wide ? wide : w, height: h },
        RoundedRectangle({ radius: 6, fill: all ? ink : s.length ? well : FAINT }),
        all ? HStack({ spacing: 4 }, isToday && words ? t(words, font, "bold", { color: ground }) : null, Icon("check", { font, weight: "bold", color: ground, label: "Done" }))
          : t(word, font, isToday ? "bold" : "regular", { color: s.length ? ink : muted }),
        isToday ? RoundedRectangle({ radius: 6, stroke: ink, lineWidth: 2 }) : null);
    })));
    const restHero = (font, small) => VStack({ align: "leading", spacing: 4 }, t(p.before || p.after ? weekName(p) : "Rest day", font, "bold", { accentable: true }),
      next ? second("Next: " + sayDay(next.day, ctx.locale, { weekday: "short" }) + " · " + next.s[0].title, small ? 15 : 13, { lineLimit: 2 }) : null);
    const wkShort = sayDay(p.today, ctx.locale, { weekday: "short" }) + " · Week " + Math.max(p.week, 1);

    if (f === "small") {
      const s = left[0] ?? p.sessions.at(-1), topLine = HStack({ spacing: 4, ...LEFT }, second("Week " + Math.max(p.week, 1), 13, LEFT), sky(wx, 13));
      const top = VStack({ align: "leading", spacing: 4, ...LEFT }, topLine,
        s ? t(s.title, 15, "bold", { accentable: true }) : null, s ? second(s.line, 13, { lineLimit: 2 }) : null);
      if (!s) return VStack(root, topLine, gap(4), restHero(17, true), gap(0));
      const btn = Button({ action: "tick", args: { day: p.today, slot: s.slot } }, HStack({ spacing: 6, height: 36, padding: { horizontal: 12 }, background: on(s) ? well : ink, cornerRadius: 12, maxWidth: "infinity", margin: { horizontal: -4, bottom: -4 } },
        Icon(on(s) ? "arrow-bend-up-left" : "check", { font: 17, weight: "semibold", color: on(s) ? ink : ground }), t(on(s) ? "Undo" : "Done", 15, "semibold", { color: on(s) ? ink : ground, ...LEFT })));
      return VStack(root, top, gap(6), btn);
    }
    if (f === "medium") {
      const head = HStack({ spacing: 8, height: 36 }, strip(18, 36, 15, ctx.width - 40 - 64 - 8 - 6 * 18 - 24, "Week " + Math.max(p.week, 1)), Button({ action: "refresh" }, sky(wx, 15, { width: 64, height: 36, frameAlign: "trailing", label: "Refresh weather" })));
      if (!p.sessions.length) return VStack(root, head, gap(0), restHero(28));
      return VStack(root, head, gap(4), VStack({ spacing: 2, ...FULL, frameAlign: "topLeading" }, p.sessions.map(s => row(s, 13, 40)), p.sessions.length < 2 ? gap(0) : null, p.sessions.length < 2 ? second(highlight(p), 13, { height: 32 }) : null));
    }
    const head = VStack({ align: "leading", spacing: 2 }, HStack({ spacing: 8, height: 32, ...LEFT }, second(label, 15, LEFT), Button({ action: "refresh" }, sky(wx, 15, { height: 32, label: "Refresh weather" }))),
      t(p.sessions.length ? (left.length ? count(left.length, "session") + " to go" : "Done for today") : p.before || p.after ? weekName(p) : "Rest day", 28, "bold", { accentable: true, contentTransition: "numericText" }));
    const tileW = Math.floor((ctx.width - 40 - 6 * 4) / 7);
    const today = p.sessions.length ? VStack({ spacing: 8 }, p.sessions.map(s => row(s, 15, 48))) : restHero(20);
    const old = wx && ctx.now - wx.at > 2 * 60 * 60000;
    const facts = box({ spacing: 6, ...LEFT, cornerRadius: f === "large" ? "concentric" : 16 },
      highlight(p) ? t(highlight(p), 15, "semibold", { lineLimit: 2, ...LEFT }) : null,
      wx ? (old ? HStack({ spacing: 4 }, second(SAY[skyKind(wx.code)] + " ·", 15), Text({ date: wx.at, style: "relative", font: 15, color: muted, lineLimit: 1 })) : second(skyLine(wx), 15))
        : p.wk ? second("Block 1 · " + p.wk.name + " week", 15) : null,
      f === "extraLarge" && p.sessions.length < 2 && lineOf(p) ? second(lineOf(p), 15, { lineLimit: 3 }) : null);
    if (f === "large") return VStack(root, head, gap(12), strip(tileW, 36, 15), gap(16), today, gap(12), facts);
    // extra large: the block, week by week
    const weekRow = (w, n) => { const cur = n === p.week, count7 = Array.from({ length: 7 }, (_, d) => doneOf(ctx, p.first + (n - 1) * 7 + d).length).reduce((a, b) => a + b, 0);
      const total = w.days.reduce((a, d) => a + d.length, 0);
      return HStack({ spacing: 8, height: 30, ...LEFT }, t("W" + n + " · " + w.name, 15, cur ? "semibold" : "regular", { color: cur ? ink : muted, ...LEFT }),
        t(count7 + " of " + total, 15, cur ? "semibold" : "regular", { color: cur ? ink : muted, monospacedDigit: true })); };
    return VStack(root, head, gap(12), strip(tileW, 36, 15), gap(16), today, gap(12), facts, gap(16), t("Block 1 · sessions done", 17, "semibold"), gap(4), VStack({ spacing: 0 }, WEEKS.map((w, n) => weekRow(w, n + 1))));
  },
  lockScreen: {
    circular: ctx => { const p = plan(ctx.now, ctx.timeZone), n = doneOf(ctx, p.today).length;
      return p.sessions.length ? Gauge({ value: Math.min(n, p.sessions.length), max: p.sessions.length, valueLabel: n + "/" + p.sessions.length, label: "W" + Math.max(p.week, 1), style: "circularCapacity" })
        : VStack({ spacing: 0 }, Icon("bed", { font: 20, label: "Rest day" }), Text("Rest", { font: 13, lineLimit: 1 })); },
    rectangular: ctx => { const p = plan(ctx.now, ctx.timeZone), done = doneOf(ctx, p.today), s = p.sessions.find(x => !done.includes(x.slot)) ?? p.sessions.at(-1), wx = ctx.state.wx;
      return VStack({ align: "leading", spacing: 0, maxWidth: "infinity", frameAlign: "leading" },
        Text(p.after ? "Block 1 done" : "Week " + Math.max(p.week, 1) + (wx ? " · " + temp(wx) : " of 16"), { font: 15, weight: "semibold", lineLimit: 1 }),
        Text(s ? s.title : "Rest day", { font: 15, lineLimit: 1 }),
        Text(s ? (done.length >= p.sessions.length ? "Done for today" : done.length + " of " + count(p.sessions.length, "session")) : "Next: " + (nextTraining(p) ? sayDay(nextTraining(p).day, ctx.locale, { weekday: "short" }) : "—"), { font: 15, lineLimit: 1, color: "secondary" })); },
    inline: ctx => { const p = plan(ctx.now, ctx.timeZone), s = p.sessions[0], wx = ctx.state.wx, base = s ? s.title : "Rest day";
      const full = base + (s && p.sessions.length > 1 ? " + night" : ""), withSky = wx ? base + " · " + temp(wx) : full;
      return Text(withSky.length <= 24 ? withSky : full, { lineLimit: 1 }); },
  },
};
