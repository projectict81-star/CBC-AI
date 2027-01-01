import { useEffect, useMemo, useState } from 'react';
import { Award, Medal, ShieldCheck, Trophy, Users } from 'lucide-react';
import {
  getCommunityConfig,
  listCommunityProfiles,
  type CommunityProfileRecord,
} from '../../lib/communityDb';
import {
  computeLevelFromXP,
  DEFAULT_ACHIEVEMENTS,
  DEFAULT_COMMUNITY_CONFIG,
  getUtcMonthKey,
  getUtcWeekKey,
  type XpRuleConfig,
} from '../../shared/communityTypes';

type BoardCategory = 'global' | 'weekly' | 'monthly' | 'teachers' | 'students';

export function LeaderboardView({
  currentUid,
  myProfile,
  onSelectProfile,
}: {
  currentUid: string | null;
  myProfile: CommunityProfileRecord | null;
  onSelectProfile: (profile: CommunityProfileRecord) => void;
}) {
  const [category, setCategory] = useState<BoardCategory>('global');
  const [profiles, setProfiles] = useState<CommunityProfileRecord[]>([]);
  const [config, setConfig] = useState<XpRuleConfig>(DEFAULT_COMMUNITY_CONFIG);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const [list, cfg] = await Promise.all([
          listCommunityProfiles(150),
          getCommunityConfig(),
        ]);
        if (active) {
          setProfiles(list);
          setConfig(cfg);
        }
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : 'Could not load leaderboard.');
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, []);

  const weekKey = getUtcWeekKey();
  const monthKey = getUtcMonthKey();

  const ranked = useMemo(() => {
    const eligible = profiles.filter((p) => !p.isSuspended && p.showOnLeaderboard !== false);
    const filtered =
      category === 'teachers'
        ? eligible.filter((p) => p.role === 'teacher')
        : category === 'students'
        ? eligible.filter((p) => p.role === 'student')
        : eligible;

    const getScore = (p: CommunityProfileRecord) => {
      if (category === 'weekly') return p.weeklyPeriodKey === weekKey ? p.weeklyXP || 0 : 0;
      if (category === 'monthly') return p.monthlyPeriodKey === monthKey ? p.monthlyXP || 0 : 0;
      return p.totalXP || 0;
    };

    return filtered
      .map((profile) => ({ profile, score: getScore(profile) }))
      .sort((a, b) => b.score - a.score || a.profile.username.localeCompare(b.profile.username));
  }, [profiles, category, weekKey, monthKey]);

  const topList = ranked.slice(0, 25);
  const myRankIndex = currentUid
    ? ranked.findIndex((entry) => entry.profile.uid === currentUid)
    : -1;
  const myEntryOutsideTop = myRankIndex >= 25 ? ranked[myRankIndex] : null;

  if (!config.leaderboardEnabled) {
    return (
      <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-8 text-center space-y-2">
        <Trophy className="h-7 w-7 mx-auto text-slate-400" />
        <p className="text-sm font-semibold text-[#0b1d36] dark:text-white">
          Leaderboard is currently paused by administrators.
        </p>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          You can still earn XP and unlock badges inside My Progress.
        </p>
      </div>
    );
  }

  const tabs: Array<{ id: BoardCategory; label: string }> = [
    { id: 'global', label: 'Global' },
    { id: 'weekly', label: 'Weekly' },
    { id: 'monthly', label: 'Monthly' },
    { id: 'teachers', label: 'Teachers' },
    { id: 'students', label: 'Students' },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-[#0b1d36] dark:text-white">
            Positive Participation Leaderboard
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
            Ranks earned XP from learning activities and helpful contributions — never private grades.
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setCategory(t.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                category === t.id
                  ? 'bg-[#0b1d36] text-white dark:bg-[#0d6a45]'
                  : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* Current User Highlight */}
      {myProfile && (
        <div className="rounded-xl bg-[#0b1d36] text-white p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="h-10 w-10 rounded-full bg-[#0d6a45] flex items-center justify-center font-bold text-sm shrink-0">
              {myRankIndex >= 0 ? `#${myRankIndex + 1}` : '—'}
            </div>
            <div className="min-w-0">
              <p className="text-sm font-bold truncate">
                {myProfile.username} <span className="text-emerald-300 font-normal">(You)</span>
              </p>
              <p className="text-xs text-slate-300">
                {computeLevelFromXP(myProfile.totalXP).level} · {myProfile.badges.length} badge
                {myProfile.badges.length === 1 ? '' : 's'}
                {!myProfile.showOnLeaderboard ? ' · Hidden from public leaderboard' : ''}
              </p>
            </div>
          </div>
          <div className="text-right">
            <p className="text-lg font-bold tabular-nums text-emerald-300">
              {category === 'weekly'
                ? myProfile.weeklyPeriodKey === weekKey
                  ? myProfile.weeklyXP
                  : 0
                : category === 'monthly'
                ? myProfile.monthlyPeriodKey === monthKey
                  ? myProfile.monthlyXP
                  : 0
                : myProfile.totalXP}{' '}
              XP
            </p>
            <p className="text-[11px] text-slate-300">
              Weekly reset: {config.weeklyResetLabel}
            </p>
          </div>
        </div>
      )}

      {error && (
        <div className="rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-xs text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      {loading ? (
        <p className="text-sm text-slate-500 py-8 text-center">Loading community standings...</p>
      ) : topList.length === 0 ? (
        <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-8 text-center space-y-2">
          <Users className="h-7 w-7 mx-auto text-slate-400" />
          <p className="text-sm font-semibold text-[#0b1d36] dark:text-white">
            No learners listed in this category yet
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Complete a learning activity, lesson plan, quiz, or helpful community contribution to earn XP.
          </p>
        </div>
      ) : (
        <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 dark:bg-slate-950 text-xs text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="px-4 py-3 w-16">Rank</th>
                <th className="px-4 py-3">Member</th>
                <th className="px-4 py-3 hidden sm:table-cell">Level</th>
                <th className="px-4 py-3 hidden md:table-cell">Badges</th>
                <th className="px-4 py-3 text-right">XP</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {topList.map((entry, idx) => {
                const isMe = entry.profile.uid === currentUid;
                const badgeTitles = entry.profile.badges
                  .slice(0, 3)
                  .map((id) => DEFAULT_ACHIEVEMENTS.find((b) => b.id === id)?.title || id);
                return (
                  <tr
                    key={entry.profile.uid}
                    onClick={() => onSelectProfile(entry.profile)}
                    className={`cursor-pointer transition-colors ${
                      isMe
                        ? 'bg-emerald-50/70 dark:bg-emerald-950/30'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
                    }`}
                  >
                    <td className="px-4 py-3 font-bold tabular-nums">
                      {idx === 0 ? (
                        <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400">
                          <Trophy className="h-4 w-4" /> 1
                        </span>
                      ) : idx === 1 ? (
                        <span className="inline-flex items-center gap-1 text-slate-500 dark:text-slate-300">
                          <Medal className="h-4 w-4" /> 2
                        </span>
                      ) : idx === 2 ? (
                        <span className="inline-flex items-center gap-1 text-amber-800 dark:text-amber-500">
                          <Award className="h-4 w-4" /> 3
                        </span>
                      ) : (
                        <span className="text-slate-500">#{idx + 1}</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="h-8 w-8 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden flex items-center justify-center text-xs font-bold text-[#0b1d36] dark:text-white shrink-0">
                          {entry.profile.photoURL ? (
                            <img
                              src={entry.profile.photoURL}
                              alt=""
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            entry.profile.username.slice(0, 1).toUpperCase()
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="font-semibold text-[#0b1d36] dark:text-white truncate">
                            {entry.profile.username}
                            {isMe && (
                              <span className="ml-1.5 text-[11px] font-medium text-[#0d6a45] dark:text-emerald-400">
                                (You)
                              </span>
                            )}
                          </p>
                          <p className="text-[11px] text-slate-500 capitalize">
                            {entry.profile.role}
                            {entry.profile.classLevel ? ` · ${entry.profile.classLevel}` : ''}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 hidden sm:table-cell text-xs text-slate-700 dark:text-slate-300">
                      {computeLevelFromXP(entry.profile.totalXP).level}
                    </td>
                    <td className="px-4 py-3 hidden md:table-cell text-xs text-slate-500 dark:text-slate-400">
                      {badgeTitles.length > 0 ? badgeTitles.join(', ') : '—'}
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-bold tabular-nums text-[#0d6a45] dark:text-emerald-400">
                      {entry.score}
                    </td>
                  </tr>
                );
              })}

              {myEntryOutsideTop && (
                <tr className="bg-emerald-50/70 dark:bg-emerald-950/30 border-t-2 border-emerald-300 dark:border-emerald-800">
                  <td className="px-4 py-3 font-bold tabular-nums text-[#0d6a45] dark:text-emerald-400">
                    #{myRankIndex + 1}
                  </td>
                  <td className="px-4 py-3 font-semibold text-[#0b1d36] dark:text-white">
                    {myEntryOutsideTop.profile.username} (You)
                  </td>
                  <td className="px-4 py-3 hidden sm:table-cell text-xs">
                    {computeLevelFromXP(myEntryOutsideTop.profile.totalXP).level}
                  </td>
                  <td className="px-4 py-3 hidden md:table-cell text-xs text-slate-500">
                    {myEntryOutsideTop.profile.badges.length} earned
                  </td>
                  <td className="px-4 py-3 text-right font-mono font-bold tabular-nums text-[#0d6a45] dark:text-emerald-400">
                    {myEntryOutsideTop.score}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* How XP is Earned */}
      <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 space-y-2">
        <div className="flex items-center gap-2 text-xs font-bold text-[#0b1d36] dark:text-white">
          <ShieldCheck className="h-4 w-4 text-[#0d6a45] dark:text-emerald-400" />
          <span>Fair XP Rules &amp; Daily Limits (Max {config.totalDailyCap} XP/day)</span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs text-slate-600 dark:text-slate-300">
          <div>Learning activity: <strong>+{config.points.learning_activity} XP</strong></div>
          <div>Lesson plan: <strong>+{config.points.lesson_plan} XP</strong></div>
          <div>Scheme of work: <strong>+{config.points.scheme_of_work} XP</strong></div>
          <div>Assessment set: <strong>+{config.points.assessment_questions} XP</strong></div>
          <div>Quiz / Exam: <strong>+{config.points.quiz_completed} XP</strong></div>
          <div>Daily goal: <strong>+{config.points.daily_goal} XP</strong></div>
          <div>Helpful post: <strong>+{config.points.helpful_contribution} XP</strong></div>
          <div>Peer recognition: <strong>+{config.points.helpful_recognition} XP</strong></div>
        </div>
      </div>
    </div>
  );
}
