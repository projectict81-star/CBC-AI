import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Ban,
  Check,
  Edit3,
  Flag,
  Lock,
  MessageCircle,
  MessageSquare,
  Reply,
  Search,
  Send,
  ShieldAlert,
  Smile,
  Trash2,
  X,
} from 'lucide-react';
import type { QueryDocumentSnapshot } from 'firebase/firestore';
import {
  blockCommunityUser,
  clearRoomMessagesAdmin,
  clearTypingStatus,
  deleteCommunityMessage,
  editCommunityMessage,
  listCommunityRooms,
  listMyBlocks,
  loadOlderRoomMessages,
  sendCommunityMessage,
  setTypingStatus,
  submitCommunityReport,
  subscribeRoomMessages,
  subscribeRoomTyping,
  timestampToMs,
  unblockCommunityUser,
  type CommunityBlockRecord,
  type CommunityMessageRecord,
  type CommunityProfileRecord,
  type CommunityRoomRecord,
  type CommunityRoomStatusRecord,
  type TypingUserRecord,
} from '../../lib/communityDb';
import {
  checkMessageSafety,
  COMMUNITY_EMOJIS,
  COMMUNITY_GUIDELINES,
  DEFAULT_COMMUNITY_ROOMS,
  formatRelativeTime,
  readRoomLastSeenMap,
  ROOM_SEEN_EVENT,
  saveRoomLastSeen,
  type CommunityRole,
} from '../../shared/communityTypes';

