// Streaks and daily limits turn over at midnight in India (no daylight saving)
const INDIA_OFFSET_MS = 5.5 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

/** Which day it is in India, as a number that goes up by one each midnight. */
export const indiaDay = (date: Date): number =>
  Math.floor((date.getTime() + INDIA_OFFSET_MS) / DAY_MS);

export const startOfIndiaDay = (date: Date): Date =>
  new Date(indiaDay(date) * DAY_MS - INDIA_OFFSET_MS);
