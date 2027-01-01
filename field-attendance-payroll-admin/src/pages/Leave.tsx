import { useCallback, useEffect, useState } from 'react';
import { CalendarDays, CheckCircle2, Clock, XCircle } from 'lucide-react';
import { api, errorMessage } from '../lib/api';
import { fmtDateUTC } from '../lib/format';
import { Avatar, Badge, EmptyState, ErrorBanner, Modal, PageHeader, Skeleton, Spinner, useToast } from '../components/ui';

interface LeaveRequest {
  id: number; user_id: number; employee_name: string; employee_code: string;
  leave_type_name: string; leave_type_code: string;
  from_date: string; to_date: string; total_days: number;
  reason: string | null; status: string; created_at: string;
  review_note?: string | null;
}

interface LeaveType { id: number; name: string; code: string; max_days_per_year: number; }

function statusTone(s: string): 'amber'|'lime'|'coral'|'muted' {
  return s === 'pending' ? 'amber' : s === 'approved' ? 'lime' : s === 'rejected' ? 'coral' : 'muted';
}

export default function Leave() {
  const toast = useToast();
  const [requests, setRequests] = useState<LeaveRequest[]>([]);
  const [leaveTypes, setLeaveTypes] = useState<LeaveType[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reviewId, setReviewId] = useState<number | null>(null);
  const [reviewNote, setReviewNote] = useState('');
  const [reviewing, setReviewing] = useState(false);
  const [filterStatus, setFilterStatus] = useState<string>('pending');

  const load = useCallback(async (silent = false) => {
    if (!silent) { setLoading(true); setError(null); }
    try {
      const [lr, lt] = await Promise.all([
        api<{ requests: LeaveRequest[] }>(`/api/leave/requests?status=${filterStatus || ''}`),
        api<{ leave_types: LeaveType[] }>('/api/leave/types'),
      ]);
      setRequests(lr.requests);
      setLeaveTypes(lt.leave_types);
    } catch(err) { if (!silent) setError(errorMessage(err)); }
    finally { if (!silent) setLoading(false); }
  }, [filterStatus]);

  useEffect(() => { load(); }, [load]);

  // Auto-refresh leave requests every 20s.
  useEffect(() => {
    const t = window.setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      void load(true);
    }, 20000);
    return () => window.clearInterval(t);
  }, [load]);

  const review = async (status: 'approved' | 'rejected') => {
    if (!reviewId) return;
    setReviewing(true);
    try {
      await api('/api/leave/review', { method:'PUT', body: JSON.stringify({ id: reviewId, status, note: reviewNote }) });
      toast.push({ tone:'success', title: `Leave ${status}`, message: `Request has been ${status}.` });
      setReviewId(null);
      setReviewNote('');
      load();
    } catch(err) { toast.push({ tone:'error', title:'Error', message: errorMessage(err) }); }
    finally { setReviewing(false); }
  };

  const reviewing_ = requests.find(r => r.id === reviewId);

  const counts = {
    pending:  requests.filter(r => r.status === 'pending').length,
    approved: requests.filter(r => r.status === 'approved').length,
    rejected: requests.filter(r => r.status === 'rejected').length,
  };

  return (
    <div>
      <PageHeader
        eyebrow="HR Management"
        title="Leave Requests"
        subtitle={`${counts.pending} pending approval`}
        actions={
          <div className="flex items-center gap-2">
            {(['all','pending','approved','rejected'] as const).map(s => (
              <button key={s} onClick={() => setFilterStatus(s === 'all' ? '' : s)}
                className={`btn btn-sm ${filterStatus === (s === 'all' ? '' : s) ? 'btn-primary' : 'btn-ghost'}`}>
                {s.charAt(0).toUpperCase() + s.slice(1)}
              </button>
            ))}
          </div>
        }
      />

      {error && <ErrorBanner message={error} onRetry={() => load()} />}

      {/* Leave type summary */}
      <div className="mb-6 grid gap-3 sm:grid-cols-3">
        {leaveTypes.map(lt => (
          <div key={lt.id} className="panel-inset flex items-center justify-between gap-3 px-4 py-3">
            <div>
              <div className="text-sm font-semibold" style={{ color:'#F0F5FF' }}>{lt.name}</div>
              <div className="text-[11px]" style={{ color: '#8AA3C0' }}>{lt.code} · {lt.max_days_per_year} days/year</div>
            </div>
            <CalendarDays className="h-5 w-5" style={{ color:'#3B82F6' }} />
          </div>
        ))}
      </div>

      <div className="panel overflow-hidden">
        {loading ? (
          <div className="p-6 space-y-3">{Array.from({length:5}).map((_,i) => <Skeleton key={i} className="h-16 w-full" />)}</div>
        ) : requests.length === 0 ? (
          <EmptyState icon={<CalendarDays className="h-5 w-5"/>} title="No leave requests" message="All leave requests will appear here." />
        ) : (
          <div className="overflow-x-auto scroll-thin">
            <table className="table-base">
              <thead><tr>
                <th>Employee</th><th>Leave Type</th><th>Duration</th><th>Days</th><th>Status</th><th>Actions</th>
              </tr></thead>
              <tbody>
                {requests.map(r => (
                  <tr key={r.id}>
                    <td>
                      <div className="flex items-center gap-2.5">
                        <Avatar name={r.employee_name} size="sm" />
                        <div>
                          <div className="text-sm font-medium" style={{ color:'#F0F5FF' }}>{r.employee_name}</div>
                          <div className="mono text-[11px]" style={{ color: '#8AA3C0' }}>{r.employee_code}</div>
                        </div>
                      </div>
                    </td>
                    <td><Badge tone="blue">{r.leave_type_code}</Badge> <span className="text-xs" style={{ color:'#8AA3C0' }}>{r.leave_type_name}</span></td>
                    <td><span className="mono text-[12px]" style={{ color:'#C8D8EC' }}>{fmtDateUTC(r.from_date)} → {fmtDateUTC(r.to_date)}</span></td>
                    <td><span className="font-semibold" style={{ color:'#F0F5FF' }}>{r.total_days}d</span></td>
                    <td><Badge tone={statusTone(r.status)}>{r.status}</Badge></td>
                    <td>
                      {r.status === 'pending' && (
                        <button className="btn btn-ghost btn-sm" onClick={() => { setReviewId(r.id); setReviewNote(''); }}>
                          Review
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Review modal */}
      <Modal open={!!reviewId} onClose={() => setReviewId(null)} title="Review Leave Request" maxWidth="max-w-md">
        {reviewing_ && (
          <div className="space-y-4">
            <div className="rounded-xl p-4" style={{ background:'rgba(255,255,255,0.03)', border:'1px solid rgba(255,255,255,0.07)' }}>
              <div className="font-semibold" style={{ color:'#F0F5FF' }}>{reviewing_.employee_name}</div>
              <div className="mt-1 text-sm" style={{ color:'#8AA3C0' }}>{reviewing_.leave_type_name} · {reviewing_.total_days} days</div>
              <div className="mono mt-1 text-[12px]" style={{ color: '#8AA3C0' }}>{fmtDateUTC(reviewing_.from_date)} → {fmtDateUTC(reviewing_.to_date)}</div>
              {reviewing_.reason && <div className="mt-2 text-sm italic" style={{ color:'#8AA3C0' }}>"{reviewing_.reason}"</div>}
            </div>
            <div>
              <label className="label">Review Note (optional)</label>
              <textarea className="field h-20 resize-none" placeholder="Add a note for the employee…" value={reviewNote} onChange={e=>setReviewNote(e.target.value)} />
            </div>
            <div className="flex gap-3">
              <button className="btn btn-success flex-1" onClick={() => review('approved')} disabled={reviewing}>
                {reviewing && <Spinner />} <CheckCircle2 className="h-4 w-4" /> Approve
              </button>
              <button className="btn btn-danger flex-1" onClick={() => review('rejected')} disabled={reviewing}>
                {reviewing && <Spinner />} <XCircle className="h-4 w-4" /> Reject
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
