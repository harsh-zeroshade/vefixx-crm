import { useSyncExternalStore } from 'react';
import { io, type Socket } from 'socket.io-client';
import { authStore } from './authStore';
import { buildUrl, getRuntimeConfig, socketOrigin } from './runtimeConfig';
import { STORAGE_KEYS, storageGet, storageSet } from './storage';
import { makeId } from './format';
import { EMIT_INTERVAL_MS } from './config';

export type SocketConnectionState = 'disconnected' | 'connecting' | 'connected' | 'reconnecting';

export interface PingRecord {
  id: string;
  lat: number;
  lng: number;
  battery: number | null;
  accuracy: number | null;
  isMocked: boolean;
  timestamp: number;
  status: 'queued' | 'sent' | 'acked' | 'failed';
  transport: 'live';
  note?: string;
}

export interface SocketSnapshot {
  state: SocketConnectionState;
  transport: 'live' | 'none';
  url: string;
  pings: PingRecord[];
  queued: number;
  lastEmitAt: number | null;
  lastAckAt: number | null;
  error: string | null;
  serverEvents: { id: string; event: string; at: number; payload: unknown }[];
}

export interface LocationUpdatePayload {
  lat: number;
  lng: number;
  battery: number | null;
  timestamp: number;
  accuracy?: number | null;
  is_mocked?: boolean;
  speed?: number | null;
  heading?: number | null;
}

interface SocketLike {
  connected: boolean;
  connect: () => void;
  disconnect: () => void;
  emit: (event: string, payload: unknown, ack?: (response: unknown) => void) => void;
  on: (event: string, handler: (...args: any[]) => void) => void;
  off: (event: string, handler: (...args: any[]) => void) => void;
}

/* ---------------- snapshot store ---------------- */

let snapshot: SocketSnapshot = {
  state: 'disconnected',
  transport: 'none',
  url: '',
  pings: [],
  queued: 0,
  lastEmitAt: null,
  lastAckAt: null,
  error: null,
  serverEvents: [],
};

const listeners = new Set<() => void>();

function publish(patch: Partial<SocketSnapshot>) {
  snapshot = { ...snapshot, ...patch };
  listeners.forEach((l) => l());
}

