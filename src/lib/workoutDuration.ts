export const SHORT_WORKOUT_SECONDS = 5 * 60;

export function captureWorkoutDuration(startedAt: string) {
  const endedAt = new Date();
  const elapsed = Math.floor((endedAt.getTime() - Date.parse(startedAt)) / 1000);
  return {
    endedAt: endedAt.toISOString(),
    seconds: Number.isFinite(elapsed) ? Math.max(0, elapsed) : 0,
  };
}

export function parseWorkoutDuration(minutes: string, seconds: string): number | null {
  if (!/^\d*$/.test(minutes) || !/^\d{0,2}$/.test(seconds)) return null;
  const total = Number(minutes) * 60 + Number(seconds);
  return Number(seconds) < 60 && total > 0 && total <= 2_147_483_647 ? total : null;
}
