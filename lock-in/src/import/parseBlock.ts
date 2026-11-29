/**
 * Program PDF → Block, for PDFs written in the Block 1 template.
 *
 * Rules:
 *  - Nothing is invented. Every record keeps its verbatim PDF line in `source`.
 *  - Structured fields are only filled when the line states them explicitly.
 *  - Every line the parser can't place is reported in `unplaced` (and, inside a
 *    session, appended to the session's notes so it is still visible).
 *  - The result is reviewed by the user before it becomes active.
 */
import { finalizeWeek, OFF, type DayDraft, type ExDraft, type SectionDraft, type SessionDraft } from '@/program/builders';
import type {
  Block,
  ClockSpec,
  DayCode,
  DecisionRule,
  KpiId,
  LogType,
  Rule,
  ScoreType,
  Skill,
  StopRule,
  Warmup,
  WarmupItem,
  WarmupTrack,
  Workout,
} from '@/program/types';
import type { PdfLine } from './pdfText';

export interface ParseResult {
  block: Block;
  warnings: string[];
  unplaced: { where: string; text: string }[];
  stats: { lines: number; placed: number; weeks: number; sessions: number; exercises: number };
}

/** Known movement → key / log type / KPI (from Block 1), so history carries across blocks. */
export interface Known {
  byName: Map<string, { key: string; log: LogType; kpi?: KpiId; power?: boolean }>;
  warmupTracks: WarmupTrack[];
  stopRules: StopRule[];
}

const DAYS: Record<string, DayCode> = {
  MONDAY: 'MON',
  TUESDAY: 'TUE',
  WEDNESDAY: 'WED',
  THURSDAY: 'THU',
  FRIDAY: 'FRI',
  SATURDAY: 'SAT',
  SUNDAY: 'SUN',
};
const ORDER: DayCode[] = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'];

const slug = (s: string) =>
  s
    .toLowerCase()
    .replace(/\(.*?\)/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

/* ───────────────── exercise line grammar ───────────────── */

const SETS_REPS = /(\d+)\s*×\s*(\([^)]*\)|AMRAP-?\d*|\d+(?:–\d+)?s?(?:\/(?:arm|side|leg))?)/;
const TEMPO = /(?:^|\s)([0-9X]{4})(?=\s|$|·)/;
const PCT = /@\s*(\d+(?:–\d+)?%(?: of \w+)?)/;
const RPE = /RPE\s*(\d+(?:\.\d)?)/;
const REST = /rest\s+(\d+:\d{2}|\d+s)\b/;
const REST_PAREN = /\((\d+s) rest\)/;
const LOAD_CUES = [/\+ load vs W\d+/, /\+ load/, /moderate load/, /\bbodyweight\b/, /@\s*light\b/, /\(light\)/, /,\s*light\b(?!\s+band)/, /—\s*light\b(?!\s+band)/];

function guessLog(name: string, reps?: string): LogType {
  const n = name.toLowerCase();
  if (/broad jump|box jump/.test(n)) return 'distance';
  if (reps && /^\d+(–\d+)?s(\/|$)/.test(reps)) return 'hold';
  if (/pallof|bird dog|dead bug|pull-apart|banded glute bridge|single-leg glute bridge/.test(n)) return 'check';
  if (/clean|high pull|snatch/.test(n)) return 'load';
  if (/^(push-up|pull-up)$|plyo|speed push-up|deficit push-up|back extension$/.test(n) && !/weighted/.test(n)) return 'reps';
  return 'lift';
}

function guessKpi(name: string): KpiId | undefined {
  const n = name.toLowerCase();
  if (/^deadlift\b/.test(n)) return 'deadlift';
  if (/weighted pull-up/.test(n)) return 'pullup';
  if (/^front squat\b/.test(n)) return 'frontsquat';
  if (/^(incline )?db bench press/.test(n)) return 'bench';
  if (/power clean/.test(n)) return 'clean';
  if (/broad jump/.test(n)) return 'broadjump';
  return undefined;
}

