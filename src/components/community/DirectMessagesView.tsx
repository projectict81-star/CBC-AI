import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Ban,
  Check,
  Edit3,
  Flag,
  MessageCircle,
  Search,
  Send,
  ShieldCheck,
  Smile,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import {
  blockCommunityUser,
  clearDirectThreadMessagesAdmin,
  deleteDirectMessage,
  editDirectMessage,
  ensureDirectThread,
  listCommunityProfiles,
  listMyBlocks,
  markDirectThreadRead,
  sendDirectMessage,
  submitCommunityReport,
  subscribeDirectMessages,
  subscribeMyDirectThreads,
  timestampToMs,
  unblockCommunityUser,
  type CommunityBlockRecord,
  type CommunityProfileRecord,
  type DirectMessageRecord,
  type DirectThreadRecord,
} from '../../lib/communityDb';
import {
  checkMessageSafety,
  COMMUNITY_EMOJIS,
  formatRelativeTime,
} from '../../shared/communityTypes';

export function DirectMessagesView({
  currentUid,
  myProfile,
  isAdmin,
  initialThreadId,
  initialTargetUser,
  onClearInitialTarget,
  onThreadsUpdated,
}: {
  currentUid: string;
  myProfile: CommunityProfileRecord;
  isAdmin: boolean;
  initialThreadId?: string | null;
  initialTargetUser?: { uid: string; username: string; role: 'student' | 'teacher' | 'admin' } | null;
  onClearInitialTarget?: () => void;
  onThreadsUpdated?: (unreadCount: number) => void;
}) {
  const [threads, setThreads] = useState<DirectThreadRecord[]>([]);
  const [profiles, setProfiles] = useState<CommunityProfileRecord[]>([]);
  const [blocks, setBlocks] = useState<CommunityBlockRecord[]>([]);
  const [activeThreadId, setActiveThreadId] = useState<string | null>(initialThreadId || null);
  const [messages, setMessages] = useState<DirectMessageRecord[]>([]);
  const [brokenAvatars, setBrokenAvatars] = useState<Record<string, boolean>>({});
  const [showNewPicker, setShowNewPicker] = useState(false);
  const [peopleSearch, setPeopleSearch] = useState('');
  const [startingWith, setStartingWith] = useState<string | null>(null);

  const [draft, setDraft] = useState('');
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [editingMsgId, setEditingMsgId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState('');
  const [reportingMsg, setReportingMsg] = useState<DirectMessageRecord | null>(null);
  const [reportReason, setReportReason] = useState('');
  const [sending, setSending] = useState(false);
  const [confirmClearThread, setConfirmClearThread] = useState(false);
  const [clearingThread, setClearingThread] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [lastSentAtMs, setLastSentAtMs] = useState(0);

  const listEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let active = true;
    void Promise.all([listCommunityProfiles(100), listMyBlocks(currentUid)]).then(
      ([profileList, blockList]) => {
        if (!active) return;
        setProfiles(profileList);
        setBlocks(blockList);
      }
    );
    return () => {
      active = false;
    };
  }, [currentUid]);

  useEffect(() => {
    const unsub = subscribeMyDirectThreads(currentUid, (list) => {
      setThreads(list);
      const unread = list.filter(
        (t) =>
          t.lastMessageSenderId &&
          t.lastMessageSenderId !== currentUid &&
          t.lastMessageAtMs > (t.lastReadAtMs?.[currentUid] || 0)
      ).length;
      onThreadsUpdated?.(unread);
      setActiveThreadId((prev) => prev || initialThreadId || (list[0]?.id ?? null));
    });
    return unsub;
  }, [currentUid, initialThreadId, onThreadsUpdated]);

  useEffect(() => {
    if (initialThreadId) {
      setActiveThreadId(initialThreadId);
    }
  }, [initialThreadId]);

  useEffect(() => {
    if (!initialTargetUser || initialTargetUser.uid === currentUid) return;
    let active = true;
    setError(null);
    void ensureDirectThread(
      {
        uid: currentUid,
        username: myProfile.username,
        role: isAdmin ? 'admin' : myProfile.role,
      },
      initialTargetUser
    )
      .then((thread) => {
        if (!active) return;
        setThreads((prev) => (prev.some((t) => t.id === thread.id) ? prev : [thread, ...prev]));
        setActiveThreadId(thread.id);
        setShowNewPicker(false);
        onClearInitialTarget?.();
      })
      .catch((err) => {
        if (active) {
          setError(err instanceof Error ? err.message : 'Could not open conversation.');
        }
      });
    return () => {
      active = false;
    };
  }, [initialTargetUser, currentUid, myProfile.username, myProfile.role, isAdmin, onClearInitialTarget]);

  const activeThread = useMemo(
    () => threads.find((t) => t.id === activeThreadId) || null,
    [threads, activeThreadId]
  );

  useEffect(() => {
    if (!activeThreadId) {
      setMessages([]);
      return;
    }
    setEditingMsgId(null);
    setReportingMsg(null);
    setError(null);

    const unsub = subscribeDirectMessages(
      activeThreadId,
      (list) => {
        setMessages(list);
      },
      () => {
        setError('Could not load direct messages right now.');
      }
    );
    return unsub;
  }, [activeThreadId]);

  useEffect(() => {
    if (!activeThread) return;
    if (
      activeThread.lastMessageSenderId !== currentUid &&
      activeThread.lastMessageAtMs > (activeThread.lastReadAtMs?.[currentUid] || 0)
    ) {
      void markDirectThreadRead(activeThread, currentUid);
    }
  }, [activeThread, currentUid]);

  useEffect(() => {
    listEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length, activeThreadId]);

  const profileById = useMemo(() => {
    const map = new Map<string, CommunityProfileRecord>();
    for (const p of profiles) map.set(p.uid, p);
    return map;
  }, [profiles]);

  const blockedIds = useMemo(() => new Set(blocks.map((b) => b.blockedId)), [blocks]);

  function otherParticipant(thread: DirectThreadRecord) {
    const otherUid = thread.participants.find((id) => id !== currentUid) || thread.participants[0];
    const p = profileById.get(otherUid);
    const info = thread.participantInfo?.[otherUid];
    return {
      uid: otherUid,
      username: p?.username || info?.username || 'Community Member',
      role: p?.role || info?.role || 'student',
      photoURL: p?.photoURL,
    };
  }

  const activeOther = activeThread ? otherParticipant(activeThread) : null;
  const isBlockedOther = activeOther ? blockedIds.has(activeOther.uid) : false;

  const peopleOptions = useMemo(() => {
    const q = peopleSearch.trim().toLowerCase();
    return profiles
      .filter((p) => p.uid !== currentUid && !blockedIds.has(p.uid))
      .filter((p) => {
        if (!q) return true;
        return (
          p.username.toLowerCase().includes(q) ||
          p.role.toLowerCase().includes(q) ||
          (p.classLevel || '').toLowerCase().includes(q)
        );
      })
      .slice(0, 20);
  }, [profiles, currentUid, blockedIds, peopleSearch]);

  async function handleStartConversation(target: CommunityProfileRecord) {
    setStartingWith(target.uid);
    setError(null);
    try {
      const thread = await ensureDirectThread(
        {
          uid: currentUid,
          username: myProfile.username,
          role: isAdmin ? 'admin' : myProfile.role,
        },
        {
          uid: target.uid,
          username: target.username,
          role: target.role,
        }
      );
      setThreads((prev) => (prev.some((t) => t.id === thread.id) ? prev : [thread, ...prev]));
      setActiveThreadId(thread.id);
      setShowNewPicker(false);
      setPeopleSearch('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not start conversation.');
    } finally {
      setStartingWith(null);
    }
  }

  async function handleSend(e: React.FormEvent) {
    e.preventDefault();
    if (!activeThread || !activeOther) return;
    setError(null);
    setNotice(null);
    if (myProfile.isSuspended && !isAdmin) {
      setError('Your account is currently restricted from sending messages.');
      return;
    }
    if (isBlockedOther) {
      setError('Unblock this user before sending a message.');
      return;
    }
    const now = Date.now();
    if (now - lastSentAtMs < 1500) {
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
      await sendDirectMessage({
        thread: activeThread,
        sender: {
          uid: currentUid,
          username: myProfile.username,
          role: isAdmin ? 'admin' : myProfile.role,
        },
        recipientId: activeOther.uid,
        text: draft.trim(),
      });
      setDraft('');
      setShowEmojiPicker(false);
      setLastSentAtMs(Date.now());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send message.');
    } finally {
      setSending(false);
    }
  }

  async function handleSaveEdit(msgId: string) {
    if (!activeThread) return;
    const check = checkMessageSafety(editingText);
    if (!check.ok) {
      setError(check.reason || 'Invalid message.');
      return;
    }
    try {
      await editDirectMessage(activeThread.id, msgId, editingText.trim());
      setEditingMsgId(null);
      setEditingText('');
      setNotice('Message updated.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not edit message.');
    }
  }

  async function handleDelete(msgId: string) {
    if (!activeThread) return;
    try {
      await deleteDirectMessage(activeThread.id, msgId);
      setNotice('Message permanently deleted.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete message.');
    }
  }

  async function handleClearThread() {
    if (!activeThread || !isAdmin || clearingThread) return;
    setClearingThread(true);
    setError(null);
    setNotice(null);
    try {
      const removed = await clearDirectThreadMessagesAdmin(activeThread.id);
      setMessages([]);
      setConfirmClearThread(false);
      setActiveThreadId(null);
      setNotice(`Cleared ${removed} message${removed === 1 ? '' : 's'} and removed this thread.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not clear conversation.');
    } finally {
      setClearingThread(false);
    }
  }

  async function handleReportSubmit() {
    if (!reportingMsg || !activeThread || reportReason.trim().length < 3) {
      setError('Please describe why you are reporting this message.');
      return;
    }
    try {
      await submitCommunityReport({
        reporterId: currentUid,
        targetType: 'message',
        targetId: reportingMsg.id,
        roomId: activeThread.id,
        targetUserId: reportingMsg.senderId,
        excerpt: reportingMsg.text,
        reason: reportReason.trim(),
      });
      setReportingMsg(null);
      setReportReason('');
      setNotice('Report submitted to administrators for review.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not submit report.');
    }
  }

  async function handleToggleBlock(targetUid: string, targetName: string) {
    if (targetUid === currentUid) return;
    try {
      if (blockedIds.has(targetUid)) {
        await unblockCommunityUser(currentUid, targetUid);
      } else {
        await blockCommunityUser(currentUid, targetUid, targetName);
      }
      setBlocks(await listMyBlocks(currentUid));
      setNotice(blockedIds.has(targetUid) ? `Unblocked ${targetName}.` : `Blocked ${targetName}.`);
    } catch {
      setError('Could not update block list.');
    }
  }

  return (
    <div className="space-y-5">
      {/* Safety Header */}
      <div className="rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
          <ShieldCheck className="h-4 w-4 text-[#0d6a45] dark:text-emerald-400 shrink-0" />
          <span>
            1-to-1 study messages between community members — never share phone numbers, passwords, or private emails.
          </span>
        </div>
        <button
          type="button"
          onClick={() => setShowNewPicker((v) => !v)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0d6a45] text-white font-semibold hover:bg-[#0a5236] whitespace-nowrap shrink-0"
        >
          <UserPlus className="h-3.5 w-3.5" />
          <span>{showNewPicker ? 'Close Picker' : 'New Message'}</span>
        </button>
      </div>

      {/* Quick Person Picker */}
      {showNewPicker && (
        <div className="rounded-xl bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-800 p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-bold text-[#0b1d36] dark:text-white">
              Start a conversation with a specific person
            </h3>
            <button
              type="button"
              onClick={() => setShowNewPicker(false)}
              className="text-slate-400 hover:text-slate-700 dark:hover:text-white"
              aria-label="Close"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="relative">
            <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={peopleSearch}
              onChange={(e) => setPeopleSearch(e.target.value)}
              placeholder="Search learner or teacher by name, role, or class..."
              className="w-full pl-8 pr-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-56 overflow-y-auto">
            {peopleOptions.length === 0 ? (
              <p className="text-xs text-slate-500 col-span-full py-3 text-center">
                No matching members found.
              </p>
            ) : (
              peopleOptions.map((person) => (
                <button
                  key={person.uid}
                  type="button"
                  disabled={startingWith === person.uid}
                  onClick={() => void handleStartConversation(person)}
                  className="flex items-center gap-2.5 p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 hover:border-[#0d6a45] hover:bg-emerald-50/40 dark:hover:bg-emerald-950/20 text-left transition-colors disabled:opacity-60"
                >
                  <div className="h-8 w-8 rounded-full bg-[#0b1d36] text-white overflow-hidden flex items-center justify-center text-xs font-bold shrink-0">
                    {person.photoURL && !brokenAvatars[person.photoURL] ? (
                      <img
                        src={person.photoURL}
                        alt=""
                        onError={() =>
                          setBrokenAvatars((prev) => ({ ...prev, [person.photoURL!]: true }))
                        }
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      person.username.slice(0, 1).toUpperCase()
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold text-[#0b1d36] dark:text-white truncate">
                      {person.username}
                    </p>
                    <p className="text-[11px] text-slate-500 capitalize truncate">
                      {person.role}
                      {person.classLevel ? ` · ${person.classLevel}` : ''}
                    </p>
                  </div>
                </button>
              ))
            )}
          </div>
        </div>
      )}

      {/* Main Split Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Conversations List */}
        <aside className="lg:col-span-4 xl:col-span-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <h2 className="text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              Conversations ({threads.length})
            </h2>
          </div>
          {threads.length === 0 ? (
            <div className="p-6 text-center space-y-2">
              <MessageCircle className="h-6 w-6 mx-auto text-slate-300 dark:text-slate-700" />
              <p className="text-xs text-slate-500 dark:text-slate-400">
                No direct chats yet. Click <strong>New Message</strong> or tap <strong>Message</strong> on any profile.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[460px] overflow-y-auto">
              {threads.map((thread) => {
                const other = otherParticipant(thread);
                const active = thread.id === activeThreadId;
                const unread =
                  thread.lastMessageSenderId &&
                  thread.lastMessageSenderId !== currentUid &&
                  thread.lastMessageAtMs > (thread.lastReadAtMs?.[currentUid] || 0);
                return (
                  <button
                    key={thread.id}
                    type="button"
                    onClick={() => setActiveThreadId(thread.id)}
                    className={`w-full text-left px-3.5 py-3 flex items-center gap-3 transition-colors ${
                      active
                        ? 'bg-[#0b1d36] text-white'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/60 text-slate-800 dark:text-slate-200'
                    }`}
                  >
                    <div className="h-9 w-9 rounded-full bg-[#0d6a45] text-white overflow-hidden flex items-center justify-center text-xs font-bold shrink-0">
                      {other.photoURL && !brokenAvatars[other.photoURL] ? (
                        <img
                          src={other.photoURL}
                          alt=""
                          onError={() =>
                            setBrokenAvatars((prev) => ({ ...prev, [other.photoURL!]: true }))
                          }
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        other.username.slice(0, 1).toUpperCase()
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-semibold truncate">{other.username}</p>
                        {unread && !active && (
                          <span className="h-2.5 w-2.5 rounded-full bg-rose-500 shrink-0" />
                        )}
                      </div>
                      <p
                        className={`text-[11px] truncate mt-0.5 ${
                          active ? 'text-slate-300' : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {thread.lastMessageText || 'Say hello to start chatting'}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </aside>

        {/* Active Conversation Panel */}
        <section className="lg:col-span-8 xl:col-span-9 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col min-h-[480px] max-h-[72vh] overflow-hidden">
          {!activeThread || !activeOther ? (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-3">
              <MessageCircle className="h-10 w-10 text-slate-300 dark:text-slate-700" />
              <div>
                <h3 className="text-sm font-bold text-[#0b1d36] dark:text-white">
                  Message a specific learner or teacher
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-sm">
                  Select an existing conversation on the left or start a new one-on-one chat. They will receive a live notification as soon as you write.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowNewPicker(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0d6a45] text-white text-xs font-semibold hover:bg-[#0a5236]"
              >
                <UserPlus className="h-3.5 w-3.5" />
                <span>Choose a Person</span>
              </button>
            </div>
          ) : (
            <>
              {/* Thread Header */}
              <div className="shrink-0 px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="h-9 w-9 rounded-full bg-[#0b1d36] text-white overflow-hidden flex items-center justify-center text-xs font-bold shrink-0">
                    {activeOther.photoURL && !brokenAvatars[activeOther.photoURL] ? (
                      <img
                        src={activeOther.photoURL}
                        alt=""
                        onError={() =>
                          setBrokenAvatars((prev) => ({
                            ...prev,
                            [activeOther.photoURL!]: true,
                          }))
                        }
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      activeOther.username.slice(0, 1).toUpperCase()
                    )}
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-sm font-bold text-[#0b1d36] dark:text-white truncate">
                      {activeOther.username}
                    </h2>
                    <p className="text-[11px] text-slate-500 capitalize">{activeOther.role}</p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => setConfirmClearThread((v) => !v)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-red-200 dark:border-red-900/70 bg-red-50/70 dark:bg-red-950/40 text-red-700 dark:text-red-300 text-[11px] font-semibold hover:bg-red-100 dark:hover:bg-red-900/60"
                    >
                      <Trash2 className="h-3 w-3" />
                      <span>Clear Chat</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => void handleToggleBlock(activeOther.uid, activeOther.username)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-[11px] text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
                  >
                    <Ban className="h-3 w-3" />
                    <span>{isBlockedOther ? 'Unblock' : 'Block'}</span>
                  </button>
                </div>
              </div>

              {confirmClearThread && isAdmin && (
                <div className="shrink-0 px-4 py-2.5 bg-red-50 dark:bg-red-950/45 border-b border-red-200 dark:border-red-900 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="text-red-800 dark:text-red-200 font-medium">
                    Permanently delete this entire conversation and free space?
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={clearingThread}
                      onClick={() => void handleClearThread()}
                      className="px-3 py-1 rounded-md bg-red-600 text-white font-semibold hover:bg-red-700 disabled:opacity-60"
                    >
                      {clearingThread ? 'Clearing...' : 'Yes, Clear Chat'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmClearThread(false)}
                      className="px-2.5 py-1 rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}

              {/* Message List */}
              <div className="flex-1 overflow-y-auto px-4 py-4 space-y-3">
                {messages.length === 0 ? (
                  <p className="text-xs text-slate-500 text-center py-10">
                    No messages yet with <strong>{activeOther.username}</strong>. Say hello below!
                  </p>
                ) : (
                  messages.map((msg) => {
                    const isMine = msg.senderId === currentUid;
                    const isEditing = editingMsgId === msg.id;
                    return (
                      <div
                        key={msg.id}
                        className={`flex ${isMine ? 'justify-end' : 'justify-start'}`}
                      >
                        <div
                          className={`max-w-[82%] sm:max-w-[72%] rounded-xl px-3.5 py-2.5 border ${
                            isMine
                              ? 'bg-emerald-50 dark:bg-emerald-950/35 border-emerald-200 dark:border-emerald-800/70'
                              : 'bg-slate-50 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700/70'
                          }`}
                        >
                          <div className="flex items-center gap-2 text-[11px] mb-1">
                            <span className="font-bold text-[#0b1d36] dark:text-white">
                              {isMine ? 'You' : msg.senderName}
                            </span>
                            <span className="text-slate-400">
                              {formatRelativeTime(timestampToMs(msg.createdAt))}
                            </span>
                            {msg.edited && !msg.deleted && (
                              <span className="text-slate-400 italic">(edited)</span>
                            )}
                          </div>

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
                            <div className="mt-1.5 flex items-center gap-3 text-[11px]">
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
                            <div className="mt-1.5 flex items-center gap-3 text-[11px] text-slate-500 dark:text-slate-400">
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
                                <button
                                  type="button"
                                  onClick={() => setReportingMsg(msg)}
                                  className="inline-flex items-center gap-1 hover:text-amber-600"
                                >
                                  <Flag className="h-3 w-3" /> Report
                                </button>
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

              {reportingMsg && (
                <div className="shrink-0 px-4 py-2.5 bg-amber-50 dark:bg-amber-950/40 border-t border-amber-200 dark:border-amber-800 flex flex-col sm:flex-row sm:items-center gap-2">
                  <span className="text-[11px] text-amber-900 dark:text-amber-200 font-medium shrink-0">
                    Report message:
                  </span>
                  <input
                    type="text"
                    value={reportReason}
                    onChange={(e) => setReportReason(e.target.value)}
                    placeholder="Reason for reporting..."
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

              {(error || notice) && (
                <div
                  className={`shrink-0 px-4 py-2 text-xs border-t ${
                    error
                      ? 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-900 text-red-700 dark:text-red-300'
                      : 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
                  }`}
                >
                  {error || notice}
                </div>
              )}

              {showEmojiPicker && (
                <div className="shrink-0 px-4 py-2 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 flex flex-wrap gap-1.5">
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
                className="shrink-0 p-3 border-t border-slate-200 dark:border-slate-800 flex items-end gap-2 bg-white dark:bg-slate-900"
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
                  disabled={isBlockedOther || (myProfile.isSuspended && !isAdmin)}
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      void handleSend(e);
                    }
                  }}
                  placeholder={
                    isBlockedOther
                      ? 'Unblock this person to send messages'
                      : myProfile.isSuspended && !isAdmin
                      ? 'Account restricted from sending messages'
                      : `Message ${activeOther.username}...`
                  }
                  className="flex-1 resize-none rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 disabled:opacity-60"
                />
                <button
                  type="submit"
                  disabled={
                    sending ||
                    !draft.trim() ||
                    isBlockedOther ||
                    (myProfile.isSuspended && !isAdmin)
                  }
                  aria-label="Send direct message"
                  className="px-3.5 py-2 rounded-lg bg-[#0d6a45] text-white text-sm font-semibold hover:bg-[#0a5236] disabled:opacity-50 inline-flex items-center gap-1.5 shrink-0"
                >
                  <Send className="h-4 w-4" />
                  <span className="hidden sm:inline">Send</span>
                </button>
              </form>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
