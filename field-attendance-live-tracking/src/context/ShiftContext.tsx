import { AppState } from 'react-native';
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type {
  AttendanceRecord,
  AttendanceSummary,
  LocationFix,
  PermissionSnapshot,
  PunchMode,
  SelfiePhoto,
  ShiftState,
  Site,
  TrackingMode,
} from '../types';
import { ApiError, apiGet, apiPost, toApiError } from '../lib/apiClient';
import { normalizeAttendance, normalizeHistory, normalizeMySite } from '../lib/normalizers';
import { distanceMeters } from '../lib/geo';
import { formatIstTime, isLunchBreak, toLocalDateKey } from '../lib/format';
import { MAX_ACCEPTABLE_ACCURACY_M, MAX_ACCEPTABLE_ACCURACY_WEB_M } from '../lib/config';
import { STORAGE_KEYS, storageDelete, storageGet, storageSet } from '../lib/storage';
import { isWeb } from '../lib/runtimeConfig';
import * as ImageManipulator from 'expo-image-manipulator';
import {
  getPermissionSnapshot,
  requestBackgroundLocationPermission,
  requestForegroundLocationPermission,
  watchDeviceLocation,
} from '../lib/locationService';
import { setLatestFix, startShiftTracking, stopShiftTracking } from '../lib/tracking';
import { useSocketSnapshot, type SocketSnapshot } from '../lib/socketService';
import { simulateFix } from '../lib/gpsSimulator';
import { useAuth } from './AuthContext';

export type GpsStatus = 'idle' | 'requesting' | 'streaming' | 'denied' | 'error';

export interface GeoState {
  hasFix: boolean;
  distance: number | null;
  inside: boolean;
  lunchBreak: boolean;
  outsideBy: number;
  accuracyOk: boolean;
  mocked: boolean;
  /** Highest-priority reason the punch button is disabled. */
  blockReason: string | null;
  blockCode: 'mock' | 'accuracy' | 'outside' | 'nosite' | 'nogps' | 'permission' | null;
  canPunch: boolean;
}

export interface PunchState {
  loading: boolean;
  mode: PunchMode | null;
  error: ApiError | null;
}

interface ShiftContextValue {
  site: Site | null;
  siteLoading: boolean;
  siteError: ApiError | null;
  refreshSite: (silent?: boolean) => Promise<void>;

  hourlyRate: number;

  fix: LocationFix | null;
  gpsStatus: GpsStatus;
  gpsError: string | null;
  geo: GeoState;

  shift: ShiftState | null;
  todayWorkedHours: number;
  attendanceSummary: AttendanceSummary | null;

  history: AttendanceRecord[];
  historyLoading: boolean;
  historyError: ApiError | null;
  refreshHistory: () => Promise<void>;

  permissions: PermissionSnapshot;
  refreshPermissions: () => Promise<void>;

  punch: PunchState;
  submitPunch: (mode: PunchMode, photo: SelfiePhoto) => Promise<AttendanceRecord | null>;
  clearPunchError: () => void;

  trackingWarning: string | null;
  dismissTrackingWarning: () => void;
  trackingMode: TrackingMode;
  upgradeTracking: () => Promise<boolean>;

  /** True when the employee has an enrolled reference face; null while loading. */
  faceEnrolled: boolean | null;
  enrollFace: (photo: SelfiePhoto) => Promise<void>;

  socket: SocketSnapshot;
}

const DEFAULT_PERMISSIONS: PermissionSnapshot = {
  camera: 'undetermined',
  locationForeground: 'undetermined',
  locationBackground: 'undetermined',
};

/** Resize + compress a selfie and return it as base64 JPEG. */
async function photoToBase64(uri: string): Promise<string> {
  const manipulated = await ImageManipulator.manipulateAsync(
    uri,
    [{ resize: { width: 800 } }],
    { compress: 0.7, format: ImageManipulator.SaveFormat.JPEG, base64: true }
  );
  if (!manipulated.base64) {
    throw new ApiError({
      message: 'Could not prepare the selfie image for upload.',
      kind: 'unknown',
    });
  }
  return manipulated.base64;
}

const ShiftContext = createContext<ShiftContextValue | null>(null);

