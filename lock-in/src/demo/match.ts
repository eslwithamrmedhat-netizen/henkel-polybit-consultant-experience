/**
 * Which animation shows an exercise, from its name. Movements without a faithful animation
 * (mobility drills, crawls, odd variations) get none: a wrong demo is worse than a link.
 */
import type { Pattern } from './animate';
import * as P from './patterns';

type Rule = [RegExp, (n: string) => Pattern | null, string];

const db = (n: string) => /\b(db|dumbbell|dumbbells)\b/.test(n);
const kb = (n: string) => /\b(kb|kettlebell)/.test(n);

/** Movements we deliberately do not animate. */
const SKIP =
  /cat-?cow|thread the needle|couch stretch|90\/90|breathing|bear crawl|cossack|sissy|copenhagen|\badductor\b|side-lying|front lever|stretch|mobility|foam roll|yoga|swim|bike|cycl|rowing machine|\berg\b|skipping|jump rope|\bski\b|row\s*(or|\/)\s*ski|reverse nordic|serratus/;

const RULES: Rule[] = [
  // Power and conditioning
  [/broad jump/, () => P.jump('broad'), 'Broad jump'],
  [/box jump/, () => P.jump('box'), 'Box jump'],
  [/trap-?bar jump/, () => P.jump('trapbar'), 'Trap-bar jump'],
  [/squat jump|jump squat|vertical jump|countermovement/, () => P.jump('squat'), 'Squat jump'],
  [/sprint|acceleration/, () => P.gait('sprint'), 'Sprint'],
  [/\bjog\b|easy run|long run|recovery run/, () => P.gait('jog'), 'Easy run'],
  [/\bstrides?\b|\brun\b|running/, () => P.gait('run'), 'Run'],
  [/suitcase hold/, () => P.standingHold('kettlebell'), 'Suitcase hold'],
  [/suitcase/, () => P.gait('suitcase'), 'Suitcase carry'],
  [/farmer|carry/, () => P.gait('carry'), 'Loaded carry'],
  [/clean pull/, () => P.clean('pull'), 'Clean pull'],
  [/high pull/, () => P.clean('highpull'), 'High pull'],
  [/hang (power )?clean/, () => P.clean('hang'), 'Hang clean'],
  [/\bclean\b/, () => P.clean('power'), 'Power clean'],
  [/slam/, () => P.medball('slam'), 'Med-ball slam'],
  [/chest pass/, () => P.medball('chest'), 'Med-ball chest pass'],
  [/rotational|ball.*throw|scoop toss/, () => P.medball('rotate'), 'Rotational throw'],
  [/wood ?chop/, () => P.medball('woodchop'), 'Cable woodchop'],
  [/pallof/, (n) => (/kneel/.test(n) ? P.halfKneeling('pallof') : P.medball('pallof')), 'Pallof press'],
  // Half-kneeling
  [/landmine/, () => P.halfKneeling('landmine'), 'Landmine press'],
  [/kneeling.*(pulldown|pull-down)/, () => P.halfKneeling('pulldown'), 'Single-arm pulldown'],
  [/kneeling.*press|single-arm (db |dumbbell )?(shoulder |overhead )?press/, () => P.halfKneeling('press'), 'Half-kneeling press'],
  // Hamstrings, back, hips
  [/nordic/, () => P.legCurl('nordic'), 'Nordic curl'],
  [/slider.*curl/, () => P.legCurl('slider'), 'Slider hamstring curl'],
  [/seated leg curl/, () => P.legCurl('seated'), 'Seated leg curl'],
  [/leg curl/, () => P.legCurl('lying'), 'Lying leg curl'],
  [/back extension|hyperextension/, (n) => P.backExtension(/weighted/.test(n)), '45° back extension'],
  [/leg press/, () => P.legPress(), 'Leg press'],
  [/abduct/, () => P.hipAbduction('abduct'), 'Hip abduction'],
  [/glute kickback|cable kickback|donkey kick/, () => P.hipAbduction('kickback'), 'Glute kickback'],
  [/kickback/, () => P.triceps('kickback', 'dumbbells'), 'Triceps kickback'],
  // Inverted and supports
  [/handstand/, () => P.handstand('wall'), 'Wall handstand hold'],
  [/elevated pike|pike push-?up.*(box|bench|elevated)/, () => P.handstand('pike_feetup'), 'Elevated pike push-up'],
  [/pike push-?up/, () => P.handstand('pike'), 'Pike push-up'],
  [/bench dip/, () => P.dip('bench'), 'Bench dip'],
  [/support hold/, () => P.dip('support'), 'Support hold'],
  [/\bdips?\b/, () => P.dip('bars'), 'Dip'],
  [/toes[- ]to[- ]bar/, () => P.hangingRaise('toes'), 'Toes to bar'],
  [/hanging oblique/, () => P.hangingRaise('oblique'), 'Hanging oblique raise'],
  [/hanging (knee|leg) raise|knee raise|leg raise/, () => P.hangingRaise('knee'), 'Hanging knee raise'],
  [/l-?sit/, () => P.plank('lsit'), 'Tuck L-sit'],
  // Trunk
  [/crunch/, () => P.plank('crunch'), 'Cable crunch'],
  [/ab wheel|rollout/, () => P.plank('rollout'), 'Ab-wheel rollout'],
  [/bird ?dog/, () => P.plank('birddog'), 'Bird dog'],
  [/dead ?bug/, () => P.plank('deadbug'), 'Dead bug'],
  [/hollow/, () => P.plank('hollow'), 'Hollow hold'],
  [/side plank/, () => P.plank('side'), 'Side plank'],
  [/plank/, () => P.plank('front'), 'Plank'],
  // Shoulders and upper back
  [/pull-?apart/, () => P.raise('pullapart'), 'Band pull-apart'],
  [/face pull/, () => P.raise('facepull'), 'Face pull'],
  [/reverse pec|reverse fly/, () => P.raise('pullapart'), 'Reverse fly'],
  [/rear-?delt/, () => P.raise('rear'), 'Rear-delt fly'],
  [/y-?t raise/, () => P.raise('yt_floor'), 'Prone Y-T raise'],
  [/incline.*y-?raise|prone.*y-?raise/, () => P.raise('y_incline'), 'Incline Y-raise'],
  [/wall slide/, () => P.overheadPress('none', false, true), 'Wall slide'],
  [/lean-?away/, () => P.raise('leanaway'), 'Lean-away lateral raise'],
  [/cable lateral/, () => P.raise('cable'), 'Cable lateral raise'],
  [/lateral raise/, () => P.raise('lateral'), 'Lateral raise'],
  // Chest flies
  [/pullover/, () => P.fly('pullover'), 'Dumbbell pullover'],
  [/low[- ]to[- ]high/, () => P.fly('low_high'), 'Low-to-high cable fly'],
  [/pec[- ]?deck|machine fly/, () => P.fly('machine'), 'Pec deck'],
  [/cable (fly|crossover)/, () => P.fly('cable'), 'Cable fly'],
  [/\bfly(es)?\b/, () => P.fly('bench'), 'Dumbbell fly'],
  // Arms
  [/pushdown/, () => P.triceps('pushdown', 'cable'), 'Cable pushdown'],
  [/overhead.*extension/, (n) => P.triceps('overhead', /cable/.test(n) ? 'cable' : 'dumbbell'), 'Overhead triceps extension'],
  [/skull ?crusher|lying triceps/, () => P.triceps('skull', 'barbell'), 'Skull crusher'],
  [/hammer curl/, () => P.curl('dumbbells', true), 'Hammer curl'],
  [/(ez|barbell).*curl/, () => P.curl('barbell'), 'Barbell curl'],
  [/band curl/, () => P.curl('none'), 'Band curl'],
  [/curl/, () => P.curl('dumbbells'), 'Dumbbell curl'],
  // Pulls
  [/chin-?up hold|hold \(top\)|flexed[- ]arm hang/, () => P.pullUp('under', 'top'), 'Chin-up hold'],
  [/dead hang/, () => P.pullUp('over', 'hang'), 'Dead hang'],
  [/scap(ular)? pull/, () => P.pullUp('over', 'scap'), 'Scapular pull-up'],
  [/chin-?up/, () => P.pullUp('under'), 'Chin-up'],
  [/pull-?up/, () => P.pullUp('over'), 'Pull-up'],
  [/straight-?arm/, () => P.pulldown('straight'), 'Straight-arm pulldown'],
  [/neutral.*pulldown/, () => P.pulldown('neutral'), 'Neutral-grip pulldown'],
  [/pull-?down/, () => P.pulldown('over'), 'Lat pulldown'],
  [/inverted row|ring row|tRX row|body ?row/i, () => P.row('inverted', 'none'), 'Inverted row'],
  [/seal row/, () => P.row('seal', 'dumbbells'), 'Seal row'],
  [/cable row|seated row/, () => P.row('seated', 'cable'), 'Seated cable row'],
  [/chest-?supported/, () => P.row('chest', 'dumbbells'), 'Chest-supported row'],
  [/single-?arm.*row|one-?arm.*row/, () => P.row('single', 'dumbbell'), 'Single-arm row'],
  [/\brow\b/, (n) => P.row('bent', db(n) ? 'dumbbells' : 'barbell'), 'Bent-over row'],
  // Presses
  [/incline.*(press|bench)/, (n) => P.press(/barbell/.test(n) ? 'barbell' : 'dumbbells', 'incline'), 'Incline press'],
  [/floor press/, (n) => P.press(db(n) ? 'dumbbells' : 'barbell', 'floor'), 'Floor press'],
  [/chest press/, () => P.press('machine', 'seated'), 'Machine chest press'],
  [/bench press/, (n) => P.press(db(n) ? 'dumbbells' : 'barbell', 'flat'), 'Bench press'],
  [/close-?grip push-?up|diamond push/, () => P.pushUp({ tuck: true }), 'Close-grip push-up'],
  [/push-?up/, () => P.pushUp(), 'Push-up'],
  [/arnold|seated.*(shoulder|overhead|db|dumbbell|neutral-grip).*press/, () => P.overheadPress('dumbbells', true), 'Seated dumbbell press'],
  [/overhead press|shoulder press|military press|push press|\bohp\b/, (n) => P.overheadPress(db(n) ? 'dumbbells' : 'barbell'), 'Overhead press'],
  // Squats and single-leg
  [/wall sit/, () => P.squatHold('wall'), 'Wall sit'],
  [/deep squat hold|squat hold/, () => P.squatHold('deep'), 'Deep squat hold'],
  [/split squat.*(iso|hold)/, () => P.splitSquat('none', { hold: true }), 'Split squat hold'],
  [/bulgarian|rear-?foot elevated/, (n) => P.splitSquat(db(n) ? 'dumbbells' : 'none', { rearY: 0.45 }), 'Bulgarian split squat'],
  [/split squat/, (n) => P.splitSquat(db(n) ? 'dumbbells' : /barbell/.test(n) ? 'barbell' : 'none'), 'Split squat'],
  [/lunge/, (n) => P.splitSquat(db(n) ? 'dumbbells' : /barbell/.test(n) ? 'barbell' : 'none'), 'Lunge, shown at the bottom position as a split squat'],
  [/step-?up/, (n) => P.stepUp(db(n) ? 'dumbbells' : 'none'), 'Step-up'],
  [/pistol/, () => P.pistol(), 'Pistol squat to box'],
  [/front squat/, (n) => P.squat('front', db(n) ? 'dumbbells' : 'barbell'), 'Front squat'],
  [/goblet/, () => P.squat('goblet', 'dumbbell'), 'Goblet squat'],
  [/sumo/, () => P.squat('hang', 'kettlebells', { wide: true }), 'Sumo squat'],
  [/box squat/, () => P.squat('back', 'barbell', { box: true }), 'Box squat'],
  [/hack squat/, () => P.squat('handles', 'none'), 'Hack squat'],
  [/air squat|bodyweight squat|spanish squat|tempo.*squat/, () => P.squat('none', 'none'), 'Bodyweight squat'],
  [/squat/, () => P.squat('back', 'barbell'), 'Back squat'],
  // Hinges and bridges
  [/good ?morning|hip hinge/, () => P.goodMorning(), 'Good morning'],
  [/single-?leg.*(rdl|romanian|deadlift)/, () => P.rdl('dumbbells', true), 'Single-leg RDL'],
  [/\brdl\b|romanian|stiff-?leg/, (n) => P.rdl(db(n) ? 'dumbbells' : kb(n) ? 'kettlebells' : 'barbell'), 'Romanian deadlift'],
  [/trap-?bar/, () => P.deadlift('trapbar'), 'Trap-bar deadlift'],
  [/deadlift/, (n) => P.deadlift(kb(n) ? 'kettlebells' : db(n) ? 'dumbbells' : 'barbell'), 'Deadlift'],
  [/(single-?leg|b-?stance).*(thrust)/, () => P.hipThrust('none', { single: true }), 'Single-leg hip thrust'],
  [/single-?leg.*bridge/, () => P.hipThrust('none', { floor: true, single: true }), 'Single-leg glute bridge'],
  [/hip thrust/, (n) => P.hipThrust(db(n) ? 'dumbbell' : 'barbell'), 'Hip thrust'],
  [/bridge/, () => P.hipThrust('none', { floor: true }), 'Glute bridge'],
  // Calves
  [/seated calf/, () => P.calfRaise({ seated: true }), 'Seated calf raise'],
  [/single-?leg.*calf/, () => P.calfRaise({ single: true }), 'Single-leg calf raise'],
  [/calf/, () => P.calfRaise(), 'Calf raise'],
];