/** Parse one movement ("Deadlift · 5 × 5 @ 72% · rest 2:30"). */
export function parseMovement(body: string, source: string, known: Known, label?: string): ExDraft {
  let rest = body;
  const take = (re: RegExp) => {
    const m = rest.match(re);
    if (!m) return undefined;
    rest = rest.replace(m[0], ' \u0000 ');
    return m;
  };
  const wave = body.match(/(\d+(?:\/\d+)+)\s*×\s*(\d+)/);
  const sr = wave ? null : body.match(SETS_REPS);
  const beforeSets = sr ? body.slice(0, sr.index) : wave ? body.slice(0, wave.index) : body;
  const tempoM = beforeSets.match(TEMPO);
  // name: text before tempo / sets / first separator / comma
  let nameEnd = body.length;
  const masked = body.replace(/\([^)]*\)/g, (x) => '_'.repeat(x.length)); // separators inside (…) belong to the name
  for (const idx of [tempoM ? body.indexOf(tempoM[1]) : -1, sr?.index ?? wave?.index ?? -1, masked.indexOf(' · '), masked.indexOf(' — '), masked.indexOf(', '), masked.search(/ to [a-z]/)]) {
    if (idx > 0 && idx < nameEnd) nameEnd = idx;
  }
  const name = body.slice(0, nameEnd).trim();
  rest = rest.slice(nameEnd);
  if (tempoM) take(new RegExp(`\\b${tempoM[1]}\\b`));
  const waveM = wave ? take(/(\d+(?:\/\d+)+)\s*×\s*(\d+)/) : null;
  const srM = wave ? null : take(SETS_REPS);
  const buildTo = /build to/.test(body) && !srM;
  const buildM = buildTo ? body.match(/build to\s+(\d+%)\s*×\s*(\d+)/) : null;
  if (buildM) rest = rest.replace(/build to\s+\d+%\s*×\s*\d+/, ' \u0000 ');
  const pct = buildM ? buildM[1] : take(PCT)?.[1];
  const rpe = take(RPE)?.[1];
  const restV = take(REST)?.[1] ?? take(REST_PAREN)?.[1];
  let load: string | undefined;
  for (const re of LOAD_CUES) {
    const m = rest.match(re);
    if (m) {
      load = m[0].replace(/^[@,—(]\s*/, '').replace(/\)$/, '').trim();
      rest = rest.replace(m[0], ' \u0000 ');
      break;
    }
  }
  const notes = rest
    .split(/\u0000| — | · |; /)
    .map((s) => s.replace(/^[\s,;·—(]+|[\s,;·—)]+$/g, '').trim())
    .filter((s) => s && !/^(rest|top set)$/.test(s))
    .join(' · ');

  const k = known.byName.get(name.toLowerCase()) ?? known.byName.get(name.replace(/\s*\(.*\)\s*$/, '').toLowerCase());
  const scheme = waveM ? Array.from({ length: Number(waveM[2]) }, () => waveM[1].split('/')).flat() : undefined;
  const reps = waveM ? waveM[0] : buildM ? buildM[2] : srM?.[2];
  // light / speed-only work is not a performance marker
  const kpi = load === 'light' || /speed only/.test(notes) ? undefined : (k?.kpi ?? guessKpi(name));
  return {
    label,
    name,
    key: k?.key ?? slug(name),
    sets: scheme ? scheme.length : buildM ? 1 : srM ? Number(srM[1]) : undefined,
    reps,
    repScheme: scheme,
    tempo: tempoM?.[1],
    percentage: pct,
    rpe,
    rest: restV,
    load,
    notes: notes || undefined,
    log: k?.log ?? guessLog(name, reps),
    kpi,
    source,
  };
}

/* ───────────────── workouts ───────────────── */

function scoreTypeOf(score: string, format: string): ScoreType {
  const s = score.toLowerCase();
  if (/unscored/.test(s + format.toLowerCase())) return 'none';
  if (/rounds \+ reps/.test(s)) return 'rounds_reps';
  if (/slowest round/.test(s)) return 'slowest_round';
  if (/calories|cal\b/.test(s)) return 'total_calories';
  if (/^total/.test(s)) return 'total_reps';
  if (/time/.test(s)) return 'time';
  return 'time';
}

