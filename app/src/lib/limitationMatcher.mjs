/**
 * Text-only movement-limitation matching shared by the browser and the content split script.
 * Keep bundled catalog classification generation on this exact implementation so lazy instruction
 * hydration can never change generator or replacement eligibility at runtime.
 */

export const LIMITATION_TAGS = Object.freeze([
  'avoid_overhead',
  'avoid_horizontal_press',
  'avoid_knee_dominant',
  'avoid_hip_hinge',
  'avoid_spinal_flexion_rotation',
  'avoid_impact',
])

/*
 * `-ing` forms are spelled out rather than assumed. `\bjogs?\b` does not match "Jogging" and
 * `\bjumps?\b` does not match "Jumping", so the movement itself must be named explicitly here.
 * Standing dumbbell presses are anchored on "standing" so incline/flat presses are not treated as
 * overhead work.
 */
const OVERHEAD_MARKERS = /\b(overhead|above(?: the)? head|military press(?:es)?|shoulder press(?:es)?|push press(?:es)?|jerks?|snatches?|handstand push|behind(?: |-)?the neck|arnold(?: dumbbell)? press(?:es)?|anti[- ]gravity press(?:es)?|see[- ]?saw press(?:es)?|standing[\w\s-]{0,30}dumbbell press(?:es)?)\b/i
const HORIZONTAL_PRESS_MARKERS = /\b(bench press(?:es)?|chest press(?:es)?|floor press(?:es)?|push[- ]?ups?|dips?|fly(?:e|es)?|pec deck|squeeze press(?:es)?)\b/i
const KNEE_DOMINANT_MARKERS = /\b(squats?|lunges?|split squats?|leg press(?:es)?|leg extensions?|step[- ]?ups?|wall sits?|sissy squats?)\b/i
const HIP_HINGE_MARKERS = /\b(deadlifts?|romanian|stiff[- ]?leg(?:ged)?|good mornings?|hip thrusts?|glute bridges?|back extensions?|hyper[- ]?extensions?|hip extensions?|supermans?|swings?|pull[- ]?throughs?|clean pulls?|snatch pulls?|hip hinge)\b/i
const SPINAL_MARKERS = /\b(crunch(?:es)?|sit[- ]?ups?|rollouts?|jackknifes?|knee raises?|leg raises?|wood chops?|russian twists?|side bends?|torso rotations?|spinal flexion)\b/i
const IMPACT_MARKERS = /\b(jump(?:s|ing)?|hop(?:s|ping)?|bound(?:s|ing)?|sprint(?:s|ing)?|run(?:s|ning)?|jog(?:s|ging)?|burpees?|skaters?|skip(?:s|ping)?)\b/i

/*
 * Instructions are prose, so movement words also appear as equipment names, analogies, negative
 * cues, or descriptions of a different limb. These patterns remove only those non-movement senses;
 * the exercise name is never stripped and remains the deterministic backstop.
 */
const NON_MOVEMENT_PROSE = [
  /\bselect (?:a|an|the) program to run\b/gi,
  /\brun (?:a|the) band\b/gi,
  /\b(?:pulleys?|cables?|straps?|bands?)\s+(?:should\s+)?runs?\b/gi,
  /\b(?:compared (?:to|with)|resembles?|resembling|similar to|as if|as though|unlike|instead of|rather than)\b[^.;]*/gi,
  /\b(?:less|more|lower|higher|greater|fewer|harder|easier|safer|better|worse)\b[^.;]*?\bthan\b[^.;]*/gi,
  /\bsquat (?:rack|cage|stand)s?\b/gi,
  /\bbench press (?:bench|station|rack)\b/gi,
  /\b(?:do not|don'?t|avoid|without|never|no)\s+(?:\w+\s+){0,3}(?:swing|jerk|bounc)\w*/gi,
  /\bswing(?:s|ing)?\s+(?:\w+\s+){0,2}?(?:arms?|legs?|hands?|feet|elbows?|them)\b/gi,
  /\b(?:downward|upward|forward|backward|back|front|side|lateral|pendulum|gentle|slight|natural)\s+swing(?:s|ing)?\b/gi,
  /\bsit(?:ting)? up straight\b/gi,
  /\bpush[- ]?ups?\s+position\b/gi,
  /\bpush up\s+(?=and|to|through|with|from|off|until|as)/gi,
  /\bdip(?:s|ping)?\s+(?:under|beneath|by|into|down|through|your body)\b/gi,
  /\b(?:begin(?:ning)? with|initiate) the dip\b/gi,
  /\b(?:small|slight|little|quick)\s+(?:jump|hop)\b/gi,
  /\b(?:reverse|rear[- ]delt|bent[- ]over)\s+fly\w*/gi,
]

function stripNonMovementProse(text) {
  return NON_MOVEMENT_PROSE.reduce((acc, pattern) => acc.replace(pattern, ' '), text)
}

function exerciseText(exercise) {
  return `${exercise.name} ${stripNonMovementProse(exercise.instructions.join(' '))}`
}

/** Match one explicit movement family using only the supplied exercise content. */
export function exerciseMatchesLimitationText(exercise, tag) {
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
    default:
      return false
  }
}
