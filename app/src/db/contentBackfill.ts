// Conservative, app-authored enrichment for source rows with clearly missing
// content. The bundled JSON remains the source snapshot; normalization applies
// only these high-confidence fallbacks and leaves ambiguous values null.

export type ExerciseForce = 'push' | 'pull' | 'static'

/** Force direction is only filled where the movement has one unambiguous vector. */
export const FORCE_BACKFILL: Record<string, ExerciseForce> = {
  // Balance-board work is an isometric hold rather than a directional push or pull.
  Balance_Board: 'static',
  'Band_Assisted_Pull-Up': 'pull',
  Incline_Inner_Biceps_Curl: 'pull',
  // Match the bundled cable/internal-rotation and external-rotation rows' pull convention.
  Internal_Rotation_with_Band: 'pull',
  Lying_Prone_Quadriceps: 'static',
  'Push-Up_Wide': 'push',
  Single_Dumbbell_Raise: 'push',
  Smith_Machine_Decline_Press: 'push',
}

/**
 * Reviewed source rows whose force direction intentionally remains null.
 * Cardio, locomotion, carries, mobility drills, and combined movement patterns
 * do not have one stable push, pull, or static classification.
 */
export const FORCE_NO_LINK_REVIEW = [
  'Bicycling',
  'Bicycling_Stationary',
  'Carioca_Quick_Step',
  'Conans_Wheel',
  'Elliptical_Trainer',
  'Farmers_Walk',
  'Inchworm',
  'Jogging_Treadmill',
  'Linear_Acceleration_Wall_Drill',
  'Moving_Claw_Series',
  'Recumbent_Bike',
  'Rickshaw_Carry',
  'Rope_Jumping',
  'Rowing_Stationary',
  'Running_Treadmill',
  'Skating',
  'Stairmaster',
  'Step_Mill',
  'Trail_Running_Walking',
  'Walking_Treadmill',
  'Yoke_Walk',
  'Biceps_Curl_To_Shoulder_Press',
] as const

/** Mechanics that can be classified conservatively from the movement pattern. */
export const MECHANIC_BACKFILL: Record<string, 'compound' | 'isolation'> = {
  // These athletic drills coordinate multiple joints and muscle groups even though their source category is plyometrics.
  Carioca_Quick_Step: 'compound',
  Double_Kettlebell_Windmill: 'compound',
  Kettlebell_Figure_8: 'compound',
  // The kneeling arm drill coordinates the hips, trunk, and arm swing as a running pattern.
  Kneeling_Arm_Drill: 'compound',
  Reverse_Hyperextension: 'compound',
  'Single-Cone_Sprint_Drill': 'compound',
}

/**
 * Reviewed source rows whose mechanic intentionally remains null. Cardio,
 * stretching, mobility, SMR, and support-only patterns do not have a useful
 * compound/isolation label for the app's movement filters.
 */
