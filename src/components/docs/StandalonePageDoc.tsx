import React, { useState, useRef, useMemo, useEffect } from 'react';
import { Board, NotionPage, PageComment, PageRevision, UserRole } from '../../types/board';
import { canEditContent } from '../../lib/auth';
import { TipTapEditor, EditorSaveStatus } from './TipTapEditor';
import { DocOutlineSidebar, TocHeadingItem } from './DocOutlineSidebar';
import { DocPagePanels } from './DocPagePanels';
import { usePreferences } from '../../context/PreferencesContext';
import {
  FileText,
  BookOpen,
  Sparkle,
  Stack,
  Compass,
  Code,
  Shield,
  TreeStructure,
  Image,
  Trash,
  Lock,
  Clock,
  ListBullets,
  DownloadSimple,
  ClockCounterClockwise,
  ChatCircleText,
  Globe,
  DotsThree,
  TextAa,
  Kanban,
  ChartBar
} from '@phosphor-icons/react';
import { cn } from '../../lib/cn';
import { Button, toast } from '../ui';
import { ShareModal } from '../modals/ShareModal';

interface StandalonePageDocProps {
  page: NotionPage;
  allPages?: NotionPage[];
  boards?: Board[];
  currentUserRole: UserRole;
  currentUser?: { id: string; name: string; avatar?: string };
  onUpdatePage: (updated: NotionPage) => void;
  onSelectPage?: (pageId: string) => void;
  onCreateCardsFromChecklist?: (titles: string[]) => void;
}

const PRESET_ICONS = [
  { id: 'doc', label: 'Dokumen', icon: <FileText className="h-5 w-5" /> },
  { id: 'book', label: 'Catatan', icon: <BookOpen className="h-5 w-5" /> },
  { id: 'sparkles', label: 'Ide Baru', icon: <Sparkle className="h-5 w-5" /> },
  { id: 'layers', label: 'Spesifikasi', icon: <Stack className="h-5 w-5" /> },
  { id: 'compass', label: 'Roadmap', icon: <Compass className="h-5 w-5" /> },
  { id: 'code', label: 'Teknis', icon: <Code className="h-5 w-5" /> },
  { id: 'shield', label: 'Keamanan', icon: <Shield className="h-5 w-5" /> },
  { id: 'workflow', label: 'Alur Sistem', icon: <TreeStructure className="h-5 w-5" /> }
];

const PRESET_COVERS = [
  { name: 'Lavender Mist', style: 'linear-gradient(135deg, #E0E7FF 0%, #EDE9FE 50%, #F5F3FF 100%)' },
  { name: 'Warm Sunrise', style: 'linear-gradient(135deg, #FEF3C7 0%, #FDE68A 50%, #FED7AA 100%)' },
  { name: 'Ocean Breeze', style: 'linear-gradient(135deg, #E0F2FE 0%, #BAE6FD 50%, #E0E7FF 100%)' },
  { name: 'Sage Garden', style: 'linear-gradient(135deg, #ECFDF5 0%, #D1FAE5 50%, #E0F2FE 100%)' },
  { name: 'Rose Petal', style: 'linear-gradient(135deg, #FCE7F3 0%, #FBCFE8 50%, #FDF2F8 100%)' },
  { name: 'Slate Calm', style: 'linear-gradient(135deg, #F1F5F9 0%, #E2E8F0 50%, #CBD5E1 100%)' }
];

