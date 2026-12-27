export const HOURS_IN_DAY = 24;
const DAY_SECONDS = 20 * 60;
/** Late afternoon. */
const CRUISE_BEGINS_AT = 17;

/** The time of day, in hours from 0 up to 24, so many seconds into a cruise. */
export const timeOfDayAt = (time: number) => (CRUISE_BEGINS_AT + (time / DAY_SECONDS) * HOURS_IN_DAY) % HOURS_IN_DAY;
