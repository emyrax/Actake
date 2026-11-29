/**
 * Tactile Haptic Feedback utility for Actake.
 * Uses the standard Web Vibration API (with graceful no-op fallback on unsupported
 * desktop/iOS browsers) to deliver distinct physical patterns for live camera
 * verification, on-chain check-ins, and payout claims.
 */

export type HapticPatternKind =
  | 'tap'
  | 'verify_success'
  | 'verify_retry'
  | 'payout_claimed';

const HAPTIC_PATTERNS: Record<HapticPatternKind, number | number[]> = {
  // Crisp micro-tick (e.g., shutter capture)
  tap: 15,
  // Distinct celebratory double-pulse when live camera proof passes verification
  verify_success: [35, 50, 75],
  // Subtle short nudge when verification asks for a clearer frame
  verify_retry: [25, 40, 25],
  // Ascending triple-pulse ("reward unlocked") when claiming a stake or GeoDrop payout
  payout_claimed: [40, 45, 60, 45, 115],
};

export function isHapticSupported(): boolean {
  return (
    typeof navigator !== 'undefined' &&
    typeof navigator.vibrate === 'function'
  );
}

/**
 * Triggers a physical vibration pattern on supported mobile devices.
 * Safely no-ops on desktop or browsers without Vibration API access.
 */
export function triggerHaptic(kind: HapticPatternKind): boolean {
  try {
    if (!isHapticSupported()) return false;
    return navigator.vibrate(HAPTIC_PATTERNS[kind]);
  } catch {
    return false;
  }
}