function clockOf(format: string): ClockSpec {
  const amrap = format.match(/(\d+)-min AMRAP/i);
  if (amrap) return { type: 'countdown', seconds: Number(amrap[1]) * 60 };
  const cap = format.match(/FOR TIME, cap (\d+)/i);
  if (cap) return { type: 'fortime', capSec: Number(cap[1]) * 60 };
  const every = format.match(/every (\d+):(\d{2}) × (\d+)/i);
  if (every) return { type: 'intervals', rounds: Number(every[3]), workSec: Number(every[1]) * 60 + Number(every[2]), restSec: 0 };
  const iv = format.match(/(\d+) × (\d+):(\d{2}), (\d+)s transition/i);
  if (iv) return { type: 'intervals', rounds: Number(iv[1]), workSec: Number(iv[2]) * 60 + Number(iv[3]), restSec: Number(iv[4]) };
  const easy = format.match(/(\d+) min easy/i);
  if (easy) return { type: 'countdown', seconds: Number(easy[1]) * 60 };
  return { type: 'stopwatch' };
}

/* ───────────────── warm-ups ───────────────── */

function parseItem(id: string, text: string): WarmupItem {
  const t = text.trim().replace(/\.$/, '');
  const m = t.match(/^(.*?)\s+((?:×|\d+s\b|\d+\s*min\b).*)$/);
  if (m) return { id, name: m[1], dose: m[2] };
  const lead = t.match(/^(\d+(?:\s*min)?)\s+(.+)$/);
  if (lead) return { id, name: lead[2].charAt(0).toUpperCase() + lead[2].slice(1), dose: lead[1] };
  return { id, name: t, dose: '' };
}

function trackId(name: string): WarmupTrack['id'] {
  const n = name.toLowerCase();
  if (n.includes('overhead')) return 'overhead';
  if (n.includes('quad')) return 'quad';
  return 'glute';
}

function parseWarmup(source: string, known: Known): Warmup {
  const body = source.replace(/^Warm-up:\s*/, '').replace(/,? then the skill work\.?$/, '');
  const tracks: Warmup['tracks'] = [];
  const extras: WarmupItem[] = [];
  const parts = body.split(/\s\+\s|,\s*then\s/);
  parts.forEach((part, pi) => {
    const p = part.trim().replace(/\.$/, '');
    if (/^overhead track/i.test(p)) tracks.push('overhead');
    else if (/^quad & hip-flexor length/i.test(p)) tracks.push('quad');
    else if (/^short glute activation/i.test(p)) tracks.push('glute-short');
    else if (/^glute activation/i.test(p)) tracks.push('glute');
    else p.split(' · ').forEach((x, i) => extras.push(parseItem(`x${pi}-${i}`, x)));
  });
  void known;
  return { source, tracks, extras };
}

/* ───────────────── main parser ───────────────── */

