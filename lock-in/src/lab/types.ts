/**
 * Movement lab: left/right movement screens from one phone video, filmed from the front.
 * Every number is measured in the camera's plane (the 2D frontal-plane method physios use on
 * video). MediaPipe's own depth estimate is steady but bent out of true on real clips, so it
 * only shapes the 3D view and is labelled an estimate there.
 */
import type { PoseTrack } from '@/form/types';

export type LabTestId = 'squat' | 'single_leg_squat' | 'jump';

/** Which leg was on the ground. */
export type Stance = 'left' | 'right' | 'both';

export interface LabRep {
  /** Start, deepest point (or take-off for a jump) and end, seconds. */
  t0: number;
  tKey: number;
  t1: number;
  stance: Stance;
  /** Hips lowered, % of standing leg length. */
  depthPct: number;
  /** Knee inward angle (frontal plane projection angle), degrees; + = inward, − = outward. */
  kneeInLeft: number | null;
  kneeInRight: number | null;
  /** Single leg: how far the hip on the lifted side drops, degrees, from standing. */
  pelvisDrop?: number | null;
  /** Single leg: trunk tilt toward the standing leg, degrees, from standing. */
  trunkLean?: number | null;
  /** Both legs: hips shifted sideways at the bottom, % of stance width; + = toward the left leg. */
  shiftPct?: number | null;
  /** Jumps. */
  heightCm?: number;
  flightMs?: number;
}

export interface LabRow {
  label: string;
  unit: string;
  left: number | null;
  right: number | null;
  /** For measures that belong to both legs at once (depth of a two-leg squat, jump height). */
  both?: number | null;
  /** Plain words on what the number means. */
  hint: string;
}

/** Per-frame curves for the charts and the cursor. NaN where nothing was measured. */
export interface LabSeries {
  t: number[];
  kneeInLeft: number[];
  kneeInRight: number[];
  depthPct: number[];
  /** Pelvis tilt from standing, degrees; + = left hip lower. */
  pelvis: number[];
  /** Trunk tilt from standing, degrees; + = toward the left. */
  trunk: number[];
  /** Lowest foot off the ground, cm (jumps). */
  footCm: number[];
}

export interface LabConfidence {
  level: 'high' | 'medium' | 'low';
  notes: string[];
}

export interface LabAnalysis {
  test: LabTestId;
  reps: LabRep[];
  rows: LabRow[];
  findings: string[];
  series: LabSeries;
  confidence: LabConfidence;
  /** Pixels → metres in the camera plane, from the person's height. */
  metresPerPx: number;
  /** Floor level (image y, px) and the standing hip centre (image x, px), for the 3D view. */
  floorY: number;
  centreX: number;
  /** Left and right labels were swapped (mirrored clip). */
  swapped: boolean;
  /** Frames a second actually in the clip (older results: not recorded). */
  sourceFps?: number;
}

export interface LabResult {
  id: string;
  createdAt: string;
  test: LabTestId;
  heightCm?: number;
  note?: string;
  analysis: LabAnalysis;
  /** Image points and the 3D estimate, kept for the replay and the 3D view. */
  track: PoseTrack;
  model: 'heavy' | 'full';
}
