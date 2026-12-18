import { Platform } from 'react-native';
import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';
import type { LocationFix, TrackingMode } from '../types';
import {
  EMIT_INTERVAL_MS,
  LOCATION_TASK_NAME,
  SHIFT_NOTIFICATION_BODY,
  SHIFT_NOTIFICATION_COLOR,
  SHIFT_NOTIFICATION_TITLE,
} from './config';
import { getBatteryPercent, getPermissionSnapshot } from './locationService';
import { connectSocket, emitLocationUpdate } from './socketService';
import { authStore } from './authStore';

let latestFix: LocationFix | null = null;
let foregroundTimer: ReturnType<typeof setInterval> | null = null;

/** Keeps a module-level copy of the newest fix for the foreground emitter. */
export function setLatestFix(fix: LocationFix | null): void {
  latestFix = fix;
}

export function getLatestFix(): LocationFix | null {
  return latestFix;
}

async function emitFromFix(fix: LocationFix, force = false): Promise<void> {
  const battery = await getBatteryPercent();
  emitLocationUpdate(
    {
      lat: fix.lat,
      lng: fix.lng,
      battery,
      timestamp: fix.timestamp || Date.now(),
      accuracy: fix.accuracy,
      is_mocked: fix.mocked,
      speed: fix.speed,
      heading: fix.heading,
    },
    { force }
  );
}

/**
 * Background location task — must be defined in the top-level scope.
 * Runs every ~30s (Android `timeInterval`, iOS deferred updates) and pushes
 * `location:update` over Socket.io with lat, lng, battery and timestamp.
 */
TaskManager.defineTask(LOCATION_TASK_NAME, async ({ data, error }) => {
  if (error) return;
  const locations = (data as { locations?: Location.LocationObject[] } | undefined)?.locations;
  if (!locations || locations.length === 0) return;

  const newest = locations[locations.length - 1];
  try {
    // Headless safety: make sure the socket exists when the task wakes a cold runtime.
    if (!authStore.isHydrated) await authStore.hydrate();
    if (authStore.accessToken) connectSocket();

    await emitFromFix({
      lat: newest.coords.latitude,
      lng: newest.coords.longitude,
      accuracy: newest.coords.accuracy ?? null,
      altitude: newest.coords.altitude ?? null,
      speed: newest.coords.speed ?? null,
      heading: newest.coords.heading ?? null,
      mocked: newest.mocked === true,
      timestamp: newest.timestamp || Date.now(),
      source: 'device',
    });
  } catch {
    // never throw from a background task
  }
});

function startForegroundEmitter(): void {
  if (foregroundTimer) return;
  void emitFromFixIfAvailable();
  foregroundTimer = setInterval(() => {
    void emitFromFixIfAvailable();
  }, EMIT_INTERVAL_MS);
}

async function emitFromFixIfAvailable(): Promise<void> {
  const fix = latestFix;
  if (!fix) return;
  if (!authStore.accessToken) return;
  await emitFromFix(fix);
}

function stopForegroundEmitter(): void {
  if (foregroundTimer) {
    clearInterval(foregroundTimer);
    foregroundTimer = null;
  }
}

export interface TrackingStartResult {
  ok: boolean;
  mode: TrackingMode;
  warning?: string;
}

/**
 * Starts shift tracking immediately after a successful punch-in.
 * Android shows the persistent foreground-service notification
 * "Shift Active — Location Tracking Enabled".
 */
export async function startShiftTracking(): Promise<TrackingStartResult> {
  connectSocket();

  if (Platform.OS === 'web') {
    startForegroundEmitter();
    return {
      ok: true,
      mode: 'foreground',
      warning:
        'Background location is not available in the browser preview — pings are sent while the app stays open.',
    };
  }

  const permissions = await getPermissionSnapshot();
  if (permissions.locationBackground !== 'granted') {
    startForegroundEmitter();
    return {
      ok: true,
      mode: 'foreground',
      warning:
        'Background location permission is not granted — live tracking only runs while the app is open.',
    };
  }

  try {
    const alreadyRunning = await Location.hasStartedLocationUpdatesAsync(LOCATION_TASK_NAME);
    if (!alreadyRunning) {
      await Location.startLocationUpdatesAsync(LOCATION_TASK_NAME, {
        accuracy: Location.Accuracy.BestForNavigation,
        timeInterval: EMIT_INTERVAL_MS,
        distanceInterval: 0,
        deferredUpdatesInterval: EMIT_INTERVAL_MS,
        deferredUpdatesDistance: 0,
        pausesUpdatesAutomatically: false,
        showsBackgroundLocationIndicator: true,
        activityType: Location.ActivityType.Other,
        foregroundService: {
          notificationTitle: SHIFT_NOTIFICATION_TITLE,
          notificationBody: SHIFT_NOTIFICATION_BODY,
          notificationColor: SHIFT_NOTIFICATION_COLOR,
          killServiceOnDestroy: false,
        },
      });
    }
    stopForegroundEmitter();
    return { ok: true, mode: 'background' };
  } catch (error: any) {
    startForegroundEmitter();
    return {
      ok: true,
      mode: 'foreground',
      warning: `Background tracking could not start (${error?.message ?? 'unknown error'}). Tracking while the app is open.`,
    };
  }
}

/** Stops tracking immediately after punch-out. */
export async function stopShiftTracking(): Promise<void> {
  stopForegroundEmitter();
  if (Platform.OS === 'web') return;
  try {
    const running = await Location.hasStartedLocationUpdatesAsync(LOCATION_TASK_NAME);
    if (running) {
      await Location.stopLocationUpdatesAsync(LOCATION_TASK_NAME);
    }
  } catch {
    // ignore
  }
}

export async function isShiftTrackingRunning(): Promise<boolean> {
  if (Platform.OS === 'web') return foregroundTimer !== null;
  try {
    return await Location.hasStartedLocationUpdatesAsync(LOCATION_TASK_NAME);
  } catch {
    return false;
  }
}

export const SHIFT_NOTIFICATION = {
  title: SHIFT_NOTIFICATION_TITLE,
  body: SHIFT_NOTIFICATION_BODY,
};