export function parseBlockLines(lines: PdfLine[], known: Known): ParseResult {
  const warnings: string[] = [];
  const unplaced: ParseResult['unplaced'] = [];
  let placed = 0;
  const ok = () => placed++;

  let blockNumber = 0;
  let subtitle = '';
  let name = '';
  const principles: Rule[] = [];
  const tracks: WarmupTrack[] = [];
  const decisions: DecisionRule[] = [];
  const atAGlance: Block['atAGlance'] = [];
  const stopRules: StopRule[] = [];
  const weeks: { number: number; name: string; deload: boolean; intro?: string; days: DayDraft[] }[] = [];

  type Mode = 'top' | 'principles' | 'tracks' | 'glance' | 'program' | 'decisions';
  let mode: Mode = 'top';
  let trackHeading: { name: string; days: string } | undefined;
  let glanceCols: number[] = [];

  let week: (typeof weeks)[number] | undefined;
  let day: DayDraft | undefined;
  let session: SessionDraft | undefined;
  let section: SectionDraft | undefined;
  let workoutLines: string[] | undefined;
  const where = () =>
    week ? `W${week.number}${day ? ` ${day.code}` : ''}${session ? ` ${session.slot}` : ''}` : mode.toUpperCase();

  const closeWorkout = () => {
    workoutLines = undefined;
  };
  const addNote = (s: SessionDraft, text: string) => {
    if (s.workout && s.kind !== 'lift') {
      s.workout.note = s.workout.note ? `${s.workout.note} ${text}` : text;
      const t = text.match(/Should land [^.]+\./);
      if (t) s.workout.target = t[0];
    } else s.coachNote = s.coachNote ? `${s.coachNote} ${text}` : text;
  };
  const unknown = (text: string) => {
    unplaced.push({ where: where(), text });
    if (session) addNote(session, text);
  };

  for (const line of lines) {
    const t = line.text.replace(/^★(?=\S)/, '★ ');
    let m: RegExpMatchArray | null;

    // ── document header
    if ((m = t.match(/^\d+-WEEK BUILD · BLOCK (\d+)$/))) {
      blockNumber = Number(m[1]);
      ok();
      continue;
    }
    if (mode === 'top' && /^Weeks \d+–\d+ · /.test(t)) {
      subtitle = t;
      name = t.split(' · ')[1]?.toUpperCase() ?? '';
      ok();
      continue;
    }
    if (t === 'HOW THIS BLOCK WORKS') {
      mode = 'principles';
      ok();
      continue;
    }
    if (/^WARM-UP TRACKS/.test(t)) {
      mode = 'tracks';
      ok();
      continue;
    }
    if (t === 'AT A GLANCE') {
      mode = 'glance';
      ok();
      continue;
    }
    if ((m = t.match(/^WHAT DECIDES BLOCK (\d+)$/))) {
      mode = 'decisions';
      ok();
      continue;
    }
    if ((m = t.match(/^WEEK (\d+) — (.+)$/)) && line.bold) {
      mode = 'program';
      closeWorkout();
      week = { number: Number(m[1]), name: m[2].trim(), deload: /DELOAD/i.test(m[2]), days: [] };
      weeks.push(week);
      day = undefined;
      session = undefined;
      section = undefined;
      ok();
      continue;
    }

    if (mode === 'principles') {
      if (line.boldPrefix) {
        principles.push({ id: slug(line.boldPrefix).slice(0, 24), title: line.boldPrefix, body: t.slice(line.boldPrefix.length).trim() });
        ok();
      } else if (principles.length && !line.bold) {
        principles[principles.length - 1].body += ` ${t}`; // wrapped paragraph
        ok();
      } else unknown(t);
      continue;
    }

    if (mode === 'tracks') {
      if (line.bold && (m = t.match(/^(.+?) — (.+)$/))) {
        trackHeading = { name: m[1], days: m[2] };
        ok();
        continue;
      }
      if ((m = t.match(/^([A-Z0-9 &/-]+?)\s*\(([^)]*)\)\s*—\s*(.+)$/))) {
        const id = trackId(m[1]);
        tracks.push({
          id,
          name: trackHeading?.name ?? m[1],
          minutes: Number(m[2].match(/(\d+) min/)?.[1]) || undefined,
          days: trackHeading?.days ?? '',
          items: m[3].split(' · ').map((x, i) => parseItem(`${id}-${i + 1}`, x)),
          source: t,
        });
        ok();
        continue;
      }
      if (line.italic) {
        ok(); // the "not optional" note
        continue;
      }
      unknown(t);
      continue;
    }

    if (mode === 'glance') {
      if (/^Day\b/.test(t) && line.bold) {
        glanceCols = line.runs.filter((r) => r.text.trim()).map((r) => r.x);
        ok();
        continue;
      }
      if (glanceCols.length >= 4) {
        const cells = ['', '', '', ''];
        for (const r of line.runs) {
          let c = 0;
          glanceCols.forEach((x, i) => {
            if (r.x >= x - 3) c = i;
          });
          cells[Math.min(c, 3)] += r.text;
        }
        const [d, a, p, e] = cells.map((c) => c.replace(/\s+/g, ' ').trim());
        if (d) atAGlance.push({ day: d, aLift: a, power: p, engine: e });
        else if (atAGlance.length) {
          const last = atAGlance[atAGlance.length - 1];
          const glue = (x: string, y: string) => (/[A-Za-z]-$/.test(x) ? `${x}${y}` : `${x} ${y}`);
          if (a) last.aLift = glue(last.aLift, a);
          if (p) last.power = glue(last.power, p);
          if (e) last.engine = glue(last.engine, e);
        }
        ok();
        continue;
      }
      unknown(t);
      continue;
    }

    if (mode === 'decisions') {
      if (line.boldPrefix) {
        const title = line.boldPrefix;
        const tl = title.toLowerCase();
        const id: DecisionRule['id'] = tl.includes('overhead')
          ? 'overhead'
          : tl.includes('quad')
            ? 'quad'
            : /\b2k\b|row/.test(tl)
              ? 'engine'
              : tl.includes('running')
                ? 'running'
                : 'preview';
        decisions.push({ id, title, body: t.slice(title.length).trim() });
        ok();
      } else if (decisions.length && !line.bold) {
        decisions[decisions.length - 1].body += ` ${t}`;
        ok();
      } else unknown(t);
      continue;
    }

    if (mode !== 'program' || !week) {
      unknown(t);
      continue;
    }

    // ── week intro
    if (!day && line.boldPrefix && !/^Warm-up:/.test(t)) {
      week.intro = t;
      ok();
      continue;
    }

    // ── day header
    if ((m = t.match(/^(MONDAY|TUESDAY|WEDNESDAY|THURSDAY|FRIDAY|SATURDAY|SUNDAY) — (.+)$/))) {
      closeWorkout();
      const title = m[2].trim();
      const focus = /^UPPER/i.test(title) ? 'UPPER' : /^LOWER/i.test(title) ? 'LOWER' : /LONG/i.test(title) ? 'LONG' : /OFF/i.test(title) ? 'OFF' : 'UPPER';
      const pattern = title.split(' · ')[1] as DayDraft['pattern'];
      day = { code: DAYS[m[1]], title, focus, pattern, sessions: [] };
      week.days.push(day);
      session = undefined;
      section = undefined;
      ok();
      continue;
    }

    // ── session headers
    if (/^LIFT · /.test(t) && day) {
      closeWorkout();
      session = {
        kind: 'lift',
        slot: 'AM',
        header: t,
        shortName: day.title.toUpperCase(),
        durationMin: Number(t.match(/(\d+) MIN/)?.[1]) || 40,
        warmup: { source: '', tracks: [], extras: [] },
        sections: [],
        stopRules: day.pattern === 'Squat' ? ['quad'] : [],
        deload: week.deload || undefined,
      };
      day.sessions.push(session);
      section = undefined;
      ok();
      continue;
    }
    if (/^NIGHT SESSION · /.test(t) && day) {
      closeWorkout();
      const led = t.split(' · ')[1] ?? 'NIGHT';
      session = {
        kind: 'night',
        slot: 'PM',
        header: t,
        shortName: /GYMNASTICS/.test(led) ? 'GYMNASTICS' : /MACHINE/.test(led) ? 'MACHINES' : led.replace(/-LED$/, ''),
        durationMin: Number(t.match(/~?(\d+) MIN/)?.[1]) || 30,
        warmup: { source: '', tracks: [], extras: [] },
        sections: [],
        stopRules: [],
        deload: week.deload || undefined,
      };
      day.sessions.push(session);
      section = undefined;
      ok();
      continue;
    }
    if (/^LONG SESSION · /.test(t) && day) {
      closeWorkout();
      const parts = t.split(' · ');
      session = {
        kind: 'long',
        slot: 'AM',
        header: t,
        shortName: 'LONG DAY',
        durationMin: Number(t.match(/–(\d+) MIN/)?.[1] ?? t.match(/(\d+) MIN/)?.[1]) || 60,
        flavor: parts.slice(2).join(' · ') || undefined,
        warmup: { source: '', tracks: [], extras: [] },
        sections: [],
        stopRules: [],
        deload: week.deload || undefined,
      };
      day.sessions.push(session);
      section = undefined;
      ok();
      continue;
    }
    if (!session) {
      unknown(t);
      continue;
    }

    // ── inside a session
    if (/^Warm-up:/.test(t)) {
      session.warmup = parseWarmup(t, known);
      ok();
      continue;
    }

    if (session.kind === 'lift') {
      if ((m = t.match(/^Power — (.+)$/)) && line.bold) {
        section = { type: 'power', title: t, exercises: [], source: t };
        session.sections.push(section);
        ok();
        continue;
      }
      if ((m = t.match(/^([ABC]) — (.+)$/)) && line.bold) {
        const type = m[1] as 'A' | 'B' | 'C';
        const restSec = Number(t.match(/rest (\d+)s between/)?.[1]) || undefined;
        section = {
          type,
          title: t,
          durationMin: Number(t.match(/\((\d+) min/)?.[1]) || undefined,
          superset: type !== 'C',
          restNote: t.match(/rest (\d+s between \w+)/)?.[1],
          restSec,
          exercises: [],
          source: t,
        };
        session.sections.push(section);
        ok();
        continue;
      }
      if (line.italic) {
        addNote(session, t);
        if (/^STOP RULE/.test(t) && !stopRules.some((r) => r.id === 'quad')) {
          const sm = t.match(/^(STOP RULE: .*? above (\d+)\/10 .*?→ [^.]+\.)/);
          if (sm) stopRules.push({ id: 'quad', title: 'QUAD STOP RULE', threshold: Number(sm[2]), area: 'Knee or quad pain', action: sm[1].split('→ ')[1], source: sm[1] });
        }
        ok();
        continue;
      }
      if (!section) {
        unknown(t);
        continue;
      }
      if (section.type === 'power' && /^None/.test(t)) {
        section.text = t;
        ok();
        continue;
      }
      // labelled lines
      let label: string | undefined;
      let body = t;
      if ((m = t.match(/^([AB]\d)\s+(.+)$/))) [label, body] = [m[1], m[2]];
      else if ((m = t.match(/^★\s*(OVERHEAD|QUAD|ENGINE) RE-TEST — (.+)$/))) {
        label = '★';
        body = m[2];
      } else if ((m = t.match(/^C\s+(.+)$/)) && section.type === 'C') {
        label = 'C';
        body = m[1];
      }
      const retest = t.match(/^★\s*(OVERHEAD|QUAD|ENGINE) RE-TEST/)?.[1].toLowerCase() as 'overhead' | 'quad' | 'engine' | undefined;
      const parts =
        section.type === 'C'
          ? body.split(' → ')
          : body.split(/ \+ (?=[A-Z][^×+]*?\d+\s*×)/);
      if (parts.length > 1) section.chained = section.type === 'C';
      const trailingRest = body.match(REST_PAREN)?.[1];
      parts.forEach((p, i) => {
        const e = parseMovement(p.replace(REST_PAREN, '').trim(), t, known, i === 0 ? label : undefined);
        if (section!.type === 'power') e.power = true;
        if (retest) {
          e.retest = retest;
          session!.retest = retest;
        }
        if (section!.type === 'A' && session!.stopRules.includes('quad') && e.kpi === 'frontsquat') e.stopRule = 'quad';
        if (trailingRest && i === parts.length - 1) {
          e.rest = trailingRest;
          section!.restSec = Number(trailingRest.replace('s', ''));
          section!.restNote = `${trailingRest} rest`;
        }
        if (i === 0 && (section!.type === 'A' || section!.type === 'power') && e.rest) section!.restSec = toSec(e.rest);
        section!.exercises.push(e);
      });
      ok();
      continue;
    }

    // ── night / long
    if ((m = t.match(/^SKILL — (.+)$/))) {
      session.skill = parseSkill(m[1], t, week.number, day!.code);
      if (session.skill.hsw) session.stopRules = Array.from(new Set([...session.stopRules, 'hsw' as const]));
      const sr = t.match(/(Shoulder rule: pain above (\d+)\/10 → [^.]+\.)/);
      if (sr && !stopRules.some((r) => r.id === 'hsw'))
        stopRules.push({ id: 'hsw', title: 'SHOULDER RULE', threshold: Number(sr[2]), area: 'Shoulder pain', action: sr[1].split('→ ')[1], source: sr[1] });
      ok();
      continue;
    }
    const wh =
      t.match(/^"(.+?)"\s*(.*?)\s+—\s+(.+?)\s+·\s+SCORE:\s*(.+)$/) ??
      (line.bold ? t.match(/^(DELOAD) — ()(.+)$/) : null) ??
      t.match(/^★\s*(ENGINE RE-TEST) — ()(.+)$/);
    if (wh) {
      const [, wname, pre, fmt, score] = wh;
      const format = pre ? `${pre} — ${fmt}` : fmt;
      const scoreLabel = score ? `SCORE: ${score}` : /unscored/.test(fmt) ? 'unscored' : '';
      const st = score ? scoreTypeOf(score, format) : /unscored/.test(fmt) ? 'none' : 'time';
      const sec = score?.match(/\(log (\w+) alone too\)/);
      session.workout = {
        id: wname === 'DELOAD' ? `w${week.number}-${day!.code.toLowerCase()}-deload` : slug(wname),
        name: wname,
        format,
        scoreType: st,
        scoreLabel,
        capMin: Number(fmt.match(/cap (\d+)/)?.[1]) || undefined,
        lines: [],
        scoreParts: Number(format.match(/^(\d+) rounds/)?.[1] ?? format.match(/× (\d+) \(/)?.[1]) || undefined,
        secondaryScore: sec ? { id: `${slug(sec[1])}-alone`, label: `${sec[1].toUpperCase()} ALONE`, scoreType: 'time' } : undefined,
        clock: clockOf(format),
        benchmark: st !== 'none',
        source: t,
      } as Workout;
      if (/RE-TEST/.test(wname)) {
        session.retest = 'engine';
        session.workout.clock = { type: 'stopwatch' };
      }
      if (session.kind === 'long') session.shortName = wname;
      workoutLines = session.workout.lines;
      ok();
      continue;
    }
    if (line.italic) {
      addNote(session, t);
      ok();
      continue;
    }
    if (workoutLines && session.workout) {
      // a plain movement list ("400m Row · 12 Toes-to-Bar · 30 Double-Unders") is one movement per line
      const bare = t.replace(/\([^)]*\)/g, '');
      if (bare.includes(' · ') && !bare.includes(':') && !bare.includes(' — ')) workoutLines.push(...t.split(' · '));
      else workoutLines.push(t);
      const tl = t.match(/^(\d+ \w+) in every \d+s transition/);
      if (tl && session.workout.clock.type === 'intervals') session.workout.clock.restLabel = tl[1].toUpperCase();
      const sub = t.match(/\(sub: ([^)]+)\)/);
      if (sub) session.workout.substitution = sub[1];
      if (/log the time and your average split/.test(t)) {
        session.workout.scoreType = 'time_split';
        session.workout.scoreLabel = 'log the time and your average split';
        session.workout.benchmark = true;
      }
      if (/handstand walk|\bHSW\b/i.test(t) && session.kind === 'night') session.stopRules = Array.from(new Set([...session.stopRules, 'hsw' as const]));
      ok();
      continue;
    }
    unknown(t);
  }

  /* ── assemble ── */
  if (!blockNumber) warnings.push('Could not find the "BLOCK N" title. Assumed the block from the week numbers.');
  const weekNums = weeks.map((w) => w.number);
  if (!blockNumber && weekNums.length) blockNumber = Math.ceil(weekNums[0] / 4);
  const expected = [1, 2, 3, 4].map((i) => (blockNumber - 1) * 4 + i);
  if (weekNums.join() !== expected.join()) warnings.push(`Expected weeks ${expected.join(', ')}; found ${weekNums.join(', ') || 'none'}.`);

  const finalWeeks = weeks.map((w) => {
    const days = ORDER.map((code) => w.days.find((d) => d.code === code) ?? OFF(code));
    for (const d of w.days) {
      for (const s of d.sessions) {
        if (!s.warmup.source) warnings.push(`W${w.number} ${d.code} ${s.slot}: no warm-up line found.`);
        if (s.kind === 'lift' && !s.sections.some((x) => x.type === 'A')) warnings.push(`W${w.number} ${d.code}: lift session has no A section.`);
        if (s.kind !== 'lift' && !s.workout) warnings.push(`W${w.number} ${d.code} ${s.slot}: no scored piece found.`);
        for (const sec of s.sections)
          for (const e of sec.exercises)
            if (e.sets === undefined) warnings.push(`W${w.number} ${d.code} ${e.label ?? ''} ${e.name}: no "sets × reps" found — shown as written.`);
      }
    }
    return finalizeWeek(w.number, w.name, days, { deload: w.deload || undefined, intro: w.intro });
  });

  const tracksFinal = [...tracks];
  if (!tracksFinal.length) tracksFinal.push(...known.warmupTracks);
  const shortGlute = finalWeeks
    .flatMap((w) => w.days.flatMap((d) => d.sessions))
    .map((s) => s.warmup.source.match(/short glute activation: ([^.]+)/)?.[1])
    .find(Boolean);
  if (shortGlute && !tracksFinal.some((t) => t.id === 'glute-short'))
    tracksFinal.push({
      id: 'glute-short',
      name: 'Short glute activation',
      days: 'short version',
      source: `short glute activation: ${shortGlute}.`,
      items: shortGlute.split(', ').map((x, i) => parseItem(`gs-${i + 1}`, x)),
    });
  for (const id of ['quad', 'hsw'] as const) if (!stopRules.some((r) => r.id === id)) {
    const k = known.stopRules.find((r) => r.id === id);
    if (k) stopRules.push(k);
  }

  const sessions = finalWeeks.flatMap((w) => w.days.flatMap((d) => d.sessions));
  const block: Block = {
    number: blockNumber,
    name: name || `BLOCK ${blockNumber}`,
    subtitle,
    weekNumbers: expected,
    status: 'loaded',
    weekNames: Object.fromEntries(finalWeeks.map((w) => [w.number, w.name])),
    principles,
    warmupTracks: tracksFinal,
    stopRules,
    atAGlance,
    decisionRules: decisions,
    weeks: finalWeeks,
  };
  return {
    block,
    warnings,
    unplaced,
    stats: {
      lines: lines.length,
      placed,
      weeks: finalWeeks.length,
      sessions: sessions.length,
      exercises: sessions.flatMap((s) => s.sections.flatMap((x) => x.exercises)).length,
    },
  };
}

