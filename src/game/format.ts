/** Timer and leaderboard share one tenth-of-a-second resolution. */
export function quantizeTenths(ms: number): number {
  if (!Number.isFinite(ms) || ms <= 0) return 0;
  return Math.floor(ms / 100) * 100;
}

export function formatTime(ms: number): string {
  const totalTenths = Math.floor(quantizeTenths(ms) / 100);
  const tenths = totalTenths % 10;
  const totalSeconds = Math.floor(totalTenths / 10);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  if (minutes > 0) {
    return `${minutes}:${seconds.toString().padStart(2, '0')}.${tenths}`;
  }
  return `${totalSeconds}.${tenths}`;
}
