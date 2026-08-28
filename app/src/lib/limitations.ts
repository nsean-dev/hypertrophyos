import type { Exercise, LimitationTag } from '../types'

export interface LimitationOption {
  value: LimitationTag
  label: string
  detail: string
}

export const LIMITATION_OPTIONS: readonly LimitationOption[] = [
  {
    value: 'avoid_overhead',
    label: 'Overhead work',
    detail: 'Presses, jerks, snatches, and explicitly overhead movements',
  },
  {
    value: 'avoid_horizontal_press',
    label: 'Horizontal pressing',
    detail: 'Bench/chest/floor presses, push-ups, dips, and flyes',
  },
  {
    value: 'avoid_knee_dominant',
    label: 'Knee-dominant work',
    detail: 'Squats, lunges, leg presses/extensions, and step-ups',
  },
  {
    value: 'avoid_hip_hinge',
    label: 'Hip hinging',
    detail: 'Deadlifts, swings, hip thrusts/bridges, and back extensions',
  },
  {
    value: 'avoid_spinal_flexion_rotation',
    label: 'Spinal flexion / rotation',
    detail: 'Crunches, sit-ups, rollouts, twists, and side bends',
  },
  {
    value: 'avoid_impact',
    label: 'High impact',
    detail: 'Plyometrics and explicitly named jumps, hops, sprints, or running',
  },
]

const KNOWN_TAGS = new Set(LIMITATION_OPTIONS.map((option) => option.value))

/*
 * Movement markers.
 *
 * `-ing` forms are spelled out rather than assumed. `\bjogs?\b` does not match "Jogging" and
 * `\bjumps?\b` does not match "Jumping", so `Jogging, Treadmill` and `Rope Jumping` - two plainly
 * high-impact exercises - matched nothing in their own NAMES. They stayed blocked only because
 * their instructions happen to add a cue ("as you jog", "jump over it"), which is fragile: an
 * instruction rewrite would silently unblock them, and the prose strip below removes other text
 * they were also matching on. Naming the movement in the marker makes the name alone sufficient.
 */
/*
 * The press names below were added after auditing every shoulder-primary "press" in the catalog:
 * seven overhead presses were guarded by nothing at all, because their names never say "overhead",
 * "shoulder press" or "military", and their instructions do not either. `Standing Alternating
 * Dumbbell Press` was blocked only by the NEGATIVE cue "do not jerk" - so it survived purely on the
 * bug being fixed here, and the other six were already unguarded before it. `standing ... dumbbell
 * press` is deliberately anchored on "standing": an incline or flat dumbbell press is a HORIZONTAL
 * press and must not be caught by the overhead tag.
 */
const OVERHEAD_MARKERS = /\b(overhead|above(?: the)? head|military press(?:es)?|shoulder press(?:es)?|push press(?:es)?|jerks?|snatches?|handstand push|behind(?: |-)?the neck|arnold(?: dumbbell)? press(?:es)?|anti[- ]gravity press(?:es)?|see[- ]?saw press(?:es)?|standing[\w\s-]{0,30}dumbbell press(?:es)?)\b/i
const HORIZONTAL_PRESS_MARKERS = /\b(bench press(?:es)?|chest press(?:es)?|floor press(?:es)?|push[- ]?ups?|dips?|fly(?:e|es)?|pec deck|squeeze press(?:es)?)\b/i
const KNEE_DOMINANT_MARKERS = /\b(squats?|lunges?|split squats?|leg press(?:es)?|leg extensions?|step[- ]?ups?|wall sits?|sissy squats?)\b/i
/*
 * `hyperextension`, `hip extension` and `superman` are the same back-extension family the spec
 * already lists, spelled the way the catalog actually names them. Only `Hyperextensions (Back
 * Extensions)` matched before, because it happens to carry the phrase in parentheses; the other
 * five - including `Reverse Hyperextension` and `Superman` - were unguarded.
 */
const HIP_HINGE_MARKERS = /\b(deadlifts?|romanian|stiff[- ]?leg(?:ged)?|good mornings?|hip thrusts?|glute bridges?|back extensions?|hyper[- ]?extensions?|hip extensions?|supermans?|swings?|pull[- ]?throughs?|clean pulls?|snatch pulls?|hip hinge)\b/i
const SPINAL_MARKERS = /\b(crunch(?:es)?|sit[- ]?ups?|rollouts?|jackknifes?|knee raises?|leg raises?|wood chops?|russian twists?|side bends?|torso rotations?|spinal flexion)\b/i
const IMPACT_MARKERS = /\b(jump(?:s|ing)?|hop(?:s|ping)?|bound(?:s|ing)?|sprint(?:s|ing)?|run(?:s|ning)?|jog(?:s|ging)?|burpees?|skaters?|skip(?:s|ping)?)\b/i

/*
 * NON-MOVEMENT PROSE.
 *
 * Instructions are prose, and prose uses movement words in senses that are not the movement. The
 * matcher used to test the raw instruction text, which made the guard block a large amount of work
 * that is perfectly safe for the person who selected the limitation. Measured against the shipped
 * 875-exercise catalog, before this strip existed:
 *
 *   - "High impact" blocked EVERY low-impact cardio machine in the app - treadmill walking,
 *     elliptical, recumbent bike, stairmaster and step mill - because their shared console
 *     boilerplate reads "you can select a program to run". A user who checks "High impact" is
 *     usually asking to be steered TOWARD exactly those machines.
 *   - 11 exercises were blocked as knee-dominant because their setup mentions "a squat rack" -
 *     including Barbell Shoulder Press and Ankle Circles. The rack is furniture, not a squat.
 *   - 21 exercises were blocked as a hip hinge for "swing your arms" / "swing your leg". A limb
 *     swing is not a hip hinge; a kettlebell swing still is, and is deliberately left matching.
 *   - 6 more were blocked as a hip hinge by the NEGATIVE cue "do not swing the weight" - the
 *     sentence warning against the movement was read as the movement.
 *   - 17 were blocked as horizontal pressing for the Olympic "dip" (dip under the bar, dip into a
 *     quarter squat), which is a knee bend, not a parallel-bar dip.
 *   - Seated stretches were blocked as spinal flexion for the posture cue "sit up straight".
 *   - Barbell Rear Delt Row was blocked as horizontal pressing because its notes say the movement
 *     "should resemble a bench press in reverse" - an analogy, and to the opposite movement.
 *
 * Each pattern below is a word SENSE, not a per-exercise patch, and each is pinned by a test named
 * after the sentence that produced it. Stripping is applied ONLY to instructions: the exercise name
 * is never stripped, so every name-based match is untouched and remains the backstop when a strip
 * goes too far.
 */
