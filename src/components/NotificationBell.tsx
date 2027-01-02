import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  CheckCheck,
  MessageCircle,
  MessageSquare,
  Heart,
  Award,
  Megaphone,
  ShieldAlert,
  TrendingUp,
} from 'lucide-react';
import { useAuth } from '../lib/authContext';
import {
  markAllNotificationsRead,
  markNotificationRead,
  subscribeAllRoomStatuses,
  subscribeMyNotifications,
  timestampToMs,
  type CommunityRoomStatusRecord,
  type NotificationRecord,
} from '../lib/communityDb';
import {
  COMMUNITY_OPEN_EVENT,
  formatRelativeTime,
  readRoomLastSeenMap,
  ROOM_SEEN_EVENT,
  saveAllRoomsLastSeen,
  saveRoomLastSeen,
  type NotificationType,
} from '../shared/communityTypes';
import type { PageKey } from '../pages/HomePage';

function iconForType(type: NotificationType | 'room_message') {
  switch (type) {
    case 'direct_message':
      return <MessageCircle className="h-3.5 w-3.5 text-[#0d6a45] dark:text-emerald-400" />;
    case 'room_message':
      return <MessageSquare className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />;
    case 'reply':
      return <MessageSquare className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" />;
    case 'reaction':
      return <Heart className="h-3.5 w-3.5 text-rose-600 dark:text-rose-400" />;
    case 'achievement':
      return <Award className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />;
    case 'level_up':
    case 'leaderboard':
      return <TrendingUp className="h-3.5 w-3.5 text-[#0d6a45] dark:text-emerald-400" />;
    case 'moderation':
      return <ShieldAlert className="h-3.5 w-3.5 text-red-600 dark:text-red-400" />;
    default:
      return <Megaphone className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />;
  }
}

