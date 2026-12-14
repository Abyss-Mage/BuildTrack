// The company runs on India time (no daylight saving) whatever the server clock is set to
export const istNow = (offsetMs = 0) => new Date(Date.now() + offsetMs + 5.5 * 3600000).toISOString().replace('T', ' ').slice(0, 19);
