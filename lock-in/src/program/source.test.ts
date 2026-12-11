import { afterEach, describe, expect, it } from 'vitest';
import { generateLocally } from '@/coach/engine';
import { buildProgram } from '@/coach/expand';
import { blueprintRequest, phaseRequest, UPLOAD_RULES } from '@/coach/prompt';
import { coachParams, vetCoachBody } from '@/coach/request';
import type { CoachAnswers, CoachFile } from '@/coach/types';
import { parseWeather, trainingNote, weatherLabel, weatherUrl } from '@/domain/weather';
import { migrateState } from '@/store/store';
import { directLink, fetchProgramLink, htmlToText, isBlockedHost, LinkProblem } from './link';
import { activateCustomProgram, ALL_SESSIONS, blockForWeek, DEFAULT_PROGRAM_ID, hasProgram, isPersonalProgram, lastLoadedWeek, PROGRAM, setPersonalActive } from './program';
import { exportProgramFile, parseProgramFile, ProgramFileProblem, programFileName } from './share';

const answers: CoachAnswers = {
  style: 'strength',
  goal: 'Get stronger',
  level: 'intermediate',
  days: 3,
  minutes: 60,
  preferredDays: [],
  equipment: 'full_gym',
  weeks: 4,
  limits: [],
  limitNote: 'old knee thing, private',
  otherSports: '',
  prompt: 'my private note',
};

describe('program source: none, personal, custom', () => {
  afterEach(() => {
    activateCustomProgram(null);
    setPersonalActive(true);
  });

  it('starts empty when the personal build is off, and every lookup stays safe', () => {
    setPersonalActive(false);
    expect(hasProgram()).toBe(false);
    expect(isPersonalProgram()).toBe(false);
    expect(PROGRAM.blocks).toHaveLength(0);
    expect(ALL_SESSIONS).toHaveLength(0);
    expect(lastLoadedWeek()).toBe(0);
    expect(blockForWeek(3).weeks).toEqual([]);
  });

  it('runs the personal build when on, and a custom program on top of it', () => {
    setPersonalActive(true);
    expect(isPersonalProgram()).toBe(true);
    expect(PROGRAM.id).toBe(DEFAULT_PROGRAM_ID);
    const plan = generateLocally(answers);
    const built = buildProgram(plan, 3, 4, 'cp-test');
    activateCustomProgram(built.program);
    expect(isPersonalProgram()).toBe(false);
    expect(hasProgram()).toBe(true);
    expect(PROGRAM.id).not.toBe(DEFAULT_PROGRAM_ID);
    activateCustomProgram(null);
    expect(PROGRAM.id).toBe(DEFAULT_PROGRAM_ID);
  });

  it('drops back to no program, not the 16-week build, when a custom program ends and the build is off', () => {
    setPersonalActive(false);
    activateCustomProgram(buildProgram(generateLocally(answers), 3, 4, 'cp-x').program);
    expect(hasProgram()).toBe(true);
    activateCustomProgram(null);
    expect(hasProgram()).toBe(false);
  });
});

describe('upgrading saves from before the change', () => {
  it('keeps the 16-week build for an install that was set up on it', () => {
    const old = { version: 1, settings: { onboarded: true, maxes: {}, sound: true, showDev: false, startDate: '2026-06-01' }, sessions: { 'b1-w1-mon-am': {} } };
    const m = migrateState(old as never) as typeof old & { settings: { personal?: boolean } };
    expect(m.version).toBe(2);
    expect(m.settings.personal).toBe(true);
    expect(m.sessions).toBe(old.sessions);
  });

  it('keeps it too when a coach program was active, so switching back still works', () => {
    const m = migrateState({ version: 1, activeProgramId: 'cp-1', settings: { onboarded: true, maxes: {}, sound: true, showDev: false } } as never) as { settings: { personal?: boolean } };
    expect(m.settings.personal).toBe(true);
  });

  it('gives a fresh (never set up) save no program', () => {
    const m = migrateState({ version: 1, settings: { onboarded: false, maxes: {}, sound: true, showDev: false } } as never) as { settings: { personal?: boolean } };
    expect(m.settings.personal).toBeUndefined();
  });

  it('leaves version 2 saves alone', () => {
    const s = { version: 2, settings: { onboarded: true, maxes: {}, sound: true, showDev: false } };
    expect((migrateState(s as never) as typeof s).settings).toEqual(s.settings);
  });
});

describe('uploaded programs', () => {
  const file: CoachFile = { id: 'f', name: 'my program.pdf', kind: 'text', mediaType: 'text/plain', data: 'Week 1 Mon bench 4x6', note: 'the uploaded program', bytes: 20 };
  const up: CoachAnswers = { ...answers, from: 'upload' };

  it('tells the coach to copy, not redesign', () => {
    expect(blueprintRequest(up, [file])).toContain(UPLOAD_RULES);
    expect(blueprintRequest(answers, [file])).not.toContain('UPLOADED PROGRAM');
  });

  it('sends the file with every phase request, and the server accepts it', () => {
    const plan = generateLocally(answers);
    const params = coachParams({ kind: 'phase', answers: up, blueprint: plan.blueprint, index: 0, files: [file] });
    const content = params.messages[0].content as { type: string; text?: string }[];
    expect(Array.isArray(content)).toBe(true);
    expect(content.at(-1)?.text).toContain(phaseRequest(up, plan.blueprint, 0).slice(0, 40));
    const { betas: _b, ...body } = params as unknown as Record<string, unknown>;
    void _b;
    expect(vetCoachBody({ ...body, stream: true })).not.toBeNull();
  });

  it('does not attach files to phases of a normal program', () => {
    const plan = generateLocally(answers);
    const params = coachParams({ kind: 'phase', answers, blueprint: plan.blueprint, index: 0, files: [file] });
    expect(typeof params.messages[0].content).toBe('string');
  });
});