export const MECHANIC_NO_LINK_REVIEW = [
  '90_90_Hamstring',
  'Adductor_Groin',
  'All_Fours_Quad_Stretch',
  'Ankle_On_The_Knee',
  'Anterior_Tibialis-SMR',
  'Bicycling',
  'Bicycling_Stationary',
  'Brachialis-SMR',
  'Calves-SMR',
  'Cat_Stretch',
  'Chair_Upper_Body_Stretch',
  'Childs_Pose',
  'Chin_To_Chest_Stretch',
  'Crossover_Reverse_Lunge',
  'Dancers_Stretch',
  'Dynamic_Back_Stretch',
  'Dynamic_Chest_Stretch',
  'Elliptical_Trainer',
  'Foot-SMR',
  'Front_Leg_Raises',
  'Hug_Knees_To_Chest',
  'IT_Band_and_Glute_Stretch',
  'Jogging_Treadmill',
  'Knee_Across_The_Body',
  'Lower_Back-SMR',
  'Lower_Back_Curl',
  'Lying_Bent_Leg_Groin',
  'Lying_Crossover',
  'Lying_Glute',
  'Lying_Hamstring',
  'Lying_Prone_Quadriceps',
  'Neck-SMR',
  'One_Half_Locust',
  'One_Handed_Hang',
  'Overhead_Lat',
  'Overhead_Triceps',
  'Peroneals-SMR',
  'Peroneals_Stretch',
  'Posterior_Tibialis_Stretch',
  'Pyramid',
  'Quad_Stretch',
  'Rear_Leg_Raises',
  'Recumbent_Bike',
  'Rhomboids-SMR',
  'Rope_Jumping',
  'Round_The_World_Shoulder_Stretch',
  'Rowing_Stationary',
  'Runners_Stretch',
  'Running_Treadmill',
  'Seated_Calf_Stretch',
  'Seated_Floor_Hamstring_Stretch',
  'Seated_Front_Deltoid',
  'Seated_Glute',
  'Seated_Hamstring',
  'Seated_Hamstring_and_Calf_Stretch',
  'Shoulder_Circles',
  'Shoulder_Raise',
  'Shoulder_Stretch',
  'Side-Lying_Floor_Stretch',
  'Side_Bridge',
  'Side_Leg_Raises',
  'Sit_Squats',
  'Skating',
  'Split_Squats',
  'Stairmaster',
  'Standing_Elevated_Quad_Stretch',
  'Standing_Gastrocnemius_Calf_Stretch',
  'Standing_Hamstring_and_Calf_Stretch',
  'Standing_Lateral_Stretch',
  'Standing_Toe_Touches',
  'Step_Mill',
  'The_Straddle',
  'Torso_Rotation',
  'Trail_Running_Walking',
  'Tricep_Side_Stretch',
  'Upper_Back-Leg_Grab',
  'Upper_Back_Stretch',
  'Upward_Stretch',
  'Walking_Treadmill',
  'Windmills',
  'Worlds_Greatest_Stretch',
] as const

