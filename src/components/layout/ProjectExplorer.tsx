import React, { useState } from 'react';
import { NotionPage, Board, UserRole } from '../../types/board';
import { canEditContent } from '../../lib/auth';
import {
  Kanban,
  FileText,
  Plus,
  Trash,
  FolderOpen,
  Stack,
  Gear,
  Sparkle,
  Globe,
  CaretRight,
  CaretDown,
  MagnifyingGlass,
  PencilSimple,
  ArrowCounterClockwise,
  ArrowUpLeft
} from '@phosphor-icons/react';
import { cn } from '../../lib/cn';
import { ConfirmDialog, Dialog, Input, Button } from '../ui';
import { ContextMenu, ContextMenuItem } from '../ui/ContextMenu';

interface ProjectExplorerProps {
  isOpen: boolean;
  onToggle: () => void;
  projectName: string;
  activeTarget: { type: 'workspace' | 'board' | 'page'; id: string };
  onSelectTarget: (target: { type: 'workspace' | 'board' | 'page'; id: string }) => void;
  boards: Board[];
  pages: NotionPage[];
  onAddBoard: (title: string, codePrefix?: string) => void;
  onRenameBoard?: (boardId: string, newTitle: string) => void;
  onDeleteBoard?: (boardId: string) => void;
  onOpenTemplates?: () => void;
  onOpenWorkspaceSettings?: () => void;
  onDeleteWorkspace?: () => void;
  onOpenBoardSettings?: (boardId: string) => void;
  onShareBoard?: (boardId: string) => void;
  onAddPage: () => void;
  onAddSubPage?: (parentId: string) => void;
  onRenamePage?: (pageId: string, newTitle: string) => void;
  onDeletePage: (pageId: string) => void;
  onMovePage?: (pageId: string, targetParentId?: string) => void;
  onRestorePage?: (pageId: string) => void;
  onPermanentDeletePage?: (pageId: string) => void;
  currentUserRole: UserRole;
}

