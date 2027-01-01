import { Award, Crown, Flame, Footprints, MessageCircle, ClipboardList, X } from 'lucide-react';
import type { AchievementDef, CommunityLevelName } from '../shared/communityTypes';

export interface AchievementToastItem {
  id: string;
  title: string;
  description: string;
  kind: 'badge' | 'level' | 'xp';
  badgeIcon?: AchievementDef['icon'];
  levelName?: CommunityLevelName;
  points?: number;
}

function renderIcon(icon?: AchievementDef['icon']) {
  switch (icon) {
    case 'footprints':
      return <Footprints className="h-5 w-5" />;
    case 'flame':
      return <Flame className="h-5 w-5" />;
    case 'message':
      return <MessageCircle className="h-5 w-5" />;
    case 'clipboard':
      return <ClipboardList className="h-5 w-5" />;
    case 'crown':
      return <Crown className="h-5 w-5" />;
    default:
      return <Award className="h-5 w-5" />;
  }
}

export function AchievementToast({
  item,
  onDismiss,
}: {
  item: AchievementToastItem | null;
  onDismiss: () => void;
}) {
  if (!item) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-4 right-4 left-4 sm:left-auto z-50 sm:w-80 rounded-xl bg-[#0b1d36] text-white border border-emerald-500/40 shadow-xl p-4 flex items-start gap-3 transition-transform duration-300 motion-reduce:transition-none"
    >
      <div className="h-10 w-10 rounded-full bg-[#0d6a45] text-emerald-100 flex items-center justify-center shrink-0">
        {renderIcon(item.badgeIcon)}
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-[11px] font-semibold uppercase tracking-wide text-emerald-300">
          {item.kind === 'level'
            ? 'Level Upgrade'
            : item.kind === 'xp'
            ? `+${item.points || 0} XP Earned`
            : 'Achievement Unlocked'}
        </p>
        <p className="text-sm font-bold text-white truncate">{item.title}</p>
        <p className="text-xs text-slate-300 mt-0.5 leading-snug">{item.description}</p>
      </div>
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Dismiss notification"
        className="p-1 text-slate-400 hover:text-white shrink-0"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}