export interface Demo {
  pattern: Pattern;
  /** What the animation shows, which can be a close relative of the named exercise. */
  label: string;
}

const made = new Map<string, Pattern>();

/** The animation for an exercise name, or null when no faithful one exists. */
export function demoFor(name: string): Demo | null {
  const n = name.toLowerCase().replace(/[’']/g, "'");
  if (SKIP.test(n)) return null;
  for (const [re, make, label] of RULES) {
    if (!re.test(n)) continue;
    const p = make(n);
    if (!p) return null;
    const cached = made.get(p.id);
    if (cached) return { pattern: cached, label };
    made.set(p.id, p);
    return { pattern: p, label };
  }
  return null;
}

/** A stable key for an exercise across programs (for a saved video link). */
export function demoKey(name: string): string {
  return name
    .toLowerCase()
    .replace(/\(.*?\)/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/** Every pattern the matcher can produce (for tests and the contact sheet). */
export function allPatterns(): Pattern[] {
  const seen = new Map<string, Pattern>();
  const samples = ['db', 'barbell', 'kettlebell', 'weighted', 'cable', 'kneeling', 'hold', 'box', 'elevated'];
  for (const [, make] of RULES)
    for (const s of ['', ...samples]) {
      const p = make(s);
      if (p && !seen.has(p.id)) seen.set(p.id, p);
    }
  return [...seen.values()];
}
