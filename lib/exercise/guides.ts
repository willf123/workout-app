// How to do each built-in exercise: the muscles worked, a few form cues and
// the common mistakes, shown in the "How to" sheet. Kept apart from catalog.ts
// so the applied seed migration (generated from the catalog) doesn't change.
// Keyed by catalog name; tests/unit/guides.test.ts checks every strength
// exercise has one and no key is a stray.
//
// General coaching cues, not medical advice. Custom exercises get no guide,
// only the demo link.

export type ExerciseGuide = {
  muscles: string;
  /** 3–5 short steps, in order. */
  cues: string[];
  /** 1–2 things that go wrong most often. */
  mistakes: string[];
};

export const GUIDES: Record<string, ExerciseGuide> = {
  // ---------------------------------------------------------------- chest
  "Bench press": {
    muscles: "Chest, front shoulders, triceps",
    cues: [
      "Lie with your eyes under the bar, feet flat on the floor.",
      "Grip a little wider than shoulder width and squeeze your shoulder blades together.",
      "Lower the bar under control to your lower chest, elbows about 45° from your body.",
      "Press back up until your arms are straight, keeping your back and hips on the bench.",
    ],
    mistakes: ["Bouncing the bar off your chest.", "Flaring your elbows straight out to the sides."],
  },
  "Incline bench press": {
    muscles: "Upper chest, front shoulders, triceps",
    cues: [
      "Set the bench to about 30–45°.",
      "Grip a little wider than shoulder width and pull your shoulder blades back.",
      "Lower the bar to your upper chest, just below the collarbones.",
      "Press up and slightly back so the bar finishes over your shoulders.",
    ],
    mistakes: ["Setting the bench so steep it becomes a shoulder press.", "Lifting your hips off the bench."],
  },
  "Decline bench press": {
    muscles: "Lower chest, triceps",
    cues: [
      "Hook your legs under the pads so you're secure before unracking.",
      "Grip a little wider than shoulder width.",
      "Lower the bar under control to your lower chest.",
      "Press straight up over your chest. Use a spotter or safeties.",
    ],
    mistakes: ["Letting the bar drift toward your neck.", "Unracking without your legs locked in."],
  },
  "Dumbbell bench press": {
    muscles: "Chest, front shoulders, triceps",
    cues: [
      "Sit with the dumbbells on your thighs, then lie back and bring them to your chest.",
      "Squeeze your shoulder blades together, feet flat.",
      "Lower the dumbbells to the sides of your chest, elbows about 45° from your body.",
      "Press up until your arms are straight, bringing the dumbbells close at the top.",
    ],
    mistakes: ["Lowering so fast you lose control at the bottom.", "Clanging the dumbbells together at the top."],
  },
  "Incline dumbbell press": {
    muscles: "Upper chest, front shoulders, triceps",
    cues: [
      "Set the bench to about 30–45° and bring the dumbbells to your shoulders.",
      "Keep your shoulder blades pulled back against the bench.",
      "Lower the dumbbells to the sides of your upper chest.",
      "Press up until your arms are straight over your shoulders.",
    ],
    mistakes: ["Arching your lower back off the bench.", "Going so heavy the range of motion shrinks."],
  },
  "Dumbbell fly": {
    muscles: "Chest",
    cues: [
      "Lie on a flat bench with the dumbbells over your chest, palms facing each other.",
      "Keep a slight, fixed bend in your elbows.",
      "Open your arms wide in an arc until you feel a stretch across your chest.",
      "Bring them back together along the same arc, as if hugging a barrel.",
    ],
    mistakes: ["Bending your elbows more and turning it into a press.", "Going too deep with heavy weight."],
  },
  "Cable crossover": {
    muscles: "Chest",
    cues: [
      "Set both pulleys high and take a handle in each hand.",
      "Step forward into a split stance with a slight lean and a soft bend in your elbows.",
      "Bring your hands together in front of your lower chest in a wide arc.",
      "Return slowly until you feel a stretch across your chest.",
    ],
    mistakes: ["Pulling with your arms instead of squeezing your chest.", "Letting the cables yank your arms back."],
  },
  "Machine chest press": {
    muscles: "Chest, front shoulders, triceps",
    cues: [
      "Adjust the seat so the handles line up with your mid-chest.",
      "Sit with your back flat against the pad and your shoulder blades pulled back.",
      "Press the handles forward until your arms are almost straight.",
      "Return slowly without letting the weight stack touch down.",
    ],
    mistakes: ["Seat set too low or too high.", "Shrugging your shoulders up as you press."],
  },
  "Push-up": {
    muscles: "Chest, front shoulders, triceps, core",
    cues: [
      "Hands a little wider than your shoulders, body in a straight line from head to heels.",
      "Brace your core and squeeze your glutes.",
      "Lower your chest toward the floor, elbows about 45° from your body.",
      "Push back up until your arms are straight. Drop to your knees to make it easier.",
    ],
    mistakes: ["Letting your hips sag or pike up.", "Only going halfway down."],
  },
  "Chest dip": {
    muscles: "Lower chest, front shoulders, triceps",
    cues: [
      "Support yourself on the bars with straight arms.",
      "Lean your torso forward slightly and let your elbows flare a little.",
      "Lower until your upper arms are about parallel to the floor.",
      "Press back up to straight arms.",
    ],
    mistakes: ["Dropping too deep, which strains the shoulders.", "Swinging your legs for momentum."],
  },

  // ----------------------------------------------------------------- back
  Deadlift: {
    muscles: "Hamstrings, glutes, lower and upper back, grip",
    cues: [
      "Stand with the bar over your mid-foot, feet about hip width.",
      "Hinge down and grip the bar just outside your legs; shins touch the bar.",
      "Flatten your back, chest up, and pull the slack out of the bar.",
      "Push the floor away and stand up tall, keeping the bar close to your legs.",
      "Lower it by pushing your hips back first, then bending your knees.",
    ],
    mistakes: ["Rounding your lower back.", "Letting the bar drift away from your body."],
  },
  "Barbell row": {
    muscles: "Upper back, lats, rear shoulders, biceps",
    cues: [
      "Hold the bar with an overhand grip a little wider than shoulder width.",
      "Hinge forward to about 45° with a flat back and soft knees.",
      "Pull the bar to your lower ribs, driving your elbows back.",
      "Lower it under control without standing up.",
    ],
    mistakes: ["Jerking the weight up with your lower back.", "Standing more upright as the set goes on."],
  },
  "Dumbbell row": {
    muscles: "Lats, upper back, biceps",
    cues: [
      "Put one knee and hand on a bench, back flat and parallel to the floor.",
      "Hold the dumbbell with your arm hanging straight down.",
      "Pull it toward your hip, keeping your elbow close to your body.",
      "Lower it slowly until your arm is straight.",
    ],
    mistakes: ["Twisting your torso to lift the weight.", "Pulling toward your shoulder instead of your hip."],
  },
  "T-bar row": {
    muscles: "Upper back, lats, rear shoulders, biceps",
    cues: [
      "Straddle the bar and grip the handle.",
      "Hinge forward with a flat back and soft knees.",
      "Pull the handle to your chest, squeezing your shoulder blades together.",
      "Lower under control to straight arms.",
    ],
    mistakes: ["Rounding your back.", "Using a heave from your hips to move the weight."],
  },
  "Seated cable row": {
    muscles: "Upper back, lats, biceps",
    cues: [
      "Sit tall with your feet on the platform and knees slightly bent.",
      "Grab the handle with straight arms, chest up.",
      "Pull the handle to your stomach, squeezing your shoulder blades together.",
      "Let your arms straighten slowly without rounding forward.",
    ],
    mistakes: ["Rocking your torso back and forth.", "Shrugging your shoulders up to your ears."],
  },
  "Lat pulldown": {
    muscles: "Lats, upper back, biceps",
    cues: [
      "Sit with your thighs under the pads and grip the bar a little wider than shoulder width.",
      "Lean back slightly and lift your chest.",
      "Pull the bar to your upper chest, driving your elbows down.",
      "Let the bar rise slowly until your arms are straight.",
    ],
    mistakes: ["Pulling the bar behind your neck.", "Leaning far back and turning it into a row."],
  },
  "Pull-up": {
    muscles: "Lats, upper back, biceps",
    cues: [
      "Hang from the bar with an overhand grip a little wider than shoulder width.",
      "Pull your shoulders down and away from your ears.",
      "Pull until your chin clears the bar, leading with your chest.",
      "Lower all the way to straight arms. Use a band or machine to make it easier.",
    ],
    mistakes: ["Kicking or swinging for momentum.", "Stopping short of straight arms at the bottom."],
  },
  "Chin-up": {
    muscles: "Lats, biceps, upper back",
    cues: [
      "Hang from the bar with palms facing you, hands about shoulder width.",
      "Brace your core and pull your shoulders down.",
      "Pull until your chin clears the bar.",
      "Lower slowly to straight arms.",
    ],
    mistakes: ["Craning your neck to get your chin over.", "Half reps that skip the bottom."],
  },
  "Face pull": {
    muscles: "Rear shoulders, upper back, rotator cuff",
    cues: [
      "Set a rope on a cable at about face height.",
      "Hold the rope with your thumbs pointing back toward you and step back.",
      "Pull the rope toward your face, splitting the ends apart beside your ears.",
      "Finish with your elbows high and hands rotated back, then return slowly.",
    ],
    mistakes: ["Going too heavy and leaning back.", "Pulling to your chest with low elbows."],
  },
  "Back extension": {
    muscles: "Lower back, glutes, hamstrings",
    cues: [
      "Set the pad just below your hip bones and hook your heels.",
      "Cross your arms over your chest.",
      "Lower your torso by hinging at the hips, keeping your back flat.",
      "Rise until your body is in a straight line. Don't go past it.",
    ],
    mistakes: ["Hyperextending at the top.", "Swinging up fast instead of rising under control."],
  },

  // ------------------------------------------------------------ shoulders
  "Overhead press": {
    muscles: "Shoulders, triceps, upper chest",
    cues: [
      "Hold the bar at your collarbones, hands just outside your shoulders.",
      "Squeeze your glutes and brace your core.",
      "Press the bar straight up, moving your head back slightly to clear it.",
      "Finish with the bar over your mid-foot and your head through, then lower to your collarbones.",
    ],
    mistakes: ["Leaning back and arching your lower back.", "Pressing the bar forward instead of straight up."],
  },
  "Dumbbell shoulder press": {
    muscles: "Shoulders, triceps",
    cues: [
      "Sit or stand tall with the dumbbells at shoulder height, palms forward.",
      "Brace your core.",
      "Press the dumbbells up until your arms are straight overhead.",
      "Lower slowly to shoulder height.",
    ],
    mistakes: ["Arching your back to finish the rep.", "Lowering only partway down."],
  },
  "Arnold press": {
    muscles: "Shoulders (all three heads), triceps",
    cues: [
      "Sit tall with the dumbbells in front of your shoulders, palms facing you.",
      "As you press up, rotate your hands so your palms face forward at the top.",
      "Finish with your arms straight overhead.",
      "Reverse the rotation on the way down, ending with your palms facing you.",
    ],
    mistakes: ["Rushing the rotation.", "Arching your back to press heavier weight."],
  },
  "Lateral raise": {
    muscles: "Side shoulders",
    cues: [
      "Stand with the dumbbells at your sides, a slight bend in your elbows.",
      "Raise your arms out to the sides, leading with your elbows.",
      "Stop at shoulder height, hands no higher than your elbows.",
      "Lower slowly.",
    ],
    mistakes: ["Swinging the weight with your body.", "Shrugging your shoulders up as you lift."],
  },
  "Front raise": {
    muscles: "Front shoulders",
    cues: [
      "Stand with the dumbbells in front of your thighs.",
      "Keep a slight bend in your elbows and brace your core.",
      "Raise the weights in front of you to shoulder height.",
      "Lower slowly.",
    ],
    mistakes: ["Leaning back to swing the weight up.", "Lifting above shoulder height."],
  },
  "Rear delt fly": {
    muscles: "Rear shoulders, upper back",
    cues: [
      "Hinge forward with a flat back, dumbbells hanging under your chest.",
      "Keep a slight bend in your elbows.",
      "Raise your arms out to the sides until they're level with your body.",
      "Lower slowly. Light weights work best.",
    ],
    mistakes: ["Squeezing your shoulder blades so hard your back takes over.", "Going too heavy."],
  },
  "Upright row": {
    muscles: "Side shoulders, upper traps",
    cues: [
      "Hold the bar or dumbbells in front of your thighs, hands about shoulder width.",
      "Pull up along your body, leading with your elbows.",
      "Stop when your elbows reach shoulder height.",
      "Lower slowly.",
    ],
    mistakes: ["Using a very narrow grip.", "Pulling higher than your shoulders, which can pinch them."],
  },
  Shrug: {
    muscles: "Upper traps",
    cues: [
      "Stand tall holding the weight at your sides or in front of you.",
      "Lift your shoulders straight up toward your ears.",
      "Pause briefly at the top.",
      "Lower all the way down.",
    ],
    mistakes: ["Rolling your shoulders in circles.", "Bending your elbows to help."],
  },

  // --------------------------------------------------------------- biceps
  "Barbell curl": {
    muscles: "Biceps, forearms",
    cues: [
      "Stand tall with the bar at your thighs, palms forward, hands about shoulder width.",
      "Keep your elbows at your sides.",
      "Curl the bar up toward your shoulders.",
      "Lower slowly to straight arms.",
    ],
    mistakes: ["Swinging your hips and back to lift the bar.", "Letting your elbows drift forward."],
  },
  "Dumbbell curl": {
    muscles: "Biceps, forearms",
    cues: [
      "Stand or sit with the dumbbells at your sides, palms forward.",
      "Keep your elbows pinned to your sides.",
      "Curl the weights up to your shoulders.",
      "Lower slowly to straight arms.",
    ],
    mistakes: ["Swinging the weights.", "Cutting the bottom of the rep short."],
  },
  "Hammer curl": {
    muscles: "Biceps, forearms (brachialis)",
    cues: [
      "Hold the dumbbells at your sides with palms facing each other.",
      "Keep your elbows at your sides and your wrists straight.",
      "Curl the weights up, keeping your palms facing in.",
      "Lower slowly.",
    ],
    mistakes: ["Swinging the weights.", "Letting your elbows move forward."],
  },
  "Preacher curl": {
    muscles: "Biceps",
    cues: [
      "Sit at the preacher bench with your upper arms flat on the pad.",
      "Hold the bar or dumbbell with palms up.",
      "Curl up until your forearms are nearly vertical.",
      "Lower slowly, stopping just before your arms lock out.",
    ],
    mistakes: ["Dropping the weight fast at the bottom.", "Lifting your elbows off the pad."],
  },
  "Cable curl": {
    muscles: "Biceps",
    cues: [
      "Attach a bar or rope to a low pulley and stand facing it.",
      "Keep your elbows at your sides.",
      "Curl the handle up toward your shoulders.",
      "Lower slowly while keeping tension on the cable.",
    ],
    mistakes: ["Leaning back to move the weight.", "Letting your elbows drift forward."],
  },

  // -------------------------------------------------------------- triceps
  "Triceps pushdown": {
    muscles: "Triceps",
    cues: [
      "Attach a bar or rope to a high pulley and stand close to it.",
      "Pin your elbows to your sides.",
      "Push the handle down until your arms are straight.",
      "Let it rise slowly to about chest height, elbows still.",
    ],
    mistakes: ["Letting your elbows move forward and back.", "Leaning over the weight to push it down."],
  },
  "Overhead triceps extension": {
    muscles: "Triceps (long head)",
    cues: [
      "Hold one dumbbell with both hands overhead, arms straight.",
      "Keep your upper arms close to your head.",
      "Lower the weight behind your head by bending your elbows.",
      "Straighten your arms back up.",
    ],
    mistakes: ["Flaring your elbows wide.", "Arching your lower back."],
  },
  "Skull crusher": {
    muscles: "Triceps",
    cues: [
      "Lie on a bench holding an EZ-bar or dumbbells over your chest, arms straight.",
      "Tilt your arms slightly back toward your head.",
      "Bend your elbows to lower the weight toward your forehead or just behind it.",
      "Straighten your arms back up, keeping your upper arms still.",
    ],
    mistakes: ["Letting your elbows flare out.", "Moving your upper arms instead of just your elbows."],
  },
  "Close-grip bench press": {
    muscles: "Triceps, chest",
    cues: [
      "Lie on the bench and grip the bar about shoulder width.",
      "Keep your elbows close to your body.",
      "Lower the bar to your lower chest.",
      "Press up until your arms are straight.",
    ],
    mistakes: ["Gripping so narrow it strains your wrists.", "Flaring your elbows out."],
  },
  "Bench dip": {
    muscles: "Triceps, chest, front shoulders",
    cues: [
      "Sit on the edge of a bench, hands beside your hips, fingers forward.",
      "Slide your hips off the bench with your legs out in front.",
      "Lower by bending your elbows until your upper arms are about parallel to the floor.",
      "Press back up. Bend your knees to make it easier.",
    ],
    mistakes: ["Dropping too low, which strains the shoulders.", "Letting your hips drift away from the bench."],
  },

  // ----------------------------------------------------------------- legs
  "Back squat": {
    muscles: "Quads, glutes, hamstrings, core",
    cues: [
      "Rest the bar on your upper back, not your neck. Feet shoulder width, toes slightly out.",
      "Brace your core and take a breath.",
      "Sit down and back between your hips, knees tracking over your toes.",
      "Go to at least thighs parallel if you can, then drive up through your whole foot.",
    ],
    mistakes: ["Knees caving inward.", "Heels lifting or chest collapsing forward."],
  },
  "Front squat": {
    muscles: "Quads, glutes, upper back, core",
    cues: [
      "Rest the bar on the front of your shoulders, elbows high.",
      "Feet shoulder width, toes slightly out.",
      "Squat down keeping your chest up and elbows pointing forward.",
      "Drive up through your whole foot.",
    ],
    mistakes: ["Elbows dropping so the bar rolls forward.", "Rounding your upper back."],
  },
  "Goblet squat": {
    muscles: "Quads, glutes, core",
    cues: [
      "Hold a dumbbell or kettlebell at your chest with both hands.",
      "Feet a little wider than your shoulders, toes slightly out.",
      "Squat down between your knees, chest up.",
      "Stand back up by driving through your whole foot.",
    ],
    mistakes: ["Letting your heels lift.", "Letting the weight pull your chest forward."],
  },
  "Hack squat": {
    muscles: "Quads, glutes",
    cues: [
      "Stand on the platform with your back and shoulders against the pads.",
      "Feet shoulder width, mid-platform.",
      "Lower by bending your knees until your thighs are about parallel.",
      "Press back up without locking your knees hard.",
    ],
    mistakes: ["Letting your knees cave in.", "Lifting your heels off the platform."],
  },
  "Leg press": {
    muscles: "Quads, glutes, hamstrings",
    cues: [
      "Sit with your back flat on the pad, feet shoulder width on the platform.",
      "Release the safeties and lower the platform by bending your knees.",
      "Stop before your lower back starts to lift off the pad.",
      "Press back up without slamming your knees straight.",
    ],
    mistakes: ["Letting your hips roll up off the seat at the bottom.", "Locking out your knees hard."],
  },
  "Romanian deadlift": {
    muscles: "Hamstrings, glutes, lower back",
    cues: [
      "Stand tall holding the bar or dumbbells at your thighs, knees slightly bent.",
      "Push your hips back, sliding the weight down close to your legs.",
      "Keep your back flat; stop when you feel a strong stretch in your hamstrings.",
      "Squeeze your glutes to drive your hips forward and stand up.",
    ],
    mistakes: ["Rounding your back to reach lower.", "Bending your knees and turning it into a squat."],
  },
  Lunge: {
    muscles: "Quads, glutes, hamstrings",
    cues: [
      "Stand tall, then take a long step forward.",
      "Lower until both knees are bent about 90°, back knee just above the floor.",
      "Keep your front knee over your foot and your torso upright.",
      "Push through your front foot to return, then switch legs.",
    ],
    mistakes: ["Front knee caving inward.", "Taking such a short step that your heel lifts."],
  },
  "Bulgarian split squat": {
    muscles: "Quads, glutes",
    cues: [
      "Stand about a stride in front of a bench and rest the top of your back foot on it.",
      "Hold dumbbells at your sides or keep your hands on your hips.",
      "Lower straight down until your front thigh is about parallel.",
      "Drive up through your front foot. Finish the set, then switch legs.",
    ],
    mistakes: ["Standing too close to the bench.", "Pushing off the back foot instead of the front."],
  },
  "Leg extension": {
    muscles: "Quads",
    cues: [
      "Adjust the seat so your knees line up with the machine's pivot.",
      "Set the pad just above your ankles.",
      "Straighten your legs, squeezing your quads at the top.",
      "Lower slowly.",
    ],
    mistakes: ["Swinging the weight up.", "Letting the stack crash down between reps."],
  },
  "Leg curl": {
    muscles: "Hamstrings",
    cues: [
      "Adjust the machine so your knees line up with the pivot and the pad sits above your heels.",
      "Keep your hips pressed down on the pad.",
      "Curl your heels toward your glutes.",
      "Lower slowly.",
    ],
    mistakes: ["Lifting your hips to finish the rep.", "Rushing the lowering part."],
  },
  "Standing calf raise": {
    muscles: "Calves",
    cues: [
      "Stand with the balls of your feet on a step or platform, heels hanging off.",
      "Lower your heels until you feel a stretch in your calves.",
      "Rise up onto your toes as high as you can.",
      "Pause at the top, then lower slowly.",
    ],
    mistakes: ["Bouncing at the bottom.", "Bending your knees to help."],
  },
  "Seated calf raise": {
    muscles: "Calves (soleus)",
    cues: [
      "Sit with the pad on your lower thighs and the balls of your feet on the platform.",
      "Lower your heels for a full stretch.",
      "Push up onto your toes as high as you can.",
      "Pause, then lower slowly.",
    ],
    mistakes: ["Using a short, bouncy range of motion."],
  },

  // --------------------------------------------------------------- glutes
  "Hip thrust": {
    muscles: "Glutes, hamstrings",
    cues: [
      "Sit with your upper back against a bench and a padded bar over your hips.",
      "Plant your feet about hip width, knees bent.",
      "Drive through your heels to lift your hips until your body is flat from shoulders to knees.",
      "Squeeze your glutes at the top with your chin tucked, then lower.",
    ],
    mistakes: ["Arching your lower back at the top.", "Feet too far out, so your hamstrings take over."],
  },
  "Glute bridge": {
    muscles: "Glutes, hamstrings",
    cues: [
      "Lie on your back with your knees bent and feet flat, hip width apart.",
      "Brace your core.",
      "Drive through your heels to lift your hips until your body is straight from shoulders to knees.",
      "Squeeze your glutes at the top, then lower.",
    ],
    mistakes: ["Arching your lower back instead of using your glutes."],
  },
  "Cable kickback": {
    muscles: "Glutes",
    cues: [
      "Attach an ankle strap to a low pulley and face the machine.",
      "Hold the frame and hinge slightly forward, core braced.",
      "Kick your leg back and slightly up, squeezing your glute.",
      "Return slowly. Finish the set, then switch legs.",
    ],
    mistakes: ["Arching your lower back to swing the leg higher."],
  },

  // ----------------------------------------------------------------- core
  Plank: {
    muscles: "Core, shoulders",
    cues: [
      "Rest on your forearms with your elbows under your shoulders.",
      "Step your feet back so your body is a straight line from head to heels.",
      "Brace your core and squeeze your glutes.",
      "Breathe steadily and hold.",
    ],
    mistakes: ["Letting your hips sag.", "Pushing your hips up high."],
  },
  Crunch: {
    muscles: "Abs",
    cues: [
      "Lie on your back with your knees bent and feet flat.",
      "Rest your hands lightly by your head or across your chest.",
      "Curl your shoulders off the floor by tightening your abs.",
      "Lower slowly.",
    ],
    mistakes: ["Pulling on your neck with your hands."],
  },
  "Cable crunch": {
    muscles: "Abs",
    cues: [
      "Kneel facing a high pulley and hold a rope beside your head.",
      "Keep your hips still.",
      "Curl your torso down, bringing your elbows toward your thighs.",
      "Return slowly.",
    ],
    mistakes: ["Sitting back with your hips instead of curling your spine."],
  },
  "Hanging leg raise": {
    muscles: "Abs, hip flexors",
    cues: [
      "Hang from a bar with straight arms and your shoulders engaged.",
      "Brace your core to stop swinging.",
      "Raise your legs by curling your pelvis up. Bend your knees to make it easier.",
      "Lower slowly.",
    ],
    mistakes: ["Swinging for momentum.", "Lifting only with your hip flexors."],
  },
  "Russian twist": {
    muscles: "Obliques, abs",
    cues: [
      "Sit with your knees bent and lean back slightly, back straight.",
      "Hold a weight or clasp your hands at your chest.",
      "Rotate your torso to one side, then the other.",
      "Keep your feet on the floor to make it easier, or lift them to make it harder.",
    ],
    mistakes: ["Rounding your back.", "Only moving your arms instead of rotating your torso."],
  },
  "Ab wheel rollout": {
    muscles: "Abs, lats, shoulders",
    cues: [
      "Kneel and hold the wheel under your shoulders.",
      "Brace your core and tuck your pelvis slightly.",
      "Roll forward as far as you can keep your back flat.",
      "Pull back to the start using your abs.",
    ],
    mistakes: ["Letting your lower back sag.", "Rolling out further than you can control."],
  },

  // ------------------------------------------------------------ full body
  "Kettlebell swing": {
    muscles: "Glutes, hamstrings, core, shoulders",
    cues: [
      "Stand with your feet a little wider than your hips, kettlebell a foot in front of you.",
      "Hinge at the hips, grab the bell and hike it back between your legs.",
      "Snap your hips forward to swing the bell to chest height. Your arms just guide it.",
      "Let it fall back and hinge again to absorb it.",
    ],
    mistakes: ["Squatting instead of hinging.", "Lifting the bell with your arms."],
  },
  "Power clean": {
    muscles: "Full body: legs, glutes, back, traps",
    cues: [
      "Start like a deadlift: bar over mid-foot, back flat, arms straight.",
      "Lift the bar off the floor smoothly to above your knees.",
      "Jump explosively, extending your hips and shrugging the bar up.",
      "Pull yourself under and catch the bar on the front of your shoulders, elbows high.",
      "Learn this lift with light weight or a coach first.",
    ],
    mistakes: ["Pulling with your arms too early.", "Catching with low elbows."],
  },
  "Farmer's carry": {
    muscles: "Grip, traps, core, legs",
    cues: [
      "Pick up heavy dumbbells or kettlebells as you would a deadlift.",
      "Stand tall with your shoulders back and core braced.",
      "Walk with short, steady steps.",
      "Set the weights down with a flat back.",
    ],
    mistakes: ["Leaning to one side.", "Letting your shoulders round forward."],
  },
  Burpee: {
    muscles: "Full body",
    cues: [
      "From standing, squat down and put your hands on the floor.",
      "Jump or step your feet back into a push-up position.",
      "Optionally do a push-up, then jump or step your feet back to your hands.",
      "Stand up and jump with your arms overhead.",
    ],
    mistakes: ["Letting your hips sag in the plank.", "Landing stiff-legged."],
  },

  // --------------------------------------------- cardio with a technique
  "Rowing machine": {
    muscles: "Legs, back, arms, core",
    cues: [
      "Strap in with the straps across the widest part of your feet.",
      "Drive with your legs first, then lean back slightly, then pull the handle to your lower ribs.",
      "Return in reverse: arms out, lean forward, then bend your knees.",
      "Think legs 60%, back 20%, arms 20%.",
    ],
    mistakes: ["Pulling with your arms before your legs.", "Rounding your back at the catch."],
  },
  "Jump rope": {
    muscles: "Calves, shoulders, cardio",
    cues: [
      "Size the rope so the handles reach your armpits when you stand on the middle.",
      "Keep your elbows close and turn the rope with your wrists.",
      "Jump just high enough to clear the rope, landing softly on the balls of your feet.",
    ],
    mistakes: ["Jumping too high.", "Swinging from your shoulders."],
  },
};

/** The guide for a built-in exercise; custom ones have none. */
export function guideFor(exercise: { name: string; custom: boolean }): ExerciseGuide | null {
  return exercise.custom ? null : (GUIDES[exercise.name] ?? null);
}

/** A YouTube search for a demo of the exercise. Opens outside the app. */
export function demoSearchUrl(name: string, kind: "strength" | "cardio"): string {
  const query = kind === "strength" ? `how to do ${name} proper form` : `${name} technique for beginners`;
  return `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`;
}
