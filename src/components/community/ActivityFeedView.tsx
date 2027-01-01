import { useEffect, useState } from 'react';
import {
  Award,
  ExternalLink,
  Flag,
  Heart,
  Megaphone,
  MessageCircle,
  Pin,
  Plus,
  Send,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import type { QueryDocumentSnapshot } from 'firebase/firestore';
import {
  addPostComment,
  createActivityPost,
  deleteActivityPost,
  listActivityFeedPosts,
  listMyReactionOnPost,
  listPostComments,
  softDeletePostComment,
  submitCommunityReport,
  togglePostReaction,
  timestampToMs,
  type ActivityCommentRecord,
  type ActivityFeedPostRecord,
  type CommunityProfileRecord,
} from '../../lib/communityDb';
import {
  checkMessageSafety,
  formatRelativeTime,
  isValidHttpUrl,
  type ActivityPostType,
} from '../../shared/communityTypes';
import { safeExternalUrl } from '../../lib/security';

export function ActivityFeedView({
  currentUid,
  myProfile,
  isAdmin,
  onContributionXp,
}: {
  currentUid: string;
  myProfile: CommunityProfileRecord;
  isAdmin: boolean;
  onContributionXp: (postId: string) => void;
}) {
  const [posts, setPosts] = useState<ActivityFeedPostRecord[]>([]);
  const [lastDoc, setLastDoc] = useState<QueryDocumentSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [myReactions, setMyReactions] = useState<Record<string, string | null>>({});
  const [openCommentsPostId, setOpenCommentsPostId] = useState<string | null>(null);
  const [commentsMap, setCommentsMap] = useState<Record<string, ActivityCommentRecord[]>>({});
  const [commentDraft, setCommentDraft] = useState('');

  // Composer
  const [showComposer, setShowComposer] = useState(false);
  const [postType, setPostType] = useState<ActivityPostType>('discussion');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [resourceUrl, setResourceUrl] = useState('');
  const [pinned, setPinned] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Report
  const [reportingPost, setReportingPost] = useState<ActivityFeedPostRecord | null>(null);
  const [reportReason, setReportReason] = useState('');

  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function loadInitial() {
    setLoading(true);
    try {
      const res = await listActivityFeedPosts(15, null);
      setPosts(res.posts);
      setLastDoc(res.lastDoc);
      const reactionsEntries = await Promise.all(
        res.posts.map(async (p) => [p.id, await listMyReactionOnPost(p.id, currentUid)] as const)
      );
      setMyReactions(Object.fromEntries(reactionsEntries));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load activity feed.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadInitial();
  }, [currentUid]);

  async function handleLoadMore() {
    if (!lastDoc || loadingMore) return;
    setLoadingMore(true);
    try {
      const res = await listActivityFeedPosts(15, lastDoc);
      setPosts((prev) => [...prev, ...res.posts]);
      setLastDoc(res.lastDoc);
    } finally {
      setLoadingMore(false);
    }
  }

  async function handleCreatePost(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    if (myProfile.isSuspended && !isAdmin) {
      setError('Your account is currently restricted from posting.');
      return;
    }
    const safety = checkMessageSafety(`${title}\n${body}`);
    if (!safety.ok) {
      setError(safety.reason || 'Please review your post content.');
      return;
    }
    if (resourceUrl.trim() && !isValidHttpUrl(resourceUrl)) {
      setError('Resource link must start with https:// or http://.');
      return;
    }

    setSubmitting(true);
    try {
      const postId = await createActivityPost({
        author: {
          uid: currentUid,
          username: myProfile.username,
          role: isAdmin ? 'admin' : myProfile.role,
          photoURL: myProfile.photoURL,
        },
        postType: postType === 'announcement' && !isAdmin ? 'discussion' : postType,
        title: title.trim(),
        body: body.trim(),
        resourceUrl: resourceUrl.trim() || undefined,
        pinned: isAdmin && pinned,
      });
      setTitle('');
      setBody('');
      setResourceUrl('');
      setPinned(false);
      setShowComposer(false);
      setNotice('Shared to the community feed.');
      onContributionXp(postId);
      await loadInitial();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not publish post.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleReaction(post: ActivityFeedPostRecord, emoji = '👏') {
    if (myProfile.isSuspended && !isAdmin) return;
    try {
      const outcome = await togglePostReaction({
        postId: post.id,
        postAuthorId: post.authorId,
        userId: currentUid,
        actorName: myProfile.username,
        emoji,
      });
      setMyReactions((prev) => ({ ...prev, [post.id]: outcome === 'added' ? emoji : null }));
      setPosts((prev) =>
        prev.map((p) =>
          p.id === post.id
            ? { ...p, reactionsCount: Math.max(0, p.reactionsCount + (outcome === 'added' ? 1 : -1)) }
            : p
        )
      );
    } catch {
      setError('Could not update reaction.');
    }
  }

  async function handleToggleComments(postId: string) {
    if (openCommentsPostId === postId) {
      setOpenCommentsPostId(null);
      return;
    }
    setOpenCommentsPostId(postId);
    const list = await listPostComments(postId);
    setCommentsMap((prev) => ({ ...prev, [postId]: list }));
  }

  async function handleAddComment(post: ActivityFeedPostRecord) {
    const check = checkMessageSafety(commentDraft);
    if (!check.ok) {
      setError(check.reason || 'Invalid comment.');
      return;
    }
    try {
      await addPostComment({
        postId: post.id,
        postAuthorId: post.authorId,
        author: {
          uid: currentUid,
          username: myProfile.username,
          role: isAdmin ? 'admin' : myProfile.role,
        },
        text: commentDraft.trim(),
      });
      setCommentDraft('');
      const fresh = await listPostComments(post.id);
      setCommentsMap((prev) => ({ ...prev, [post.id]: fresh }));
      setPosts((prev) =>
        prev.map((p) => (p.id === post.id ? { ...p, commentsCount: p.commentsCount + 1 } : p))
      );
    } catch {
      setError('Could not post comment.');
    }
  }

  async function handleDeletePost(postId: string) {
    try {
      await deleteActivityPost(postId);
      setPosts((prev) => prev.filter((p) => p.id !== postId));
      setNotice('Post deleted.');
    } catch {
      setError('Could not delete post.');
    }
  }

  async function handleSubmitReport() {
    if (!reportingPost || reportReason.trim().length < 3) return;
    try {
      await submitCommunityReport({
        reporterId: currentUid,
        targetType: 'post',
        targetId: reportingPost.id,
        targetUserId: reportingPost.authorId,
        excerpt: `${reportingPost.title}: ${reportingPost.body}`,
        reason: reportReason.trim(),
      });
      setReportingPost(null);
      setReportReason('');
      setNotice('Post reported to administrators.');
    } catch {
      setError('Could not submit report.');
    }
  }

  function postTypeBadge(type: ActivityPostType) {
    switch (type) {
      case 'announcement':
        return { label: 'Announcement', icon: <Megaphone className="h-3.5 w-3.5" />, cls: 'bg-indigo-100 text-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-200' };
      case 'achievement':
        return { label: 'Achievement', icon: <Award className="h-3.5 w-3.5" />, cls: 'bg-amber-100 text-amber-900 dark:bg-amber-950/60 dark:text-amber-200' };
      case 'level_up':
        return { label: 'Level Upgrade', icon: <TrendingUp className="h-3.5 w-3.5" />, cls: 'bg-emerald-100 text-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-200' };
      case 'resource':
        return { label: 'Shared Resource', icon: <ExternalLink className="h-3.5 w-3.5" />, cls: 'bg-sky-100 text-sky-900 dark:bg-sky-950/60 dark:text-sky-200' };
      default:
        return { label: 'Discussion', icon: <MessageCircle className="h-3.5 w-3.5" />, cls: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300' };
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-[#0b1d36] dark:text-white">
            Community Activity Feed
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
            Only posts you explicitly share appear here — private AI chats and documents stay private.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowComposer((v) => !v)}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0d6a45] text-white text-xs font-semibold hover:bg-[#0a5236] self-start whitespace-nowrap shrink-0"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>{showComposer ? 'Close Composer' : 'Share Update or Resource'}</span>
        </button>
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

      {showComposer && (
        <form
          onSubmit={handleCreatePost}
          className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3"
        >
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ['discussion', 'Discussion'],
                ['resource', 'Learning Resource'],
                ['achievement', 'Milestone / Achievement'],
                ...(isAdmin ? [['announcement', 'Admin Announcement']] : []),
              ] as Array<[ActivityPostType, string]>
            ).map(([t, label]) => (
              <button
                key={t}
                type="button"
                onClick={() => setPostType(t)}
                className={`px-3 py-1 rounded-md text-xs font-medium ${
                  postType === t
                    ? 'bg-[#0b1d36] text-white dark:bg-[#0d6a45]'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <input
            type="text"
            required
            minLength={2}
            maxLength={120}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Title (e.g., Helpful S3 Biology Photosynthesis Summary)"
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
          />
          <textarea
            rows={3}
            required
            minLength={2}
            maxLength={1200}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder="Share your study tip, achievement, or discussion question..."
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
          />
          <input
            type="url"
            maxLength={300}
            value={resourceUrl}
            onChange={(e) => setResourceUrl(e.target.value)}
            placeholder="Optional safe link (https://...)"
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
          />
          {isAdmin && (
            <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
              <input
                type="checkbox"
                checked={pinned}
                onChange={(e) => setPinned(e.target.checked)}
              />
              <span>Pin this post to top of feed</span>
            </label>
          )}
          <button
            type="submit"
            disabled={submitting}
            className="px-4 py-2 rounded-lg bg-[#0d6a45] text-white text-xs font-semibold hover:bg-[#0a5236] disabled:opacity-60"
          >
            {submitting ? 'Publishing...' : 'Publish to Community Feed'}
          </button>
        </form>
      )}

      {loading ? (
        <p className="text-sm text-slate-500 text-center py-8">Loading feed...</p>
      ) : posts.length === 0 ? (
        <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-8 text-center space-y-2">
          <MessageCircle className="h-7 w-7 mx-auto text-slate-400" />
          <p className="text-sm font-semibold text-[#0b1d36] dark:text-white">
            No shared posts yet
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Be the first to share a study tip, useful CBC resource, or milestone celebration!
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {posts.map((post) => {
            const meta = postTypeBadge(post.postType);
            const myReaction = myReactions[post.id];
            const safeUrl = post.resourceUrl ? safeExternalUrl(post.resourceUrl) : null;
            const commentsOpen = openCommentsPostId === post.id;
            const comments = commentsMap[post.id] || [];
            const isOwner = post.authorId === currentUid;

            return (
              <article
                key={post.id}
                className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="h-9 w-9 rounded-full bg-[#0b1d36] text-white overflow-hidden flex items-center justify-center text-xs font-bold shrink-0">
                      {post.authorPhotoURL ? (
                        <img
                          src={post.authorPhotoURL}
                          alt=""
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        post.authorName.slice(0, 1).toUpperCase()
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-[#0b1d36] dark:text-white truncate">
                        {post.authorName}
                      </p>
                      <p className="text-[11px] text-slate-500 capitalize">
                        {post.authorRole} · {formatRelativeTime(timestampToMs(post.createdAt))}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {post.pinned && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0d6a45] dark:text-emerald-400">
                        <Pin className="h-3 w-3" /> Pinned
                      </span>
                    )}
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium ${meta.cls}`}
                    >
                      {meta.icon}
                      <span>{meta.label}</span>
                    </span>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <h3 className="text-base font-bold text-[#0b1d36] dark:text-white">{post.title}</h3>
                  <p className="text-sm text-slate-700 dark:text-slate-300 whitespace-pre-wrap leading-relaxed">
                    {post.body}
                  </p>
                  {safeUrl && (
                    <a
                      href={safeUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0d6a45] dark:text-emerald-400 hover:underline break-all"
                    >
                      <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                      <span>{safeUrl}</span>
                    </a>
                  )}
                </div>

                <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-4 text-xs text-slate-600 dark:text-slate-400">
                  <button
                    type="button"
                    onClick={() => void handleReaction(post, '👏')}
                    className={`inline-flex items-center gap-1.5 font-medium transition-colors ${
                      myReaction ? 'text-rose-600 dark:text-rose-400' : 'hover:text-rose-600'
                    }`}
                  >
                    <Heart className={`h-4 w-4 ${myReaction ? 'fill-current' : ''}`} />
                    <span className="tabular-nums">{post.reactionsCount}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleToggleComments(post.id)}
                    className="inline-flex items-center gap-1.5 font-medium hover:text-[#0d6a45] dark:hover:text-emerald-400"
                  >
                    <MessageCircle className="h-4 w-4" />
                    <span className="tabular-nums">{post.commentsCount} Comments</span>
                  </button>
                  {!isOwner && (
                    <button
                      type="button"
                      onClick={() => setReportingPost(post)}
                      className="inline-flex items-center gap-1 hover:text-amber-600"
                    >
                      <Flag className="h-3.5 w-3.5" /> Report
                    </button>
                  )}
                  {(isOwner || isAdmin) && (
                    <button
                      type="button"
                      onClick={() => void handleDeletePost(post.id)}
                      className="inline-flex items-center gap-1 hover:text-red-600 ml-auto"
                    >
                      <Trash2 className="h-3.5 w-3.5" /> Delete
                    </button>
                  )}
                </div>

                {reportingPost?.id === post.id && (
                  <div className="pt-2 border-t border-amber-200 dark:border-amber-800 flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={reportReason}
                      onChange={(e) => setReportReason(e.target.value)}
                      placeholder="Why are you reporting this post?"
                      className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => void handleSubmitReport()}
                      className="px-3 py-1.5 rounded-lg bg-red-600 text-white text-xs font-semibold"
                    >
                      Submit
                    </button>
                    <button
                      type="button"
                      onClick={() => setReportingPost(null)}
                      className="text-xs text-slate-500"
                    >
                      Cancel
                    </button>
                  </div>
                )}

                {commentsOpen && (
                  <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
                    {comments.length === 0 ? (
                      <p className="text-xs text-slate-500">No comments yet.</p>
                    ) : (
                      comments.map((c) => (
                        <div
                          key={c.id}
                          className="rounded-lg bg-slate-50 dark:bg-slate-800/60 px-3 py-2 flex items-start justify-between gap-2 text-xs"
                        >
                          <div className="min-w-0">
                            <p className="font-semibold text-[#0b1d36] dark:text-white">
                              {c.authorName}{' '}
                              <span className="font-normal text-slate-400">
                                · {formatRelativeTime(timestampToMs(c.createdAt))}
                              </span>
                            </p>
                            <p
                              className={`mt-0.5 break-words ${
                                c.deleted ? 'italic text-slate-400' : 'text-slate-700 dark:text-slate-300'
                              }`}
                            >
                              {c.text}
                            </p>
                          </div>
                          {!c.deleted && (c.authorId === currentUid || isAdmin) && (
                            <button
                              type="button"
                              onClick={async () => {
                                await softDeletePostComment(post.id, c.id);
                                setCommentsMap((prev) => ({
                                  ...prev,
                                  [post.id]: (prev[post.id] || []).map((item) =>
                                    item.id === c.id
                                      ? { ...item, deleted: true, text: '[Comment removed]' }
                                      : item
                                  ),
                                }));
                              }}
                              aria-label="Remove comment"
                              className="text-slate-400 hover:text-red-600 shrink-0"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      ))
                    )}
                    <div className="flex gap-2">
                      <input
                        type="text"
                        maxLength={600}
                        value={commentDraft}
                        onChange={(e) => setCommentDraft(e.target.value)}
                        placeholder="Write a helpful comment..."
                        className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => void handleAddComment(post)}
                        className="px-3 py-1.5 rounded-lg bg-[#0d6a45] text-white text-xs font-semibold inline-flex items-center gap-1"
                      >
                        <Send className="h-3 w-3" /> Post
                      </button>
                    </div>
                  </div>
                )}
              </article>
            );
          })}

          {lastDoc && (
            <div className="text-center">
              <button
                type="button"
                disabled={loadingMore}
                onClick={() => void handleLoadMore()}
                className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                {loadingMore ? 'Loading...' : 'Load more posts'}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
