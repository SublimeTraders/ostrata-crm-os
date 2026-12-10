/** Client-safe Free seat pool defaults (no server imports). */

export const DEFAULT_FREE_SEAT_POOL_SIZE = 3;
export const FREE_SEAT_POOL_SIZE_MIN = 1;
export const FREE_SEAT_POOL_SIZE_MAX = 50;

export function clampFreeSeatPoolSize(value: number): number {
  if (!Number.isFinite(value)) {
    return DEFAULT_FREE_SEAT_POOL_SIZE;
  }
  return Math.min(
    FREE_SEAT_POOL_SIZE_MAX,
    Math.max(FREE_SEAT_POOL_SIZE_MIN, Math.round(value)),
  );
}
