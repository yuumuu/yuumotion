import React, { useState } from 'react';
import { PageComment, PageRevision } from '../../types/board';
import {
  X,
  ClockCounterClockwise,
  ChatCircleText,
  CheckCircle,
  ArrowCounterClockwise,
  PaperPlaneRight,
  Trash,
  BookmarkSimple
} from '@phosphor-icons/react';
import { Button } from '../ui';
import { cn } from '../../lib/cn';

interface DocPagePanelsProps {
  mode: 'history' | 'comments';
  onClose: () => void;
  canEdit: boolean;
  revisions: PageRevision[];
  comments: PageComment[];
  currentUser?: { id: string; name: string; avatar?: string };
  onSaveSnapshot: () => void;
  onRestoreRevision: (rev: PageRevision) => void;
  onAddComment: (content: string, parentCommentId?: string) => void;
  onToggleResolveComment: (commentId: string) => void;
  onDeleteComment: (commentId: string) => void;
}

export const DocPagePanels: React.FC<DocPagePanelsProps> = ({
  mode,
  onClose,
  canEdit,
  revisions,
  comments,
  currentUser,
  onSaveSnapshot,
  onRestoreRevision,
  onAddComment,
  onToggleResolveComment,
  onDeleteComment
}) => {
  const [commentText, setCommentText] = useState('');
  const [replyingTo, setReplyingTo] = useState<string | null>(null);
  const [replyText, setReplyText] = useState('');
  const [commentFilter, setCommentFilter] = useState<'open' | 'resolved'>('open');
  const [previewRevId, setPreviewRevId] = useState<string | null>(null);

  const rootComments = comments.filter((c) => !c.parentCommentId);
  const visibleRoots = rootComments.filter((c) =>
    commentFilter === 'resolved' ? Boolean(c.resolved) : !c.resolved
  );

  const handleSubmitComment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!commentText.trim()) return;
    onAddComment(commentText.trim());
    setCommentText('');
  };

  const handleSubmitReply = (e: React.FormEvent, parentId: string) => {
    e.preventDefault();
    if (!replyText.trim()) return;
    onAddComment(replyText.trim(), parentId);
    setReplyText('');
    setReplyingTo(null);
  };

  return (
    <aside className="w-80 shrink-0 border-l border-border bg-surface/95 flex flex-col h-full sticky top-0 max-h-[calc(100vh-3.5rem)] rounded-2xl border shadow-card-rest overflow-hidden">
      <div className="flex items-center justify-between border-b border-border px-4 py-3 bg-bar/50">
        <div className="flex items-center gap-2 text-xs font-bold text-text font-display">
          {mode === 'history' ? (
            <>
              <ClockCounterClockwise className="h-4 w-4 text-project-solid" />
              <span>Riwayat Versi ({revisions.length})</span>
            </>
          ) : (
            <>
              <ChatCircleText className="h-4 w-4 text-project-solid" />
              <span>Komentar Halaman ({rootComments.filter((c) => !c.resolved).length})</span>
            </>
          )}
        </div>
        <button
          type="button"
          onClick={onClose}
          className="p-1 rounded-lg text-muted hover:text-text hover:bg-hover cursor-pointer"
          title="Tutup panel"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      {mode === 'history' ? (
        <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
          {canEdit && (
            <Button
              type="button"
              variant="secondary"
              size="xs"
              onClick={onSaveSnapshot}
              leftIcon={<BookmarkSimple className="h-3.5 w-3.5" />}
              className="w-full justify-center"
            >
              Simpan Snapshot Sekarang
            </Button>
          )}

          {revisions.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border p-4 text-center text-xs text-muted">
              Belum ada snapshot tersimpan. Klik tombol di atas untuk menyimpan versi dokumen saat ini.
            </div>
          ) : (
            [...revisions].reverse().map((rev) => {
              const isPreview = previewRevId === rev.id;
              const plainSnippet = rev.contentHtml.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
              return (
                <div
                  key={rev.id}
                  className="rounded-xl border border-border bg-bg/60 p-2.5 space-y-1.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-text truncate">
                        {rev.title || 'Untitled Document'}
                      </div>
                      <div className="text-[10px] text-muted tabular-nums">
                        {new Date(rev.savedAt).toLocaleString('id-ID', {
                          day: '2-digit',
                          month: 'short',
                          hour: '2-digit',
                          minute: '2-digit'
                        })}{' '}
                        • {rev.savedBy}
                      </div>
                    </div>
                  </div>
                  <p className="text-[11px] text-muted line-clamp-2">
                    {plainSnippet || '(Dokumen kosong)'}
                  </p>
                  {isPreview && (
                    <div
                      className="max-h-36 overflow-y-auto rounded-lg border border-border bg-surface p-2 text-[11px] text-text prose prose-xs"
                      dangerouslySetInnerHTML={{ __html: rev.contentHtml }}
                    />
                  )}
                  <div className="flex items-center justify-between pt-1">
                    <button
                      type="button"
                      onClick={() => setPreviewRevId(isPreview ? null : rev.id)}
                      className="text-[11px] font-medium text-muted hover:text-text cursor-pointer"
                    >
                      {isPreview ? 'Tutup Pratinjau' : 'Pratinjau'}
                    </button>
                    {canEdit && (
                      <button
                        type="button"
                        onClick={() => onRestoreRevision(rev)}
                        className="inline-flex items-center gap-1 rounded-lg bg-project-soft px-2 py-0.5 text-[11px] font-semibold text-project-solid hover:brightness-95 cursor-pointer"
                      >
                        <ArrowCounterClockwise className="h-3 w-3" />
                        <span>Pulihkan</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      ) : (
        <div className="flex flex-1 flex-col overflow-hidden">
          <div className="flex gap-1 border-b border-border px-3 py-2 text-[11px]">
            <button
              type="button"
              onClick={() => setCommentFilter('open')}
              className={cn(
                'flex-1 rounded-lg py-1 font-medium cursor-pointer transition-colors',
                commentFilter === 'open' ? 'bg-project-soft text-project-solid' : 'text-muted hover:text-text'
              )}
            >
              Terbuka ({rootComments.filter((c) => !c.resolved).length})
            </button>
            <button
              type="button"
              onClick={() => setCommentFilter('resolved')}
              className={cn(
                'flex-1 rounded-lg py-1 font-medium cursor-pointer transition-colors',
                commentFilter === 'resolved' ? 'bg-project-soft text-project-solid' : 'text-muted hover:text-text'
              )}
            >
              Selesai ({rootComments.filter((c) => c.resolved).length})
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
            {visibleRoots.length === 0 ? (
              <div className="rounded-xl border border-dashed border-border p-4 text-center text-xs text-muted">
                {commentFilter === 'open' ? 'Belum ada komentar terbuka.' : 'Belum ada komentar yang selesai.'}
              </div>
            ) : (
              visibleRoots.map((comment) => {
                const replies = comments.filter((c) => c.parentCommentId === comment.id);
                const isOwn = currentUser?.id === comment.authorId;
                return (
                  <div
                    key={comment.id}
                    className="rounded-xl border border-border bg-bg/60 p-2.5 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-project-soft text-[10px] font-bold text-project-solid">
                          {comment.authorAvatar || comment.authorName.slice(0, 2).toUpperCase()}
                        </span>
                        <div className="min-w-0">
                          <div className="text-[11px] font-semibold text-text truncate">
                            {comment.authorName}
                          </div>
                          <div className="text-[9px] text-muted tabular-nums">
                            {new Date(comment.createdAt).toLocaleString('id-ID', {
                              day: '2-digit',
                              month: 'short',
                              hour: '2-digit',
                              minute: '2-digit'
                            })}
                          </div>
                        </div>
                      </div>
                      {canEdit && (
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => onToggleResolveComment(comment.id)}
                            className={cn(
                              'p-1 rounded hover:bg-hover cursor-pointer',
                              comment.resolved ? 'text-status-done' : 'text-muted hover:text-status-done'
                            )}
                            title={comment.resolved ? 'Buka kembali' : 'Tandai selesai'}
                          >
                            <CheckCircle className="h-3.5 w-3.5" weight={comment.resolved ? 'fill' : 'regular'} />
                          </button>
                          {isOwn && (
                            <button
                              type="button"
                              onClick={() => onDeleteComment(comment.id)}
                              className="p-1 rounded text-muted hover:text-danger hover:bg-hover cursor-pointer"
                              title="Hapus komentar"
                            >
                              <Trash className="h-3 w-3" />
                            </button>
                          )}
                        </div>
                      )}
                    </div>

                    <p className="text-xs text-text whitespace-pre-wrap leading-relaxed">
                      {comment.content}
                    </p>

                    {replies.length > 0 && (
                      <div className="space-y-1.5 border-l-2 border-border pl-2.5 pt-1">
                        {replies.map((rep) => (
                          <div key={rep.id} className="text-[11px] space-y-0.5">
                            <div className="flex items-center justify-between text-[10px] text-muted">
                              <span className="font-semibold text-text">{rep.authorName}</span>
                              {canEdit && currentUser?.id === rep.authorId && (
                                <button
                                  type="button"
                                  onClick={() => onDeleteComment(rep.id)}
                                  className="text-muted hover:text-danger cursor-pointer"
                                  title="Hapus balasan"
                                >
                                  <Trash className="h-2.5 w-2.5" />
                                </button>
                              )}
                            </div>
                            <p className="text-text whitespace-pre-wrap">{rep.content}</p>
                          </div>
                        ))}
                      </div>
                    )}

                    {canEdit && (
                      replyingTo === comment.id ? (
                        <form onSubmit={(e) => handleSubmitReply(e, comment.id)} className="flex gap-1 pt-1">
                          <input
                            type="text"
                            autoFocus
                            value={replyText}
                            onChange={(e) => setReplyText(e.target.value)}
                            placeholder="Tulis balasan..."
                            className="flex-1 rounded-lg border border-border bg-surface px-2 py-1 text-[11px] text-text focus:border-project-accent focus:outline-none"
                          />
                          <button
                            type="submit"
                            className="rounded-lg bg-project-solid px-2 py-1 text-[11px] font-medium text-white cursor-pointer"
                          >
                            Kirim
                          </button>
                        </form>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setReplyingTo(comment.id)}
                          className="text-[10px] font-medium text-muted hover:text-project-solid cursor-pointer"
                        >
                          Balas
                        </button>
                      )
                    )}
                  </div>
                );
              })
            )}
          </div>

          {canEdit && (
            <form onSubmit={handleSubmitComment} className="border-t border-border p-2.5 bg-bar/40 flex gap-1.5">
              <input
                type="text"
                value={commentText}
                onChange={(e) => setCommentText(e.target.value)}
                placeholder="Tambah komentar..."
                className="flex-1 rounded-xl border border-border bg-surface px-2.5 py-1.5 text-xs text-text placeholder:text-muted focus:border-project-accent focus:outline-none"
              />
              <Button type="submit" variant="primary" size="xs" title="Kirim komentar">
                <PaperPlaneRight className="h-3.5 w-3.5" />
              </Button>
            </form>
          )}
        </div>
      )}
    </aside>
  );
};
