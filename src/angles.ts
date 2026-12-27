export const toDegrees = (radians: number) => (radians * 180) / Math.PI;

export const degrees = (n: number) => (n * Math.PI) / 180;

export const clamp = (n: number, low: number, high: number) => Math.min(high, Math.max(low, n));

/** The same angle between -π and π. */
export const wrapAngle = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));
