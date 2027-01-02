import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  BarChart3,
  MessageCircle,
  MessageSquare,
  ShieldCheck,
  Trophy,
  Users,
} from 'lucide-react';
import { useAuth } from '../lib/authContext';
import {
  awardCommunityXp,
  ensureCommunityProfile,
  getCommunityProfile,
  subscribeAllRoomStatuses,
  subscribeMyDirectThreads,
  type CommunityProfileRecord,
  type CommunityRoomStatusRecord,
} from '../lib/communityDb';
import {
  COMMUNITY_OPEN_EVENT,
  computeLevelFromXP,
  readRoomLastSeenMap,
  ROOM_SEEN_EVENT,
  type CommunityRole,
  type CommunityTab,
} from '../shared/communityTypes';
import { CommunityChatView } from '../components/community/CommunityChatView';
import { DirectMessagesView } from '../components/community/DirectMessagesView';
import { LeaderboardView } from '../components/community/LeaderboardView';
import { ActivityFeedView } from '../components/community/ActivityFeedView';
import { CommunityProfilesView } from '../components/community/CommunityProfilesView';
import {
  AchievementToast,
  type AchievementToastItem,
} from '../components/AchievementToast';

export function CommunityHubPage({
  initialTab = 'chat',
  onOpenMyProgress,
}: {
  initialTab?: CommunityTab;
  onOpenMyProgress: () => void;
}) {
  const { user, profile, isAdmin, signInWithGoogle, signingIn } = useAuth();
  const [tab, setTab] = useState<CommunityTab>(initialTab);
  const [communityProfile, setCommunityProfile] = useState<CommunityProfileRecord | null>(null);
  const [selectedProfile, setSelectedProfile] = useState<CommunityProfileRecord | null>(null);
  const [loadingProfile, setLoadingProfile] = useState(false);
  const [initError, setInitError] = useState<string | null>(null);
  const [toast, setToast] = useState<AchievementToastItem | null>(null);
  const [roomStatuses, setRoomStatuses] = useState<CommunityRoomStatusRecord[]>([]);
  const [seenMap, setSeenMap] = useState<Record<string, number>>(() => readRoomLastSeenMap());
  const [unreadDmCount, setUnreadDmCount] = useState(0);
  const [targetRoomId, setTargetRoomId] = useState<string | null>(null);
  const [targetThreadId, setTargetThreadId] = useState<string | null>(null);
  const [targetDmUser, setTargetDmUser] = useState<{
    uid: string;
    username: string;
    role: CommunityRole;
  } | null>(null);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    if (!user) {
      setRoomStatuses([]);
      setUnreadDmCount(0);
      return;
    }
    const unsubRooms = subscribeAllRoomStatuses(setRoomStatuses);
    const unsubDms = subscribeMyDirectThreads(user.uid, (threads) => {
      const unread = threads.filter(
        (t) =>
          t.lastMessageSenderId &&
          t.lastMessageSenderId !== user.uid &&
          t.lastMessageAtMs > (t.lastReadAtMs?.[user.uid] || 0)
      ).length;
      setUnreadDmCount(unread);
    });
    const onSeen = () => setSeenMap(readRoomLastSeenMap());
    const onOpen = (e: Event) => {
      const detail = (e as CustomEvent<{ tab?: CommunityTab; roomId?: string; threadId?: string }>).detail;
      if (!detail) return;
      if (detail.tab) setTab(detail.tab);
      if (detail.roomId) setTargetRoomId(detail.roomId);
      if (detail.threadId) setTargetThreadId(detail.threadId);
    };
    window.addEventListener(ROOM_SEEN_EVENT, onSeen);
    window.addEventListener(COMMUNITY_OPEN_EVENT, onOpen);
    return () => {
      unsubRooms();
      unsubDms();
      window.removeEventListener(ROOM_SEEN_EVENT, onSeen);
      window.removeEventListener(COMMUNITY_OPEN_EVENT, onOpen);
    };
  }, [user]);

  const handleMessageUser = useCallback(
    (target: { uid: string; username: string; role: CommunityRole }) => {
      if (!user || target.uid === user.uid) return;
      setTargetDmUser(target);
      setTargetThreadId(null);
      setTab('messages');
    },
    [user]
  );

  const refreshMyCommunityProfile = useCallback(async () => {
    if (!user) {
      setCommunityProfile(null);
      return;
    }
    const existing = await getCommunityProfile(user.uid);
    if (existing) setCommunityProfile(existing);
  }, [user]);

  useEffect(() => {
    let active = true;
    async function init() {
      if (!user) {
        setCommunityProfile(null);
        setInitError(null);
        return;
      }
      if (!user.emailVerified) {
        setInitError('Please verify your Google account email to join the community.');
        return;
      }
      setLoadingProfile(true);
      setInitError(null);
      try {
        const ensured = await ensureCommunityProfile({
          uid: user.uid,
          displayName: profile?.displayName || user.displayName || 'CBC Learner',
          photoURL: user.photoURL || undefined,
          role: isAdmin ? 'admin' : profile?.role === 'teacher' ? 'teacher' : 'student',
          classLevel: profile?.classLevel || 'S1',
          isAdmin,
        });
        if (active) setCommunityProfile(ensured);
      } catch (err) {
        if (active) {
          setInitError(
            err instanceof Error
              ? err.message
              : 'Could not initialize your community profile right now.'
          );
        }
      } finally {
        if (active) setLoadingProfile(false);
      }
    }
    void init();
    return () => {
      active = false;
    };
  }, [user, profile?.displayName, profile?.role, profile?.classLevel, isAdmin]);

  const handleContributionXp = useCallback(
    async (txKey: string, label: string) => {
      if (!user || !communityProfile) return;
      const res = await awardCommunityXp({
        userId: user.uid,
        activityType: 'helpful_contribution',
        txKey,
        label,
      });
      if (res.awarded) {
        await refreshMyCommunityProfile();
        if (res.unlockedBadges.length > 0) {
          const b = res.unlockedBadges[0];
          setToast({
            id: `badge_${b.id}_${Date.now()}`,
            kind: 'badge',
            title: b.title,
            description: b.description,
            badgeIcon: b.icon,
          });
        } else if (res.leveledUpTo) {
          setToast({
            id: `lvl_${res.leveledUpTo}_${Date.now()}`,
            kind: 'level',
            title: `Reached ${res.leveledUpTo}!`,
            description: `You now have ${res.newTotalXP} XP in the Uganda CBC AI community.`,
            levelName: res.leveledUpTo,
          });
        } else {
          setToast({
            id: `xp_${Date.now()}`,
            kind: 'xp',
            title: label,
            description: 'Keep sharing helpful CBC knowledge!',
            points: res.points,
          });
        }
      }
    },
    [user, communityProfile, refreshMyCommunityProfile]
  );

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 5000);
    return () => window.clearTimeout(t);
  }, [toast]);

  if (!user) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-14 text-center space-y-4">
        <div className="h-12 w-12 rounded-2xl bg-[#0d6a45]/10 text-[#0d6a45] dark:text-emerald-400 mx-auto flex items-center justify-center">
          <Users className="h-6 w-6" />
        </div>
        <h1 className="text-2xl font-bold text-[#0b1d36] dark:text-white">
          Uganda CBC AI Community
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 max-w-lg mx-auto">
          Sign in with Google to join 9 live subject discussion rooms, view the positive participation leaderboard, share study updates, earn XP badges, and customize your community profile.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-2 text-xs text-slate-500 dark:text-slate-400">
          <span className="inline-flex items-center gap-1">
            <ShieldCheck className="h-3.5 w-3.5 text-[#0d6a45]" />
            Emails and private grades stay private
          </span>
          <span aria-hidden="true">·</span>
          <span>Moderated rooms &amp; safe 1-to-1 messages</span>
        </div>
        <button
          type="button"
          disabled={signingIn}
          onClick={() => void signInWithGoogle()}
          className="px-5 py-2.5 rounded-lg bg-[#0d6a45] text-white text-sm font-semibold hover:bg-[#0a5236] disabled:opacity-60"
        >
          {signingIn ? 'Signing in...' : 'Sign in with Google to Join'}
        </button>
      </div>
    );
  }

  const levelInfo = computeLevelFromXP(communityProfile?.totalXP || 0);

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      {/* Header + Compact XP Status */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-[#0d6a45] dark:text-emerald-400">
            Community &amp; Social Learning
          </p>
          <h1 className="text-2xl font-bold text-[#0b1d36] dark:text-white mt-0.5">
            CBC AI Community Hub
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Learn together across Uganda, collaborate on lessons, and celebrate steady progress.
          </p>
        </div>

        {communityProfile && (
          <button
            type="button"
            onClick={onOpenMyProgress}
            className="text-left rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 px-4 py-2.5 hover:border-[#0d6a45] transition-colors flex items-center gap-3 self-start"
          >
            <div>
              <p className="text-xs font-bold text-[#0b1d36] dark:text-white">
                {levelInfo.level} · {communityProfile.totalXP} XP
              </p>
              <div className="w-36 h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 mt-1 overflow-hidden">
                <div
                  className="h-full bg-[#0d6a45] rounded-full transition-all"
                  style={{ width: `${levelInfo.progressPct}%` }}
                />
              </div>
            </div>
            <BarChart3 className="h-4 w-4 text-[#0d6a45] dark:text-emerald-400 shrink-0" />
          </button>
        )}
      </div>

      {/* Responsive Sub-Navigation */}
      <nav
        aria-label="Community sections"
        className="overflow-x-auto pb-1 -mx-4 px-4 sm:mx-0 sm:px-0"
      >
        <div className="inline-flex items-center gap-1 p-1 bg-slate-200/70 dark:bg-slate-800 rounded-xl min-w-max">
          {(
            [
              {
                id: 'chat',
                label: 'Community Chat',
                icon: MessageSquare,
                badge: roomStatuses.filter(
                  (s) =>
                    s.lastMessageSenderId !== user.uid &&
                    (s.lastMessageAtMs || 0) > (seenMap[s.roomId] || 0)
                ).length,
              },
              {
                id: 'messages',
                label: 'Messages',
                icon: MessageCircle,
                badge: unreadDmCount,
              },
              { id: 'leaderboard', label: 'Leaderboard', icon: Trophy, badge: 0 },
              { id: 'feed', label: 'Activity Feed', icon: Activity, badge: 0 },
              { id: 'profiles', label: 'User Profiles', icon: Users, badge: 0 },
            ] as Array<{ id: CommunityTab; label: string; icon: typeof MessageSquare; badge: number }>
          ).map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-white dark:bg-slate-900 text-[#0b1d36] dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-300 hover:text-[#0b1d36] dark:hover:text-white'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{item.label}</span>
                {item.badge > 0 && (
                  <span className="ml-0.5 min-w-[16px] h-4 px-1 rounded-full bg-rose-600 text-white text-[10px] font-bold flex items-center justify-center leading-none">
                    {item.badge > 9 ? '9+' : item.badge}
                  </span>
                )}
              </button>
            );
          })}
          <button
            type="button"
            onClick={onOpenMyProgress}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-[#0d6a45] dark:hover:text-emerald-400 whitespace-nowrap shrink-0"
          >
            <BarChart3 className="h-3.5 w-3.5" />
            <span>My Progress</span>
          </button>
        </div>
      </nav>

      {initError && (
        <div className="rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 px-4 py-3 text-xs text-amber-900 dark:text-amber-200">
          {initError}
        </div>
      )}

      {loadingProfile && !communityProfile ? (
        <p className="text-sm text-slate-500 py-8 text-center">Loading your community profile...</p>
      ) : communityProfile ? (
        <>
          {tab === 'chat' && (
            <CommunityChatView
              currentUid={user.uid}
              myProfile={communityProfile}
              isAdmin={isAdmin}
              initialRoomId={targetRoomId}
              roomStatuses={roomStatuses}
              onMessageUser={handleMessageUser}
              onContributionXp={(roomId, msgId) =>
                void handleContributionXp(`msg_${roomId}_${msgId}`, 'Helpful chat contribution')
              }
            />
          )}
          {tab === 'messages' && (
            <DirectMessagesView
              currentUid={user.uid}
              myProfile={communityProfile}
              isAdmin={isAdmin}
              initialThreadId={targetThreadId}
              initialTargetUser={targetDmUser}
              onClearInitialTarget={() => setTargetDmUser(null)}
              onThreadsUpdated={setUnreadDmCount}
            />
          )}
          {tab === 'leaderboard' && (
            <LeaderboardView
              currentUid={user.uid}
              myProfile={communityProfile}
              onSelectProfile={(p) => {
                setSelectedProfile(p);
                setTab('profiles');
              }}
            />
          )}
          {tab === 'feed' && (
            <ActivityFeedView
              currentUid={user.uid}
              myProfile={communityProfile}
              isAdmin={isAdmin}
              onContributionXp={(postId) =>
                void handleContributionXp(`post_${postId}`, 'Shared community update')
              }
            />
          )}
          {tab === 'profiles' && (
            <CommunityProfilesView
              currentUid={user.uid}
              myProfile={communityProfile}
              selectedProfile={selectedProfile}
              onSelectProfile={setSelectedProfile}
              onProfileUpdated={refreshMyCommunityProfile}
              onMessageUser={(p) =>
                handleMessageUser({ uid: p.uid, username: p.username, role: p.role })
              }
            />
          )}
        </>
      ) : null}

      <AchievementToast item={toast} onDismiss={() => setToast(null)} />
    </div>
  );
}
