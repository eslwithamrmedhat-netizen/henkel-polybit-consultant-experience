/**
 * Which movement a plan line names, so "How it's done" can show a real video of it.
 * Rules run in order; the first match wins, so specific names come before general ones.
 * A line can name several movements (a workout line like "4 rounds: 500m Row · 15 Toes-to-Bar").
 */
const RULES: [RegExp, string][] = [
  [/back extension/, 'back-extension'],
  [/abductor/, 'cable-abduction'],
  [/adductor(?! plank)/, 'adductor-machine'],
  [/copenhagen/, 'copenhagen-plank'],
  [/b-stance/, 'b-stance-hip-thrust'],
  [/single-leg glute bridge/, 'single-leg-glute-bridge'],
  [/glute bridge/, 'banded-glute-bridge'],
  [/hip thrust/, 'hip-thrust'],
  [/glute kickback|kickback/, 'cable-kickback'],
  [/band pull-apart|pull-apart/, 'band-pull-apart'],
  [/band-resisted speed push-up|speed push-up/, 'band-push-up'],
  [/plyo push-up/, 'plyo-push-up'],
  [/deficit push-up/, 'deficit-push-up'],
  [/serratus push-up/, 'serratus-push-up'],
  [/bird dog/, 'bird-dog'],
  [/broad jump/, 'broad-jump'],
  [/low-to-high cable fly/, 'low-high-fly'],
  [/pec-deck/, 'pec-deck'],
  [/cable fly/, 'cable-fly'],
  [/cable lateral raise/, 'cable-lateral-raise'],
  [/lateral raise/, 'db-lateral-raise'],
  [/rear-delt fly/, 'rear-delt-fly'],
  [/seated calf raise/, 'seated-calf-raise'],
  [/calf raise/, 'standing-calf-raise'],
  [/chest-supported (db )?row/, 'chest-supported-row'],
  [/clean pull/, 'clean-pull'],
  [/high pull/, 'high-pull'],
  [/hang power clean/, 'hang-power-clean'],
  [/power clean/, 'power-clean'],
  [/incline db bench/, 'incline-db-bench'],
  [/db bench/, 'db-bench'],
  [/db rdl|db romanian deadlift/, 'db-rdl'],
  [/dead bug/, 'dead-bug'],
  [/dead hang/, 'dead-hang'],
  [/deadlift/, 'deadlift'],
  [/sumo squat/, 'kb-sumo-squat'],
  [/face pull/, 'face-pull'],
  [/front squat/, 'front-squat'],
  [/goblet squat/, 'goblet-squat'],
  [/landmine press/, 'landmine-press'],
  [/pallof/, 'pallof-press'],
  [/sa lat pulldown|single-arm lat pulldown/, 'sa-lat-pulldown'],
  [/straight-arm pulldown/, 'straight-arm-pulldown'],
  [/lat pulldown/, 'lat-pulldown'],
  [/y-raise/, 'y-raise'],
  [/neutral-grip db press/, 'seated-db-press'],
  [/scap pull-up/, 'scap-pull-up'],
  [/chest-to-bar/, 'chest-to-bar'],
  [/weighted pull-up/, 'weighted-pull-up'],
  [/pull-up/, 'pull-up'],
  [/toes-to-bar|\bt2b\b/, 'toes-to-bar'],
  [/push-up/, 'push-up'],
  [/90\/90 hip switch/, 'hip-switch-90-90'],
  [/external rotation/, 'external-rotation'],
  [/clamshell/, 'clamshell'],
  [/couch stretch/, 'couch-stretch'],
  [/thoracic extension/, 'thoracic-extension'],
  [/lat stretch/, 'lat-stretch'],
  [/monster walk/, 'monster-walk'],
  [/reverse nordic/, 'reverse-nordic'],
  [/wall slide/, 'wall-slide'],
  [/burpee/, 'burpee'],
  [/wall ball/, 'wall-ball'],
  [/farmers carry/, 'farmers-carry'],
  [/sled push/, 'sled-push'],
  [/double-under|\bdu\b/, 'double-under'],
  [/shoulder taps|wall-facing/, 'shoulder-taps'],
  [/handstand walk|\bhsw\b/, 'handstand-walk'],
  [/shuttle/, 'shuttle-run'],
  [/rope climb/, 'rope-climb'],
  [/\bski\b|ski technique/, 'ski-erg'],
  [/\brow\b|rower|rowing|row pacing|row\/ski/, 'rowing'],
];

const norm = (s: string) => s.toLowerCase().replace(/[’']/g, "'");

/** The one movement a name stands for (an exercise, a warm-up drill, a skill), or null. */
export function movementFor(name: string): string | null {
  const n = norm(name);
  for (const [re, id] of RULES) if (re.test(n)) return id;
  return null;
}

/** Every movement a workout line names, in the order they appear in it. */
export function movementsIn(line: string): string[] {
  const out: string[] = [];
  for (const part of norm(line).split(/·|\+|,|—|:|\//)) {
    const id = movementFor(part);
    if (id && !out.includes(id)) out.push(id);
  }
  return out;
}
