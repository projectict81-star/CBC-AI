import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Lock,
  Megaphone,
  Save,
  ShieldBan,
  Trash2,
  Unlock,
} from 'lucide-react';
import { useAuth } from '../../lib/authContext';
import {
  adminSetUserSuspension,
  clearAllDirectMessagesAdmin,
  clearAllRoomsMessagesAdmin,
  clearRoomMessagesAdmin,
  createActivityPost,
  deleteCommunityMessage,
  flagXpTransactionAdmin,
  getCommunityConfig,
  listAllXpTransactionsAdmin,
  listCommunityProfiles,
  listCommunityReportsAdmin,
  listCommunityRooms,
  saveCommunityConfig,
  saveCommunityRoomAdmin,
  timestampToMs,
  updateCommunityReportAdmin,
  type CommunityProfileRecord,
  type CommunityReportRecord,
  type CommunityRoomRecord,
  type XpTransactionRecord,
} from '../../lib/communityDb';
import {
  DEFAULT_ACHIEVEMENTS,
  DEFAULT_COMMUNITY_CONFIG,
  DEFAULT_COMMUNITY_ROOMS,
  formatRelativeTime,
  XP_ACTIVITY_LABELS,
  type XpActivityType,
  type XpRuleConfig,
} from '../../shared/communityTypes';