describe('program files', () => {
  it('round-trips a program and strips the private intake notes', () => {
    const built = buildProgram(generateLocally(answers), 3, 4, 'cp-a');
    const text = exportProgramFile({ plan: built.plan, answers }, { by: 'Coach Sam' });
    expect(text).not.toContain('my private note');
    expect(text).not.toContain('old knee thing');
    const back = parseProgramFile(text, 'cp-b');
    expect(back.by).toBe('Coach Sam');
    expect(back.answers.days).toBe(3);
    expect(back.plan.blueprint.name).toBe(built.plan.blueprint.name);
    expect(buildProgram(back.plan, back.answers.days, back.answers.weeks, 'cp-b').program.blocks.length).toBeGreaterThan(0);
    expect(programFileName('Strong Base!')).toBe('strong-base.lockin.json');
  });

  it('rejects files that are not programs', () => {
    expect(() => parseProgramFile('{"app":"lock-in"}', 'x')).toThrow(ProgramFileProblem);
    expect(() => parseProgramFile('nope', 'x')).toThrow(ProgramFileProblem);
    expect(() => parseProgramFile(JSON.stringify({ format: 'lockin-program', v: 1, plan: { blueprint: {}, phases: [] } }), 'x')).toThrow(ProgramFileProblem);
  });
});

describe('program links', () => {
  it('blocks private and local hosts', () => {
    for (const h of ['localhost', '127.0.0.1', '10.0.0.5', '172.20.1.1', '192.168.1.1', '169.254.169.254', '[::1]', 'fd00::1', 'intranet', 'printer.local', '2130706433', '0x7f000001', '100.64.0.1'])
      expect(isBlockedHost(h), h).toBe(true);
    for (const h of ['docs.google.com', 'example.com', '8.8.8.8']) expect(isBlockedHost(h), h).toBe(false);
  });

  it('turns share links into downloads', () => {
    expect(directLink('https://docs.google.com/document/d/abc_123/edit?usp=sharing')).toBe('https://docs.google.com/document/d/abc_123/export?format=pdf');
    expect(directLink('https://docs.google.com/spreadsheets/d/XYZ/edit#gid=0')).toBe('https://docs.google.com/spreadsheets/d/XYZ/export?format=csv');
    expect(directLink('https://drive.google.com/file/d/FILE1/view?usp=sharing')).toBe('https://drive.google.com/uc?export=download&id=FILE1');
    expect(directLink('https://www.dropbox.com/s/x/plan.pdf?dl=0')).toContain('dl=1');
  });

  const res = (body: BodyInit | null, init: ResponseInit & { headers?: Record<string, string> } = {}) => new Response(body, init);

  it('refuses http, and re-checks every redirect', async () => {
    await expect(fetchProgramLink('http://example.com/a.pdf', async () => res('x'))).rejects.toBeInstanceOf(LinkProblem);
    const hop = async () => res(null, { status: 302, headers: { location: 'https://169.254.169.254/latest/meta-data' } });
    await expect(fetchProgramLink('https://example.com/a', hop as typeof fetch)).rejects.toThrow(/private/);
  });

  it('returns a PDF as base64 and a page as text', async () => {
    const pdf = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31]);
    const a = await fetchProgramLink('https://example.com/files/plan', (async () => res(pdf, { headers: { 'content-type': 'application/octet-stream' } })) as typeof fetch);
    expect(a.kind).toBe('pdf');
    expect(a.name).toBe('plan.pdf');
    const html = '<html><head><script>x()</script></head><body><h1>Week 1</h1><p>Monday: back squat 5x5 at 75%, then Romanian deadlift 3x8.</p></body></html>';
    const b = await fetchProgramLink('https://example.com/p', (async () => res(html, { headers: { 'content-type': 'text/html' } })) as typeof fetch);
    expect(b.kind).toBe('text');
    expect(b.data).toContain('back squat 5x5');
    expect(b.data).not.toContain('x()');
  });

  it('stops at 4 MB and explains non-public links', async () => {
    const big = new Uint8Array(4_100_000);
    await expect(fetchProgramLink('https://example.com/big', (async () => res(big, { headers: { 'content-type': 'application/pdf' } })) as typeof fetch)).rejects.toThrow(/4 MB/);
    await expect(fetchProgramLink('https://example.com/x', (async () => res('no', { status: 403 })) as typeof fetch)).rejects.toThrow(/public/);
  });

  it('keeps table cells apart in page text', () => {
    expect(htmlToText('<table><tr><td>Squat</td><td>5x5</td></tr></table>')).toMatch(/Squat\s+5x5/);
  });
});

describe('weather', () => {
  const place = { lat: 25.2, lon: 55.27, label: 'Dubai, AE' };
  it('reads an Open-Meteo answer', () => {
    const w = parseWeather(
      {
        current: { temperature_2m: 36.4, apparent_temperature: 41.2, relative_humidity_2m: 55, weather_code: 0, wind_speed_10m: 12, uv_index: 9 },
        daily: { temperature_2m_max: [38], temperature_2m_min: [29], uv_index_max: [10] },
      },
      place,
      1,
    );
    expect(w).toMatchObject({ tempC: 36, feelsC: 41, highC: 38, lowC: 29, uvMax: 10, place: 'Dubai, AE' });
    expect(weatherLabel(w.code)).toBe('Clear');
    expect(trainingNote(w)).toMatch(/indoors|before 8 am/);
    expect(weatherUrl(place)).toContain('latitude=25.200');
  });
  it('throws on an empty answer', () => {
    expect(() => parseWeather({}, place)).toThrow();
  });
});