/** Reviewed secondary labels for source rows whose movement pattern is clear. */
export const SECONDARY_MUSCLE_BACKFILL: Record<string, string[]> = {
  // A fly still uses the anterior shoulder as a secondary mover/stabilizer.
  Decline_Dumbbell_Flyes: ['shoulders'],
  // Chest fly/crossover variants share the same anterior-shoulder assistance pattern.
  Butterfly: ['shoulders'],
  Dumbbell_Flyes: ['shoulders'],
  Flat_Bench_Cable_Flyes: ['shoulders'],
  'One-Arm_Flat_Bench_Dumbbell_Flye': ['shoulders'],
  'Single-Arm_Cable_Crossover': ['shoulders'],
  Cable_Iron_Cross: ['shoulders'],
  // The forearm flexors assist the elbow-flexion demand of a high cable curl.
  High_Cable_Curls: ['forearms'],
  // Neutral-grip hammer curls increase brachioradialis/forearm contribution.
  'Cable_Hammer_Curls_-_Rope_Attachment': ['forearms'],
  Hammer_Curls: ['forearms'],
  Incline_Hammer_Curls: ['forearms'],
  // Direct strength curl variants follow the source dataset's existing biceps-to-forearms convention.
  Barbell_Curls_Lying_Against_An_Incline: ['forearms'],
  Dumbbell_Prone_Incline_Curl: ['forearms'],
  'EZ-Bar_Curl': ['forearms'],
  Flexor_Incline_Dumbbell_Curls: ['forearms'],
  Incline_Dumbbell_Curl: ['forearms'],
  Incline_Inner_Biceps_Curl: ['forearms'],
  Lying_Cable_Curl: ['forearms'],
  'Lying_Close-Grip_Bar_Curl_On_High_Pulley': ['forearms'],
  Lying_High_Bench_Barbell_Curl: ['forearms'],
  Lying_Supine_Dumbbell_Curl: ['forearms'],
  Machine_Bicep_Curl: ['forearms'],
  Machine_Preacher_Curls: ['forearms'],
  One_Arm_Dumbbell_Preacher_Curl: ['forearms'],
  Overhead_Cable_Curl: ['forearms'],
  Preacher_Curl: ['forearms'],
  'Seated_Close-Grip_Concentration_Barbell_Curl': ['forearms'],
  Seated_Dumbbell_Curl: ['forearms'],
  Seated_Dumbbell_Inner_Biceps_Curl: ['forearms'],
  Spider_Curl: ['forearms'],
  Standing_Biceps_Cable_Curl: ['forearms'],
  'Standing_Inner-Biceps_Curl': ['forearms'],
  'Standing_One-Arm_Cable_Curl': ['forearms'],
  'Standing_One-Arm_Dumbbell_Curl_Over_Incline_Bench': ['forearms'],
  'Two-Arm_Dumbbell_Preacher_Curl': ['forearms'],
  'Wide-Grip_Standing_Barbell_Curl': ['forearms'],
  // Lateral/side raises follow the source convention that the upper traps assist shoulder elevation.
  Alternating_Deltoid_Raise: ['traps'],
  'Lateral_Raise_-_With_Bands': ['traps'],
  'Lying_One-Arm_Lateral_Raise': ['traps'],
  'One-Arm_Incline_Lateral_Raise': ['traps'],
  'One-Arm_Side_Laterals': ['traps'],
  Power_Partials: ['traps'],
  Seated_Side_Lateral_Raise: ['traps'],
  Side_Lateral_Raise: ['traps'],
  // Front raises also elevate the arm through the shoulder and recruit the upper traps for scapular support.
  Front_Cable_Raise: ['traps'],
  Front_Dumbbell_Raise: ['traps'],
  Front_Incline_Dumbbell_Raise: ['traps'],
  Front_Plate_Raise: ['traps'],
  'Front_Two-Dumbbell_Raise': ['traps'],
  'Standing_Dumbbell_Straight-Arm_Front_Delt_Raise_Above_Head': ['traps'],
  'Standing_Front_Barbell_Raise_Over_Head': ['traps'],
  // Rear-delt fly variants recruit the middle back through scapular retraction and control.
  'Bent_Over_Dumbbell_Rear_Delt_Raise_With_Head_On_Bench': ['middle back'],
  Cable_Rear_Delt_Fly: ['middle back'],
  Dumbbell_Lying_Rear_Lateral_Raise: ['middle back'],
  Lying_Rear_Delt_Raise: ['middle back'],
  Reverse_Flyes: ['middle back'],
  Reverse_Flyes_With_External_Rotation: ['middle back'],
  Reverse_Machine_Flyes: ['middle back'],
  'Seated_Bent-Over_Rear_Delt_Raise': ['middle back'],
  Sled_Reverse_Flye: ['middle back'],
  // The clean-and-jerk uses explicit leg drive, a knee dip, and a squat catch alongside the shoulder press.
  'One-Arm_Kettlebell_Clean_and_Jerk': ['quadriceps', 'glutes'],
  // The backward medicine-ball throw starts with a squat and drives through the hips into full extension.
  Backward_Medicine_Ball_Throw: ['quadriceps', 'glutes'],
  // The overhead slam raises the ball overhead before reversing through shoulder extension into the slam.
  Overhead_Slam: ['shoulders'],
  // Straight-arm pulldowns explicitly extend the shoulder while the lats drive the pull.
  Cable_Incline_Pushdown: ['shoulders'],
  'Rope_Straight-Arm_Pulldown': ['shoulders'],
  'Straight-Arm_Pulldown': ['shoulders'],
  // Bar/straight-bar extensions follow the source convention that gripping the implement recruits forearms.
  Cable_Incline_Triceps_Extension: ['forearms'],
  Cable_Lying_Triceps_Extension: ['forearms'],
  Decline_EZ_Bar_Triceps_Extension: ['forearms'],
  'Lying_Close-Grip_Barbell_Triceps_Extension_Behind_The_Head': ['forearms'],
  'Lying_Close-Grip_Barbell_Triceps_Press_To_Chin': ['forearms'],
  Lying_Triceps_Press: ['forearms'],
  // Single-handle and cable triceps extensions keep the same forearm-grip demand.
  Cable_One_Arm_Tricep_Extension: ['forearms'],
  Kneeling_Cable_Triceps_Extension: ['forearms'],
  Low_Cable_Triceps_Extension: ['forearms'],
  // Direct dumbbell triceps extensions retain the same forearm-grip demand.
  Decline_Dumbbell_Triceps_Extension: ['forearms'],
  'Dumbbell_One-Arm_Triceps_Extension': ['forearms'],
  'Dumbbell_Tricep_Extension_-Pronated_Grip': ['forearms'],
  One_Arm_Pronated_Dumbbell_Triceps_Extension: ['forearms'],
  One_Arm_Supinated_Dumbbell_Triceps_Extension: ['forearms'],
  'Seated_Bent-Over_One-Arm_Dumbbell_Triceps_Extension': ['forearms'],
  'Seated_Bent-Over_Two-Arm_Dumbbell_Triceps_Extension': ['forearms'],
  'Standing_Bent-Over_Two-Arm_Dumbbell_Triceps_Extension': ['forearms'],
  Standing_Dumbbell_Triceps_Extension: ['forearms'],
  // Direct cable pushdowns retain a consistent forearm-stabilization demand on the handle.
  Reverse_Grip_Triceps_Pushdown: ['forearms'],
  Triceps_Pushdown: ['forearms'],
  'Triceps_Pushdown_-_Rope_Attachment': ['forearms'],
  'Triceps_Pushdown_-_V-Bar_Attachment': ['forearms'],
  // Rope-overhead extensions keep the same forearm-stabilization demand on the cable handle.
  Cable_Rope_Overhead_Triceps_Extension: ['forearms'],
  Triceps_Overhead_Extension_with_Rope: ['forearms'],
  // Remaining direct triceps extensions and presses use a grip or support handle throughout the elbow-extension pattern.
  Band_Skull_Crusher: ['forearms'],
  Body_Tricep_Press: ['forearms'],
  Chain_Handle_Extension: ['forearms'],
  Machine_Triceps_Extension: ['forearms'],
  Seated_Triceps_Press: ['forearms'],
  Sled_Overhead_Triceps_Extension: ['forearms'],
  Speed_Band_Overhead_Triceps: ['forearms'],
  Standing_Towel_Triceps_Extension: ['forearms'],
  Tricep_Dumbbell_Kickback: ['forearms'],
  // Loaded side bends and torso twists follow the source convention that the lower back assists trunk control.
  Cable_Russian_Twists: ['lower back'],
  Dumbbell_Side_Bend: ['lower back'],
  'One-Arm_High-Pulley_Cable_Side_Bends': ['lower back'],
  Plate_Twist: ['lower back'],
  Seated_Barbell_Twist: ['lower back'],
  // Loaded torso rotation holds the ball away from the body while the lower back stabilizes the trunk.
  Torso_Rotation: ['lower back'],
  Weighted_Ball_Side_Bend: ['lower back'],
  // Loaded cable crunch and twist variants explicitly rotate or side-bend the trunk.
  Bosu_Ball_Cable_Crunch_With_Side_Bends: ['lower back'],
  Cable_Judo_Flip: ['lower back'],
  Kneeling_Cable_Crunch_With_Alternating_Oblique_Twists: ['lower back'],
  // Loaded spinal-flexion crunches explicitly flex or stabilize the lower back during the cable pattern.
  Cable_Crunch: ['lower back'],
  Cable_Seated_Crunch: ['lower back'],
  Rope_Crunch: ['lower back'],
  Standing_Rope_Crunch: ['lower back'],
  // Direct crunch and sit-up variants repeatedly flex the trunk while the lower back stabilizes the movement.
  Ab_Crunch_Machine: ['lower back'],
  'Crunch_-_Hands_Overhead': ['lower back'],
  'Crunch_-_Legs_On_Exercise_Ball': ['lower back'],
  Crunches: ['lower back'],
  Decline_Crunch: ['lower back'],
  Exercise_Ball_Crunch: ['lower back'],
  'Frog_Sit-Ups': ['lower back'],
  'Sit-Up': ['lower back'],
  Weighted_Crunches: ['lower back'],
  'Weighted_Sit-Ups_-_With_Bands': ['lower back'],
  // These lateral torso stretches explicitly incline the trunk while the abdominals remain primary.
  Seated_Overhead_Stretch: ['lower back'],
  Standing_Lateral_Stretch: ['lower back'],
  // Air Bike combines cross-body trunk flexion with alternating hip flexion and knee drive.
  Air_Bike: ['lower back', 'adductors'],
  // Unloaded oblique and cross-body crunches explicitly rotate or side-bend the trunk.
  Alternate_Heel_Touchers: ['lower back'],
  'Cross-Body_Crunch': ['lower back'],
  Decline_Oblique_Crunch: ['lower back'],
  Elbow_to_Knee: ['lower back'],
  Oblique_Crunches: ['lower back'],
  'Oblique_Crunches_-_On_The_Floor': ['lower back'],
  // Plank-supported core work follows the source convention that the shoulders stabilize the support position.
  Plank: ['shoulders'],
  Suspended_Reverse_Crunch: ['shoulders'],
  // Forearm-plank and ball pull-in core patterns keep the shoulders loaded as upper-body supports.
  'Butt-Ups': ['shoulders'],
  'Exercise_Ball_Pull-In': ['shoulders'],
  // Hanging and parallel-bar core work requires continuous shoulder support while the legs move.
  Hanging_Leg_Raise: ['shoulders'],
  Hanging_Pike: ['shoulders'],
  Knee_Hip_Raise_On_Parallel_Bars: ['shoulders'],
  Wind_Sprints: ['shoulders'],
  // These mobility rows explicitly use a push-up position to support the torso while the legs move.
  Inchworm: ['shoulders'],
  Groiners: ['shoulders'],
  // This wall-supported calf stretch explicitly places body weight on the forearms.
  Calf_Stretch_Elbows_Against_Wall: ['forearms'],
  // Hip abduction is driven by the gluteal complex as well as the abductors.
  Monster_Walk: ['glutes'],
  // Side-leg abduction follows the same gluteal support pattern as the band walk.
  Side_Leg_Raises: ['glutes'],
  // The source title explicitly names the glute as an additional stretch target.
  IT_Band_and_Glute_Stretch: ['glutes'],
  // The shoulder supports the body while the side jackknife moves the trunk.
  Side_Jackknife: ['shoulders'],
  // A shrug named for the middle back still elevates the scapula through the traps.
  Middle_Back_Shrug: ['traps'],
  // Direct trap shrugs also load the upper back through scapular elevation and control.
  Barbell_Shrug: ['middle back'],
  Cable_Shrugs: ['middle back'],
  'Calf-Machine_Shoulder_Shrug': ['middle back'],
  Dumbbell_Shrug: ['middle back'],
  // The gastrocnemius assists the knee-flexion pattern in hamstring curls.
  Lying_Leg_Curls: ['calves'],
  Prone_Manual_Hamstring: ['calves'],
  Seated_Band_Hamstring_Curl: ['calves'],
  Seated_Leg_Curl: ['calves'],
  Standing_Leg_Curl: ['calves'],
  // Hip-isolation instructions explicitly move the hip despite the source quadriceps labels.
  Cable_Hip_Adduction: ['adductors'],
  Hip_Flexion_with_Band: ['adductors'],
  // These quad-stretch rows explicitly name hip-flexor tension or a hip stretch alongside quadriceps.
  Intermediate_Hip_Flexor_and_Quad_Stretch: ['adductors'],
  Lying_Prone_Quadriceps: ['adductors'],
  'On-Your-Back_Quad_Stretch': ['adductors'],
  On_Your_Side_Quad_Stretch: ['adductors'],
  Standing_Hip_Flexors: ['adductors'],
  // Reverse-crunch and leg-pull-in variants explicitly draw the knees or thighs toward the torso and/or raise the hips.
  'Bent-Knee_Hip_Raise': ['adductors'],
  Cable_Reverse_Crunch: ['adductors'],
  Decline_Reverse_Crunch: ['adductors'],
  'Flat_Bench_Leg_Pull-In': ['adductors'],
  'Leg_Pull-In': ['adductors'],
  Reverse_Crunch: ['adductors'],
  'Seated_Flat_Bench_Leg_Pull-In': ['adductors'],
  Seated_Leg_Tucks: ['adductors'],
  // Direct abdominal leg-raise variants explicitly elevate or hold the legs while the trunk moves.
  Flat_Bench_Lying_Leg_Raise: ['adductors'],
  'Jackknife_Sit-Up': ['adductors'],
  Scissor_Kick: ['adductors'],
  Toe_Touchers: ['adductors'],
  Tuck_Crunch: ['adductors'],
  // Crossed ankle/knee glute-mobility rows explicitly place and draw the leg through the hip region.
  Ankle_On_The_Knee: ['adductors'],
  'Piriformis-SMR': ['adductors'],
  // This sit-up instruction explicitly combines hip and spinal flexion with the abdominal primary.
  '3_4_Sit-Up': ['adductors'],
  // This lat stretch explicitly uses the abdominal muscles to stabilize the torso.
  'Side-Lying_Floor_Stretch': ['abdominals'],
  // This quad stretch explicitly lifts the buttocks during the spinal-extension position.
  Looking_At_Ceiling: ['glutes'],
  // Janda sit-ups explicitly tighten the glutes and hamstrings during the abdominal ascent.
  'Janda_Sit-Up': ['glutes', 'hamstrings'],
  // Dead-bug setup explicitly squeezes the glutes while maintaining pelvic and lumbar position.
  Dead_Bug: ['glutes'],
  // Pelvic-lift core variants explicitly elevate the pelvis and glutes during the compound crunch.
  Bottoms_Up: ['glutes'],
  Cocoons: ['glutes'],
  // This hip-raise instruction explicitly rotates the pelvis and elevates the hips.
  Smith_Machine_Hip_Raise: ['adductors'],
  // This stretch-category row explicitly says to use the lower-back muscles for spinal extension.
  Lower_Back_Curl: ['lower back'],
  // The bridge and hip-extension rows explicitly recruit the glutes while the source labels another group as primary.
  Pelvic_Tilt_Into_Bridge: ['glutes'],
  Rear_Leg_Raises: ['glutes'],
  // The elevated quad stretch keeps the working leg behind the body in hip extension, matching the glute co-target.
  Standing_Elevated_Quad_Stretch: ['glutes'],
  // This stretch explicitly raises the toes and names the calf as the additional target.
  Standing_Hamstring_and_Calf_Stretch: ['calves'],
  // These hamstring stretches explicitly name the calves or groin as additional targets.
  Hamstring_Stretch: ['calves'],
  // The lifted leg stays extended with the sole facing the ceiling, adding a clear calf stretch.
  'Leg-Up_Hamstring_Stretch': ['calves'],
  Intermediate_Groin_Stretch: ['adductors'],
  // The source title explicitly names the back as the additional stretch target.
  Groin_and_Back_Stretch: ['lower back'],
  // Dynamic back stretching uses repeated overhead shoulder flexion with straight arms.
  Dynamic_Back_Stretch: ['shoulders'],
  // The leg swing is driven through the hip while the source labels hamstrings as primary.
  Front_Leg_Raises: ['adductors'],
  // This quad stretch explicitly extends the hip and draws the foot toward the glutes.
  Quad_Stretch: ['glutes'],
}