export function CommunityChatView({
  currentUid,
  myProfile,
  isAdmin,
  initialRoomId,
  roomStatuses = [],
  onMessageUser,
  onContributionXp,
}: {
  currentUid: string;
  myProfile: CommunityProfileRecord;
  isAdmin: boolean;
  initialRoomId?: string | null;
  roomStatuses?: CommunityRoomStatusRecord[];
  onMessageUser?: (target: { uid: string; username: string; role: CommunityRole }) => void;
  onContributionXp: (roomId: string, messageId: string) => void;
}) {
  const [rooms, setRooms] = useState<CommunityRoomRecord[]>(
    DEFAULT_COMMUNITY_ROOMS.map((r) => ({ ...r, isLocked: false }))
  );
  const [activeRoomId, setActiveRoomId] = useState(
    initialRoomId || DEFAULT_COMMUNITY_ROOMS[0].id
  );
  const [messages, setMessages] = useState<CommunityMessageRecord[]>([]);
  const [olderMessages, setOlderMessages] = useState<CommunityMessageRecord[]>([]);
  const [oldestDoc, setOldestDoc] = useState<QueryDocumentSnapshot | null>(null);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [typingUsers, setTypingUsers] = useState<TypingUserRecord[]>([]);
  const [blocks, setBlocks] = useState<CommunityBlockRecord[]>([]);
  const [seenMap, setSeenMap] = useState<Record<string, number>>(() => readRoomLastSeenMap());
  const [searchQuery, setSearchQuery] = useState('');
  const [showGuidelines, setShowGuidelines] = useState(false);
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);

  // Composer state
  const [draft, setDraft] = useState('');
  const [replyTo, setReplyTo] = useState<CommunityMessageRecord | null>(null);
  const [editingMsgId, setEditingMsgId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState('');
  const [reportingMsg, setReportingMsg] = useState<CommunityMessageRecord | null>(null);
  const [reportReason, setReportReason] = useState('');
  const [sending, setSending] = useState(false);
  const [confirmClearRoom, setConfirmClearRoom] = useState(false);
  const [clearingRoom, setClearingRoom] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [lastSentAtMs, setLastSentAtMs] = useState(0);

  const listEndRef = useRef<HTMLDivElement>(null);
  const typingTimerRef = useRef<number | null>(null);
  const lastTypingPingRef = useRef(0);

  useEffect(() => {
    let active = true;
    void (async () => {
      const [roomList, blockList] = await Promise.all([
        listCommunityRooms(),
        listMyBlocks(currentUid),
      ]);
      if (active) {
        setRooms(roomList);
        setBlocks(blockList);
      }
    })();
    return () => {
      active = false;
    };
  }, [currentUid]);

  useEffect(() => {
    if (initialRoomId) setActiveRoomId(initialRoomId);
  }, [initialRoomId]);

  useEffect(() => {
    const onSeen = () => setSeenMap(readRoomLastSeenMap());
    window.addEventListener(ROOM_SEEN_EVENT, onSeen);
    return () => window.removeEventListener(ROOM_SEEN_EVENT, onSeen);
  }, []);

  const unreadRooms = useMemo(() => {
    const map: Record<string, boolean> = {};
    for (const status of roomStatuses) {
      if (status.roomId === activeRoomId) continue;
      if (status.lastMessageSenderId === currentUid) continue;
      const seenAt = seenMap[status.roomId] || 0;
      if ((status.lastMessageAtMs || 0) > seenAt) {
        map[status.roomId] = true;
      }
    }
    return map;
  }, [roomStatuses, activeRoomId, currentUid, seenMap]);

  useEffect(() => {
    const status = roomStatuses.find((s) => s.roomId === activeRoomId);
    if (status && status.lastMessageAtMs > (readRoomLastSeenMap()[activeRoomId] || 0)) {
      saveRoomLastSeen(activeRoomId, status.lastMessageAtMs);
    }
  }, [activeRoomId, roomStatuses]);

  useEffect(() => {
    setOlderMessages([]);
    setOldestDoc(null);
    setReplyTo(null);
    setEditingMsgId(null);
    setError(null);

    const unsubMsgs = subscribeRoomMessages(
      activeRoomId,
      (latest, oldest) => {
        setMessages(latest);
        setOldestDoc(oldest);
        const lastSeen = readRoomLastSeenMap()[activeRoomId] || 0;
        const newestMs = latest.length > 0 ? timestampToMs(latest[latest.length - 1].createdAt) : 0;
        const statusMs = roomStatuses.find((s) => s.roomId === activeRoomId)?.lastMessageAtMs || 0;
        const markMs = Math.max(newestMs, statusMs);
        if (markMs > lastSeen) {
          saveRoomLastSeen(activeRoomId, markMs);
        }
      },
      (err) => {
        setError(
          err.message.includes('index')
            ? 'Chat room is syncing its index. Please refresh in a moment.'
            : 'Could not connect to live chat right now.'
        );
      }
    );

    const unsubTyping = subscribeRoomTyping(activeRoomId, currentUid, (users) => {
      setTypingUsers(users);
    });

    return () => {
      unsubMsgs();
      unsubTyping();
      void clearTypingStatus(activeRoomId, currentUid);
    };
  }, [activeRoomId, currentUid]);

  const blockedIds = useMemo(() => new Set(blocks.map((b) => b.blockedId)), [blocks]);

  const combinedMessages = useMemo(() => {
    const byId = new Map<string, CommunityMessageRecord>();
    for (const m of olderMessages) byId.set(m.id, m);
    for (const m of messages) byId.set(m.id, m);
    return Array.from(byId.values())
      .filter((m) => !blockedIds.has(m.senderId))
      .filter((m) => {
        const q = searchQuery.trim().toLowerCase();
        if (!q) return true;
        return m.text.toLowerCase().includes(q) || m.senderName.toLowerCase().includes(q);
      })
      .sort((a, b) => timestampToMs(a.createdAt) - timestampToMs(b.createdAt));
  }, [olderMessages, messages, blockedIds, searchQuery]);

  const activeRoom = rooms.find((r) => r.id === activeRoomId) || rooms[0];
  const isLockedForUser = Boolean(activeRoom?.isLocked && !isAdmin);

  useEffect(() => {
    if (!searchQuery.trim() && olderMessages.length === 0) {
      listEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  }, [messages.length, searchQuery, olderMessages.length]);

  function handleDraftChange(val: string) {
    setDraft(val);
    const now = Date.now();
    if (val.trim().length > 0 && now - lastTypingPingRef.current > 3500) {
      lastTypingPingRef.current = now;
      void setTypingStatus(activeRoomId, currentUid, myProfile.username);
    }
    if (typingTimerRef.current) window.clearTimeout(typingTimerRef.current);
    typingTimerRef.current = window.setTimeout(() => {
      void clearTypingStatus(activeRoomId, currentUid);
    }, 4500);
  }

  async function handleSend(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    if (myProfile.isSuspended && !isAdmin) {
      setError('Your account is currently restricted from posting in community chat.');
      return;
    }
    if (isLockedForUser) {
      setError('This room is currently locked by moderators.');
      return;
    }
    const now = Date.now();
    if (now - lastSentAtMs < 2500) {
      setError('Please wait a moment before sending another message.');
      return;
    }
    const check = checkMessageSafety(draft);
    if (!check.ok) {
      setError(check.reason || 'Invalid message.');
      return;
    }

    setSending(true);
    try {
      const msgId = await sendCommunityMessage({
        roomId: activeRoomId,
        roomName: activeRoom?.name,
        sender: {
          uid: currentUid,
          username: myProfile.username,
          role: isAdmin ? 'admin' : myProfile.role,
          photoURL: myProfile.photoURL,
        },
        text: draft.trim(),
        replyTo: replyTo
          ? {
              id: replyTo.id,
              senderId: replyTo.senderId,
              senderName: replyTo.senderName,
              text: replyTo.text,
            }
          : undefined,
      });
      setDraft('');
      setReplyTo(null);
      setShowEmojiPicker(false);
      setLastSentAtMs(Date.now());
      void clearTypingStatus(activeRoomId, currentUid);
      onContributionXp(activeRoomId, msgId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send message.');
    } finally {
      setSending(false);
    }
  }

  async function handleLoadOlder() {
    if (!oldestDoc || loadingOlder) return;
    setLoadingOlder(true);
    try {
      const res = await loadOlderRoomMessages(activeRoomId, oldestDoc, 30);
      setOlderMessages((prev) => [...res.messages, ...prev]);
      setOldestDoc(res.nextOldest);
    } catch {
      setError('Could not load earlier messages.');
    } finally {
      setLoadingOlder(false);
    }
  }

  async function handleSaveEdit(msgId: string) {
    const check = checkMessageSafety(editingText);
    if (!check.ok) {
      setError(check.reason || 'Invalid message.');
      return;
    }
    try {
      await editCommunityMessage(activeRoomId, msgId, editingText.trim());
      setEditingMsgId(null);
      setEditingText('');
      setNotice('Message updated.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not edit message.');
    }
  }

  async function handleDelete(msgId: string) {
    try {
      await deleteCommunityMessage(activeRoomId, msgId);
      setOlderMessages((prev) => prev.filter((m) => m.id !== msgId));
      setNotice('Message permanently deleted.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete message.');
    }
  }

  async function handleClearRoom() {
    if (!isAdmin || clearingRoom) return;
    setClearingRoom(true);
    setError(null);
    setNotice(null);
    try {
      const removed = await clearRoomMessagesAdmin(activeRoomId);
      setMessages([]);
      setOlderMessages([]);
      setOldestDoc(null);
      setConfirmClearRoom(false);
      setNotice(
        `Cleared ${removed} message${removed === 1 ? '' : 's'} from ${activeRoom?.name || 'this room'}.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not clear room messages.');
    } finally {
      setClearingRoom(false);
    }
  }

  async function handleReportSubmit() {
    if (!reportingMsg || reportReason.trim().length < 3) {
      setError('Please describe why you are reporting this message.');
      return;
    }
    try {
      await submitCommunityReport({
        reporterId: currentUid,
        targetType: 'message',
        targetId: reportingMsg.id,
        roomId: activeRoomId,
        targetUserId: reportingMsg.senderId,
        excerpt: reportingMsg.text,
        reason: reportReason.trim(),
      });
      setReportingMsg(null);
      setReportReason('');
      setNotice('Thank you. Your report has been sent to administrators for review.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not submit report.');
    }
  }

  async function handleToggleBlock(senderId: string, senderName: string) {
    if (senderId === currentUid) return;
    try {
      if (blockedIds.has(senderId)) {
        await unblockCommunityUser(currentUid, senderId);
      } else {
        await blockCommunityUser(currentUid, senderId, senderName);
      }
      setBlocks(await listMyBlocks(currentUid));
      setNotice(
        blockedIds.has(senderId)
          ? `Unblocked ${senderName}.`
          : `Blocked ${senderName}. Their messages are now hidden from your view.`
      );
    } catch {
      setError('Could not update block list.');
    }
  }

  return (
    <div className="space-y-5">
      {/* Safety & Guidelines Bar */}
      <div className="rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 px-4 py-3 flex flex-wrap items-center justify-between gap-2.5 text-xs">
        <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
          <ShieldAlert className="h-4 w-4 text-[#0d6a45] dark:text-emerald-400 shrink-0" />
          <span>Moderated learning rooms &amp; 1-to-1 study messages — report or block tools are always available.</span>
        </div>
        <button
          type="button"
          onClick={() => setShowGuidelines((v) => !v)}
          className="font-semibold text-[#0d6a45] dark:text-emerald-400 hover:underline whitespace-nowrap shrink-0"
        >
          {showGuidelines ? 'Hide Guidelines' : 'Community Guidelines'}
        </button>
      </div>

      {showGuidelines && (
        <div className="rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 p-4 space-y-2">
          <h3 className="text-xs font-bold text-[#0b1d36] dark:text-white">
            Uganda CBC AI Community Guidelines
          </h3>
          <ul className="list-disc pl-5 space-y-1 text-xs text-slate-700 dark:text-slate-300">
            {COMMUNITY_GUIDELINES.map((rule) => (
              <li key={rule}>{rule}</li>
            ))}
          </ul>
          {blocks.length > 0 && (
            <div className="pt-2 border-t border-emerald-200 dark:border-emerald-800 space-y-1">
              <p className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                Blocked users ({blocks.length}):
              </p>
              <div className="flex flex-wrap gap-1.5">
                {blocks.map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => void handleToggleBlock(b.blockedId, b.blockedName || 'User')}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-[11px]"
                  >
                    <span>{b.blockedName || 'User'}</span>
                    <X className="h-3 w-3" />
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Mobile / Tablet Room Scroll Selector (standalone outside clipped chat panel with clean spacing) */}
      <div className="lg:hidden pt-1">
        <div className="overflow-x-auto pb-2 -mx-1 px-1">
          <div className="flex items-center gap-2 w-max py-1">
            {rooms.map((room) => {
              const active = room.id === activeRoomId;
              const hasUnread = Boolean(unreadRooms[room.id] && !active);
              return (
                <button
                  key={room.id}
                  type="button"
                  onClick={() => setActiveRoomId(room.id)}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-[#0b1d36] border-[#0b1d36] text-white shadow-sm'
                      : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-[#0d6a45]'
                  }`}
                >
                  {room.isLocked && <Lock className="h-3 w-3 shrink-0 opacity-80" />}
                  <span>{room.name}</span>
                  {hasUnread && (
                    <span className="h-2 w-2 rounded-full bg-rose-500 shrink-0" />
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Room Picker + Chat Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start pt-0.5">
        {/* Desktop Room List */}
        <aside className="hidden lg:flex lg:col-span-4 xl:col-span-3 flex-col rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800">
            <h2 className="text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              Discussion Rooms ({rooms.length})
            </h2>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {rooms.map((room) => {
              const active = room.id === activeRoomId;
              return (
                <button
                  key={room.id}
                  type="button"
                  onClick={() => setActiveRoomId(room.id)}
                  className={`w-full text-left px-4 py-3 transition-colors flex items-start justify-between gap-2 ${
                    active
                      ? 'bg-[#0b1d36] text-white'
                      : 'hover:bg-slate-50 dark:hover:bg-slate-800/60 text-slate-800 dark:text-slate-200'
                  }`}
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold flex items-center gap-1.5 truncate">
                      {room.isLocked ? (
                        <Lock className="h-3 w-3 shrink-0" />
                      ) : (
                        <MessageSquare className="h-3 w-3 shrink-0 opacity-70" />
                      )}
                      <span className="truncate">{room.name}</span>
                    </p>
                    <p
                      className={`text-[11px] mt-0.5 line-clamp-1 ${
                        active ? 'text-slate-300' : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {room.category}
                    </p>
                  </div>
                  {unreadRooms[room.id] && !active && (
                    <span className="h-2.5 w-2.5 rounded-full bg-rose-500 mt-1 shrink-0" />
                  )}
                </button>
              );
            })}
          </div>
        </aside>

        {/* Active Room Panel */}
        <section className="lg:col-span-8 xl:col-span-9 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col min-h-[520px] max-h-[75vh] overflow-hidden">
          {/* Room Header + Search */}
          <div className="shrink-0 px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-[#0b1d36] dark:text-white flex items-center gap-1.5">
                {activeRoom?.isLocked && <Lock className="h-3.5 w-3.5 text-amber-600" />}
                <span className="truncate">{activeRoom?.name}</span>
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                {activeRoom?.description}
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <div className="relative flex-1 sm:w-52 shrink-0">
                <Search className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search messages..."
                  className="w-full pl-8 pr-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100"
                />
              </div>
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => setConfirmClearRoom((v) => !v)}
                  title="Permanently clear all messages in this room"
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-red-200 dark:border-red-900/70 bg-red-50/70 dark:bg-red-950/40 text-red-700 dark:text-red-300 text-xs font-semibold hover:bg-red-100 dark:hover:bg-red-900/60 whitespace-nowrap shrink-0"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Clear Room</span>
                </button>
              )}
            </div>
          </div>

          {confirmClearRoom && isAdmin && (
            <div className="shrink-0 px-4 py-2.5 bg-red-50 dark:bg-red-950/45 border-b border-red-200 dark:border-red-900 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="text-red-800 dark:text-red-200 font-medium">
                Permanently delete all messages in <strong>{activeRoom?.name}</strong> to free space? This cannot be undone.
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={clearingRoom}
                  onClick={() => void handleClearRoom()}
                  className="px-3 py-1 rounded-md bg-red-600 text-white font-semibold hover:bg-red-700 disabled:opacity-60"
                >
                  {clearingRoom ? 'Clearing...' : 'Yes, Clear Room'}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClearRoom(false)}
                  className="px-2.5 py-1 rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          {/* Message List */}
          <div className="flex-1 overflow-y-auto px-4 py-4 space-y-3">
            {oldestDoc && (
              <div className="text-center">
                <button
                  type="button"
                  disabled={loadingOlder}
                  onClick={() => void handleLoadOlder()}
                  className="px-3 py-1 rounded-md border border-slate-300 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50"
                >
                  {loadingOlder ? 'Loading...' : 'Load earlier messages'}
                </button>
              </div>
            )}

            {combinedMessages.length === 0 ? (
              <div className="py-12 text-center space-y-1">
                <MessageSquare className="h-7 w-7 mx-auto text-slate-300 dark:text-slate-700" />
                <p className="text-sm font-medium text-slate-600 dark:text-slate-400">
                  {searchQuery.trim()
                    ? 'No messages match your search.'
                    : 'No messages in this room yet.'}
                </p>
                {!searchQuery.trim() && (
                  <p className="text-xs text-slate-500">
                    Start a respectful discussion or ask a topic question below.
                  </p>
                )}
              </div>
            ) : (
              combinedMessages.map((msg) => {
                const isMine = msg.senderId === currentUid;
                const isEditing = editingMsgId === msg.id;
                return (
                  <div
                    key={msg.id}
                    className={`flex gap-2.5 ${isMine ? 'flex-row-reverse' : 'flex-row'}`}
                  >
                    <div className="h-8 w-8 rounded-full bg-[#0b1d36] text-white overflow-hidden flex items-center justify-center text-xs font-bold shrink-0">
                      {msg.senderPhotoURL ? (
                        <img
                          src={msg.senderPhotoURL}
                          alt=""
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        msg.senderName.slice(0, 1).toUpperCase()
                      )}
                    </div>
                    <div
                      className={`max-w-[82%] sm:max-w-[72%] rounded-xl px-3.5 py-2.5 border ${
                        isMine
                          ? 'bg-emerald-50 dark:bg-emerald-950/35 border-emerald-200 dark:border-emerald-800/70'
                          : 'bg-slate-50 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700/70'
                      }`}
                    >
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] mb-1">
                        <span className="font-bold text-[#0b1d36] dark:text-white">
                          {msg.senderName}
                        </span>
                        <span className="capitalize text-slate-500 dark:text-slate-400">
                          {msg.senderRole}
                        </span>
                        <span className="text-slate-400">
                          {formatRelativeTime(timestampToMs(msg.createdAt))}
                        </span>
                        {msg.edited && !msg.deleted && (
                          <span className="text-slate-400 italic">(edited)</span>
                        )}
                      </div>

                      {msg.replyToExcerpt && !msg.deleted && (
                        <div className="mb-1.5 pl-2 border-l-2 border-[#0d6a45] text-[11px] text-slate-500 dark:text-slate-400">
                          <span className="font-semibold">{msg.replyToName}:</span>{' '}
                          {msg.replyToExcerpt}
                        </div>
                      )}

                      {isEditing ? (
                        <div className="space-y-1.5">
                          <textarea
                            rows={2}
                            value={editingText}
                            onChange={(e) => setEditingText(e.target.value)}
                            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100"
                          />
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => void handleSaveEdit(msg.id)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#0d6a45] text-white text-[11px] font-medium"
                            >
                              <Check className="h-3 w-3" /> Save
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingMsgId(null)}
                              className="text-[11px] text-slate-500 hover:underline"
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      ) : (
                        <p
                          className={`text-sm whitespace-pre-wrap break-words leading-relaxed ${
                            msg.deleted
                              ? 'italic text-slate-400'
                              : 'text-slate-800 dark:text-slate-100'
                          }`}
                        >
                          {msg.text}
                        </p>
                      )}

                      {msg.deleted && !isEditing && (isMine || isAdmin) && (
                        <div className="mt-1.5 flex items-center gap-3 text-[11px] text-slate-500 dark:text-slate-400">
                          <button
                            type="button"
                            onClick={() => void handleDelete(msg.id)}
                            className="inline-flex items-center gap-1 text-red-600 dark:text-red-400 hover:underline"
                          >
                            <Trash2 className="h-3 w-3" /> Delete permanently
                          </button>
                        </div>
                      )}

                      {!msg.deleted && !isEditing && (
                        <div className="mt-1.5 flex flex-wrap items-center gap-3 text-[11px] text-slate-500 dark:text-slate-400">
                          <button
                            type="button"
                            onClick={() => setReplyTo(msg)}
                            className="inline-flex items-center gap-1 hover:text-[#0d6a45] dark:hover:text-emerald-400"
                          >
                            <Reply className="h-3 w-3" /> Reply
                          </button>
                          {isMine && (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingMsgId(msg.id);
                                setEditingText(msg.text);
                              }}
                              className="inline-flex items-center gap-1 hover:text-[#0b1d36] dark:hover:text-white"
                            >
                              <Edit3 className="h-3 w-3" /> Edit
                            </button>
                          )}
                          {(isMine || isAdmin) && (
                            <button
                              type="button"
                              onClick={() => void handleDelete(msg.id)}
                              className="inline-flex items-center gap-1 hover:text-red-600"
                            >
                              <Trash2 className="h-3 w-3" /> Delete
                            </button>
                          )}
                          {!isMine && (
                            <>
                              {onMessageUser && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    onMessageUser({
                                      uid: msg.senderId,
                                      username: msg.senderName,
                                      role: msg.senderRole,
                                    })
                                  }
                                  className="inline-flex items-center gap-1 hover:text-[#0d6a45] dark:hover:text-emerald-400"
                                >
                                  <MessageCircle className="h-3 w-3" /> Message
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => setReportingMsg(msg)}
                                className="inline-flex items-center gap-1 hover:text-amber-600"
                              >
                                <Flag className="h-3 w-3" /> Report
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleToggleBlock(msg.senderId, msg.senderName)}
                                className="inline-flex items-center gap-1 hover:text-red-600"
                              >
                                <Ban className="h-3 w-3" /> Block
                              </button>
                            </>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })
            )}
            <div ref={listEndRef} />
          </div>

          {/* Typing indicator */}
          {typingUsers.length > 0 && (
            <div className="px-4 py-1 text-[11px] text-slate-500 dark:text-slate-400 italic border-t border-slate-100 dark:border-slate-800">
              {typingUsers.map((u) => u.username).join(', ')}{' '}
              {typingUsers.length === 1 ? 'is' : 'are'} typing...
            </div>
          )}

          {/* Report Inline Box */}
          {reportingMsg && (
            <div className="px-4 py-2.5 bg-amber-50 dark:bg-amber-950/40 border-t border-amber-200 dark:border-amber-800 flex flex-col sm:flex-row sm:items-center gap-2">
              <span className="text-[11px] text-amber-900 dark:text-amber-200 font-medium shrink-0">
                Report message by {reportingMsg.senderName}:
              </span>
              <input
                type="text"
                value={reportReason}
                onChange={(e) => setReportReason(e.target.value)}
                placeholder="Reason (e.g., spam, disrespect, personal info)..."
                className="flex-1 rounded-lg border border-amber-300 dark:border-amber-700 bg-white dark:bg-slate-950 px-2.5 py-1 text-xs"
              />
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleReportSubmit()}
                  className="px-2.5 py-1 rounded bg-red-600 text-white text-xs font-semibold"
                >
                  Submit
                </button>
                <button
                  type="button"
                  onClick={() => setReportingMsg(null)}
                  className="text-xs text-slate-600 dark:text-slate-300"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          {/* Feedback messages */}
          {(error || notice) && (
            <div
              className={`px-4 py-2 text-xs border-t ${
                error
                  ? 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-900 text-red-700 dark:text-red-300'
                  : 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
              }`}
            >
              {error || notice}
            </div>
          )}

          {/* Reply Preview */}
          {replyTo && (
            <div className="px-4 py-2 bg-slate-50 dark:bg-slate-800/60 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 text-xs">
              <p className="truncate text-slate-600 dark:text-slate-300">
                Replying to <strong>{replyTo.senderName}</strong>: {replyTo.text}
              </p>
              <button
                type="button"
                onClick={() => setReplyTo(null)}
                aria-label="Cancel reply"
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {/* Emoji Picker */}
          {showEmojiPicker && (
            <div className="px-4 py-2 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 flex flex-wrap gap-1.5">
              {COMMUNITY_EMOJIS.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => setDraft((prev) => `${prev}${emoji}`)}
                  className="h-8 w-8 rounded-md hover:bg-slate-200 dark:hover:bg-slate-800 text-base flex items-center justify-center"
                >
                  {emoji}
                </button>
              ))}
            </div>
          )}

          {/* Composer */}
          <form
            onSubmit={handleSend}
            className="p-3 border-t border-slate-200 dark:border-slate-800 flex items-end gap-2 bg-white dark:bg-slate-900"
          >
            <button
              type="button"
              onClick={() => setShowEmojiPicker((v) => !v)}
              aria-label="Insert emoji"
              className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
            >
              <Smile className="h-5 w-5" />
            </button>
            <textarea
              rows={1}
              maxLength={1500}
              disabled={isLockedForUser || (myProfile.isSuspended && !isAdmin)}
              value={draft}
              onChange={(e) => handleDraftChange(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  void handleSend(e);
                }
              }}
              placeholder={
                myProfile.isSuspended && !isAdmin
                  ? 'Account restricted from posting'
                  : isLockedForUser
                  ? 'This room is locked by moderators'
                  : `Message ${activeRoom?.name || 'room'}...`
              }
              className="flex-1 resize-none rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 disabled:opacity-60"
            />
            <button
              type="submit"
              disabled={
                sending ||
                !draft.trim() ||
                isLockedForUser ||
                (myProfile.isSuspended && !isAdmin)
              }
              aria-label="Send message"
              className="px-3.5 py-2 rounded-lg bg-[#0d6a45] text-white text-sm font-semibold hover:bg-[#0a5236] disabled:opacity-50 inline-flex items-center gap-1.5 shrink-0"
            >
              <Send className="h-4 w-4" />
              <span className="hidden sm:inline">Send</span>
            </button>
          </form>
        </section>
      </div>
    </div>
  );
}
