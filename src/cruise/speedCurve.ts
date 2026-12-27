import { degrees } from '../angles';

/** Angle off the wind, and speed there as a share of wind speed. Nothing up to 40° is the no-go zone. */
const CURVE: ReadonlyArray<readonly [angle: number, factor: number]> = [
  [0, 0],
  [40, 0],
  [50, 0.5],
  [70, 0.85],
  [100, 1],
  [120, 1],
  [150, 0.75],
  [180, 0.6],
].map(([angle, factor]) => [degrees(angle!), factor!] as const);

/** Speed with the sail fully in, as a share of wind speed, for an angle off the wind between 0 and π. */
export function speedFactor(angleOffWind: number): number {
  const next = CURVE.findIndex(([angle]) => angle >= angleOffWind);
  if (next <= 0) return CURVE.at(next)![1];
  const [fromAngle, fromFactor] = CURVE[next - 1]!;
  const [toAngle, toFactor] = CURVE[next]!;
  return fromFactor + ((toFactor - fromFactor) * (angleOffWind - fromAngle)) / (toAngle - fromAngle);
}