/**
 * Reviewed source rows that intentionally receive no app-authored secondary link.
 * These are direct single-group lifts, isolation drills, mobility/SMR rows, or
 * support-only patterns where adding another canonical group would overstate
 * recovery load. The source JSON remains unchanged for all of them.
 */
export const SECONDARY_MUSCLE_NO_LINK_REVIEW = [
  'Adductor',
  'Adductor_Groin',
  'Ankle_Circles',
  'Anterior_Tibialis-SMR',
  'Band_Hip_Adductions',
  'Barbell_Seated_Calf_Raise',
  'Brachialis-SMR',
  'Cable_Internal_Rotation',
  'Cable_Wrist_Curl',
  'Calf_Press',
  'Calf_Press_On_The_Leg_Press_Machine',
  'Calf_Raise_On_A_Dumbbell',
  'Calf_Raises_-_With_Bands',
  'Calf_Stretch_Hands_Against_Wall',
  'Calves-SMR',
  'Chest_Stretch_on_Stability_Ball',
  'Donkey_Calf_Raises',
  'Dumbbell_Lying_Pronation',
  'Dumbbell_Lying_Supination',
  'Dumbbell_Seated_One-Leg_Calf_Raise',
  'External_Rotation',
  'External_Rotation_with_Band',
  'External_Rotation_with_Cable',
  'Finger_Curls',
  'Foot-SMR',
  'Hamstring-SMR',
  'Iliotibial_Tract-SMR',
  'Internal_Rotation_with_Band',
  'Iron_Crosses_stretch',
  'Isometric_Neck_Exercise_-_Front_And_Back',
  'Isometric_Neck_Exercise_-_Sides',
  'Kneeling_Forearm_Stretch',
  'Latissimus_Dorsi-SMR',
  'Leg_Extensions',
  'Lower_Back-SMR',
  'Lying_Bent_Leg_Groin',
  'Lying_Crossover',
  'Lying_Face_Down_Plate_Neck_Resistance',
  'Lying_Face_Up_Plate_Neck_Resistance',
  'Neck-SMR',
  'One_Arm_Against_Wall',
  'Palms-Down_Dumbbell_Wrist_Curl_Over_A_Bench',
  'Palms-Down_Wrist_Curl_Over_A_Bench',
  'Palms-Up_Barbell_Wrist_Curl_Over_A_Bench',
  'Palms-Up_Dumbbell_Wrist_Curl_Over_A_Bench',
  'Peroneals-SMR',
  'Peroneals_Stretch',
  'Plate_Pinch',
  'Posterior_Tibialis_Stretch',
  'Quadriceps-SMR',
  'Rocking_Standing_Calf_Raise',
  'Seated_Calf_Raise',
  'Seated_Dumbbell_Palms-Down_Wrist_Curl',
  'Seated_Dumbbell_Palms-Up_Wrist_Curl',
  'Seated_Head_Harness_Neck_Resistance',
  'Seated_One-Arm_Dumbbell_Palms-Down_Wrist_Curl',
  'Seated_One-Arm_Dumbbell_Palms-Up_Wrist_Curl',
  'Seated_Palm-Up_Barbell_Wrist_Curl',
  'Seated_Palms-Down_Barbell_Wrist_Curl',
  'Seated_Two-Arm_Palms-Up_Low-Pulley_Wrist_Curl',
  'Shoulder_Stretch',
  'Side_Neck_Stretch',
  'Single-Leg_Leg_Extension',
  'Smith_Machine_Calf_Raise',
  'Smith_Machine_Reverse_Calf_Raises',
  'Standing_Barbell_Calf_Raise',
  'Standing_Calf_Raises',
  'Standing_Dumbbell_Calf_Raise',
  'Standing_Palms-Up_Barbell_Behind_The_Back_Wrist_Curl',
  'Standing_Soleus_And_Achilles_Stretch',
  'Stomach_Vacuum',
  'Wrist_Circles',
  'Wrist_Rotations_with_Straight_Bar',
] as const

