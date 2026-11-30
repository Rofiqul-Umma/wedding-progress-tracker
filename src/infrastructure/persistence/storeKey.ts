/** localStorage key for the persisted plan (unchanged from the legacy app). */
export const STORE_KEY = 'evermore.v2';

/** Flag indicating the active plan spilled over into IndexedDB due to localStorage quota. */
export const OVERFLOW_KEY = `${STORE_KEY}.overflow`;
