export const toDegrees = (radians: number) => (radians * 180) / Math.PI;

export const degrees = (n: number) => (n * Math.PI) / 180;

export const clamp = (n: number, low: number, high: number) => Math.min(high, Math.max(low, n));

/** Goes from 0 to 1 as `t` does, starting and ending gently. */
export const smooth = (t: number) => clamp(t, 0, 1) ** 2 * (3 - 2 * clamp(t, 0, 1));

/** How much of the way to a goal to go in this many seconds, to near it smoothly over about `over` seconds. */
export const easing = (seconds: number, over: number) => 1 - Math.exp(-seconds / over);

/** The same angle between -π and π. */
export const wrapAngle = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));