const DOC_TEMPLATES = [
  {
    name: 'Meeting Notes',
    title: 'Notulensi Rapat Tim',
    html: '<h1>Agenda Rapat</h1><p>Pembahasan progres sprint, sinkronisasi edge wasmer, dan blocker.</p><h2>Poin Keputusan</h2><ul><li>Arsitektur offline-first diprioritaskan.</li><li>Sinkronisasi multi-user via realtime broadcast.</li></ul>'
  },
  {
    name: 'Rencana Proyek',
    title: 'Rencana Proyek Baru',
    html: '<h1>1. Latar Belakang</h1><p>Pengguna membutuhkan aplikasi manajemen kartu dan dokumen yang cepat tanpa vendor lock-in berbayar.</p><h2>2. Sasaran Pengguna</h2><p>Tim pengembang, kreator, dan manajer proyek independen.</p>'
  },
  {
    name: 'Sprint Roadmap',
    title: 'Sprint Planning Roadmap',
    html: '<h1>Sprint Goal</h1><p>Menyelesaikan fitur aksesibilitas keyboard dan automasi kartu kanban.</p>'
  }
];

export const StandalonePageDoc: React.FC<StandalonePageDocProps> = ({
  page,
  allPages = [],
  boards = [],
  currentUserRole,
  currentUser,
  onUpdatePage,
  onSelectPage,
  onCreateCardsFromChecklist
}) => {
  const { preferences, updatePreferences } = usePreferences();
  const [title, setTitle] = useState(page.title);
  const [coverImage, setCoverImage] = useState(page.coverImage || '');
  const [selectedIconId, setSelectedIconId] = useState(page.icon || 'doc');
  const [showIconPicker, setShowIconPicker] = useState(false);
  const [showCoverPicker, setShowCoverPicker] = useState(false);
  const [showOutline, setShowOutline] = useState(true);
  const [activePanel, setActivePanel] = useState<'history' | 'comments' | null>(null);
  const [isShareOpen, setIsShareOpen] = useState(false);
  const [showMoreMenu, setShowMoreMenu] = useState(false);
  const [showMoreTypography, setShowMoreTypography] = useState(false);
  const [activeHeadingIdx, setActiveHeadingIdx] = useState<number | null>(null);
  const [docEpoch, setDocEpoch] = useState(0);
  const [saveStatus, setSaveStatus] = useState<EditorSaveStatus>('idle');
  const exportMdRef = useRef<(() => void) | null>(null);
  const coverInputRef = useRef<HTMLInputElement>(null);
  const editorWrapperRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setTitle(page.title);
    setCoverImage(page.coverImage || '');
    setSelectedIconId(page.icon || 'doc');
    setShowIconPicker(false);
    setShowCoverPicker(false);
    setActiveHeadingIdx(null);
    setSaveStatus('idle');
  }, [page.id]);

  const canEdit = canEditContent(currentUserRole);
  const isFullWidth = preferences.docPageWidth === 'wide';

  const tocHeadings: TocHeadingItem[] = useMemo(() => {
    if (!page.contentHtml || typeof DOMParser === 'undefined') return [];
    const doc = new DOMParser().parseFromString(page.contentHtml, 'text/html');
    const nodes = Array.from(doc.querySelectorAll('h1, h2, h3'));
    return nodes
      .map((el, idx) => ({
        idx,
        level: Number(el.tagName.replace('H', '')) as 1 | 2 | 3,
        text: (el.textContent || '').trim()
      }))
      .filter((item) => item.text.length > 0);
  }, [page.contentHtml]);

  const scrollToHeading = (headingIndex: number) => {
    setActiveHeadingIdx(headingIndex);
    const container = editorWrapperRef.current;
    if (!container) return;
    const targets = container.querySelectorAll('h1, h2, h3');
    const target = targets[headingIndex] as HTMLElement | undefined;
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      target.classList.remove('yuu-heading-flash');
      void target.offsetWidth;
      target.classList.add('yuu-heading-flash');
    }
  };

  const breadcrumbs = useMemo(() => {
    const chain: NotionPage[] = [page];
    const visited = new Set<string>([page.id]);
    let curr: NotionPage | undefined = page;
    while (curr?.parentId && !visited.has(curr.parentId)) {
      const parent = allPages.find((p) => p.id === curr?.parentId);
      if (!parent) break;
      visited.add(parent.id);
      chain.unshift(parent);
      curr = parent;
    }
    return chain;
  }, [page, allPages]);

  const currentIconObj = PRESET_ICONS.find((i) => i.id === selectedIconId) || PRESET_ICONS[0];

  const syncChanges = (partial: Partial<NotionPage>) => {
    onUpdatePage({
      ...page,
      title,
      icon: selectedIconId,
      coverImage: coverImage || undefined,
      ...partial,
      updatedAt: Date.now()
    });
  };

  const handleTitleBlur = () => {
    if (title.trim() && title !== page.title) {
      syncChanges({ title: title.trim() });
    }
  };

  const handleSelectIcon = (iconId: string) => {
    setSelectedIconId(iconId);
    setShowIconPicker(false);
    syncChanges({ icon: iconId });
  };

  const handleCoverUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const url = reader.result as string;
      setCoverImage(url);
      syncChanges({ coverImage: url });
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  return (
    <div className="flex h-full flex-1 flex-col overflow-y-auto bg-bg select-text">
      {coverImage && (
        <div className="relative h-44 w-full flex-shrink-0 bg-bar overflow-hidden border-b border-border">
          {coverImage.startsWith('linear-gradient') || coverImage.startsWith('#') ? (
            <div style={{ background: coverImage }} className="h-full w-full" />
          ) : (
            <img src={coverImage} alt="Cover Banner" className="h-full w-full object-cover" />
          )}
          {canEdit && (
            <div className="absolute right-4 top-4 flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowCoverPicker(!showCoverPicker)}
                className="flex h-7 items-center gap-1.5 rounded-lg bg-black/60 px-2.5 text-xs font-medium text-white backdrop-blur-xs hover:bg-black/80 cursor-pointer"
              >
                <Image className="h-3.5 w-3.5" />
                <span>Ganti Cover</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setCoverImage('');
                  syncChanges({ coverImage: undefined });
                }}
                className="flex h-7 items-center gap-1 rounded-lg bg-black/60 px-2.5 text-xs font-medium text-white backdrop-blur-xs hover:bg-black/80 cursor-pointer"
              >
                <Trash className="h-3.5 w-3.5" />
                <span>Hapus</span>
              </button>
            </div>
          )}
        </div>
      )}

      <div className="flex flex-1 items-start justify-center gap-6 px-4 sm:px-8 py-8">
        <div
          className={cn(
            'w-full transition-[max-width] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]',
            isFullWidth ? 'max-w-none' : 'max-w-[740px]'
          )}
        >
          {!canEdit && (
            <div className="mb-6 flex items-center gap-2.5 rounded-xl border border-border bg-bar p-3.5 text-xs text-muted">
              <Lock className="h-4 w-4 text-project-accent shrink-0" />
              <span>Mode baca saja. Hubungi pemilik project untuk meminta akses edit.</span>
            </div>
          )}

          {breadcrumbs.length > 1 && (
            <nav aria-label="Breadcrumb dokumen" className="mb-4 flex flex-wrap items-center gap-1.5 text-xs text-muted">
              {breadcrumbs.map((crumb, idx) => {
                const isLast = idx === breadcrumbs.length - 1;
                return (
                  <React.Fragment key={crumb.id}>
                    {idx > 0 && <span className="text-muted/60">/</span>}
                    {isLast ? (
                      <span className="font-semibold text-text truncate max-w-[180px]">
                        {crumb.title || 'Untitled Document'}
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onSelectPage?.(crumb.id)}
                        className="hover:text-project-solid hover:underline truncate max-w-[160px] cursor-pointer"
                      >
                        {crumb.title || 'Untitled Document'}
                      </button>
                    )}
                  </React.Fragment>
                );
              })}
            </nav>
          )}

          <div className="mb-6 flex items-center justify-between gap-3">
            <div className="relative flex items-center gap-3">
              <button
                type="button"
                onClick={() => canEdit && setShowIconPicker(!showIconPicker)}
                className={cn(
                  'flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-border bg-project-soft text-project-accent shadow-card-rest transition-all',
                  canEdit ? 'hover:scale-105 cursor-pointer' : 'cursor-default'
                )}
                title="Ganti Ikon Dokumen"
              >
                {currentIconObj.icon}
              </button>

              {canEdit && (
                <span
                  title="Setiap perubahan dokumen otomatis tersimpan"
                  className={cn(
                    'whitespace-nowrap rounded-lg border border-border/70 bg-bar/60 px-2 py-0.5 text-[11px] font-medium',
                    saveStatus === 'saving' ? 'text-muted animate-pulse' : 'text-status-done'
                  )}
                >
                  {saveStatus === 'saving' ? 'Auto-save...' : '✓ Auto-save'}
                </span>
              )}

              {showIconPicker && canEdit && (
                <div className="absolute left-0 top-14 z-50 flex w-64 flex-wrap gap-1.5 rounded-2xl border border-border bg-surface p-2.5 shadow-card-hover">
                  {PRESET_ICONS.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleSelectIcon(item.id)}
                      className="flex h-9 w-9 items-center justify-center rounded-xl text-muted hover:text-project-accent hover:bg-project-soft transition-colors cursor-pointer"
                      title={item.label}
                    >
                      {item.icon}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="relative flex items-center gap-1.5 shrink-0">
              {!coverImage && canEdit && (
                <Button
                  type="button"
                  variant="ghost"
                  size="xs"
                  onClick={() => setShowCoverPicker(!showCoverPicker)}
                  leftIcon={<Image className="h-3.5 w-3.5" />}
                  className="whitespace-nowrap"
                >
                  <span className="hidden sm:inline">Pilih Cover</span>
                </Button>
              )}

              <Button
                type="button"
                variant={activePanel === 'comments' ? 'secondary' : 'ghost'}
                size="xs"
                onClick={() => setActivePanel((p) => (p === 'comments' ? null : 'comments'))}
                leftIcon={<ChatCircleText className="h-3.5 w-3.5" />}
                title="Komentar Halaman"
                className="whitespace-nowrap"
              >
                <span className="hidden sm:inline">
                  Komentar{(page.comments || []).filter((c) => !c.parentCommentId && !c.resolved).length > 0
                    ? ` (${(page.comments || []).filter((c) => !c.parentCommentId && !c.resolved).length})`
                    : ''}
                </span>
              </Button>

              <div className="relative">
                <button
                  type="button"
                  onClick={() => setShowMoreMenu((v) => !v)}
                  className="flex h-7 w-7 items-center justify-center rounded-lg border border-border/70 bg-surface text-muted hover:bg-hover hover:text-text transition-colors cursor-pointer"
                  title="Opsi Dokumen Lainnya"
                >
                  <DotsThree className="h-4 w-4" weight="bold" />
                </button>

                {showMoreMenu && (
                  <div className="absolute right-0 top-9 z-50 w-56 rounded-xl border border-border bg-surface p-1.5 shadow-card-hover space-y-0.5 text-xs">
                    <button
                      type="button"
                      onClick={() => {
                        setShowMoreMenu(false);
                        setIsShareOpen(true);
                      }}
                      className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-text hover:bg-hover cursor-pointer"
                    >
                      <span className="flex items-center gap-2">
                        <Globe className={cn('h-3.5 w-3.5', page.shareToken ? 'text-project-solid' : 'text-muted')} />
                        <span>Bagikan Dokumen</span>
                      </span>
                      {page.shareToken && (
                        <span className="h-1.5 w-1.5 rounded-full bg-project-solid" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowMoreTypography((v) => !v)}
                      className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-text hover:bg-hover cursor-pointer"
                    >
                      <span className="flex items-center gap-2">
                        <TextAa className="h-3.5 w-3.5 text-muted" />
                        <span>Tipografi</span>
                      </span>
                      <span className="text-[10px] text-muted uppercase">
                        {preferences.docFont || 'sans'}
                      </span>
                    </button>
                    {showMoreTypography && (
                      <div className="mx-1 my-1 rounded-lg border border-border bg-bar/50 p-2 space-y-2">
                        <div className="grid grid-cols-3 gap-1">
                          {(['sans', 'serif', 'mono'] as const).map((f) => (
                            <button
                              key={f}
                              type="button"
                              onClick={() => updatePreferences({ docFont: f })}
                              className={cn(
                                'rounded-md py-1 text-[10px] font-medium capitalize cursor-pointer',
                                (preferences.docFont || 'sans') === f
                                  ? 'bg-project-soft text-project-solid'
                                  : 'text-muted hover:bg-hover'
                              )}
                            >
                              {f}
                            </button>
                          ))}
                        </div>
                        <div className="grid grid-cols-3 gap-1">
                          {([
                            { id: 'sm', label: 'Kecil' },
                            { id: 'md', label: 'Sedang' },
                            { id: 'lg', label: 'Besar' }
                          ] as const).map((s) => (
                            <button
                              key={s.id}
                              type="button"
                              onClick={() => updatePreferences({ docFontSize: s.id })}
                              className={cn(
                                'rounded-md py-1 text-[10px] font-medium cursor-pointer',
                                (preferences.docFontSize || 'md') === s.id
                                  ? 'bg-project-soft text-project-solid'
                                  : 'text-muted hover:bg-hover'
                              )}
                            >
                              {s.label}
                            </button>
                          ))}
                        </div>
                        <div className="grid grid-cols-2 gap-1">
                          {([
                            { id: 'standard', label: 'Fokus' },
                            { id: 'wide', label: 'Lebar' }
                          ] as const).map((w) => (
                            <button
                              key={w.id}
                              type="button"
                              onClick={() => updatePreferences({ docPageWidth: w.id })}
                              className={cn(
                                'rounded-md py-1 text-[10px] font-medium cursor-pointer',
                                (preferences.docPageWidth || 'standard') === w.id
                                  ? 'bg-project-soft text-project-solid'
                                  : 'text-muted hover:bg-hover'
                              )}
                            >
                              {w.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setShowMoreMenu(false);
                        setActivePanel((p) => (p === 'history' ? null : 'history'));
                      }}
                      className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-text hover:bg-hover cursor-pointer"
                    >
                      <ClockCounterClockwise className="h-3.5 w-3.5 text-muted" />
                      <span>Riwayat Versi</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowMoreMenu(false);
                        setShowOutline((v) => !v);
                      }}
                      className="hidden xl:flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-text hover:bg-hover cursor-pointer"
                    >
                      <ListBullets className="h-3.5 w-3.5 text-muted" />
                      <span>{showOutline ? 'Sembunyikan Daftar Isi' : 'Tampilkan Daftar Isi'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowMoreMenu(false);
                        exportMdRef.current?.();
                      }}
                      className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-text hover:bg-hover cursor-pointer"
                    >
                      <DownloadSimple className="h-3.5 w-3.5 text-muted" />
                      <span>Export Markdown (.md)</span>
                    </button>

                    {canEdit && (
                      <div className="my-1 border-t border-border pt-1 space-y-0.5">
                        {onCreateCardsFromChecklist && (
                          <button
                            type="button"
                            onClick={() => {
                              setShowMoreMenu(false);
                              const doc = new DOMParser().parseFromString(page.contentHtml || '', 'text/html');
                              const unchecked = Array.from(
                                doc.querySelectorAll('ul[data-type="taskList"] li[data-checked="false"] > div')
                              )
                                .map((el) => (el.textContent || '').trim())
                                .filter(Boolean);
                              if (unchecked.length === 0) {
                                toast.info('Tidak ada item checklist yang belum selesai.');
                                return;
                              }
                              onCreateCardsFromChecklist(unchecked);
                            }}
                            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-text hover:bg-hover cursor-pointer"
                          >
                            <Kanban className="h-3.5 w-3.5 text-project-solid" />
                            <span>Kirim Checklist ke Papan</span>
                          </button>
                        )}
                        {boards.length > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              setShowMoreMenu(false);
                              const b = boards[0];
                              const cards = Object.values(b.cards || {});
                              const doneCols = new Set(
                                b.columns
                                  .filter((c) => {
                                    const t = c.title.toLowerCase();
                                    return t.includes('done') || t.includes('selesai') || t.includes('completed');
                                  })
                                  .map((c) => c.id)
                              );
                              const doneCount = cards.filter((c) => doneCols.has(c.columnId)).length;
                              const urgentCount = cards.filter((c) => c.priority === 'urgent').length;
                              const summaryHtml = `<div data-type="callout" data-callout-type="info" data-icon="📊"><p><strong>Ringkasan Papan (${b.title}):</strong> ${doneCount}/${cards.length} tugas selesai · ${urgentCount} prioritas urgent.</p></div>`;
                              syncChanges({ contentHtml: `${page.contentHtml || ''}${summaryHtml}` });
                              setDocEpoch((n) => n + 1);
                              toast.success('Ringkasan progres papan disisipkan.');
                            }}
                            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-text hover:bg-hover cursor-pointer"
                          >
                            <ChartBar className="h-3.5 w-3.5 text-project-solid" />
                            <span>Sisipkan Ringkasan Papan</span>
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {showCoverPicker && canEdit && (
                <div className="absolute right-0 top-9 z-50 w-72 rounded-2xl border border-border bg-surface p-3 shadow-card-hover">
                  <div className="mb-2 text-xs font-semibold text-text">Galeri Cover Pastel</div>
                  <div className="grid grid-cols-2 gap-2 mb-3">
                    {PRESET_COVERS.map((preset) => (
                      <button
                        key={preset.name}
                        type="button"
                        onClick={() => {
                          setCoverImage(preset.style);
                          syncChanges({ coverImage: preset.style });
                          setShowCoverPicker(false);
                        }}
                        className="group relative h-12 w-full overflow-hidden rounded-lg border border-border text-left transition-all hover:scale-102 hover:border-project-accent cursor-pointer"
                        style={{ background: preset.style }}
                      >
                        <span className="absolute bottom-1 left-1.5 rounded bg-black/40 px-1 py-0.2 text-[9px] font-medium text-white backdrop-blur-xs">
                          {preset.name}
                        </span>
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      coverInputRef.current?.click();
                      setShowCoverPicker(false);
                    }}
                    className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-dashed border-border py-1.5 text-xs text-muted hover:bg-hover cursor-pointer"
                  >
                    <Image className="h-3.5 w-3.5" />
                    <span>Unggah Gambar Kustom</span>
                  </button>
                </div>
              )}

              <input
                ref={coverInputRef}
                type="file"
                accept="image/*"
                onChange={handleCoverUpload}
                className="hidden"
              />
            </div>
          </div>

          <div className="mb-6">
            <input
              type="text"
              disabled={!canEdit}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              onBlur={handleTitleBlur}
              placeholder="Untitled Document"
              className="w-full bg-transparent font-display text-[34px] font-bold tracking-tight text-text placeholder:text-muted focus:outline-none"
            />
            <div className="mt-2 flex items-center gap-2 text-[11px] text-muted tabular-nums">
              <Clock className="h-3 w-3" />
              <span>Diperbarui {new Date(page.updatedAt).toLocaleDateString()}</span>
            </div>
          </div>

          {canEdit && (
            <div className="mb-5 flex flex-wrap items-center gap-1.5 border-b border-border/80 pb-3">
              <span className="flex items-center gap-1 text-[11px] font-medium text-muted mr-1">
                <Sparkle className="h-3 w-3 text-project-accent" />
                Template:
              </span>
              {DOC_TEMPLATES.map((tmpl) => (
                <button
                  key={tmpl.name}
                  type="button"
                  onClick={() => {
                    setTitle(tmpl.title);
                    syncChanges({ title: tmpl.title, contentHtml: tmpl.html });
                    setDocEpoch((n) => n + 1);
                  }}
                  className="flex items-center gap-1.5 rounded-lg border border-border bg-surface px-2.5 py-1 text-xs text-text hover:border-project-accent hover:text-project-accent transition-colors cursor-pointer"
                >
                  <span>{tmpl.name}</span>
                </button>
              ))}
            </div>
          )}

          <div ref={editorWrapperRef} className="min-h-[400px]">
            <TipTapEditor
              key={`${page.id}-${docEpoch}`}
              content={page.contentHtml}
              workspaceId={page.workspaceId}
              boards={boards}
              editable={canEdit}
              variant="notion"
              onSaveStatusChange={setSaveStatus}
              onRegisterExport={(fn) => {
                exportMdRef.current = fn;
              }}
              onChange={(html, json) => {
                syncChanges({ contentHtml: html, contentJson: json });
              }}
            />
          </div>
        </div>

        {activePanel && (
          <DocPagePanels
            mode={activePanel}
            onClose={() => setActivePanel(null)}
            canEdit={canEdit}
            revisions={page.revisions || []}
            comments={page.comments || []}
            currentUser={currentUser}
            onSaveSnapshot={() => {
              const rev: PageRevision = {
                id: `rev-${Date.now()}`,
                title: title || 'Untitled Document',
                contentHtml: page.contentHtml,
                savedAt: Date.now(),
                savedBy: currentUser?.name || 'Anda'
              };
              const nextRevs = [...(page.revisions || []), rev].slice(-15);
              syncChanges({ revisions: nextRevs });
              toast.success('Snapshot versi tersimpan.');
            }}
            onRestoreRevision={(rev) => {
              const backup: PageRevision = {
                id: `rev-${Date.now()}`,
                title: title || 'Untitled Document',
                contentHtml: page.contentHtml,
                savedAt: Date.now(),
                savedBy: currentUser?.name || 'Anda'
              };
              const nextRevs = [...(page.revisions || []), backup].slice(-15);
              setTitle(rev.title);
              syncChanges({
                title: rev.title,
                contentHtml: rev.contentHtml,
                revisions: nextRevs
              });
              setDocEpoch((n) => n + 1);
              toast.success('Versi dokumen dipulihkan.');
            }}
            onAddComment={(content, parentCommentId) => {
              const newComment: PageComment = {
                id: `cmt-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
                authorId: currentUser?.id || 'guest',
                authorName: currentUser?.name || 'Tamu',
                authorAvatar: currentUser?.avatar,
                content,
                createdAt: Date.now(),
                parentCommentId
              };
              syncChanges({ comments: [...(page.comments || []), newComment] });
            }}
            onToggleResolveComment={(commentId) => {
              const next = (page.comments || []).map((c) =>
                c.id === commentId ? { ...c, resolved: !c.resolved } : c
              );
              syncChanges({ comments: next });
            }}
            onDeleteComment={(commentId) => {
              const next = (page.comments || []).filter(
                (c) => c.id !== commentId && c.parentCommentId !== commentId
              );
              syncChanges({ comments: next });
            }}
          />
        )}

        {showOutline && !activePanel && (
          <DocOutlineSidebar
            headings={tocHeadings}
            activeIdx={activeHeadingIdx}
            onSelectHeading={scrollToHeading}
          />
        )}
      </div>

      <ShareModal
        isOpen={isShareOpen}
        onClose={() => setIsShareOpen(false)}
        title={page.title || 'Untitled Document'}
        shareToken={page.shareToken}
        onToggleShare={(enable) => {
          if (!canEdit) return;
          syncChanges({
            shareToken: enable ? page.shareToken || crypto.randomUUID() : undefined
          });
        }}
      />
    </div>
  );
};