function toSec(rest: string) {
  const m = rest.match(/(\d+):(\d{2})/);
  return m ? Number(m[1]) * 60 + Number(m[2]) : Number(rest.replace('s', ''));
}

function parseSkill(body: string, source: string, week: number, code: DayCode): Skill {
  let name = body;
  let minutes: number | undefined;
  let description = body;
  let m = body.match(/^(.+?) \((\d+) min\):\s*(.+)$/);
  if (m) [, name, , description] = m, (minutes = Number(m[2]));
  else if ((m = body.match(/^(\d+) min (.+?)(?:[,:]|\.$)/))) {
    minutes = Number(m[1]);
    name = m[2].charAt(0).toUpperCase() + m[2].slice(1);
  }
  const logPrompt = body.match(/(Log [^.]+\.)/)?.[1];
  let logFields: Skill['logFields'];
  let kpi: KpiId | undefined;
  if (logPrompt) {
    if (/distance/.test(logPrompt)) logFields = [{ id: 'distance', label: 'BEST UNBROKEN', unit: 'm', kind: 'number' }];
    else if (/rung|highest/.test(logPrompt)) logFields = [{ id: 'rung', label: 'HIGHEST CLEAN RUNG', unit: 'DU', kind: 'number' }];
    else if (/Log them/.test(logPrompt)) {
      const n = Number(body.match(/(\d+) × \d+m/)?.[1]) || 3;
      logFields = Array.from({ length: n }, (_, i) => ({ id: `split${i + 1}`, label: `SPLIT ${i + 1}`, unit: '/500m', kind: 'split' as const }));
    } else if (/split/.test(logPrompt)) logFields = [{ id: 'split', label: 'SPLIT', unit: '/500m', kind: 'split' }];
    else logFields = [{ id: 'result', label: 'RESULT', kind: 'text' }];
  }
  const hsw = /handstand walk|\bHSW\b/i.test(name) || (/\bHSW\b/.test(body) && !/No rope/.test(body));
  if (!logFields && hsw) logFields = [{ id: 'distance', label: 'BEST UNBROKEN (optional)', unit: 'm', kind: 'number' }];
  if (/handstand walk|HSW/i.test(name)) kpi = 'hsw';
  else if (/double-under/i.test(name)) kpi = 'du';
  else if (/ski/i.test(name) && logFields) kpi = 'ski';
  else if (/row/i.test(name) && logFields) kpi = 'rowsplit';
  return { id: `w${week}-${code.toLowerCase()}-skill`, name, minutes, description, logPrompt, logFields, kpi, hsw: hsw || undefined, source };
}