export const ProjectExplorer: React.FC<ProjectExplorerProps> = ({
  isOpen,
  onToggle: _onToggle,
  projectName,
  activeTarget,
  onSelectTarget,
  boards,
  pages,
  onAddBoard,
  onRenameBoard,
  onDeleteBoard,
  onOpenTemplates,
  onOpenWorkspaceSettings,
  onDeleteWorkspace,
  onOpenBoardSettings,
  onShareBoard,
  onAddPage,
  onAddSubPage,
  onRenamePage,
  onDeletePage,
  onMovePage,
  onRestorePage,
  onPermanentDeletePage,
  currentUserRole
}) => {
  const canEdit = canEditContent(currentUserRole);
  const [isAddBoardOpen, setIsAddBoardOpen] = useState(false);
  const [newBoardTitle, setNewBoardTitle] = useState('');
  const [newBoardPrefix, setNewBoardPrefix] = useState('');
  const [boardToDelete, setBoardToDelete] = useState<Board | null>(null);
  const [pageToDelete, setPageToDelete] = useState<NotionPage | null>(null);
  const [renameTarget, setRenameTarget] = useState<{ type: 'board' | 'page'; id: string; currentTitle: string } | null>(null);
  const [collapsedPageIds, setCollapsedPageIds] = useState<Record<string, boolean>>({});
  const [explorerQuery, setExplorerQuery] = useState('');
  const [draggedPageId, setDraggedPageId] = useState<string | null>(null);
  const [dropTargetPageId, setDropTargetPageId] = useState<string | 'root' | null>(null);
  const [isTrashOpen, setIsTrashOpen] = useState(false);
  const activePages = pages.filter((p) => !p.deletedAt);
  const trashedPages = pages.filter((p) => Boolean(p.deletedAt));
  const [ctxMenu, setCtxMenu] = useState<{ open: boolean; x: number; y: number; items: ContextMenuItem[] }>({
    open: false,
    x: 0,
    y: 0,
    items: []
  });

  const openContextMenu = (e: React.MouseEvent, items: ContextMenuItem[]) => {
    e.preventDefault();
    e.stopPropagation();
    setCtxMenu({ open: true, x: e.clientX, y: e.clientY, items });
  };

  return (
    <aside
      aria-label="Project Explorer"
      aria-hidden={!isOpen}
      className={cn(
        'hidden md:flex h-full flex-col border-border bg-bar/40 select-none shrink-0 z-20 transition-[width,opacity] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]',
        isOpen ? 'w-56 opacity-100 border-r' : 'w-0 opacity-0 border-r-0 overflow-hidden pointer-events-none'
      )}
    >
      {/* Top Header: Workspace Name + Hover Settings */}
      <div
        onContextMenu={(e) =>
          openContextMenu(e, [
            ...(onOpenWorkspaceSettings
              ? [
                {
                  id: 'ws-settings',
                  label: 'Pengaturan Workspace',
                  icon: <Gear className="h-3.5 w-3.5" />,
                  onClick: onOpenWorkspaceSettings
                }
              ]
              : []),
            ...(onDeleteWorkspace
              ? [
                {
                  id: 'ws-delete',
                  label: 'Hapus Workspace',
                  variant: 'danger' as const,
                  icon: <Trash className="h-3.5 w-3.5" />,
                  onClick: onDeleteWorkspace
                }
              ]
              : [])
          ])
        }
        className="group flex h-[var(--space-header-h)] items-center justify-between border-b border-border px-3.5 shrink-0"
      >
        <button
          type="button"
          onClick={() => onSelectTarget({ type: 'workspace', id: 'current' })}
          className={cn(
            'flex gap-2 items-center min-w-0 truncate text-left cursor-pointer hover:text-project-solid transition-colors',
            activeTarget.type === 'workspace' && 'text-project-solid'
          )}
          title="Buka Detail Workspace"
        >
          <Stack className="h-3.5 w-3.5 text-project-solid shrink-0" />
          <h2 className="text-xs font-bold truncate font-display">
            {projectName}
          </h2>
        </button>
        {onOpenWorkspaceSettings && (
          <button
            type="button"
            onClick={onOpenWorkspaceSettings}
            className="p-1 rounded-lg opacity-0 transition-opacity cursor-pointer group-hover:opacity-100 text-muted hover:text-text hover:bg-hover shrink-0"
            title="Pengaturan Workspace"
          >
            <Gear className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {/* Navigation Tree */}
      <div className="overflow-y-auto flex-1 px-2 py-3 space-y-4">
        <div className="relative px-0.5">
          <MagnifyingGlass className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3 w-3 text-muted" />
          <input
            type="text"
            value={explorerQuery}
            onChange={(e) => setExplorerQuery(e.target.value)}
            placeholder="Cari papan / dokumen..."
            className="h-7 w-full rounded-lg border border-border bg-surface pl-7 pr-2 text-[11px] text-text placeholder:text-muted focus:border-project-accent focus:outline-none"
          />
        </div>

        {/* Section 1: Papan Kanban */}
        <div className="space-y-1">
          <div className="flex items-center justify-between px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-muted">
            <div className="flex items-center gap-1.5">
              <Kanban className="w-3 h-3" />
              <span>Papan Kerja</span>
            </div>
            {canEdit && (
              <div className="flex items-center gap-0.5">
                {onOpenTemplates && (
                  <button
                    type="button"
                    onClick={onOpenTemplates}
                    className="flex justify-center items-center w-4 h-4 rounded cursor-pointer text-muted hover:text-project-solid hover:bg-hover"
                    title="Buat dari Template"
                  >
                    <Sparkle className="w-3 h-3" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setIsAddBoardOpen(true)}
                  className="flex justify-center items-center w-4 h-4 rounded cursor-pointer text-muted hover:text-text hover:bg-hover"
                  title="Tambah Papan"
                >
                  <Plus className="w-3 h-3" />
                </button>
              </div>
            )}
          </div>

          <div className="space-y-0.5">
            {(!boards || boards.length === 0) ? (
              <div className="px-2 py-1.5 text-[11px] text-muted italic">
                Belum ada papan.
              </div>
            ) : (
              (boards || [])
                .filter((b) =>
                  !explorerQuery.trim() || b.title.toLowerCase().includes(explorerQuery.trim().toLowerCase())
                )
                .map((b) => {
                const isActive = activeTarget.type === 'board' && activeTarget.id === b.id;
                const cardCount = Object.keys(b.cards || {}).length;

                return (
                  <div
                    key={b.id}
                    className={cn(
                      'group flex min-h-[var(--space-nav-h)] items-center justify-between rounded-xl px-2.5 py-1 text-xs transition-all cursor-pointer',
                      isActive
                        ? 'bg-project-soft text-project-solid font-semibold border border-project-ring shadow-2xs'
                        : 'text-text hover:bg-hover'
                    )}
                    onClick={() => onSelectTarget({ type: 'board', id: b.id })}
                    onContextMenu={(e) =>
                      openContextMenu(e, [
                        ...(canEdit && onRenameBoard
                          ? [
                            {
                              id: 'board-rename',
                              label: 'Ganti Nama Papan',
                              icon: <PencilSimple className="h-3.5 w-3.5" />,
                              onClick: () => setRenameTarget({ type: 'board', id: b.id, currentTitle: b.title })
                            }
                          ]
                          : []),
                        ...(onShareBoard
                          ? [
                            {
                              id: 'board-share',
                              label: 'Bagikan Papan',
                              icon: <Globe className="h-3.5 w-3.5" />,
                              onClick: () => onShareBoard(b.id)
                            }
                          ]
                          : []),
                        ...(onOpenBoardSettings
                          ? [
                            {
                              id: 'board-settings',
                              label: 'Pengaturan Papan',
                              icon: <Gear className="h-3.5 w-3.5" />,
                              onClick: () => onOpenBoardSettings(b.id)
                            }
                          ]
                          : []),
                        ...(canEdit && onDeleteBoard
                          ? [
                            {
                              id: 'board-delete',
                              label: 'Hapus Papan',
                              variant: 'danger' as const,
                              icon: <Trash className="h-3.5 w-3.5" />,
                              onClick: () => setBoardToDelete(b)
                            }
                          ]
                          : [])
                      ])
                    }
                  >
                    <div className="flex gap-2 items-center min-w-0 truncate">
                      <Kanban className={cn('h-3.5 w-3.5 shrink-0', isActive ? 'text-project-solid' : 'text-muted')} />
                      <span className="truncate">{b.title}</span>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="tabular-nums text-[10px] text-muted">{cardCount}</span>
                      {canEdit && onDeleteBoard && (
                        <button
                          type="button"
                          onClick={(e) => { e.stopPropagation(); setBoardToDelete(b); }}
                          className="opacity-0 group-hover:opacity-100 p-0.5 text-muted hover:text-danger rounded hover:bg-surface transition-opacity cursor-pointer"
                          title="Hapus Papan"
                        >
                          <Trash className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Section 2: Dokumen & Spesifikasi */}
        <div className="space-y-1">
          <div
            onDragOver={(e) => {
              if (!canEdit || !onMovePage || !draggedPageId) return;
              e.preventDefault();
              setDropTargetPageId('root');
            }}
            onDragLeave={() => {
              if (dropTargetPageId === 'root') setDropTargetPageId(null);
            }}
            onDrop={(e) => {
              e.preventDefault();
              if (draggedPageId && onMovePage) {
                onMovePage(draggedPageId, undefined);
              }
              setDraggedPageId(null);
              setDropTargetPageId(null);
            }}
            className={cn(
              'flex items-center justify-between px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-muted rounded-lg transition-colors',
              dropTargetPageId === 'root' && 'bg-project-soft/60 text-project-solid ring-1 ring-project-ring'
            )}
          >
            <div className="flex items-center gap-1.5">
              <FolderOpen className="w-3 h-3" />
              <span>Dokumen</span>
            </div>
            {canEdit && (
              <button
                type="button"
                onClick={onAddPage}
                className="flex justify-center items-center w-4 h-4 rounded cursor-pointer text-muted hover:text-text hover:bg-hover"
                title="Tambah Dokumen"
              >
                <Plus className="w-3 h-3" />
              </button>
            )}
          </div>

          <div className="space-y-0.5">
            {activePages.length === 0 ? (
              <div className="px-2 py-1.5 text-[11px] text-muted italic">
                Belum ada dokumen.
              </div>
            ) : (
              (() => {
                const eq = explorerQuery.trim().toLowerCase();
                const visiblePages = eq
                  ? activePages.filter((p) => (p.title || 'Untitled Document').toLowerCase().includes(eq))
                  : activePages;
                const pageIds = new Set(visiblePages.map((p) => p.id));
                const renderPageTree = (parentId: string | undefined, depth: number): React.ReactNode => {
                  const children = visiblePages.filter((p) =>
                    parentId === undefined ? !p.parentId || !pageIds.has(p.parentId) : p.parentId === parentId
                  );
                  if (children.length === 0) return null;

                  return children.map((p) => {
                    const isActive = activeTarget.type === 'page' && activeTarget.id === p.id;
                    const childCount = activePages.filter((c) => c.parentId === p.id).length;
                    const hasChildren = childCount > 0 && !eq;
                    const isCollapsed = Boolean(collapsedPageIds[p.id]);
                    const indentPx = Math.min(depth, 4) * 12 + 10;

                    return (
                      <React.Fragment key={p.id}>
                        <div
                          draggable={canEdit && Boolean(onMovePage)}
                          onDragStart={(e) => {
                            e.stopPropagation();
                            setDraggedPageId(p.id);
                          }}
                          onDragEnd={() => {
                            setDraggedPageId(null);
                            setDropTargetPageId(null);
                          }}
                          onDragOver={(e) => {
                            if (!canEdit || !onMovePage || !draggedPageId || draggedPageId === p.id) return;
                            e.preventDefault();
                            e.stopPropagation();
                            setDropTargetPageId(p.id);
                          }}
                          onDragLeave={() => {
                            if (dropTargetPageId === p.id) setDropTargetPageId(null);
                          }}
                          onDrop={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            if (draggedPageId && draggedPageId !== p.id && onMovePage) {
                              setCollapsedPageIds((prev) => ({ ...prev, [p.id]: false }));
                              onMovePage(draggedPageId, p.id);
                            }
                            setDraggedPageId(null);
                            setDropTargetPageId(null);
                          }}
                          style={{ paddingLeft: `${indentPx}px` }}
                          className={cn(
                            'group flex items-center justify-between rounded-xl pr-2 py-1.5 text-xs transition-all cursor-pointer',
                            isActive
                              ? 'bg-project-soft text-project-solid font-semibold border border-project-ring shadow-2xs'
                              : 'text-text hover:bg-hover',
                            dropTargetPageId === p.id && 'ring-1 ring-project-solid bg-project-soft/50'
                          )}
                          onClick={() => onSelectTarget({ type: 'page', id: p.id })}
                          onContextMenu={(e) =>
                            openContextMenu(e, [
                              ...(canEdit && onRenamePage
                                ? [
                                  {
                                    id: 'page-rename',
                                    label: 'Ganti Nama Dokumen',
                                    icon: <PencilSimple className="h-3.5 w-3.5" />,
                                    onClick: () =>
                                      setRenameTarget({
                                        type: 'page',
                                        id: p.id,
                                        currentTitle: p.title || 'Untitled Document'
                                      })
                                  }
                                ]
                                : []),
                              ...(canEdit && onAddSubPage
                                ? [
                                  {
                                    id: 'page-add-sub',
                                    label: 'Tambah Sub-halaman',
                                    icon: <Plus className="h-3.5 w-3.5" />,
                                    onClick: () => onAddSubPage(p.id)
                                  }
                                ]
                                : []),
                              ...(canEdit && onMovePage && p.parentId
                                ? [
                                  {
                                    id: 'page-move-root',
                                    label: 'Jadikan Halaman Utama',
                                    icon: <ArrowUpLeft className="h-3.5 w-3.5" />,
                                    onClick: () => onMovePage(p.id, undefined)
                                  }
                                ]
                                : []),
                              ...(canEdit
                                ? [
                                  {
                                    id: 'page-delete',
                                    label: 'Pindahkan ke Sampah',
                                    variant: 'danger' as const,
                                    icon: <Trash className="h-3.5 w-3.5" />,
                                    onClick: () => setPageToDelete(p)
                                  }
                                ]
                                : [])
                            ])
                          }
                        >
                          <div className="flex gap-1.5 items-center min-w-0 truncate">
                            {hasChildren ? (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setCollapsedPageIds((prev) => ({ ...prev, [p.id]: !prev[p.id] }));
                                }}
                                className="p-0.5 rounded text-muted hover:text-text hover:bg-surface/60 cursor-pointer shrink-0"
                                title={isCollapsed ? 'Buka sub-halaman' : 'Tutup sub-halaman'}
                              >
                                {isCollapsed ? <CaretRight className="w-2.5 h-2.5" /> : <CaretDown className="w-2.5 h-2.5" />}
                              </button>
                            ) : (
                              <span className="w-3.5 shrink-0" />
                            )}
                            <FileText className="h-3.5 w-3.5 shrink-0 text-muted group-hover:text-text" />
                            <span className="truncate">{p.title || 'Untitled Document'}</span>
                          </div>

                          <div className="flex items-center gap-0.5 shrink-0">
                            {childCount > 0 && (
                              <span className="rounded-full bg-hover px-1.5 py-0.2 tabular-nums text-[9px] font-semibold text-muted group-hover:hidden">
                                {childCount}
                              </span>
                            )}
                            {canEdit && (
                              <>
                                {onAddSubPage && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setCollapsedPageIds((prev) => ({ ...prev, [p.id]: false }));
                                    onAddSubPage(p.id);
                                  }}
                                  className="opacity-0 group-hover:opacity-100 p-0.5 text-muted hover:text-project-solid rounded hover:bg-surface transition-opacity cursor-pointer"
                                  title="Tambah Sub-halaman"
                                >
                                  <Plus className="w-3 h-3" />
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setPageToDelete(p);
                                }}
                                className="opacity-0 group-hover:opacity-100 p-0.5 text-muted hover:text-danger rounded hover:bg-surface transition-opacity cursor-pointer"
                                title="Hapus Dokumen"
                              >
                                <Trash className="w-3 h-3" />
                              </button>
                            </>
                          )}
                          </div>
                        </div>
                        {hasChildren && !isCollapsed && renderPageTree(p.id, depth + 1)}
                      </React.Fragment>
                    );
                  });
                };

                return renderPageTree(undefined, 0);
              })()
            )}
          </div>
        </div>

        {/* Section 3: Sampah Dokumen */}
        {trashedPages.length > 0 && (
          <div className="space-y-1 pt-2 border-t border-border/60">
            <button
              type="button"
              onClick={() => setIsTrashOpen(!isTrashOpen)}
              className="flex w-full items-center justify-between px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-muted hover:text-text cursor-pointer"
            >
              <span className="flex items-center gap-1.5">
                <Trash className="w-3 h-3" />
                <span>Sampah ({trashedPages.length})</span>
              </span>
              {isTrashOpen ? <CaretDown className="w-3 h-3" /> : <CaretRight className="w-3 h-3" />}
            </button>

            {isTrashOpen && (
              <div className="space-y-1">
                {trashedPages.map((tp) => (
                  <div
                    key={tp.id}
                    className="flex items-center justify-between rounded-xl px-2.5 py-1.5 text-[11px] text-muted bg-surface/60 border border-border/60"
                  >
                    <span className="truncate flex-1 pr-1">{tp.title || 'Untitled Document'}</span>
                    {canEdit && (
                      <div className="flex items-center gap-1 shrink-0">
                        {onRestorePage && (
                          <button
                            type="button"
                            onClick={() => onRestorePage(tp.id)}
                            className="p-0.5 rounded text-muted hover:text-project-solid hover:bg-hover cursor-pointer"
                            title="Pulihkan Dokumen"
                          >
                            <ArrowCounterClockwise className="w-3 h-3" />
                          </button>
                        )}
                        {onPermanentDeletePage && (
                          <button
                            type="button"
                            onClick={() => onPermanentDeletePage(tp.id)}
                            className="p-0.5 rounded text-muted hover:text-danger hover:bg-hover cursor-pointer"
                            title="Hapus Permanen"
                          >
                            <Trash className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

      </div>

      <Dialog
        isOpen={isAddBoardOpen}
        onClose={() => {
          setIsAddBoardOpen(false);
          setNewBoardTitle('');
          setNewBoardPrefix('');
        }}
        title="Buat Papan Kanban Baru"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!newBoardTitle.trim()) return;
            onAddBoard(newBoardTitle.trim(), newBoardPrefix.trim() || undefined);
            setIsAddBoardOpen(false);
            setNewBoardTitle('');
            setNewBoardPrefix('');
          }}
          className="space-y-3"
        >
          <div className="space-y-1">
            <label className="text-xs font-semibold text-text">Nama Papan</label>
            <Input
              autoFocus
              placeholder="Misal: Roadmap Q1..."
              value={newBoardTitle}
              onChange={(e) => setNewBoardTitle(e.target.value)}
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-semibold text-text">
              Prefix Kode Kartu <span className="font-normal text-muted">(opsional)</span>
            </label>
            <Input
              placeholder="Misal: OPS, DEV, MKT (default otomatis)"
              maxLength={6}
              value={newBoardPrefix}
              onChange={(e) => setNewBoardPrefix(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setIsAddBoardOpen(false)}
            >
              Batal
            </Button>
            <Button type="submit" variant="primary" size="sm" disabled={!newBoardTitle.trim()}>
              Buat Papan
            </Button>
          </div>
        </form>
      </Dialog>

      <ConfirmDialog
        isOpen={Boolean(boardToDelete)}
        onClose={() => setBoardToDelete(null)}
        title="Hapus Papan Kanban"
        description={`Yakin ingin menghapus papan "${boardToDelete?.title || ''}" beserta seluruh kartunya?`}
        variant="danger"
        confirmLabel="Hapus Papan"
        onConfirm={() => {
          if (boardToDelete && onDeleteBoard) onDeleteBoard(boardToDelete.id);
        }}
      />

      <ConfirmDialog
        isOpen={Boolean(pageToDelete)}
        onClose={() => setPageToDelete(null)}
        title="Pindahkan ke Sampah"
        description={`Pindahkan dokumen "${pageToDelete?.title || ''}" (beserta sub-halamannya) ke Sampah? Kamu masih bisa memulihkannya nanti.`}
        variant="danger"
        confirmLabel="Pindahkan"
        onConfirm={() => {
          if (pageToDelete) onDeletePage(pageToDelete.id);
        }}
      />

      <ConfirmDialog
        isOpen={Boolean(renameTarget)}
        onClose={() => setRenameTarget(null)}
        title={renameTarget?.type === 'board' ? 'Ganti Nama Papan' : 'Ganti Nama Dokumen'}
        mode="prompt"
        initialValue={renameTarget?.currentTitle || ''}
        placeholder="Masukkan nama baru..."
        confirmLabel="Simpan"
        onConfirm={(val) => {
          const trimmed = val?.trim();
          if (!trimmed || !renameTarget) return;
          if (renameTarget.type === 'board') {
            onRenameBoard?.(renameTarget.id, trimmed);
          } else {
            onRenamePage?.(renameTarget.id, trimmed);
          }
        }}
      />

      <ContextMenu
        isOpen={ctxMenu.open}
        x={ctxMenu.x}
        y={ctxMenu.y}
        items={ctxMenu.items}
        onClose={() => setCtxMenu((prev) => ({ ...prev, open: false }))}
      />
    </aside>
  );
};
