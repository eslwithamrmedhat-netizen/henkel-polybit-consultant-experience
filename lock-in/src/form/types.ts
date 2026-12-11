/**
 * Form check: video → 33-point pose per frame → biomechanics → graded reps + report.
 * Everything here is plain data so analysis can be unit-tested without a browser.
 */

/** One video frame of pose data. Missing when no person was found. */
export interface PoseFrame {
  /** Seconds from the start of the clip. */
  t: number;
  /** 33 × [x, y, z, visibility]; x/y normalised 0–1 to the frame (y down). */
  img: Float32Array | null;
  /** 33 × [x, y, z] in metres, origin between the hips (MediaPipe world landmarks). */
  world: Float32Array | null;
  /** The video showed the same picture as the frame before (sampling faster than the clip's frame rate). */
  repeat?: boolean;
}

export interface PoseTrack {
  fps: number;
  width: number;
  height: number;
  frames: PoseFrame[];
  /** Distinct pictures per second actually in the clip, when sampled faster than that (from repeated frames). */
  sourceFps?: number;
}

export type ExerciseId = 'back_squat' | 'front_squat' | 'deadlift' | 'rdl' | 'bench' | 'ohp' | 'pullup' | 'pushup' | 'other';

export type View = 'side' | 'front' | 'oblique';

/**
 * good / warn / fault are graded against a norm and count in the score. `variant` is a
 * recognised way of doing the lift (a push press dip) and `note` is a plain measurement:
 * both are shown, neither is scored.
 */
export type CheckStatus = 'good' | 'warn' | 'fault' | 'variant' | 'note' | 'not_visible';

export interface RepCheck {
  status: CheckStatus;
  /** The measured value for this rep, e.g. depth in degrees. */
  value: number | null;
  /** Human-readable measurement, e.g. "4° below parallel". */
  text: string;
  /** Seconds into the clip where the value was read (missing on older checks). */
  at?: number;
  /** For changes from an earlier position (torso tip, bar drift): when that position was taken, seconds. */
  ref?: number;
}

export interface CheckResult {
  id: string;
  title: string;
  /** What is measured and how — shown in the report so every flag can be checked. */
  method: string;
  /** Worst status over the counted reps. */
  status: CheckStatus;
  perRep: RepCheck[];
  /** One-line cue when something was flagged. */
  cue: string | null;
  /** Why the check couldn't run (camera angle, joints out of frame). */
  reason?: string;
  /** The target and the borderline band, e.g. "≤ 8°; borderline to 15°". Missing on older checks. */
  norm?: string;
}

/** A recognised variant of the chosen lift, judged by its own rules instead of flagged. */
export interface LiftVariant {
  id: 'push_press';
  name: string;
  /** What was measured to recognise it. */
  evidence: string;
}

export interface RepResult {
  index: number;
  /** Seconds. */
  start: number;
  bottom: number;
  end: number;
  eccentricSec: number | null;
  pauseSec: number | null;
  concentricSec: number;
  /** Bar / body range of motion in metres. */
  romM: number;
  /** Mean concentric velocity, m/s. */
  mcv: number;
  /** Peak concentric velocity, m/s. */
  pcv: number;
  /** ROM well short of the set's full reps. */
  partial: boolean;
  score: number;
  grade: 'A' | 'B' | 'C' | 'D' | 'F';
}

export interface Confidence {
  level: 'high' | 'medium' | 'low';
  /** Share of frames with a tracked person. */
  tracked: number;
  /** Mean visibility of the joints this lift depends on (0–1). */
  jointVisibility: number;
  view: View;
  viewOk: boolean;
  scaleFrom: 'height' | 'model';
  notes: string[];
}

export interface FormAnalysis {
  exercise: ExerciseId;
  frames: number;
  durationSec: number;
  fps: number;
  landmarks: 33;
  reps: RepResult[];
  checks: CheckResult[];
  velocity: {
    /** Fastest of the first two full reps vs the last full rep, % of mean concentric velocity. */
    lossPct: number | null;
    /** First vs last full rep, % of peak concentric velocity. */
    peakDropPct: number | null;
    /** Estimated reps left in the tank from the velocity trend, when the trend is clear. */
    rirEstimate: number | null;
    /** Minimum velocity threshold used for the estimate. */
    mvt: number;
  };
  score: number;
  grade: RepResult['grade'];
  /** Set when the clip shows a recognised variant (missing on older checks). */
  variant?: LiftVariant | null;
  confidence: Confidence;
  /** Times (s) worth showing as stills: where flagged readings were taken, then the best rep for comparison (see marks.ts). */
  keyMoments: { t: number; label: string }[];
}
