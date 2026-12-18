/** Shared constants for tracking + geofencing behaviour. */

export const LOCATION_TASK_NAME = 'fieldpulse-shift-location';

/** Socket.io `location:update` cadence. */
export const EMIT_INTERVAL_MS = 30_000;

/** GPS readings less precise than this are rejected before punching on native devices. */
export const MAX_ACCEPTABLE_ACCURACY_M = 40;

/**
 * On web browsers GPS accuracy is always poor (100–1000 m from Wi-Fi/IP).
 * We bypass the accuracy check entirely on web so the banner never fires.
 */
export const MAX_ACCEPTABLE_ACCURACY_WEB_M = 99999;

export const FOREGROUND_WATCH_INTERVAL_MS = 1_000;

export const SHIFT_NOTIFICATION_TITLE = 'Shift Active — Location Tracking Enabled';
export const SHIFT_NOTIFICATION_BODY =
  'Your live location is shared with your supervisor every 30 seconds while you are clocked in.';
export const SHIFT_NOTIFICATION_COLOR = '#1D4ED8';