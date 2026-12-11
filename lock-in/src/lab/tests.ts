import type { LabTestId } from './types';

export interface LabTestDef {
  id: LabTestId;
  name: string;
  /** One line under the name. */
  sub: string;
  /** What to do on camera, in order. */
  steps: string[];
  /** What comes back. */
  measures: string[];
  /** Frames analysed per second: jumps need more for take-off and landing. */
  fps: number;
  maxSec: number;
}

export const FILMING = [
  'Use the back camera. A selfie camera can swap left and right; you can swap them back on the result.',
  'Prop the phone at hip height, 3 to 4 m in front of you, facing you square on. Keep it still.',
  'Whole body in frame the whole time, feet included. Shorts help: the knees need to be seen.',
  'Stand tall and still for a second before you start.',
];

export const LAB_TESTS: LabTestDef[] = [
  {
    id: 'single_leg_squat',
    name: 'Single-leg squat',
    sub: 'Left against right: knee, hip and trunk control',
    steps: ['Hands on hips. Stand on your left leg, lift the right foot.', 'Do 5 slow squats as deep as is comfortable.', 'Put the foot down, then do 5 on the right leg.'],
    measures: ['How far each knee moves inward', 'How far the hip on the lifted side drops', 'Trunk tilt over the standing leg', 'Depth, each side'],
    fps: 30,
    maxSec: 60,
  },
  {
    id: 'squat',
    name: 'Squat',
    sub: 'Both legs: knees, depth and weight shift',
    steps: ['Feet shoulder-width apart, arms out in front.', 'Do 5 bodyweight squats at an easy pace.'],
    measures: ['How far each knee moves inward', 'Depth', 'Hips shifting toward one side', 'Pelvis tilt at the bottom'],
    fps: 30,
    maxSec: 45,
  },
  {
    id: 'jump',
    name: 'Jumps',
    sub: 'Height and landing, both legs or one at a time',
    steps: [
      'Film at normal speed, not slow motion. 60 frames a second if your camera offers it.',
      'Hands on hips. Do 3 jumps straight up, as high as you can, with a pause between.',
      'For a left-right comparison, do 3 on the left leg, then 3 on the right instead.',
      'Land softly where you took off.',
    ],
    measures: ['Jump height from time in the air', 'Left against right, for one-leg jumps', 'How far each knee moves inward on landing'],
    fps: 60,
    maxSec: 30,
  },
];

export const labTest = (id: LabTestId) => LAB_TESTS.find((t) => t.id === id)!;
