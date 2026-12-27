import { degrees } from '../angles';

/** Half the width of the no-go zone, measured from the wind. */
const NO_GO_DEGREES = 40;
export const NO_GO_ANGLE = degrees(NO_GO_DEGREES);

/** Angle off the wind, and speed there as a share of wind speed. */
const CURVE: ReadonlyArray<readonly [angle: number, factor: number]> = [
  [0, 0],
  [NO_GO_DEGREES, 0],
  [50, 0.67],
  [70, 0.87],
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
