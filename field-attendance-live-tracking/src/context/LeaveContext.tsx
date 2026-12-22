import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import type { LeaveApplication, LeaveBalance, LeaveType } from '../types';
import { ApiError, apiGet, apiPost, toApiError } from '../lib/apiClient';
import { useAuth } from './AuthContext';

// ─── Normalizers ─────────────────────────────────────────────────────────────

function normalizeLeaveStatus(raw: unknown): LeaveApplication['status'] {
  const s = String(raw ?? '').toLowerCase();
  if (s === 'approved') return 'approved';
  if (s === 'rejected') return 'rejected';
  if (s === 'cancelled') return 'cancelled';
  return 'pending';
}

function normalizeLeaveType(raw: unknown): LeaveType {
  const s = String(raw ?? '').toLowerCase();
  if (s === 'sick') return 'sick';
  if (s === 'casual') return 'casual';
  if (s === 'earned' || s === 'privilege' || s === 'pl') return 'earned';
  if (s === 'unpaid' || s === 'lwp') return 'unpaid';
  return 'other';
}

function pick(obj: unknown, keys: string[]): unknown {
  if (typeof obj !== 'object' || obj === null) return undefined;
  for (const key of keys) {
    const v = (obj as Record<string, unknown>)[key];
    if (v !== undefined && v !== null) return v;
  }
  return undefined;
}

function unwrap(payload: unknown): unknown {
  if (typeof payload !== 'object' || payload === null) return payload;
  const v = (payload as Record<string, unknown>);
  return v['data'] ?? v['result'] ?? v['response'] ?? payload;
}

function normalizeLeave(raw: unknown): LeaveApplication | null {
  const r = unwrap(raw);
  if (typeof r !== 'object' || r === null) return null;

  const startDate = pick(r, ['start_date', 'startDate', 'from_date', 'fromDate', 'leave_start']);
  const endDate = pick(r, ['end_date', 'endDate', 'to_date', 'toDate', 'leave_end']);
  if (!startDate || !endDate) return null;

  const appliedRaw = pick(r, ['created_at', 'createdAt', 'applied_at', 'appliedAt', 'applied_on']);
  const appliedAt = appliedRaw ? new Date(String(appliedRaw)).toISOString() : new Date().toISOString();

  const reviewedRaw = pick(r, ['updated_at', 'updatedAt', 'reviewed_at', 'reviewedAt', 'approved_at', 'rejected_at']);
  const reviewedAt = reviewedRaw ? new Date(String(reviewedRaw)).toISOString() : null;

  const daysRaw = pick(r, ['total_days', 'totalDays', 'days', 'num_days', 'numDays', 'no_of_days']);
  let totalDays = daysRaw != null ? Number(daysRaw) : 0;
  if (!totalDays || isNaN(totalDays)) {
    // Calculate from dates if not provided
    const diff =
      (new Date(String(endDate)).getTime() - new Date(String(startDate)).getTime()) /
      86_400_000;
    totalDays = Math.max(1, Math.round(diff) + 1);
  }

  return {
    id: String(pick(r, ['id', '_id', 'leave_id', 'leaveId']) ?? `leave_${Date.now()}`),
    leaveType: normalizeLeaveType(pick(r, ['leave_type', 'leaveType', 'type'])),
    startDate: String(startDate).slice(0, 10),
    endDate: String(endDate).slice(0, 10),
    totalDays,
    reason: String(pick(r, ['reason', 'description', 'remarks', 'note']) ?? ''),
    status: normalizeLeaveStatus(pick(r, ['status', 'leave_status', 'leaveStatus'])),
    appliedAt,
    reviewedAt: reviewedAt ?? null,
    reviewerNote: String(pick(r, ['reviewer_note', 'reviewerNote', 'admin_note', 'comments', 'rejection_reason']) ?? '') || null,
  };
}

function normalizeLeaveBalance(raw: unknown): LeaveBalance {
  const root = unwrap(raw);
  const b = (key: string[]) => {
    const v = pick(root, key);
    return v != null ? Number(v) : 0;
  };
  return {
    sick: b(['sick', 'sick_leave', 'sickLeave', 'sl']),
    casual: b(['casual', 'casual_leave', 'casualLeave', 'cl']),
    earned: b(['earned', 'privilege', 'pl', 'earned_leave', 'earnedLeave']),
  };
}

function normalizeLeaveList(payload: unknown): LeaveApplication[] {
  const root = unwrap(payload);
  const list =
    (Array.isArray(root) ? root : undefined) ??
    pick(root, ['leaves', 'applications', 'records', 'items', 'data', 'results', 'list']);
  if (!Array.isArray(list)) return [];
  return list
    .map((item) => normalizeLeave(item))
    .filter((item): item is LeaveApplication => item !== null)
    .sort((a, b) => (a.appliedAt < b.appliedAt ? 1 : -1));
}

// ─── Context ──────────────────────────────────────────────────────────────────

export interface ApplyLeaveInput {
  leaveType: LeaveType;
  startDate: string; // YYYY-MM-DD
  endDate: string;   // YYYY-MM-DD
  reason: string;
}