export function NotificationBell({
  onNavigate,
  variant = 'dark',
}: {
  onNavigate: (page: PageKey) => void;
  variant?: 'dark' | 'light';
}) {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<NotificationRecord[]>([]);
  const [roomStatuses, setRoomStatuses] = useState<CommunityRoomStatusRecord[]>([]);
  const [seenMap, setSeenMap] = useState<Record<string, number>>(() => readRoomLastSeenMap());
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!user) {
      setItems([]);
      setRoomStatuses([]);
      return;
    }
    const unsubNotifs = subscribeMyNotifications(user.uid, setItems);
    const unsubRooms = subscribeAllRoomStatuses(setRoomStatuses);
    const onSeen = () => setSeenMap(readRoomLastSeenMap());
    window.addEventListener(ROOM_SEEN_EVENT, onSeen);
    return () => {
      unsubNotifs();
      unsubRooms();
      window.removeEventListener(ROOM_SEEN_EVENT, onSeen);
    };
  }, [user]);

  useEffect(() => {
    if (!open) return;
    function handleOutside(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [open]);

  const unreadRoomAlerts = useMemo(() => {
    if (!user) return [];
    return roomStatuses.filter(
      (s) =>
        s.lastMessageSenderId !== user.uid &&
        (s.lastMessageAtMs || 0) > (seenMap[s.roomId] || 0)
    );
  }, [roomStatuses, seenMap, user]);

  if (!user) return null;

  const unreadDirectCount = items.filter((i) => !i.read).length;
  const unreadCount = unreadDirectCount + unreadRoomAlerts.length;

  function handleMarkAllRead() {
    void markAllNotificationsRead(items);
    const updates: Record<string, number> = {};
    for (const s of roomStatuses) {
      if (s.lastMessageAtMs > 0) updates[s.roomId] = s.lastMessageAtMs;
    }
    saveAllRoomsLastSeen(updates);
  }

  function openCommunityTarget(detail: { tab: 'chat' | 'messages'; roomId?: string; threadId?: string }) {
    onNavigate('community');
    window.setTimeout(() => {
      window.dispatchEvent(new CustomEvent(COMMUNITY_OPEN_EVENT, { detail }));
    }, 60);
    setOpen(false);
  }

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={`Notifications${unreadCount > 0 ? `, ${unreadCount} unread` : ''}`}
        className={`relative p-2 rounded-lg transition-colors ${
          variant === 'dark'
            ? 'text-slate-200 hover:bg-white/10 hover:text-white'
            : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
        }`}
      >
        <Bell className="h-4 w-4" />
        {unreadCount > 0 && (
          <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-rose-600 text-white text-[10px] font-bold flex items-center justify-center leading-none">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-80 max-w-[90vw] rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-xl z-50 overflow-hidden text-slate-900 dark:text-slate-100">
          <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
            <h3 className="text-xs font-bold text-[#0b1d36] dark:text-white">
              Notifications {unreadCount > 0 ? `(${unreadCount})` : ''}
            </h3>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={handleMarkAllRead}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-[#0d6a45] dark:text-emerald-400 hover:underline"
              >
                <CheckCheck className="h-3.5 w-3.5" />
                <span>Mark all read</span>
              </button>
            )}
          </div>

          <div className="max-h-80 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
            {unreadRoomAlerts.length === 0 && items.length === 0 ? (
              <p className="px-4 py-6 text-xs text-center text-slate-500 dark:text-slate-400">
                No notifications yet. New messages, replies, reactions, badges, and announcements appear here.
              </p>
            ) : (
              <>
                {unreadRoomAlerts.map((r) => (
                  <button
                    key={`room_${r.roomId}`}
                    type="button"
                    onClick={() => {
                      saveRoomLastSeen(r.roomId, r.lastMessageAtMs || Date.now());
                      openCommunityTarget({ tab: 'chat', roomId: r.roomId });
                    }}
                    className="w-full text-left px-4 py-3 flex items-start gap-2.5 bg-emerald-50/60 dark:bg-emerald-950/25 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 transition-colors"
                  >
                    <span className="mt-0.5 shrink-0">{iconForType('room_message')}</span>
                    <span className="flex-1 min-w-0">
                      <span className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-[#0b1d36] dark:text-white truncate">
                          {r.roomName}
                        </span>
                        <span className="text-[10px] text-slate-400 shrink-0">
                          {formatRelativeTime(r.lastMessageAtMs)}
                        </span>
                      </span>
                      <span className="block text-[11px] text-slate-600 dark:text-slate-300 mt-0.5 leading-snug truncate">
                        <strong>{r.lastMessageSenderName}:</strong> {r.lastMessageExcerpt}
                      </span>
                    </span>
                  </button>
                ))}

                {items.map((n) => (
                  <button
                    key={n.id}
                    type="button"
                    onClick={() => {
                      if (!n.read) void markNotificationRead(n.id);
                      if (n.targetPage === 'community') {
                        if (n.targetRef?.startsWith('dm:')) {
                          openCommunityTarget({ tab: 'messages', threadId: n.targetRef.slice(3) });
                        } else if (n.targetRef) {
                          openCommunityTarget({ tab: 'chat', roomId: n.targetRef });
                        } else {
                          onNavigate('community');
                          setOpen(false);
                        }
                        return;
                      }
                      if (n.targetPage === 'my-progress') {
                        onNavigate('my-progress');
                      }
                      setOpen(false);
                    }}
                    className={`w-full text-left px-4 py-3 flex items-start gap-2.5 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors ${
                      !n.read ? 'bg-emerald-50/50 dark:bg-emerald-950/20' : ''
                    }`}
                  >
                    <span className="mt-0.5 shrink-0">{iconForType(n.type)}</span>
                    <span className="flex-1 min-w-0">
                      <span className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-[#0b1d36] dark:text-white truncate">
                          {n.title}
                        </span>
                        <span className="text-[10px] text-slate-400 shrink-0">
                          {formatRelativeTime(timestampToMs(n.createdAt))}
                        </span>
                      </span>
                      <span className="block text-[11px] text-slate-600 dark:text-slate-300 mt-0.5 leading-snug">
                        {n.body}
                      </span>
                    </span>
                  </button>
                ))}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
