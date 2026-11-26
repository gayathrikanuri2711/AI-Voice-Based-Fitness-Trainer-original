const EXERCISE_MET = {
  pushups: 6.0,
  squats: 5.5,
  lunges: 5.5,
  bicep_curls: 3.8,
  plank: 3.5
};

const SPEED_MULTIPLIER = {
  low: 0.9,
  medium: 1.0,
  high: 1.15
};

/**
 * Estimates calories burned using standard Metabolic Equivalent of Task (MET)
 * adjusted by optional Trainer Mode coaching speed. Always labelled as an estimate.
 */
export function estimateCalories({
  exerciseName,
  weightKg = 70,
  durationSeconds = 0,
  workoutSpeed = 'medium'
}) {
  const safeWeight = Math.max(20, Math.min(350, Number(weightKg) || 70));
  const safeDuration = Math.max(0, Number(durationSeconds) || 0);
  const met = EXERCISE_MET[exerciseName] ?? 4.5;
  const speedFactor = SPEED_MULTIPLIER[workoutSpeed] ?? 1.0;

  const hours = safeDuration / 3600;
  const calories = met * speedFactor * safeWeight * hours;

  return {
    estimatedCalories: Number(calories.toFixed(2)),
    isEstimate: true,
    formula: 'MET * speedFactor * weightKg * (durationSeconds / 3600)'
  };
}