interface LeaveContextValue {
  leaves: LeaveApplication[];
  leavesLoading: boolean;
  leavesError: ApiError | null;
  refreshLeaves: () => Promise<void>;

  balance: LeaveBalance | null;
  balanceLoading: boolean;

  applyLeave: (input: ApplyLeaveInput) => Promise<LeaveApplication>;
  cancelLeave: (id: string) => Promise<void>;

  applyLoading: boolean;
  applyError: ApiError | null;
  clearApplyError: () => void;
}

const LeaveContext = createContext<LeaveContextValue | null>(null);

export function LeaveProvider({ children }: { children: React.ReactNode }) {
  const { status } = useAuth();
  const authenticated = status === 'authenticated';

  const [leaves, setLeaves] = useState<LeaveApplication[]>([]);
  const [leavesLoading, setLeavesLoading] = useState(false);
  const [leavesError, setLeavesError] = useState<ApiError | null>(null);

  const [balance, setBalance] = useState<LeaveBalance | null>(null);
  const [balanceLoading, setBalanceLoading] = useState(false);

  const [applyLoading, setApplyLoading] = useState(false);
  const [applyError, setApplyError] = useState<ApiError | null>(null);

  const refreshLeaves = useCallback(async () => {
    if (!authenticated) return;
    setLeavesLoading(true);
    setLeavesError(null);
    try {
      const payload = await apiGet<unknown>('/api/leaves', { timeoutMs: 20_000 });
      setLeaves(normalizeLeaveList(payload));
    } catch (error) {
      setLeavesError(toApiError(error));
    } finally {
      setLeavesLoading(false);
    }
  }, [authenticated]);

  const refreshBalance = useCallback(async () => {
    if (!authenticated) return;
    setBalanceLoading(true);
    try {
      const payload = await apiGet<unknown>('/api/leaves/balance', { timeoutMs: 15_000 });
      setBalance(normalizeLeaveBalance(payload));
    } catch {
      // Balance is optional — don't surface as an error
    } finally {
      setBalanceLoading(false);
    }
  }, [authenticated]);

  useEffect(() => {
    if (!authenticated) {
      setLeaves([]);
      setBalance(null);
      setApplyError(null);
      return;
    }
    void refreshLeaves();
    void refreshBalance();
  }, [authenticated, refreshLeaves, refreshBalance]);

  const applyLeave = useCallback(
    async (input: ApplyLeaveInput): Promise<LeaveApplication> => {
      setApplyLoading(true);
      setApplyError(null);
      try {
        const payload = await apiPost<unknown>('/api/leaves', {
          leave_type: input.leaveType,
          leaveType: input.leaveType,
          start_date: input.startDate,
          startDate: input.startDate,
          end_date: input.endDate,
          endDate: input.endDate,
          reason: input.reason,
        });

        // Try to parse the returned application; fall back to a local object
        const applied = normalizeLeave(payload) ?? {
          id: `leave_${Date.now()}`,
          leaveType: input.leaveType,
          startDate: input.startDate,
          endDate: input.endDate,
          totalDays:
            Math.max(
              1,
              Math.round(
                (new Date(input.endDate).getTime() - new Date(input.startDate).getTime()) /
                  86_400_000
              ) + 1
            ),
          reason: input.reason,
          status: 'pending' as const,
          appliedAt: new Date().toISOString(),
          reviewedAt: null,
          reviewerNote: null,
        };

        setLeaves((prev) => [applied, ...prev]);
        void refreshBalance();
        return applied;
      } catch (error) {
        const err = toApiError(error);
        setApplyError(err);
        throw err;
      } finally {
        setApplyLoading(false);
      }
    },
    [refreshBalance]
  );

  const cancelLeave = useCallback(async (id: string) => {
    try {
      await apiPost<unknown>(`/api/leaves/${id}/cancel`, {});
      setLeaves((prev) =>
        prev.map((l) => (l.id === id ? { ...l, status: 'cancelled' as const } : l))
      );
      void refreshBalance();
    } catch (error) {
      throw toApiError(error);
    }
  }, [refreshBalance]);

  const clearApplyError = useCallback(() => setApplyError(null), []);

  const value = useMemo<LeaveContextValue>(
    () => ({
      leaves,
      leavesLoading,
      leavesError,
      refreshLeaves,
      balance,
      balanceLoading,
      applyLeave,
      cancelLeave,
      applyLoading,
      applyError,
      clearApplyError,
    }),
    [
      leaves,
      leavesLoading,
      leavesError,
      refreshLeaves,
      balance,
      balanceLoading,
      applyLeave,
      cancelLeave,
      applyLoading,
      applyError,
      clearApplyError,
    ]
  );

  return <LeaveContext.Provider value={value}>{children}</LeaveContext.Provider>;
}

export function useLeave(): LeaveContextValue {
  const ctx = useContext(LeaveContext);
  if (!ctx) throw new Error('useLeave must be used inside LeaveProvider');
  return ctx;
}