/** Original HypertrophyOS instructions for the five source rows without any. */
export const INSTRUCTION_BACKFILL: Record<string, string[]> = {
  Iron_Cross: [
    'Stand tall with a dumbbell in each hand and your arms at your sides.',
    'Raise both arms out to shoulder height with a soft bend in the elbows.',
    'Lower the dumbbells under control and repeat without swinging.',
  ],
  'One-Arm_Kettlebell_Swings': [
    'Stand with your feet about shoulder-width apart and hold the kettlebell in one hand.',
    'Hinge at the hips, hike the kettlebell between your legs, and keep your back neutral.',
    'Drive through the floor to swing the kettlebell to shoulder height, then guide it back between your legs.',
    'Complete the repetitions with control before changing sides.',
  ],
  Push_Press: [
    'Hold the bar at shoulder height with your elbows slightly in front of the bar.',
    'Dip through your knees and hips while keeping your torso upright.',
    'Drive through your legs and press the bar overhead until your arms are extended.',
    'Lower the bar to your shoulders under control and repeat.',
  ],
  Side_Bridge: [
    'Lie on your side with your elbow below your shoulder and your legs extended.',
    'Brace your trunk and lift your hips until your body forms a straight line.',
    'Hold the position without letting your hips rotate or sag.',
    'Lower with control and repeat on the other side.',
  ],
  Side_Jackknife: [
    'Lie on your side with your lower arm supporting your upper body and your legs extended.',
    'Brace your trunk and lift your hips from the floor.',
    'Bring your top knee toward your top elbow, then extend back to the starting position.',
    'Finish the repetitions with control before switching sides.',
  ],
}