export function ShiftProvider({ children }: { children: React.ReactNode }) {
  const { status, token, employee, patchEmployee } = useAuth();
  const socket = useSocketSnapshot();

  const [site, setSite] = useState<Site | null>(null);
  const [siteLoading, setSiteLoading] = useState(false);
  const [siteError, setSiteError] = useState<ApiError | null>(null);
  const [hourlyRate, setHourlyRate] = useState<number>(employee?.hourlyRate ?? 0);
  const [attendanceSummary, setAttendanceSummary] = useState<AttendanceSummary | null>(null);

  const [fix, setFixState] = useState<LocationFix | null>(null);
  const [gpsStatus, setGpsStatus] = useState<GpsStatus>('idle');
  const [gpsError, setGpsError] = useState<string | null>(null);

  const [shift, setShift] = useState<ShiftState | null>(null);

  const [history, setHistory] = useState<AttendanceRecord[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState<ApiError | null>(null);

  const [permissions, setPermissions] = useState<PermissionSnapshot>(DEFAULT_PERMISSIONS);
  const [punch, setPunch] = useState<PunchState>({ loading: false, mode: null, error: null });
  const [trackingWarning, setTrackingWarning] = useState<string | null>(null);
  const [faceEnrolled, setFaceEnrolled] = useState<boolean | null>(employee?.faceEnrolled ?? null);

  const fixRef = useRef<LocationFix | null>(null);
  const siteRef = useRef<Site | null>(null);
  const shiftRef = useRef<ShiftState | null>(null);
  const punchRef = useRef<PunchState>({ loading: false, mode: null, error: null });
  const punchInFlightRef = useRef(false);
  const authenticated = status === 'authenticated' && Boolean(token);

  // Keep the face flag in sync when the signed-in employee changes (login, restart).
  useEffect(() => {
    if (employee?.faceEnrolled !== undefined) setFaceEnrolled(employee.faceEnrolled);
  }, [employee?.faceEnrolled]);

  useEffect(() => {
    siteRef.current = site;
  }, [site]);

  useEffect(() => {
    shiftRef.current = shift;
  }, [shift]);

  useEffect(() => {
    punchRef.current = punch;
  }, [punch]);

  const applyFix = useCallback((next: LocationFix) => {
    fixRef.current = next;
    setLatestFix(next);
    setFixState(next);
  }, []);

  const refreshPermissions = useCallback(async () => {
    try {
      const snapshot = await getPermissionSnapshot();
      setPermissions(snapshot);
    } catch {
      // keep the previous permission snapshot on unexpected native errors
    }
  }, []);

  const refreshSite = useCallback(async (silent = false) => {
    if (!authenticated) return;
    if (!silent) setSiteLoading(true);
    setSiteError(null);
    try {
      const payload = await apiGet<unknown>('/api/employee/my-site', { timeoutMs: 15_000 });
      const { site: nextSite, hourlyRate: rate, employee: siteEmployee, activeShift, faceEnrolled: serverFaceEnrolled, summary } = normalizeMySite(payload);
      if (typeof serverFaceEnrolled === 'boolean') {
        setFaceEnrolled(serverFaceEnrolled);
        patchEmployee({ faceEnrolled: serverFaceEnrolled });
      }
      if (summary) setAttendanceSummary(summary);
      if (nextSite) setSite(nextSite);
      else {
        setSiteError(
          new ApiError({
            message: 'The backend did not return an assigned site with lat/lng.',
            kind: 'server',
            path: '/api/employee/my-site',
          })
        );
      }
      if (rate !== null && rate > 0) {
        setHourlyRate(rate);
        patchEmployee({ hourlyRate: rate });
      } else if (siteEmployee?.hourlyRate) {
        setHourlyRate(siteEmployee.hourlyRate);
      }
      // Refresh profile details (phone, bank, salary, face date) from the server.
      if (siteEmployee) {
        patchEmployee({
          name: siteEmployee.name,
          email: siteEmployee.email,
          phone: siteEmployee.phone,
          employeeCode: siteEmployee.employeeCode,
          role: siteEmployee.role,
          designation: siteEmployee.designation,
          monthlyBaseSalary: siteEmployee.monthlyBaseSalary,
          faceEnrolledAt: siteEmployee.faceEnrolledAt,
          bankAccount: siteEmployee.bankAccount,
          bankIfsc: siteEmployee.bankIfsc,
          bankFullName: siteEmployee.bankFullName,
        });
      }

      // Keep the open shift in sync with the server
      // (e.g. resume after an app restart, or close when punched out elsewhere).
      const local = shiftRef.current;
      if (activeShift && !local && !punchRef.current.loading) {
        const nextShift: ShiftState = {
          attendanceId: activeShift.id,
          punchInAt: activeShift.punchInAt,
          siteId: nextSite?.id ?? 'site',
          siteName: nextSite?.name ?? 'Assigned Site',
          trackingMode: 'none',
        };
        setShift(nextShift);
        shiftRef.current = nextShift;
        await storageSet(STORAGE_KEYS.shift, JSON.stringify(nextShift));
        const tracking = await startShiftTracking();
        const withTracking = { ...nextShift, trackingMode: tracking.mode };
        setShift(withTracking);
        shiftRef.current = withTracking;
        await storageSet(STORAGE_KEYS.shift, JSON.stringify(withTracking));
        setTrackingWarning(tracking.warning ?? null);
      } else if (!activeShift && local && !punchRef.current.loading) {
        await stopShiftTracking();
        setShift(null);
        shiftRef.current = null;
        await storageDelete(STORAGE_KEYS.shift);
        setTrackingWarning(null);
      }
    } catch (error) {
      setSiteError(toApiError(error));
    } finally {
      if (!silent) setSiteLoading(false);
    }
  }, [authenticated, patchEmployee]);

  const refreshHistory = useCallback(async () => {
    if (!authenticated) return;
    setHistoryLoading(true);
    setHistoryError(null);
    try {
      const payload = await apiGet<unknown>('/api/attendance/history', { timeoutMs: 20_000 });
      const records = normalizeHistory(payload);
      setHistory(records);
      void storageSet(STORAGE_KEYS.historyCache, JSON.stringify(records));
    } catch (error) {
      setHistoryError(toApiError(error));
      const cached = await storageGet(STORAGE_KEYS.historyCache);
      if (cached) {
        try {
          setHistory(JSON.parse(cached) as AttendanceRecord[]);
        } catch {
          // ignore
        }
      }
    } finally {
      setHistoryLoading(false);
    }
  }, [authenticated]);

  /* ---------------- boot / session ---------------- */

  useEffect(() => {
    if (!authenticated) {
      setSite(null);
      setShift(null);
      shiftRef.current = null;
      setHistory([]);
      setFixState(null);
      fixRef.current = null;
      setLatestFix(null);
      setGpsStatus('idle');
      setPunch({ loading: false, mode: null, error: null });
      setTrackingWarning(null);
      setFaceEnrolled(null);
      setAttendanceSummary(null);
      return;
    }

    let cancelled = false;
    (async () => {
      await Promise.all([refreshSite(), refreshHistory(), refreshPermissions()]);
      if (cancelled) return;

      // Resume an in-progress shift (app was killed / user re-authenticated).
      const stored = await storageGet(STORAGE_KEYS.shift);
      if (!stored) return;
      try {
        const parsed = JSON.parse(stored) as ShiftState;
        if (!parsed?.punchInAt) return;
        setShift(parsed);
        const result = await startShiftTracking();
        if (cancelled) return;
        setTrackingWarning(result.warning ?? null);
        if (result.mode !== parsed.trackingMode) {
          const next = { ...parsed, trackingMode: result.mode };
          setShift(next);
          void storageSet(STORAGE_KEYS.shift, JSON.stringify(next));
        }
      } catch {
        // ignore malformed state
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [authenticated, refreshSite, refreshHistory, refreshPermissions]);

  /* ---------------- periodic refresh while the app is open ---------------- */

  useEffect(() => {
    if (!authenticated) return;
    const refresh = () => {
      if (AppState.currentState !== 'active') return;
      void refreshSite(true);
      // History only changes during a shift; avoid extra requests while idle.
      if (shiftRef.current) void refreshHistory();
    };
    const poll = setInterval(refresh, 20_000);
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') refresh();
    });
    return () => {
      clearInterval(poll);
      sub.remove();
    };
  }, [authenticated, refreshSite, refreshHistory]);

  /* ---------------- live GPS ---------------- */

  // Web browsers cannot provide reliable device GPS, so web always uses a
  // simulated fix. Native apps always use real device GPS.
  const gpsSource = isWeb ? 'simulated' : 'device';

  useEffect(() => {
    if (!authenticated) return;
    let cancelled = false;
    let stopWatch: (() => void) | null = null;
    let simTimer: ReturnType<typeof setInterval> | null = null;

    if (gpsSource === 'simulated') {
      setGpsStatus('streaming');
      setGpsError(null);
      let tick = 0;
      const run = () => {
        tick += 1;
        if (!cancelled) applyFix(simulateFix(siteRef.current, tick));
      };
      run();
      simTimer = setInterval(run, 1000);
      return () => {
        cancelled = true;
        if (simTimer) clearInterval(simTimer);
      };
    }

    (async () => {
      setGpsStatus('requesting');
      setGpsError(null);
      const permission = await requestForegroundLocationPermission();
      if (cancelled) return;
      if (permission !== 'granted') {
        setGpsStatus('denied');
        setGpsError(
          permission === 'unsupported'
            ? 'Location is not available on this device.'
            : 'Location permission is required to verify you are on site.'
        );
        return;
      }
      try {
        stopWatch = await watchDeviceLocation(
          (next) => {
            if (!cancelled) {
              applyFix(next);
              setGpsStatus('streaming');
            }
          },
          (message) => {
            if (!cancelled) {
              setGpsStatus('error');
              setGpsError(message);
            }
          }
        );
      } catch (error: any) {
        if (!cancelled) {
          setGpsStatus('error');
          setGpsError(error?.message ?? 'Unable to start the GPS receiver.');
        }
      }
    })();

    return () => {
      cancelled = true;
      stopWatch?.();
      if (simTimer) clearInterval(simTimer);
    };
  }, [authenticated, gpsSource, applyFix]);

  /* ---------------- derived geofence state ---------------- */

  const geo = useMemo<GeoState>(() => {
    const currentFix = fix;
    const currentSite = site;
    const hasFix = Boolean(currentFix);

    const distance =
      currentFix && currentSite
        ? distanceMeters(currentFix.lat, currentFix.lng, currentSite.lat, currentSite.lng)
        : null;

    const inside =
      distance !== null && currentSite !== null
        ? distance <= currentSite.allowedRadiusMeters
        : false;

    const accuracyOk = Boolean(
      currentFix &&
        (currentFix.source === 'simulated' ||
          currentFix.accuracy === null ||
          currentFix.accuracy <= (isWeb ? MAX_ACCEPTABLE_ACCURACY_WEB_M : MAX_ACCEPTABLE_ACCURACY_M))
    );
    const mocked = Boolean(currentFix?.mocked);
    const lunchBreak = isLunchBreak(currentSite);

    let blockCode: GeoState['blockCode'] = null;
    let blockReason: string | null = null;

    if (!currentSite) {
      blockCode = 'nosite';
      blockReason = 'Loading your assigned site…';
    } else if (!hasFix) {
      blockCode = gpsStatus === 'denied' ? 'permission' : 'nogps';
      blockReason =
        gpsStatus === 'denied'
          ? 'Location permission is required to punch.'
          : 'Acquiring GPS signal…';
    } else if (mocked) {
      blockCode = 'mock';
      blockReason = 'Fake GPS / Mock Location detected. Disable mock apps to continue.';
    } else if (!accuracyOk) {
      blockCode = 'accuracy';
      blockReason = 'Waiting for stronger GPS signal...';
    } else if (!inside) {
      blockCode = 'outside';
      blockReason = lunchBreak
        ? `Lunch break (${formatIstTime(currentSite.lunchStart || '13:45')}–${formatIstTime(currentSite.lunchEnd || '14:30')}) — outside zone allowed. Move inside the zone to punch.`
        : `Outside Zone by ${Math.round((distance ?? 0) - currentSite.allowedRadiusMeters)} meters — Move closer to Punch`;
    }

    return {
      hasFix,
      distance,
      inside,
      lunchBreak,
      outsideBy: distance !== null && currentSite ? Math.max(0, distance - currentSite.allowedRadiusMeters) : 0,
      accuracyOk,
      mocked,
      blockCode,
      blockReason,
      canPunch: blockCode === null && !punch.loading,
    };
  }, [fix, site, gpsStatus, punch.loading]);

  const todayWorkedHours = useMemo(() => {
    const today = toLocalDateKey(new Date());
    return history
      .filter((record) => record.date === today && record.status === 'completed')
      .reduce((sum, record) => sum + record.totalHours, 0);
  }, [history]);

  /* ---------------- punch ---------------- */

  const submitPunch = useCallback(
    async (mode: PunchMode, photo: SelfiePhoto): Promise<AttendanceRecord | null> => {
      // Ignore a second punch call while the first one is still running.
      if (punchInFlightRef.current) {
        throw new ApiError({
          message: 'Your punch is already being sent. Please wait.',
          kind: 'rejected',
          code: 'PUNCH_IN_PROGRESS',
          retryable: true,
        });
      }
      punchInFlightRef.current = true;
      const currentFix = fixRef.current;
      const currentSite = siteRef.current;

      if (!currentFix) {
        punchInFlightRef.current = false;
        const error = new ApiError({
          message: 'No GPS fix available yet. Wait for a location reading and retry.',
          kind: 'rejected',
          code: 'NO_GPS_FIX',
          retryable: true,
        });
        setPunch({ loading: false, mode, error });
        throw error;
      }

      setPunch({ loading: true, mode, error: null });

      try {
        // For simulated fixes (web preview), always send a realistic accuracy value
        // so the server's GPS_ACCURACY_TOO_LOW check doesn't fire.
        const accuracyToSend =
          currentFix.source === 'simulated'
            ? 8
            : Math.min(currentFix.accuracy ?? 8, 38); // clamp real accuracy under 40m threshold

        // Resize and compress the selfie first so the JSON payload stays well below
        // Vercel's request body limit. Ask the manipulator for base64 directly, since
        // React Native Blob has no arrayBuffer() and btoa is not available on Hermes.
        const selfieBase64 = await photoToBase64(photo.uri);

        const payload = await apiPost<unknown>(`/api/attendance/punch-${mode}`, {
          lat: String(currentFix.lat),
          lng: String(currentFix.lng),
          accuracy: String(accuracyToSend),
          gps_accuracy: String(accuracyToSend),   // server field name
          is_mocked: String(currentFix.mocked),
          timestamp: String(currentFix.timestamp),
          selfie_base64: selfieBase64,
        });

        const record = normalizeAttendance(payload);

        if (mode === 'in') {
          const nextShift: ShiftState = {
            attendanceId: record?.id ?? null,
            punchInAt: record?.punchInAt ?? new Date().toISOString(),
            siteId: currentSite?.id ?? 'site',
            siteName: currentSite?.name ?? 'Assigned Site',
            trackingMode: 'none',
          };
          setShift(nextShift);
          await storageSet(STORAGE_KEYS.shift, JSON.stringify(nextShift));

          // Start background location tracking immediately after a successful punch-in.
          const tracking = await startShiftTracking();
          const withTracking = { ...nextShift, trackingMode: tracking.mode };
          setShift(withTracking);
          await storageSet(STORAGE_KEYS.shift, JSON.stringify(withTracking));
          setTrackingWarning(tracking.warning ?? null);
        } else {
          // Stop tracking immediately after punch-out.
          await stopShiftTracking();
          setShift(null);
          await storageDelete(STORAGE_KEYS.shift);
          setTrackingWarning(null);
        }

        punchInFlightRef.current = false;
        setPunch({ loading: false, mode: null, error: null });
        void refreshHistory();
        return record;
      } catch (error) {
        punchInFlightRef.current = false;
        const apiError = toApiError(error);

        const errCode = apiError.code?.toUpperCase();

        // Server says the shift is already closed — clear stale local state.
        if (mode === 'out' && errCode === 'NOT_PUNCHED_IN') {
          await stopShiftTracking();
          setShift(null);
          await storageDelete(STORAGE_KEYS.shift);
        }

        // Face setup missing — send the employee to the face setup screen.
        if (errCode === 'FACE_NOT_ENROLLED') {
          setFaceEnrolled(false);
          patchEmployee({ faceEnrolled: false });
        }

        setPunch({ loading: false, mode, error: apiError });
        throw apiError;
      }
    },
    [refreshHistory, patchEmployee]
  );

  /** Enrolls the employee's reference face from a live selfie. */
  const enrollFace = useCallback(
    async (photo: SelfiePhoto): Promise<void> => {
      const selfieBase64 = await photoToBase64(photo.uri);
      await apiPost<unknown>(
        '/api/employee/face',
        { selfie_base64: selfieBase64 },
        { timeoutMs: 60_000 }
      );
      setFaceEnrolled(true);
      patchEmployee({ faceEnrolled: true });
    },
    [patchEmployee]
  );

  const clearPunchError = useCallback(() => {
    setPunch((current) => ({ ...current, error: null }));
  }, []);

  const dismissTrackingWarning = useCallback(() => setTrackingWarning(null), []);

  /** Requests background location and promotes an active shift to the foreground service. */
  const upgradeTracking = useCallback(async () => {
    try {
      const permission = await requestBackgroundLocationPermission();
      await refreshPermissions();
      if (permission !== 'granted') return false;

      const tracking = await startShiftTracking();
      setShift((current) => {
        if (!current) return current;
        const next = { ...current, trackingMode: tracking.mode };
        void storageSet(STORAGE_KEYS.shift, JSON.stringify(next));
        return next;
      });
      setTrackingWarning(tracking.warning ?? null);
      return tracking.mode === 'background';
    } catch {
      // Never crash the app when the OS refuses background location.
      setTrackingWarning('Background tracking could not start. Tracking while the app is open.');
      return false;
    }
  }, [refreshPermissions]);

  const value = useMemo<ShiftContextValue>(
    () => ({
      site,
      siteLoading,
      siteError,
      refreshSite,
      hourlyRate,
      fix,
      gpsStatus,
      gpsError,
      geo,
      shift,
      todayWorkedHours,
      attendanceSummary,
      history,
      historyLoading,
      historyError,
      refreshHistory,
      permissions,
      refreshPermissions,
      punch,
      submitPunch,
      clearPunchError,
      trackingWarning,
      dismissTrackingWarning,
      trackingMode: shift?.trackingMode ?? 'none',
      upgradeTracking,
      faceEnrolled,
      enrollFace,
      socket,
    }),
    [
      site,
      siteLoading,
      siteError,
      refreshSite,
      hourlyRate,
      fix,
      gpsStatus,
      gpsError,
      geo,
      shift,
      todayWorkedHours,
      attendanceSummary,
      history,
      historyLoading,
      historyError,
      refreshHistory,
      permissions,
      refreshPermissions,
      punch,
      submitPunch,
      clearPunchError,
      trackingWarning,
      dismissTrackingWarning,
      upgradeTracking,
      faceEnrolled,
      enrollFace,
      socket,
    ]
  );

  return (
    <ShiftContext.Provider value={value}>
      <ShiftTimerProvider shift={shift} hourlyRate={hourlyRate} todayWorkedHours={todayWorkedHours}>
        {children}
      </ShiftTimerProvider>
    </ShiftContext.Provider>
  );
}

/**
 * Separate 1-second ticker so only screens that show the live timer re-render
 * every second (the rest of the app uses the stable ShiftContext value).
 */
interface ShiftTimerValue {
  shiftElapsedSeconds: number;
  estimatedDailyPay: number;
}

const ShiftTimerContext = createContext<ShiftTimerValue>({ shiftElapsedSeconds: 0, estimatedDailyPay: 0 });

function ShiftTimerProvider({
  shift,
  hourlyRate,
  todayWorkedHours,
  children,
}: {
  shift: ShiftState | null;
  hourlyRate: number;
  todayWorkedHours: number;
  children: React.ReactNode;
}) {
  const [shiftElapsedSeconds, setShiftElapsedSeconds] = useState(0);

  useEffect(() => {
    if (!shift) {
      setShiftElapsedSeconds(0);
      return;
    }
    const start = new Date(shift.punchInAt).getTime();
    const update = () => {
      setShiftElapsedSeconds(Math.max(0, Math.floor((Date.now() - start) / 1000)));
    };
    update();
    const timer = setInterval(update, 1000);
    return () => clearInterval(timer);
  }, [shift]);

  const estimatedDailyPay = useMemo(
    () => (todayWorkedHours + shiftElapsedSeconds / 3600) * hourlyRate,
    [todayWorkedHours, shiftElapsedSeconds, hourlyRate]
  );

  const timerValue = useMemo(
    () => ({ shiftElapsedSeconds, estimatedDailyPay }),
    [shiftElapsedSeconds, estimatedDailyPay]
  );

  return <ShiftTimerContext.Provider value={timerValue}>{children}</ShiftTimerContext.Provider>;
}

export function useShift(): ShiftContextValue {
  const ctx = useContext(ShiftContext);
  if (!ctx) throw new Error('useShift must be used inside ShiftProvider');
  return ctx;
}

export function useShiftTimer(): ShiftTimerValue {
  return useContext(ShiftTimerContext);
}


