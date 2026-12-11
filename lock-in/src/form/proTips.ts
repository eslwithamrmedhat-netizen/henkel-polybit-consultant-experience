/** Coaching points a good strength coach gives for each lift. Shown before filming and in the report. */
import type { ExerciseId, LiftVariant } from './types';

export interface ProTip {
  title: string;
  body: string;
}

const BRACE: ProTip = {
  title: 'Brace before you move',
  body: 'Big breath into your belly, then tighten your trunk as if someone is about to poke your stomach. Hold it through the hardest part of the way up, breathe at the top.',
};

export const PRO_TIPS: Record<ExerciseId, ProTip[]> = {
  back_squat: [
    BRACE,
    { title: 'Tripod foot', body: 'Big toe, little toe and heel stay on the floor the whole rep. If your heels lift, widen your stance a little or squat in lifting shoes.' },
    { title: 'Knees follow your toes', body: 'Let your knees travel forward and out in line with your toes. Knees caving in on the way up is the fault to chase out.' },
    { title: 'Bar over mid-foot', body: 'From the side, the bar should move straight up and down over the middle of your foot. Drifting forward means your weight moved to your toes.' },
    { title: 'Chest and hips rise together', body: 'Drive your upper back into the bar out of the bottom. If your hips shoot up first, the squat turns into a good morning.' },
    { title: 'Same depth every rep', body: 'Pick a depth you can own (hip crease at or below the top of the knee) and hit it every rep, including the last one.' },
  ],
  front_squat: [
    BRACE,
    { title: 'Elbows high', body: 'The bar sits on your shoulders, not in your hands. Two or three fingers under the bar is enough; drive your elbows up, hardest out of the bottom.' },
    { title: 'Stay tall', body: 'The front squat lets you sit more upright than a back squat, so let your knees travel forward and keep your chest up.' },
    { title: 'Tripod foot', body: 'Whole foot on the floor. Weight drifting to your toes usually shows up as the elbows dropping.' },
    { title: 'Up the same way you came down', body: 'Chest and hips rise together. If the elbows drop, the bar rolls forward and the rep is lost.' },
  ],
  deadlift: [
    { title: 'Bar over mid-foot', body: 'Set up with the bar over the middle of your foot, about where your laces end. Shins come to the bar, the bar doesn’t come to you.' },
    { title: 'Take the slack out', body: 'Pull up on the bar until it “clicks” against the plates and your whole body is tight before it leaves the floor. No jerking it off the ground.' },
    { title: 'Lats on', body: 'Pull your shoulder blades down and think about bending the bar around your shins. It keeps the bar close all the way up.' },
    { title: 'Push the floor away', body: 'Think leg press, not back pull. Hips and shoulders rise at the same rate until the bar passes the knees.' },
    { title: 'Finish tall, not back', body: 'Stand up straight and squeeze your glutes. Leaning back at the top adds nothing and loads the lower back.' },
    { title: 'Lower it with intent', body: 'Hips back first until the bar passes your knees, then bend the knees. Each rep starts from a still bar.' },
  ],
  rdl: [
    { title: 'Soft knees, then freeze them', body: 'Unlock your knees a little at the top and keep that angle. Bending them more turns it into a squat.' },
    { title: 'Hips back', body: 'Push your hips back as if closing a car door with them. The bar slides down your thighs.' },
    { title: 'Stop where your hips stop', body: 'Go down until your hips stop moving back, usually around mid-shin. Depth comes from hamstring length, not from rounding your back.' },
    { title: 'Lats on, bar close', body: 'Keep the bar touching your legs the whole rep.' },
    { title: 'Squeeze to stand', body: 'Drive your hips forward and squeeze your glutes at the top without leaning back.' },
  ],
  bench: [
    { title: 'Set your shoulders', body: 'Shoulder blades back and down before you unrack, with a small arch. Keep them pinned for the whole set.' },
    { title: 'Feet planted', body: 'Feet flat and pushing into the floor. Leg drive keeps you tight; don’t let your hips lift off the bench.' },
    { title: 'Forearms vertical at the bottom', body: 'Pick a grip that puts your forearms straight up and down when the bar touches. Too wide or too narrow leaks power.' },
    { title: 'Touch low, elbows tucked a little', body: 'Bring the bar to your lower chest with your elbows somewhere between 45° and 70° from your sides, not flared straight out.' },
    { title: 'Press back over your shoulders', body: 'The bar travels back towards your face on the way up and locks out over your shoulders. Both arms should finish together.' },
  ],
  ohp: [
    { title: 'Lock your base', body: 'Squeeze your glutes and quads and pull your ribs down. The press comes from your shoulders, not a leaning back.' },
    { title: 'Start on your shoulders', body: 'Bar resting on the front of your shoulders, forearms vertical, grip just outside your shoulders.' },
    { title: 'Head out of the way, then through', body: 'Pull your chin back so the bar can go straight up, then push your head forward under the bar once it passes your forehead.' },
    { title: 'Straight bar path', body: 'From the side, the bar should finish over the middle of your foot, not out in front.' },
    { title: 'No leg drive (unless it’s a push press)', body: 'Knees stay locked. Dipping to get the bar moving makes it a different lift.' },
  ],
  pullup: [
    { title: 'Start from a dead hang', body: 'Arms straight at the bottom of every rep. Pull your shoulder blades down first, then bend your arms.' },
    { title: 'Elbows to your back pockets', body: 'Think about driving your elbows down and back rather than pulling with your hands.' },
    { title: 'Chin clearly over the bar', body: 'Count the rep only when your chin passes the bar without craning your neck.' },
    { title: 'Body still', body: 'Squeeze your glutes and keep your legs quiet. Swinging (kipping) is a different skill and hides weak reps.' },
    { title: 'Control the way down', body: 'Take about two seconds to lower. The lowering builds the strength for the next rep.' },
  ],
  pushup: [
    { title: 'Hands under your shoulders', body: 'Hands slightly wider than your shoulders, fingers spread, pressing the floor away.' },
    { title: 'A moving plank', body: 'Squeeze your glutes and brace your stomach so your body stays in one straight line from head to heels.' },
    { title: 'Elbows at about 45°', body: 'Not flared straight out and not glued to your sides.' },
    { title: 'Full range', body: 'Chest to a fist’s height from the floor, then arms fully straight at the top. Half reps don’t count.' },
    { title: 'Steady tempo', body: 'About one to two seconds down, then press up. Dropping fast and bouncing hides weak positions.' },
  ],
  other: [
    BRACE,
    { title: 'Same rep every time', body: 'Same range, same tempo, same positions on the first rep and the last. Changes late in a set show where you’re weakest.' },
    { title: 'Control the lowering', body: 'One to three seconds on the way down unless the lift is meant to be explosive.' },
    { title: 'Film from the side', body: 'Most technique shows best from the side, at about hip height.' },
  ],
};

/** Coaching points for a recognised variant, shown instead of the chosen lift's when the clip shows it. */
export const VARIANT_TIPS: Record<LiftVariant['id'], ProTip[]> = {
  push_press: [
    { title: 'Short, straight dip', body: 'Bend the knees a few centimetres, straight down, with your weight over the middle of the foot. Hips stay under the bar; they don’t sit back like a squat.' },
    { title: 'No pause at the bottom', body: 'Drop and drive in one quick move. Waiting in the dip loses the bounce that makes the push press stronger than a strict press.' },
    { title: 'Chest up through the drive', body: 'Keep the elbows a little in front of the bar and the torso upright. If the chest tips forward in the dip, the bar goes forward too.' },
    { title: 'Legs start it, arms finish it', body: 'Once the legs are straight, keep pressing to full lockout with the head through and the bar over the back of the neck.' },
    { title: 'Absorb the bar back into the rack', body: 'Soften the knees a little as the bar lands on your shoulders, then reset your breath before the next dip.' },
  ],
};
