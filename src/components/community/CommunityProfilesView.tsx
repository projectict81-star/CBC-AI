import { useEffect, useState } from 'react';
import { Award, Flag, MessageCircle, Save, Search, Shield, User as UserIcon } from 'lucide-react';
import {
  listCommunityProfiles,
  submitCommunityReport,
  updateCommunityProfileDetails,
  type CommunityProfileRecord,
} from '../../lib/communityDb';
import {
  computeLevelFromXP,
  DEFAULT_ACHIEVEMENTS,
  DEFAULT_NOTIFICATION_PREFS,
  isValidAvatarValue,
  type NotificationPrefs,
} from '../../shared/communityTypes';
import { AvatarUploadField } from '../AvatarUploadField';

export function CommunityProfilesView({
  currentUid,
  myProfile,
  selectedProfile,
  onSelectProfile,
  onProfileUpdated,
  onMessageUser,
}: {
  currentUid: string | null;
  myProfile: CommunityProfileRecord | null;
  selectedProfile: CommunityProfileRecord | null;
  onSelectProfile: (p: CommunityProfileRecord | null) => void;
  onProfileUpdated: () => Promise<void>;
  onMessageUser?: (p: CommunityProfileRecord) => void;
}) {
  const [profiles, setProfiles] = useState<CommunityProfileRecord[]>([]);
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Edit state
  const [username, setUsername] = useState(myProfile?.username || '');
  const [photoURL, setPhotoURL] = useState(myProfile?.photoURL || '');
  const [brokenAvatarUrls, setBrokenAvatarUrls] = useState<Record<string, boolean>>({});
  const [bio, setBio] = useState(myProfile?.bio || '');
  const [classLevel, setClassLevel] = useState(myProfile?.classLevel || '');
  const [interestsInput, setInterestsInput] = useState((myProfile?.interests || []).join(', '));
  const [onlineStatusEnabled, setOnlineStatusEnabled] = useState(
    myProfile?.onlineStatusEnabled ?? false
  );
  const [showOnLeaderboard, setShowOnLeaderboard] = useState(myProfile?.showOnLeaderboard ?? true);
  const [showActivityPublicly, setShowActivityPublicly] = useState(
    myProfile?.showActivityPublicly ?? true
  );
  const [notifPrefs, setNotifPrefs] = useState<NotificationPrefs>(
    myProfile?.notificationPrefs || DEFAULT_NOTIFICATION_PREFS
  );

  // Report profile
  const [reportingUid, setReportingUid] = useState<string | null>(null);
  const [reportReason, setReportReason] = useState('');

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      try {
        const list = await listCommunityProfiles(100);
        if (active) setProfiles(list);
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : 'Could not load profiles.');
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!myProfile) return;
    setUsername(myProfile.username || '');
    setPhotoURL(myProfile.photoURL || '');
    setBio(myProfile.bio || '');
    setClassLevel(myProfile.classLevel || '');
    setInterestsInput((myProfile.interests || []).join(', '));
    setOnlineStatusEnabled(myProfile.onlineStatusEnabled ?? false);
    setShowOnLeaderboard(myProfile.showOnLeaderboard ?? true);
    setShowActivityPublicly(myProfile.showActivityPublicly ?? true);
    setNotifPrefs(myProfile.notificationPrefs || DEFAULT_NOTIFICATION_PREFS);
  }, [myProfile]);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!currentUid) return;
    setError(null);
    setNotice(null);
    const trimmedPhoto = photoURL.trim();
    if (!isValidAvatarValue(trimmedPhoto)) {
      setError('Please upload a valid JPG, PNG, WebP, or GIF photo from your device.');
      return;
    }
    setSaving(true);
    try {
      const interests = interestsInput
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 10);
      await updateCommunityProfileDetails(currentUid, {
        username,
        photoURL,
        bio,
        classLevel,
        interests,
        onlineStatusEnabled,
        showOnLeaderboard,
        showActivityPublicly,
        notificationPrefs: notifPrefs,
      });
      await onProfileUpdated();
      const fresh = await listCommunityProfiles(100);
      setProfiles(fresh);
      setEditing(false);
      setNotice('Community profile and privacy settings saved.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save profile.');
    } finally {
      setSaving(false);
    }
  }

  async function handleReportProfile(targetUid: string) {
    if (!currentUid || reportReason.trim().length < 3) return;
    try {
      await submitCommunityReport({
        reporterId: currentUid,
        targetType: 'profile',
        targetId: targetUid,
        targetUserId: targetUid,
        reason: reportReason.trim(),
      });
      setReportingUid(null);
      setReportReason('');
      setNotice('Profile report submitted for moderator review.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not submit report.');
    }
  }

  const filtered = profiles.filter((p) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      p.username.toLowerCase().includes(q) ||
      p.role.toLowerCase().includes(q) ||
      (p.bio || '').toLowerCase().includes(q) ||
      (p.interests || []).some((i) => i.toLowerCase().includes(q))
    );
  });

  const activeCard = selectedProfile || null;

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-[#0b1d36] dark:text-white">
            Community Profiles
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
            Public cards never display email addresses, phone numbers, or private academic grades.
          </p>
        </div>
        {myProfile && (
          <button
            type="button"
            onClick={() => {
              setEditing((v) => !v);
              onSelectProfile(null);
            }}
            className="px-3.5 py-2 rounded-lg bg-[#0d6a45] text-white text-xs font-semibold hover:bg-[#0a5236] self-start whitespace-nowrap shrink-0"
          >
            {editing ? 'Cancel Editing' : 'Edit My Community Profile'}
          </button>
        )}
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

      {/* Edit Own Profile Form */}
      {editing && myProfile && (
        <form
          onSubmit={handleSave}
          className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4"
        >
          <h3 className="text-sm font-bold text-[#0b1d36] dark:text-white">
            Customize Profile &amp; Privacy Controls
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Public Display Name / Username
              </label>
              <input
                type="text"
                required
                minLength={2}
                maxLength={48}
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Class Level (optional, public)
              </label>
              <input
                type="text"
                maxLength={20}
                value={classLevel}
                onChange={(e) => setClassLevel(e.target.value)}
                placeholder="e.g., S4 or Teacher"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
              />
            </div>
            <div className="sm:col-span-2">
              <AvatarUploadField
                value={photoURL}
                displayName={username || myProfile.username}
                onChange={(next) => setPhotoURL(next)}
                disabled={saving}
                label="Profile Photo (from your gallery or files)"
                helperText="Pick a JPG, PNG, WebP, or GIF photo from your phone gallery or computer. Click Save Community Profile below to publish it."
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Short Bio (no email or phone numbers)
              </label>
              <textarea
                rows={2}
                maxLength={280}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder="Share your study interests or teaching focus..."
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Educational Interests (comma separated, up to 10)
              </label>
              <input
                type="text"
                value={interestsInput}
                onChange={(e) => setInterestsInput(e.target.value)}
                placeholder="Mathematics, Biology, History, Lesson Planning"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-100 dark:border-slate-800">
            <div className="space-y-2">
              <p className="text-xs font-bold text-[#0b1d36] dark:text-white flex items-center gap-1.5">
                <Shield className="h-3.5 w-3.5 text-[#0d6a45]" />
                <span>Privacy Controls</span>
              </p>
              <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={showOnLeaderboard}
                  onChange={(e) => setShowOnLeaderboard(e.target.checked)}
                />
                <span>Appear on public leaderboard</span>
              </label>
              <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={showActivityPublicly}
                  onChange={(e) => setShowActivityPublicly(e.target.checked)}
                />
                <span>Show contribution counts on my profile card</span>
              </label>
              <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={onlineStatusEnabled}
                  onChange={(e) => setOnlineStatusEnabled(e.target.checked)}
                />
                <span>Display online status indicator (off by default)</span>
              </label>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-bold text-[#0b1d36] dark:text-white">
                Notification Preferences
              </p>
              {(
                [
                  ['replies', 'Replies & comments'],
                  ['reactions', 'Reactions on my posts'],
                  ['achievements', 'Achievement badge unlocks'],
                  ['leaderboard', 'Level upgrades & milestones'],
                  ['announcements', 'Admin announcements'],
                  ['moderation', 'Moderation updates'],
                ] as Array<[keyof NotificationPrefs, string]>
              ).map(([key, label]) => (
                <label
                  key={key}
                  className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300"
                >
                  <input
                    type="checkbox"
                    checked={notifPrefs[key]}
                    onChange={(e) =>
                      setNotifPrefs((prev) => ({ ...prev, [key]: e.target.checked }))
                    }
                  />
                  <span>{label}</span>
                </label>
              ))}
            </div>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0d6a45] text-white text-xs font-semibold hover:bg-[#0a5236] disabled:opacity-60"
          >
            <Save className="h-3.5 w-3.5" />
            <span>{saving ? 'Saving...' : 'Save Community Profile'}</span>
          </button>
        </form>
      )}

      {/* Selected Profile Detail Card */}
      {activeCard && (
        <div className="rounded-xl bg-white dark:bg-slate-900 border border-emerald-300 dark:border-emerald-800 p-5 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="relative h-14 w-14 rounded-full bg-[#0b1d36] text-white overflow-hidden flex items-center justify-center text-lg font-bold shrink-0">
                {activeCard.photoURL && !brokenAvatarUrls[activeCard.photoURL] ? (
                  <img
                    src={activeCard.photoURL}
                    alt=""
                    onError={() =>
                      setBrokenAvatarUrls((prev) => ({ ...prev, [activeCard.photoURL!]: true }))
                    }
                    className="h-full w-full object-cover"
                  />
                ) : (
                  activeCard.username.slice(0, 1).toUpperCase()
                )}
                {activeCard.onlineStatusEnabled &&
                  Date.now() - (activeCard.lastActiveAtMs || 0) < 5 * 60 * 1000 && (
                    <span
                      title="Active recently"
                      className="absolute bottom-0.5 right-0.5 h-3 w-3 rounded-full bg-emerald-400 border-2 border-white dark:border-slate-900"
                    />
                  )}
              </div>
              <div>
                <h3 className="text-base font-bold text-[#0b1d36] dark:text-white">
                  {activeCard.username}
                </h3>
                <p className="text-xs text-slate-500 capitalize">
                  {activeCard.role}
                  {activeCard.classLevel ? ` · ${activeCard.classLevel}` : ''} · Joined{' '}
                  {activeCard.joinDate}
                </p>
                <p className="text-xs font-semibold text-[#0d6a45] dark:text-emerald-400 mt-0.5">
                  {computeLevelFromXP(activeCard.totalXP).level} · {activeCard.totalXP} XP
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              {currentUid && activeCard.uid !== currentUid && onMessageUser && (
                <button
                  type="button"
                  onClick={() => onMessageUser(activeCard)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0d6a45] text-white text-xs font-semibold hover:bg-[#0a5236]"
                >
                  <MessageCircle className="h-3.5 w-3.5" />
                  <span>Message</span>
                </button>
              )}
              {currentUid && activeCard.uid !== currentUid && (
                <button
                  type="button"
                  onClick={() =>
                    setReportingUid(reportingUid === activeCard.uid ? null : activeCard.uid)
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-[11px] text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <Flag className="h-3 w-3" />
                  <span>Report</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => onSelectProfile(null)}
                className="text-xs font-medium text-slate-500 hover:text-slate-800 dark:hover:text-white px-2 py-1"
              >
                Close
              </button>
            </div>
          </div>

          {activeCard.bio && (
            <p className="text-sm text-slate-700 dark:text-slate-300">{activeCard.bio}</p>
          )}

          {activeCard.interests && activeCard.interests.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {activeCard.interests.map((interest) => (
                <span
                  key={interest}
                  className="px-2.5 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-xs text-slate-700 dark:text-slate-300"
                >
                  {interest}
                </span>
              ))}
            </div>
          )}

          {activeCard.showActivityPublicly !== false && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-3 border-t border-slate-100 dark:border-slate-800 text-center">
              <div>
                <p className="text-lg font-bold text-[#0b1d36] dark:text-white tabular-nums">
                  {activeCard.totalXP}
                </p>
                <p className="text-[11px] text-slate-500">Total XP</p>
              </div>
              <div>
                <p className="text-lg font-bold text-[#0b1d36] dark:text-white tabular-nums">
                  {activeCard.badges.length}
                </p>
                <p className="text-[11px] text-slate-500">Badges</p>
              </div>
              <div>
                <p className="text-lg font-bold text-[#0b1d36] dark:text-white tabular-nums">
                  {activeCard.contributionCount}
                </p>
                <p className="text-[11px] text-slate-500">Contributions</p>
              </div>
              <div>
                <p className="text-lg font-bold text-[#0b1d36] dark:text-white tabular-nums">
                  {activeCard.activitiesCompleted}
                </p>
                <p className="text-[11px] text-slate-500">Activities</p>
              </div>
            </div>
          )}

          {activeCard.badges.length > 0 && (
            <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2">
              <p className="text-xs font-bold text-[#0b1d36] dark:text-white flex items-center gap-1.5">
                <Award className="h-3.5 w-3.5 text-amber-600" />
                <span>Earned Achievements</span>
              </p>
              <div className="flex flex-wrap gap-2">
                {activeCard.badges.map((id) => {
                  const def = DEFAULT_ACHIEVEMENTS.find((b) => b.id === id);
                  return (
                    <span
                      key={id}
                      className="px-2.5 py-1 rounded-md bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs font-medium text-amber-900 dark:text-amber-200"
                    >
                      {def?.title || id}
                    </span>
                  );
                })}
              </div>
            </div>
          )}

          {reportingUid === activeCard.uid && (
            <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={reportReason}
                onChange={(e) => setReportReason(e.target.value)}
                placeholder="Reason for reporting this profile..."
                className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-xs"
              />
              <button
                type="button"
                onClick={() => void handleReportProfile(activeCard.uid)}
                className="px-3 py-1.5 rounded-lg bg-red-600 text-white text-xs font-semibold"
              >
                Submit Report
              </button>
            </div>
          )}
        </div>
      )}

      {/* Search Directory */}
      <div className="relative">
        <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search learners and teachers by name, role, or interest..."
          className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-slate-100"
        />
      </div>

      {loading ? (
        <p className="text-sm text-slate-500 text-center py-6">Loading profiles...</p>
      ) : filtered.length === 0 ? (
        <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-8 text-center">
          <UserIcon className="h-7 w-7 mx-auto text-slate-400 mb-2" />
          <p className="text-sm text-slate-600 dark:text-slate-400">
            No matching community profiles found.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((p) => {
            const isRecentOnline =
              p.onlineStatusEnabled && Date.now() - (p.lastActiveAtMs || 0) < 5 * 60 * 1000;
            return (
              <button
                key={p.uid}
                type="button"
                onClick={() => onSelectProfile(p)}
                className="text-left rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 hover:border-[#0d6a45] transition-colors space-y-2.5"
              >
                <div className="flex items-center gap-3">
                  <div className="relative h-10 w-10 rounded-full bg-[#0b1d36] text-white overflow-hidden flex items-center justify-center font-bold text-sm shrink-0">
                    {p.photoURL && !brokenAvatarUrls[p.photoURL] ? (
                      <img
                        src={p.photoURL}
                        alt=""
                        onError={() =>
                          setBrokenAvatarUrls((prev) => ({ ...prev, [p.photoURL!]: true }))
                        }
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      p.username.slice(0, 1).toUpperCase()
                    )}
                    {isRecentOnline && (
                      <span className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full bg-emerald-400 border-2 border-white dark:border-slate-900" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-bold text-[#0b1d36] dark:text-white truncate">
                      {p.username}
                    </p>
                    <p className="text-[11px] text-slate-500 capitalize">
                      {p.role}
                      {p.classLevel ? ` · ${p.classLevel}` : ''} ·{' '}
                      {computeLevelFromXP(p.totalXP).level}
                    </p>
                  </div>
                </div>
                {p.bio && (
                  <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2">{p.bio}</p>
                )}
                <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 pt-1.5 border-t border-slate-100 dark:border-slate-800">
                  <span className="font-semibold text-[#0d6a45] dark:text-emerald-400 tabular-nums">
                    {p.totalXP} XP · {p.badges.length} badge{p.badges.length === 1 ? '' : 's'}
                  </span>
                  {currentUid && p.uid !== currentUid && onMessageUser ? (
                    <span
                      role="button"
                      tabIndex={0}
                      onClick={(e) => {
                        e.stopPropagation();
                        onMessageUser(p);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          e.stopPropagation();
                          onMessageUser(p);
                        }
                      }}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-emerald-50 dark:bg-emerald-950/50 text-[#0d6a45] dark:text-emerald-400 font-semibold hover:bg-emerald-100 dark:hover:bg-emerald-900/60"
                    >
                      <MessageCircle className="h-3 w-3" />
                      <span>Message</span>
                    </span>
                  ) : null}
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