export function getSocketSnapshot(): SocketSnapshot {
  return snapshot;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useSocketSnapshot(): SocketSnapshot {
  return useSyncExternalStore(subscribe, getSocketSnapshot, getSocketSnapshot);
}

/* ---------------- queue persistence ---------------- */

let queue: PingRecord[] = [];
let queueLoaded = false;
let lastAttemptAt = 0;

async function loadQueue(): Promise<void> {
  if (queueLoaded) return;
  queueLoaded = true;
  try {
    const raw = await storageGet(STORAGE_KEYS.socketQueue);
    if (raw) {
      const parsed = JSON.parse(raw) as PingRecord[];
      if (Array.isArray(parsed)) queue = parsed.slice(-60);
    }
  } catch {
    queue = [];
  }
  publish({ queued: queue.length });
}

async function persistQueue(): Promise<void> {
  queue = queue.slice(-60);
  await storageSet(STORAGE_KEYS.socketQueue, JSON.stringify(queue));
  publish({ queued: queue.length });
}

/* ---------------- connection lifecycle ---------------- */

let socket: SocketLike | null = null;
let activeToken: string | null = null;
// Hosted serverless APIs (Vercel) do not run a Socket.io server. On those hosts
// we skip the socket handshake and send every ping over HTTPS right away.
let httpOnly = false;

function isServerlessOrigin(origin: string): boolean {
  try {
    const host = new URL(origin).hostname.toLowerCase();
    return (
      host === 'vefixx.com' ||
      host.endsWith('.vefixx.com') ||
      host.endsWith('.vercel.app') ||
      host.endsWith('.onrender.com') ||
      host.endsWith('.trycloudflare.com')
    );
  } catch {
    return /vefixx\.com|vercel\.app|onrender\.com|trycloudflare\.com/i.test(origin);
  }
}

function recordServerEvent(event: string, payload: unknown) {
  publish({
    serverEvents: [
      { id: makeId('evt'), event, at: Date.now(), payload },
      ...snapshot.serverEvents,
    ].slice(0, 15),
  });
}

function updatePing(id: string, patch: Partial<PingRecord>) {
  publish({
    pings: snapshot.pings.map((p) => (p.id === id ? { ...p, ...patch } : p)),
  });
}

/** Sends one ping over HTTPS. Safe to call from a headless background task. */
export async function sendPingHttp(payload: LocationUpdatePayload): Promise<boolean> {
  try {
    const cfg = getRuntimeConfig();
    if (!cfg.baseUrl || !authStore.accessToken) return false;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12_000);
    try {
      const res = await fetch(buildUrl('/api/locations/ping'), {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authStore.accessToken ?? ''}`,
        },
        body: JSON.stringify({
          lat: payload.lat,
          lng: payload.lng,
          battery: payload.battery,
          accuracy: payload.accuracy ?? null,
          is_mocked: payload.is_mocked === true,
          timestamp: payload.timestamp,
        }),
        signal: controller.signal,
      });
      if (!res.ok) return false;
      publish({ lastAckAt: Date.now() });
      return true;
    } finally {
      clearTimeout(timer);
    }
  } catch {
    return false;
  }
}

/** HTTP fallback: stores a ping when the realtime socket is unavailable (e.g. serverless deploy). */
async function sendViaHttp(record: PingRecord): Promise<boolean> {
  const ok = await sendPingHttp({
    lat: record.lat,
    lng: record.lng,
    battery: record.battery,
    accuracy: record.accuracy,
    is_mocked: record.isMocked,
    timestamp: record.timestamp,
  });
  if (!ok) return false;
  updatePing(record.id, { status: 'acked' });
  publish({ lastAckAt: Date.now() });
  return true;
}

function send(record: PingRecord) {
  if (httpOnly || !socket || !socket.connected) return false;

  updatePing(record.id, { status: 'sent' });
  publish({ lastEmitAt: Date.now() });

  const payload: LocationUpdatePayload = {
    lat: record.lat,
    lng: record.lng,
    battery: record.battery,
    timestamp: record.timestamp,
    accuracy: record.accuracy,
    is_mocked: record.isMocked,
  };

  let settled = false;
  const timeout = setTimeout(() => {
    if (settled) return;
    settled = true;
    void sendViaHttp(record).then((ok) => {
      if (!ok) updatePing(record.id, { status: 'failed', note: 'no acknowledgement in 10s' });
    });
  }, 10_000);

  socket.emit('location:update', payload, (response: any) => {
    if (settled) return;
    settled = true;
    clearTimeout(timeout);
    if (response && response.ok === false) {
      updatePing(record.id, { status: 'failed', note: String(response.error ?? 'rejected') });
      return;
    }
    updatePing(record.id, { status: 'acked' });
    publish({ lastAckAt: Date.now() });
  });

  return true;
}

async function flushQueue() {
  if (!queue.length) return;
  if (!httpOnly && !socket?.connected) return;
  const pending = [...queue];
  queue = [];
  await persistQueue();
  pending.forEach((record) => {
    if (httpOnly) {
      updatePing(record.id, { status: 'sent' });
      void sendViaHttp(record).then((ok) => {
        if (!ok) {
          queue.push(record);
          void persistQueue();
        }
      });
    } else {
      send(record);
    }
  });
}

export function connectSocket(): void {
  const config = getRuntimeConfig();
  const token = authStore.accessToken;
  if (!token) return;

  if (httpOnly && activeToken === token) {
    publish({ state: 'connected', transport: 'live' });
    return;
  }
  if (socket && activeToken === token) {
    if (!socket.connected) socket.connect();
    return;
  }

  disconnectSocket();
  activeToken = token;
  void loadQueue();

  const origin = socketOrigin();
  if (!origin) {
    publish({ state: 'disconnected', transport: 'live', error: 'No backend URL configured' });
    return;
  }

  // Serverless hosts answer the REST API only — there is no Socket.io server.
  if (isServerlessOrigin(origin)) {
    httpOnly = true;
    socket = null;
    publish({ state: 'connected', transport: 'live', url: origin, error: null });
    void loadQueue().then(() => flushQueue());
    return;
  }
  httpOnly = false;

  publish({ state: 'connecting', transport: 'live', url: origin, error: null });

  const live: Socket = io(origin, {
    path: config.socketPath || '/socket.io',
    auth: { token },
    transports: ['websocket', 'polling'],
    reconnection: true,
    reconnectionAttempts: Infinity,
    reconnectionDelay: 1000,
    reconnectionDelayMax: 15_000,
    timeout: 10_000,
    forceNew: true,
  });

  socket = live as unknown as SocketLike;

  live.on('connect', () => {
    publish({ state: 'connected', error: null });
    void flushQueue();
  });
  live.on('disconnect', (reason: string) => {
    publish({ state: 'reconnecting', error: `Disconnected: ${reason}` });
  });
  live.on('connect_error', (error: Error) => {
    publish({ state: 'reconnecting', error: error?.message ?? 'Connection failed' });
  });
  live.io.on('reconnect_attempt', () => publish({ state: 'reconnecting' }));

  ['attendance:updated', 'shift:status', 'location:ack', 'notification'].forEach((event) => {
    live.on(event, (payload: unknown) => recordServerEvent(event, payload));
  });
}

export function disconnectSocket(): void {
  httpOnly = false;
  if (socket) {
    try {
      socket.disconnect();
    } catch {
      // ignore
    }
  }
  socket = null;
  activeToken = null;
  publish({ state: 'disconnected' });
}

export function isSocketConnected(): boolean {
  return Boolean(socket?.connected);
}

export type EmitResult = 'sent' | 'queued' | 'throttled';

/**
 * Emits `location:update` to the backend. Called from the background location
 * task every 30s and from the foreground fallback emitter.
 */
export function emitLocationUpdate(
  payload: LocationUpdatePayload,
  options: { force?: boolean } = {}
): EmitResult {
  const now = Date.now();
  if (!options.force && now - lastAttemptAt < EMIT_INTERVAL_MS - 1500) {
    return 'throttled';
  }
  lastAttemptAt = now;

  const record: PingRecord = {
    id: makeId('ping'),
    lat: payload.lat,
    lng: payload.lng,
    battery: payload.battery ?? null,
    accuracy: payload.accuracy ?? null,
    isMocked: Boolean(payload.is_mocked),
    timestamp: payload.timestamp,
    status: 'queued',
    transport: 'live',
  };

  publish({ pings: [record, ...snapshot.pings].slice(0, 25) });

  publish({ lastEmitAt: now });

  if (send(record)) return 'sent';

  // No socket connection: try the HTTP ingestion endpoint.
  updatePing(record.id, { status: 'sent' });
  void sendViaHttp(record).then((ok) => {
    if (!ok) {
      queue.push(record);
      void persistQueue();
    }
  });
  return 'sent';
}

export function resetSocketState(): void {
  queue = [];
  void persistQueue();
  publish({
    pings: [],
    serverEvents: [],
    lastEmitAt: null,
    lastAckAt: null,
    queued: 0,
    error: null,
  });
}