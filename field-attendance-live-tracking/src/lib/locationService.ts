import { Platform } from 'react-native';
import * as Location from 'expo-location';
import * as Battery from 'expo-battery';
import type { LocationFix, PermissionSnapshot, PermissionState } from '../types';
import { FOREGROUND_WATCH_INTERVAL_MS } from './config';

function mapStatus(status?: string | null): PermissionState {
  if (status === 'granted') return 'granted';
  if (status === 'denied') return 'denied';
  if (status === 'undetermined') return 'undetermined';
  return 'unsupported';
}

async function safe<T>(fn: () => Promise<T>): Promise<T | null> {
  try {
    return await fn();
  } catch {
    return null;
  }
}

export async function getPermissionSnapshot(): Promise<PermissionSnapshot> {
  const [camera, foreground, background] = await Promise.all([
    // Load the camera module only when it is needed (keeps headless location tasks light).
    safe(async () => (await import('expo-camera')).Camera.getCameraPermissionsAsync()),
    safe(() => Location.getForegroundPermissionsAsync()),
    Platform.OS === 'web'
      ? Promise.resolve(null)
      : safe(() => Location.getBackgroundPermissionsAsync()),
  ]);

  return {
    camera: mapStatus(camera?.status),
    locationForeground: mapStatus(foreground?.status),
    locationBackground:
      Platform.OS === 'web' ? 'unsupported' : mapStatus(background?.status),
  };
}

export async function requestCameraPermission(): Promise<PermissionState> {
  const result = await safe(async () => (await import('expo-camera')).Camera.requestCameraPermissionsAsync());
  return mapStatus(result?.status);
}

export async function requestForegroundLocationPermission(): Promise<PermissionState> {
  const result = await safe(() => Location.requestForegroundPermissionsAsync());
  return mapStatus(result?.status);
}

export async function requestBackgroundLocationPermission(): Promise<PermissionState> {
  if (Platform.OS === 'web') return 'unsupported';
  const foreground = await safe(() => Location.getForegroundPermissionsAsync());
  if (foreground?.status !== 'granted') {
    const requested = await safe(() => Location.requestForegroundPermissionsAsync());
    if (requested?.status !== 'granted') return 'denied';
  }
  const result = await safe(() => Location.requestBackgroundPermissionsAsync());
  return mapStatus(result?.status);
}

export async function isLocationServicesEnabled(): Promise<boolean> {
  const result = await safe(() => Location.hasServicesEnabledAsync());
  return result ?? true;
}

export function toFix(
  location: Location.LocationObject,
  source: LocationFix['source']
): LocationFix {
  return {
    lat: location.coords.latitude,
    lng: location.coords.longitude,
    accuracy: location.coords.accuracy ?? null,
    altitude: location.coords.altitude ?? null,
    speed: location.coords.speed ?? null,
    heading: location.coords.heading ?? null,
    mocked: location.mocked === true,
    timestamp: location.timestamp || Date.now(),
    source,
  };
}

/**
 * High-accuracy foreground GPS stream.
 * Returns an unsubscribe function.
 */
export async function watchDeviceLocation(
  onFix: (fix: LocationFix) => void,
  onError: (message: string) => void
): Promise<() => void> {
  const subscription = await Location.watchPositionAsync(
    {
      accuracy: Location.Accuracy.High,
      timeInterval: FOREGROUND_WATCH_INTERVAL_MS,
      distanceInterval: 0,
      mayShowUserSettingsDialog: true,
    },
    (location) => onFix(toFix(location, 'device')),
    (error) => onError(String(error ?? 'Location unavailable'))
  );

  return () => {
    try {
      subscription.remove();
    } catch {
      // ignore
    }
  };
}

export async function getCurrentDeviceFix(): Promise<LocationFix | null> {
  const location = await safe(() =>
    Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High })
  );
  return location ? toFix(location, 'device') : null;
}

/** Battery charge as a whole percentage (0-100), or null when unavailable. */
export async function getBatteryPercent(): Promise<number | null> {
  if (Platform.OS === 'web') {
    try {
      const nav = navigator as any;
      if (nav?.getBattery) {
        const battery = await nav.getBattery();
        if (typeof battery?.level === 'number') return Math.round(battery.level * 100);
      }
    } catch {
      // fall through
    }
    return null;
  }

  try {
    const level = await Battery.getBatteryLevelAsync();
    if (typeof level === 'number' && level >= 0) return Math.round(level * 100);
  } catch {
    // ignore
  }
  return null;
}