const NON_MOVEMENT_PROSE: readonly RegExp[] = [
  // Cardio console boilerplate: "run" means run a program. Also "Run a band around a post" and
  // "the pulleys should run under your knees" - routing, not locomotion.
  /\bselect (?:a|an|the) program to run\b/gi,
  /\brun (?:a|the) band\b/gi,
  /\b(?:pulleys?|cables?|straps?|bands?)\s+(?:should\s+)?runs?\b/gi,
  // Analogy and comparison clauses describe a DIFFERENT movement, often the opposite one.
  /\b(?:compared (?:to|with)|resembles?|resembling|similar to|as if|as though|unlike|instead of|rather than)\b[^.;]*/gi,
  // Comparatives too. The Stairmaster and Step Mill entries say they "have less impact than
  // running outside" - the sentence establishing that they are LOW impact was blocking them as
  // high impact.
  /\b(?:less|more|lower|higher|greater|fewer|harder|easier|safer|better|worse)\b[^.;]*?\bthan\b[^.;]*/gi,
  // Equipment named after a movement is still equipment.
  /\bsquat (?:rack|cage|stand)s?\b/gi,
  /\bbench press (?:bench|station|rack)\b/gi,
  // Negative cues: the sentence exists to tell you NOT to do this.
  /\b(?:do not|don'?t|avoid|without|never|no)\s+(?:\w+\s+){0,3}(?:swing|jerk|bounc)\w*/gi,
  // A limb swing is not a hip hinge. "Swing the kettlebell" is, and is intentionally not matched.
  /\bswing(?:s|ing)?\s+(?:\w+\s+){0,2}?(?:arms?|legs?|hands?|feet|elbows?|them)\b/gi,
  // Same sense in noun form: "continue with a downward swing" describes the limb's arc.
  /\b(?:downward|upward|forward|backward|back|front|side|lateral|pendulum|gentle|slight|natural)\s+swing(?:s|ing)?\b/gi,
  // Posture and setup cues.
  /\bsit(?:ting)? up straight\b/gi,
  /\bpush[- ]?ups?\s+position\b/gi,
  // "push up and go back to the starting position" is a cue meaning push upward, not a push-up.
  /\bpush up\s+(?=and|to|through|with|from|off|until|as)/gi,
  // The Olympic/plyometric dip is a knee bend.
  /\bdip(?:s|ping)?\s+(?:under|beneath|by|into|down|your body)\b/gi,
  /\b(?:begin(?:ning)? with|initiate) the dip\b/gi,
  // A small hop to mount a bar is not plyometrics.
  /\b(?:small|slight|little|quick)\s+(?:jump|hop)\b/gi,
  // A reverse/rear-delt flye is a horizontal PULL.
  /\b(?:reverse|rear[- ]delt|bent[- ]over)\s+fly\w*/gi,
]

function stripNonMovementProse(text: string): string {
  return NON_MOVEMENT_PROSE.reduce((acc, pattern) => acc.replace(pattern, ' '), text)
}

function exerciseText(exercise: Exercise): string {
  return `${exercise.name} ${stripNonMovementProse(exercise.instructions.join(' '))}`
}

/** Normalize user/backup input to the known, documented order of limitation tags. */
export function normalizeLimitationTags(value: unknown): LimitationTag[] {
  const selected = new Set(
    Array.isArray(value)
      ? value.filter((item): item is LimitationTag => typeof item === 'string' && KNOWN_TAGS.has(item as LimitationTag))
      : [],
  )
  return LIMITATION_OPTIONS.filter((option) => selected.has(option.value)).map((option) => option.value)
}

/** Return true only when the exercise has an explicit marker for the selected movement family. */
export function exerciseMatchesLimitation(exercise: Exercise, tag: LimitationTag): boolean {
  const text = exerciseText(exercise)
  switch (tag) {
    case 'avoid_overhead':
      return OVERHEAD_MARKERS.test(text)
    case 'avoid_horizontal_press':
      return HORIZONTAL_PRESS_MARKERS.test(text)
    case 'avoid_knee_dominant':
      return KNEE_DOMINANT_MARKERS.test(text)
    case 'avoid_hip_hinge':
      return HIP_HINGE_MARKERS.test(text)
    case 'avoid_spinal_flexion_rotation':
      return SPINAL_MARKERS.test(text)
    case 'avoid_impact':
      return exercise.category.toLowerCase() === 'plyometrics' || IMPACT_MARKERS.test(text)
  }
}

export function exerciseMatchesAnyLimitation(
  exercise: Exercise,
  tags: readonly LimitationTag[],
): boolean {
  return tags.some((tag) => exerciseMatchesLimitation(exercise, tag))
}

export function limitationLabel(tag: LimitationTag): string {
  return LIMITATION_OPTIONS.find((option) => option.value === tag)?.label ?? tag
}