export function CommunityAdminTab() {
  const { user, isAdmin, profile } = useAuth();
  const [subTab, setSubTab] = useState<'overview' | 'reports' | 'rooms' | 'xp' | 'announce' | 'audit'>(
    'overview'
  );
  const [profiles, setProfiles] = useState<CommunityProfileRecord[]>([]);
  const [rooms, setRooms] = useState<CommunityRoomRecord[]>([]);
  const [reports, setReports] = useState<CommunityReportRecord[]>([]);
  const [txs, setTxs] = useState<XpTransactionRecord[]>([]);
  const [config, setConfig] = useState<XpRuleConfig>(DEFAULT_COMMUNITY_CONFIG);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Announcement form
  const [annTitle, setAnnTitle] = useState('');
  const [annBody, setAnnBody] = useState('');
  const [annPinned, setAnnPinned] = useState(true);

  // Storage cleanup controls
  const [confirmCleanup, setConfirmCleanup] = useState<string | null>(null);
  const [cleaning, setCleaning] = useState(false);

  async function loadAll() {
    if (!isAdmin) return;
    try {
      const [p, r, rep, tx, cfg] = await Promise.all([
        listCommunityProfiles(150),
        listCommunityRooms(),
        listCommunityReportsAdmin(),
        listAllXpTransactionsAdmin(120),
        getCommunityConfig(),
      ]);
      setProfiles(p);
      setRooms(r);
      setReports(rep);
      setTxs(tx);
      setConfig(cfg);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load community admin data.');
    }
  }

  useEffect(() => {
    void loadAll();
  }, [isAdmin]);

  if (!isAdmin || !user) return null;

  const openReportsCount = reports.filter((r) => r.status === 'open').length;
  const suspendedCount = profiles.filter((p) => p.isSuspended).length;
  const flaggedTxCount = txs.filter((t) => t.flagged).length;

  async function handleSaveConfig() {
    setError(null);
    setNotice(null);
    try {
      await saveCommunityConfig(config);
      setNotice('XP rules, daily limits, and leaderboard settings saved.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save config.');
    }
  }

  async function handleSyncRooms() {
    setError(null);
    setNotice(null);
    try {
      for (const def of DEFAULT_COMMUNITY_ROOMS) {
        await saveCommunityRoomAdmin({ ...def, isLocked: false });
      }
      setRooms(await listCommunityRooms());
      setNotice('Default 9 discussion rooms synced to Firestore.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not sync rooms.');
    }
  }

  async function handlePublishAnnouncement(e: React.FormEvent) {
    e.preventDefault();
    if (!user) return;
    setError(null);
    setNotice(null);
    try {
      await createActivityPost({
        author: {
          uid: user.uid,
          username: profile?.displayName || user.displayName || 'CBC Admin',
          role: 'admin',
          photoURL: user.photoURL || undefined,
        },
        postType: 'announcement',
        title: annTitle.trim(),
        body: annBody.trim(),
        pinned: annPinned,
      });
      setAnnTitle('');
      setAnnBody('');
      setNotice('Community announcement published to the Activity Feed.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not publish announcement.');
    }
  }

  return (
    <div className="space-y-5">
      {/* Sub-tabs */}
      <div className="flex flex-wrap gap-1.5">
        {(
          [
            ['overview', `Members (${profiles.length})`],
            ['reports', `Reports (${openReportsCount} open)`],
            ['rooms', `Rooms (${rooms.length})`],
            ['xp', 'XP & Rules'],
            ['announce', 'Announcements'],
            ['audit', `XP Audit (${flaggedTxCount} flagged)`],
          ] as Array<[typeof subTab, string]>
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setSubTab(id)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium ${
              subTab === id
                ? 'bg-[#0b1d36] text-white dark:bg-[#0d6a45]'
                : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Summary Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4">
          <p className="text-xs text-slate-500">Community Profiles</p>
          <p className="text-xl font-bold text-[#0b1d36] dark:text-white tabular-nums mt-1">
            {profiles.length}
          </p>
        </div>
        <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4">
          <p className="text-xs text-slate-500">Open Reports</p>
          <p className="text-xl font-bold text-amber-700 dark:text-amber-400 tabular-nums mt-1">
            {openReportsCount}
          </p>
        </div>
        <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4">
          <p className="text-xs text-slate-500">Suspended Accounts</p>
          <p className="text-xl font-bold text-red-600 dark:text-red-400 tabular-nums mt-1">
            {suspendedCount}
          </p>
        </div>
        <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4">
          <p className="text-xs text-slate-500">Recent XP Events</p>
          <p className="text-xl font-bold text-[#0d6a45] dark:text-emerald-400 tabular-nums mt-1">
            {txs.length}
          </p>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 px-4 py-2.5 text-xs text-red-700 dark:text-red-300">
          {error}
        </div>
      )}
      {notice && (
        <div className="rounded-lg border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-2.5 text-xs text-emerald-800 dark:text-emerald-200">
          {notice}
        </div>
      )}

      {/* Members & Suspension */}
      {subTab === 'overview' && (
        <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 dark:bg-slate-950 text-xs text-slate-500">
              <tr>
                <th className="px-4 py-3">Username</th>
                <th className="px-4 py-3">Role</th>
                <th className="px-4 py-3 text-right">XP</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {profiles.map((p) => (
                <tr key={p.uid}>
                  <td className="px-4 py-3 font-medium">{p.username}</td>
                  <td className="px-4 py-3 capitalize text-xs">{p.role}</td>
                  <td className="px-4 py-3 text-right tabular-nums font-mono">{p.totalXP}</td>
                  <td className="px-4 py-3 text-xs">
                    {p.isSuspended ? (
                      <span className="text-red-600 font-semibold">Suspended</span>
                    ) : (
                      <span className="text-[#0d6a45] dark:text-emerald-400">Active</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right">
                    {p.uid !== user.uid && (
                      <button
                        type="button"
                        onClick={async () => {
                          await adminSetUserSuspension(
                            p.uid,
                            !p.isSuspended,
                            !p.isSuspended ? 'Restricted by moderator.' : ''
                          );
                          await loadAll();
                          setNotice(
                            !p.isSuspended
                              ? `Suspended ${p.username}.`
                              : `Restored access for ${p.username}.`
                          );
                        }}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded text-xs font-medium ${
                          p.isSuspended
                            ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200'
                            : 'bg-red-100 text-red-700 dark:bg-red-950/60 dark:text-red-300'
                        }`}
                      >
                        {p.isSuspended ? (
                          <>
                            <CheckCircle2 className="h-3 w-3" /> Restore
                          </>
                        ) : (
                          <>
                            <ShieldBan className="h-3 w-3" /> Suspend
                          </>
                        )}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Moderation Reports */}
      {subTab === 'reports' && (
        <div className="space-y-3">
          {reports.length === 0 ? (
            <p className="text-sm text-slate-500">No community reports submitted.</p>
          ) : (
            reports.map((r) => (
              <div
                key={r.id}
                className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 space-y-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                  <span>
                    <strong className="uppercase">{r.targetType}</strong> · Status:{' '}
                    <strong className="capitalize">{r.status}</strong> ·{' '}
                    {formatRelativeTime(timestampToMs(r.createdAt))}
                  </span>
                  <div className="flex items-center gap-2">
                    {r.targetType === 'message' && r.roomId && (
                      <button
                        type="button"
                        onClick={async () => {
                          await deleteCommunityMessage(r.roomId!, r.targetId);
                          await updateCommunityReportAdmin(r.id, 'resolved', 'Message permanently deleted.');
                          await loadAll();
                          setNotice('Reported message permanently deleted and marked resolved.');
                        }}
                        className="px-2.5 py-1 rounded bg-red-600 text-white text-[11px] font-semibold"
                      >
                        Remove Message
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={async () => {
                        await updateCommunityReportAdmin(r.id, 'resolved', 'Reviewed by admin.');
                        await loadAll();
                      }}
                      className="px-2.5 py-1 rounded bg-[#0d6a45] text-white text-[11px] font-semibold"
                    >
                      Resolve
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await updateCommunityReportAdmin(r.id, 'dismissed', 'No violation found.');
                        await loadAll();
                      }}
                      className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 text-[11px]"
                    >
                      Dismiss
                    </button>
                  </div>
                </div>
                <p className="text-sm font-medium text-[#0b1d36] dark:text-white">{r.reason}</p>
                {r.excerpt && (
                  <p className="text-xs text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-800/60 rounded p-2">
                    {r.excerpt}
                  </p>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {/* Room Controls & Storage Cleanup */}
      {subTab === 'rooms' && (
        <div className="space-y-4">
          {/* Bulk Storage Cleanup Card */}
          <div className="rounded-xl bg-white dark:bg-slate-900 border border-red-200 dark:border-red-900/60 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-[#0b1d36] dark:text-white flex items-center gap-1.5">
                  <Trash2 className="h-4 w-4 text-red-600 dark:text-red-400" />
                  <span>Chat Storage Cleanup</span>
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                  Permanently clear messages from one room, all public rooms, or all direct chats to save storage space.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleSyncRooms()}
                  className="px-3 py-1.5 rounded-lg bg-[#0d6a45] text-white text-xs font-semibold hover:bg-[#0a5236]"
                >
                  Sync Default 9 Rooms
                </button>
                <button
                  type="button"
                  disabled={cleaning}
                  onClick={() =>
                    setConfirmCleanup(confirmCleanup === 'all_rooms' ? null : 'all_rooms')
                  }
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300 text-xs font-semibold hover:bg-red-100 disabled:opacity-60"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Clear All Public Chats</span>
                </button>
                <button
                  type="button"
                  disabled={cleaning}
                  onClick={() =>
                    setConfirmCleanup(confirmCleanup === 'all_dms' ? null : 'all_dms')
                  }
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300 text-xs font-semibold hover:bg-red-100 disabled:opacity-60"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Clear All Direct Messages</span>
                </button>
              </div>
            </div>

            {confirmCleanup === 'all_rooms' && (
              <div className="rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="text-red-800 dark:text-red-200 font-medium">
                  Permanently delete ALL messages across every public discussion room? This cannot be undone.
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={cleaning}
                    onClick={async () => {
                      setCleaning(true);
                      setError(null);
                      setNotice(null);
                      try {
                        const count = await clearAllRoomsMessagesAdmin(rooms.map((r) => r.id));
                        setConfirmCleanup(null);
                        setNotice(
                          `Cleared ${count} message${count === 1 ? '' : 's'} across all public discussion rooms.`
                        );
                      } catch (err) {
                        setError(err instanceof Error ? err.message : 'Failed to clear chats.');
                      } finally {
                        setCleaning(false);
                      }
                    }}
                    className="px-3 py-1 rounded bg-red-600 text-white font-semibold hover:bg-red-700 disabled:opacity-60"
                  >
                    {cleaning ? 'Clearing...' : 'Yes, Clear All Rooms'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmCleanup(null)}
                    className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}

            {confirmCleanup === 'all_dms' && (
              <div className="rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="text-red-800 dark:text-red-200 font-medium">
                  Permanently delete ALL 1-to-1 direct message conversations and messages? This cannot be undone.
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={cleaning}
                    onClick={async () => {
                      setCleaning(true);
                      setError(null);
                      setNotice(null);
                      try {
                        const count = await clearAllDirectMessagesAdmin();
                        setConfirmCleanup(null);
                        setNotice(
                          `Cleared ${count} direct message${count === 1 ? '' : 's'} and reset all threads.`
                        );
                      } catch (err) {
                        setError(err instanceof Error ? err.message : 'Failed to clear direct messages.');
                      } finally {
                        setCleaning(false);
                      }
                    }}
                    className="px-3 py-1 rounded bg-red-600 text-white font-semibold hover:bg-red-700 disabled:opacity-60"
                  >
                    {cleaning ? 'Clearing...' : 'Yes, Clear All DMs'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmCleanup(null)}
                    className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {rooms.map((room) => (
              <div
                key={room.id}
                className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-[#0b1d36] dark:text-white truncate">
                      {room.name}
                    </p>
                    <p className="text-xs text-slate-500 truncate">{room.description}</p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      disabled={cleaning}
                      onClick={() =>
                        setConfirmCleanup(
                          confirmCleanup === `room:${room.id}` ? null : `room:${room.id}`
                        )
                      }
                      title={`Clear all messages in ${room.name}`}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-red-200 dark:border-red-900/70 bg-red-50/70 dark:bg-red-950/40 text-red-700 dark:text-red-300 text-xs font-medium hover:bg-red-100 disabled:opacity-60"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Clear</span>
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await saveCommunityRoomAdmin({ ...room, isLocked: !room.isLocked });
                        setRooms(await listCommunityRooms());
                        setNotice(`${room.name} ${room.isLocked ? 'unlocked' : 'locked'}.`);
                      }}
                      className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium shrink-0 ${
                        room.isLocked
                          ? 'bg-amber-100 text-amber-900 dark:bg-amber-950/60 dark:text-amber-200'
                          : 'border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {room.isLocked ? (
                        <>
                          <Unlock className="h-3.5 w-3.5" /> Unlock
                        </>
                      ) : (
                        <>
                          <Lock className="h-3.5 w-3.5" /> Lock
                        </>
                      )}
                    </button>
                  </div>
                </div>

                {confirmCleanup === `room:${room.id}` && (
                  <div className="rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="text-red-800 dark:text-red-200 font-medium">
                      Clear all messages in {room.name}?
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={cleaning}
                        onClick={async () => {
                          setCleaning(true);
                          setError(null);
                          setNotice(null);
                          try {
                            const count = await clearRoomMessagesAdmin(room.id);
                            setConfirmCleanup(null);
                            setNotice(
                              `Cleared ${count} message${count === 1 ? '' : 's'} from ${room.name}.`
                            );
                          } catch (err) {
                            setError(
                              err instanceof Error ? err.message : 'Failed to clear room.'
                            );
                          } finally {
                            setCleaning(false);
                          }
                        }}
                        className="px-2.5 py-1 rounded bg-red-600 text-white font-semibold hover:bg-red-700 disabled:opacity-60"
                      >
                        {cleaning ? 'Clearing...' : 'Confirm'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmCleanup(null)}
                        className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* XP & Leaderboard Rules */}
      {subTab === 'xp' && (
        <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="flex items-center gap-2 text-sm text-slate-800 dark:text-slate-200">
              <input
                type="checkbox"
                checked={config.leaderboardEnabled}
                onChange={(e) =>
                  setConfig((prev) => ({ ...prev, leaderboardEnabled: e.target.checked }))
                }
              />
              <span>Enable public leaderboard</span>
            </label>
            <label className="flex items-center gap-2 text-sm text-slate-800 dark:text-slate-200">
              <input
                type="checkbox"
                checked={config.allowPublicProfiles}
                onChange={(e) =>
                  setConfig((prev) => ({ ...prev, allowPublicProfiles: e.target.checked }))
                }
              />
              <span>Allow public community profiles</span>
            </label>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Total Daily XP Cap
              </label>
              <input
                type="number"
                min={10}
                max={1000}
                value={config.totalDailyCap}
                onChange={(e) =>
                  setConfig((prev) => ({ ...prev, totalDailyCap: Number(e.target.value) || 150 }))
                }
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Weekly Reset Label
              </label>
              <input
                type="text"
                maxLength={60}
                value={config.weeklyResetLabel}
                onChange={(e) =>
                  setConfig((prev) => ({ ...prev, weeklyResetLabel: e.target.value }))
                }
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-sm"
              />
            </div>
          </div>

          <div className="space-y-2">
            <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500">
              XP Values &amp; Per-Activity Daily Caps (max 25 XP per event)
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {(Object.keys(XP_ACTIVITY_LABELS) as XpActivityType[]).map((key) => (
                <div
                  key={key}
                  className="flex items-center justify-between gap-3 rounded-lg bg-slate-50 dark:bg-slate-800/60 px-3 py-2 text-xs"
                >
                  <span className="truncate font-medium">{XP_ACTIVITY_LABELS[key]}</span>
                  <div className="flex items-center gap-2 shrink-0">
                    <label className="flex items-center gap-1">
                      <span className="text-slate-500">XP</span>
                      <input
                        type="number"
                        min={1}
                        max={25}
                        value={config.points[key]}
                        onChange={(e) =>
                          setConfig((prev) => ({
                            ...prev,
                            points: {
                              ...prev.points,
                              [key]: Math.max(1, Math.min(25, Number(e.target.value) || 1)),
                            },
                          }))
                        }
                        className="w-14 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-1.5 py-1 text-right"
                      />
                    </label>
                    <label className="flex items-center gap-1">
                      <span className="text-slate-500">Cap</span>
                      <input
                        type="number"
                        min={5}
                        max={500}
                        value={config.dailyCaps[key]}
                        onChange={(e) =>
                          setConfig((prev) => ({
                            ...prev,
                            dailyCaps: {
                              ...prev.dailyCaps,
                              [key]: Math.max(5, Math.min(500, Number(e.target.value) || 10)),
                            },
                          }))
                        }
                        className="w-16 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-1.5 py-1 text-right"
                      />
                    </label>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-1.5 pt-2 border-t border-slate-100 dark:border-slate-800">
            <p className="text-xs font-bold text-[#0b1d36] dark:text-white">
              Active Achievement Definitions ({DEFAULT_ACHIEVEMENTS.length})
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 text-xs text-slate-600 dark:text-slate-300">
              {DEFAULT_ACHIEVEMENTS.map((a) => (
                <div
                  key={a.id}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 p-2.5"
                >
                  <p className="font-semibold text-[#0b1d36] dark:text-white">{a.title}</p>
                  <p className="text-[11px] text-slate-500">{a.criteriaLabel}</p>
                </div>
              ))}
            </div>
          </div>

          <button
            type="button"
            onClick={() => void handleSaveConfig()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0d6a45] text-white text-xs font-semibold hover:bg-[#0a5236]"
          >
            <Save className="h-3.5 w-3.5" />
            <span>Save Community Rules</span>
          </button>
        </div>
      )}

      {/* Announcements */}
      {subTab === 'announce' && (
        <form
          onSubmit={handlePublishAnnouncement}
          className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3"
        >
          <h3 className="text-sm font-bold text-[#0b1d36] dark:text-white flex items-center gap-1.5">
            <Megaphone className="h-4 w-4 text-[#0d6a45]" />
            <span>Publish Community Announcement</span>
          </h3>
          <input
            type="text"
            required
            maxLength={120}
            value={annTitle}
            onChange={(e) => setAnnTitle(e.target.value)}
            placeholder="Announcement headline"
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
          />
          <textarea
            rows={4}
            required
            maxLength={1200}
            value={annBody}
            onChange={(e) => setAnnBody(e.target.value)}
            placeholder="Write an announcement for all learners and teachers..."
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
          />
          <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
            <input
              type="checkbox"
              checked={annPinned}
              onChange={(e) => setAnnPinned(e.target.checked)}
            />
            <span>Pin to top of Activity Feed</span>
          </label>
          <button
            type="submit"
            className="px-4 py-2 rounded-lg bg-[#0d6a45] text-white text-xs font-semibold"
          >
            Publish Announcement
          </button>
        </form>
      )}

      {/* Suspicious XP Audit Log */}
      {subTab === 'audit' && (
        <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 dark:bg-slate-950 text-xs text-slate-500">
              <tr>
                <th className="px-4 py-3">User ID</th>
                <th className="px-4 py-3">Activity</th>
                <th className="px-4 py-3">Day</th>
                <th className="px-4 py-3 text-right">XP</th>
                <th className="px-4 py-3 text-right">Flag</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {txs.map((t) => (
                <tr key={t.id} className={t.flagged ? 'bg-red-50/50 dark:bg-red-950/20' : ''}>
                  <td className="px-4 py-2.5 text-xs font-mono text-slate-500">
                    {t.userId.slice(0, 10)}…
                  </td>
                  <td className="px-4 py-2.5 text-xs">{t.label}</td>
                  <td className="px-4 py-2.5 text-xs tabular-nums">{t.dayKey}</td>
                  <td className="px-4 py-2.5 text-xs text-right font-mono font-bold">
                    +{t.points}
                  </td>
                  <td className="px-4 py-2.5 text-right">
                    <button
                      type="button"
                      onClick={async () => {
                        await flagXpTransactionAdmin(t.id, !t.flagged);
                        await loadAll();
                      }}
                      className={`inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium ${
                        t.flagged
                          ? 'bg-red-600 text-white'
                          : 'border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      <AlertTriangle className="h-3 w-3" />
                      <span>{t.flagged ? 'Flagged' : 'Flag'}</span>
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
