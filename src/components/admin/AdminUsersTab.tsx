import { useCallback, useEffect, useMemo, useState } from 'react';
import { Ban, CheckCircle2, RefreshCw, Search, ShieldCheck, UserCheck, XCircle } from 'lucide-react';
import { ADMIN_ROLES, getAdminRoleDef, type AdminRoleId } from '../../shared/adminControlTypes';
import {
  assignAdminRole,
  listAllUsersForAdmin,
  listTeacherVerifications,
  reviewTeacherVerification,
  revokeAdminRole,
  setAccountStatus,
  type ActorInfo,
  type AdminUserSummary,
  type TeacherVerificationRecord,
} from '../../lib/adminControlDb';
import { listCommunityReportsAdmin, type CommunityReportRecord } from '../../lib/communityDb';
import { ConfirmActionDialog } from './ConfirmActionDialog';

interface AdminUsersTabProps {
  actor: ActorInfo;
  canManageRoles: boolean;
  canSuspend: boolean;
  canVerifyTeachers: boolean;
}

export function AdminUsersTab({
  actor,
  canManageRoles,
  canSuspend,
  canVerifyTeachers,
}: AdminUsersTabProps) {
  const [subTab, setSubTab] = useState<'directory' | 'teachers' | 'reported'>('directory');
  const [users, setUsers] = useState<AdminUserSummary[]>([]);
  const [verifications, setVerifications] = useState<TeacherVerificationRecord[]>([]);
  const [reports, setReports] = useState<CommunityReportRecord[]>([]);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Dialog states
  const [statusTarget, setStatusTarget] = useState<{
    user: AdminUserSummary;
    nextStatus: 'active' | 'suspended' | 'warned';
  } | null>(null);
  const [roleTarget, setRoleTarget] = useState<{
    user: AdminUserSummary;
    nextRole: AdminRoleId | 'none';
  } | null>(null);
  const [reviewTarget, setReviewTarget] = useState<{
    req: TeacherVerificationRecord;
    decision: 'approved' | 'rejected';
  } | null>(null);
  const [busy, setBusy] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [u, v, r] = await Promise.all([
        listAllUsersForAdmin(),
        listTeacherVerifications().catch(() => []),
        listCommunityReportsAdmin().catch(() => []),
      ]);
      setUsers(u);
      setVerifications(v);
      setReports(r.filter((item) => item.targetType === 'profile' || item.targetUserId));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load user directory.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter((u) => {
      if (roleFilter !== 'all' && u.role !== roleFilter && u.adminRole !== roleFilter) return false;
      if (statusFilter !== 'all' && u.accountStatus !== statusFilter) return false;
      if (!q) return true;
      return (
        u.displayName.toLowerCase().includes(q) ||
        (u.schoolName || '').toLowerCase().includes(q) ||
        u.classLevel.toLowerCase().includes(q) ||
        u.uid.toLowerCase().includes(q)
      );
    });
  }, [users, search, roleFilter, statusFilter]);

  const pendingCount = verifications.filter((v) => v.status === 'pending').length;

  async function handleConfirmStatus(reason: string) {
    if (!statusTarget) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await setAccountStatus(
        statusTarget.user.uid,
        statusTarget.user.displayName,
        statusTarget.nextStatus,
        reason,
        actor
      );
      setNotice(`Updated ${statusTarget.user.displayName}'s standing to ${statusTarget.nextStatus}.`);
      setStatusTarget(null);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update account standing.');
    } finally {
      setBusy(false);
    }
  }

  async function handleConfirmRole(note: string) {
    if (!roleTarget) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      if (roleTarget.nextRole === 'none') {
        await revokeAdminRole(roleTarget.user.uid, roleTarget.user.displayName, actor);
        setNotice(`Revoked admin role from ${roleTarget.user.displayName}.`);
      } else {
        await assignAdminRole(
          roleTarget.user.uid,
          roleTarget.user.displayName,
          roleTarget.nextRole,
          note,
          actor
        );
        setNotice(
          `Assigned ${getAdminRoleDef(roleTarget.nextRole)?.label || roleTarget.nextRole} to ${roleTarget.user.displayName}.`
        );
      }
      setRoleTarget(null);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update role assignment.');
    } finally {
      setBusy(false);
    }
  }

  async function handleConfirmTeacherReview(note: string) {
    if (!reviewTarget) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await reviewTeacherVerification(
        reviewTarget.req.id,
        reviewTarget.decision,
        note,
        reviewTarget.req.displayName || reviewTarget.req.userId,
        actor
      );
      setNotice(`Teacher verification ${reviewTarget.decision}.`);
      setReviewTarget(null);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not review teacher verification.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-[#0b1d36] dark:text-white">
            User &amp; Role Management
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Search accounts, verify teachers, suspend/restore access, and manage 8 administrative roles. Private user emails remain isolated for privacy.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-0.5">
            <button
              type="button"
              onClick={() => setSubTab('directory')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md ${
                subTab === 'directory' ? 'bg-[#0b1d36] text-white dark:bg-emerald-600' : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              Accounts ({users.length})
            </button>
            <button
              type="button"
              onClick={() => setSubTab('teachers')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md ${
                subTab === 'teachers' ? 'bg-[#0b1d36] text-white dark:bg-emerald-600' : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              Teacher Requests ({pendingCount})
            </button>
            <button
              type="button"
              onClick={() => setSubTab('reported')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md ${
                subTab === 'reported' ? 'bg-[#0b1d36] text-white dark:bg-emerald-600' : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              Reported ({reports.length})
            </button>
          </div>
          <button
            type="button"
            onClick={() => void loadAll()}
            disabled={loading}
            className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-50"
            aria-label="Refresh users"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-sm text-red-700 dark:text-red-300">
          {error}
        </div>
      )}
      {notice && (
        <div className="rounded-lg border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-2.5 text-xs text-emerald-800 dark:text-emerald-200">
          {notice}
        </div>
      )}

      {subTab === 'directory' && (
        <div className="space-y-3">
          <div className="flex flex-col sm:flex-row gap-2.5">
            <div className="relative flex-1">
              <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by name, school, class, or user ID…"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 pl-9 pr-3 py-2 text-sm text-slate-900 dark:text-slate-100"
              />
            </div>
            <select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-medium text-slate-800 dark:text-slate-200"
            >
              <option value="all">All Account Roles</option>
              <option value="student">Students</option>
              <option value="teacher">Teachers</option>
              <option value="admin">Admins</option>
            </select>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-medium text-slate-800 dark:text-slate-200"
            >
              <option value="all">All Statuses</option>
              <option value="active">Active</option>
              <option value="warned">Warned</option>
              <option value="suspended">Suspended</option>
            </select>
          </div>

          <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-950 text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="px-4 py-3">User</th>
                  <th className="px-4 py-3">Type / Class</th>
                  <th className="px-4 py-3">Activity</th>
                  <th className="px-4 py-3">Standing</th>
                  <th className="px-4 py-3">Admin Role</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredUsers.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                      {loading ? 'Loading registered users…' : 'No matching users found.'}
                    </td>
                  </tr>
                ) : (
                  filteredUsers.map((u) => {
                    const isSelf = u.uid === actor.uid;
                    return (
                      <tr key={u.uid} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                        <td className="px-4 py-3">
                          <div className="font-semibold text-[#0b1d36] dark:text-white">
                            {u.displayName} {isSelf && <span className="text-[10px] text-emerald-600">(You)</span>}
                          </div>
                          <div className="text-[11px] text-slate-500 font-mono truncate max-w-[180px]">
                            {u.uid}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="capitalize font-medium text-slate-800 dark:text-slate-200">
                            {u.role} · {u.classLevel}
                          </div>
                          <div className="text-[11px] text-slate-500">{u.schoolName || 'No school set'}</div>
                        </td>
                        <td className="px-4 py-3 tabular-nums text-slate-700 dark:text-slate-300">
                          <div>{u.xp} XP · Lv.{u.level}</div>
                          <div className="text-[11px] text-slate-500">{u.lessonsCompleted} lessons</div>
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`inline-block font-semibold capitalize ${
                              u.accountStatus === 'suspended'
                                ? 'text-red-600 dark:text-red-400'
                                : u.accountStatus === 'warned'
                                  ? 'text-amber-600 dark:text-amber-400'
                                  : 'text-emerald-700 dark:text-emerald-400'
                            }`}
                          >
                            {u.accountStatus}
                          </span>
                          {u.statusReason && (
                            <p className="text-[10px] text-slate-500 max-w-[140px] truncate">{u.statusReason}</p>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          {canManageRoles && !isSelf ? (
                            <select
                              value={u.adminRole || 'none'}
                              onChange={(e) =>
                                setRoleTarget({
                                  user: u,
                                  nextRole: e.target.value as AdminRoleId | 'none',
                                })
                              }
                              className="rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1 text-[11px] text-slate-900 dark:text-slate-100"
                            >
                              <option value="none">None (Standard)</option>
                              {ADMIN_ROLES.map((r) => (
                                <option key={r.id} value={r.id}>
                                  {r.label}
                                </option>
                              ))}
                            </select>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-slate-600 dark:text-slate-300">
                              {u.adminRole ? (
                                <>
                                  <ShieldCheck className="h-3.5 w-3.5 text-[#0d6a45] dark:text-emerald-400" />
                                  {getAdminRoleDef(u.adminRole)?.label || u.adminRole}
                                </>
                              ) : (
                                'Standard'
                              )}
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          {canSuspend && !isSelf ? (
                            u.accountStatus === 'suspended' ? (
                              <button
                                type="button"
                                onClick={() => setStatusTarget({ user: u, nextStatus: 'active' })}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 font-semibold hover:bg-emerald-100"
                              >
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                Restore
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setStatusTarget({ user: u, nextStatus: 'suspended' })}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-red-50 dark:bg-red-950/60 text-red-700 dark:text-red-300 font-semibold hover:bg-red-100"
                              >
                                <Ban className="h-3.5 w-3.5" />
                                Suspend
                              </button>
                            )
                          ) : (
                            <span className="text-slate-400 text-[11px]">—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {subTab === 'teachers' && (
        <div className="space-y-3">
          {verifications.length === 0 ? (
            <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-8 text-center text-sm text-slate-500">
              No teacher verification requests submitted yet.
            </div>
          ) : (
            verifications.map((req) => (
              <div
                key={req.id}
                className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-bold text-[#0b1d36] dark:text-white">
                      {req.displayName || 'Teacher Applicant'}
                    </span>
                    <span
                      className={`text-[11px] font-semibold uppercase ${
                        req.status === 'approved'
                          ? 'text-emerald-600'
                          : req.status === 'rejected'
                            ? 'text-red-600'
                            : 'text-amber-600'
                      }`}
                    >
                      {req.status}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    School: <strong>{req.schoolName}</strong>
                    {req.district ? ` · ${req.district}` : ''}
                    {req.subjects ? ` · Subjects: ${req.subjects}` : ''}
                  </p>
                  {req.registrationRef && (
                    <p className="text-[11px] text-slate-500 font-mono">
                      Ref: {req.registrationRef}
                    </p>
                  )}
                  {req.reviewNote && (
                    <p className="text-xs text-slate-500 italic">Note: {req.reviewNote}</p>
                  )}
                </div>

                {canVerifyTeachers && req.status === 'pending' && (
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setReviewTarget({ req, decision: 'approved' })}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#0d6a45] text-white text-xs font-semibold hover:bg-[#0a5236]"
                    >
                      <UserCheck className="h-3.5 w-3.5" />
                      Approve
                    </button>
                    <button
                      type="button"
                      onClick={() => setReviewTarget({ req, decision: 'rejected' })}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-red-600 text-white text-xs font-semibold hover:bg-red-700"
                    >
                      <XCircle className="h-3.5 w-3.5" />
                      Reject
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {subTab === 'reported' && (
        <div className="space-y-3">
          {reports.length === 0 ? (
            <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-8 text-center text-sm text-slate-500">
              No reported user accounts at this time.
            </div>
          ) : (
            reports.map((rep) => (
              <div
                key={rep.id}
                className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-[#0b1d36] dark:text-white capitalize">
                    {rep.targetType} report · {rep.status}
                  </span>
                  <span className="font-mono text-[11px] text-slate-500">
                    Target: {rep.targetUserId || rep.targetId}
                  </span>
                </div>
                <p className="text-xs text-slate-700 dark:text-slate-300">{rep.reason}</p>
                {rep.excerpt && (
                  <p className="text-[11px] text-slate-500 bg-slate-50 dark:bg-slate-950 rounded-md px-2.5 py-1.5">
                    &ldquo;{rep.excerpt}&rdquo;
                  </p>
                )}
              </div>
            ))
          )}
        </div>
      )}

      <ConfirmActionDialog
        open={Boolean(statusTarget)}
        title={
          statusTarget?.nextStatus === 'suspended'
            ? `Suspend ${statusTarget.user.displayName}?`
            : `Restore ${statusTarget?.user.displayName}?`
        }
        description={
          statusTarget?.nextStatus === 'suspended'
            ? 'Suspended accounts see a clear restriction notice and are logged in the immutable audit trail.'
            : 'This restores full platform access for the user.'
        }
        confirmLabel={statusTarget?.nextStatus === 'suspended' ? 'Suspend Account' : 'Restore Account'}
        tone={statusTarget?.nextStatus === 'suspended' ? 'danger' : 'primary'}
        inputLabel="Reason (recorded in audit log)"
        inputPlaceholder="e.g., Repeated harassment in Study Rooms"
        busy={busy}
        onConfirm={handleConfirmStatus}
        onCancel={() => setStatusTarget(null)}
      />

      <ConfirmActionDialog
        open={Boolean(roleTarget)}
        title={`Change Admin Role for ${roleTarget?.user.displayName}?`}
        description={
          roleTarget?.nextRole === 'none'
            ? 'This revokes all administrative privileges from this account.'
            : `Grant "${getAdminRoleDef(roleTarget?.nextRole as AdminRoleId)?.label}" permissions. This change is enforced in Firestore and backend API checks.`
        }
        confirmLabel={roleTarget?.nextRole === 'none' ? 'Revoke Role' : 'Assign Role'}
        tone={roleTarget?.nextRole === 'none' ? 'danger' : 'primary'}
        inputLabel="Optional audit note"
        inputPlaceholder="e.g., Appointed curriculum lead for Term 1"
        busy={busy}
        onConfirm={handleConfirmRole}
        onCancel={() => setRoleTarget(null)}
      />

      <ConfirmActionDialog
        open={Boolean(reviewTarget)}
        title={`${reviewTarget?.decision === 'approved' ? 'Approve' : 'Reject'} Teacher Request`}
        description={`Confirm decision for ${reviewTarget?.req.displayName || 'applicant'} at ${reviewTarget?.req.schoolName}.`}
        confirmLabel={reviewTarget?.decision === 'approved' ? 'Approve Teacher' : 'Reject Request'}
        tone={reviewTarget?.decision === 'rejected' ? 'danger' : 'primary'}
        inputLabel="Review note"
        inputPlaceholder="Optional note saved on the verification record"
        busy={busy}
        onConfirm={handleConfirmTeacherReview}
        onCancel={() => setReviewTarget(null)}
      />
    </div>
  );
}
