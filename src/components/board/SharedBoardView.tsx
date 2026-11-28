import React, { useState } from 'react';
import { Board, Card, WorkspaceView } from '../../types/board';
import { KanbanBoard } from './KanbanBoard';
import { TableDatabaseView } from './TableDatabaseView';
import { TimelineGanttView } from './TimelineGanttView';
import { CalendarView } from './CalendarView';
import { ToastContainer, Dialog } from '../ui';
import {
  Kanban,
  Table as TableIcon,
  Clock,
  CalendarBlank,
  MagnifyingGlass,
  CheckSquare,
  Calendar
} from '@phosphor-icons/react';
import { cn } from '../../lib/cn';

interface SharedBoardViewProps {
  board: Board;
  onExitShare: () => void;
}

const VIEW_TABS: { id: WorkspaceView; label: string; icon: React.ReactNode }[] = [
  { id: 'board', label: 'Kanban', icon: <Kanban className="h-3.5 w-3.5" /> },
  { id: 'table', label: 'Tabel', icon: <TableIcon className="h-3.5 w-3.5" /> },
  { id: 'timeline', label: 'Timeline', icon: <Clock className="h-3.5 w-3.5" /> },
  { id: 'calendar', label: 'Kalender', icon: <CalendarBlank className="h-3.5 w-3.5" /> }
];

export const SharedBoardView: React.FC<SharedBoardViewProps> = ({ board, onExitShare }) => {
  const [activeView, setActiveView] = useState<WorkspaceView>('board');
  const [searchQuery, setSearchQuery] = useState('');
  const [previewCard, setPreviewCard] = useState<Card | null>(null);

  const previewColumnTitle = previewCard
    ? board.columns.find((c) => c.id === previewCard.columnId)?.title || '-'
    : '';

  return (
    <div className="h-screen bg-bg text-text flex flex-col overflow-hidden">
      <header className="flex flex-wrap min-h-14 items-center justify-between gap-3 border-b border-border bg-bar px-4 sm:px-6 py-2 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <img src="/icon.svg" alt="Yuumotion" className="h-7 w-7 rounded-lg shrink-0" />
          <span className="font-display text-sm font-bold truncate">{board.title}</span>
          <span className="rounded-full bg-project-soft px-2 py-0.5 text-[10px] font-semibold text-project-solid shrink-0">
            Tamu (Hanya Baca)
          </span>
        </div>

        <div className="flex items-center gap-1 rounded-xl border border-border bg-surface p-0.5">
          {VIEW_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveView(tab.id)}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer',
                activeView === tab.id
                  ? 'bg-project-soft text-project-solid font-semibold'
                  : 'text-muted hover:text-text hover:bg-hover'
              )}
            >
              {tab.icon}
              <span className="hidden sm:inline">{tab.label}</span>
            </button>
          ))}
        </div>

        <div className="flex items-center gap-3">
          <div className="relative hidden md:block">
            <MagnifyingGlass className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari kartu..."
              className="h-8 w-44 rounded-xl border border-border bg-surface pl-8 pr-2.5 text-xs text-text placeholder:text-muted focus:border-project-accent focus:outline-none"
            />
          </div>
          <button
            type="button"
            onClick={onExitShare}
            className="text-xs font-medium text-project-solid hover:underline cursor-pointer shrink-0"
          >
            Masuk ke Yuumotion
          </button>
        </div>
      </header>

      <main className="flex-1 overflow-hidden flex flex-col">
        {activeView === 'board' && (
          <KanbanBoard
            board={board}
            searchQuery={searchQuery}
            onCardClick={(card) => setPreviewCard(card)}
            onAddCard={() => {}}
            onAddColumn={() => {}}
            onDeleteColumn={() => {}}
            onDropCard={() => {}}
          />
        )}

        {activeView === 'table' && (
          <TableDatabaseView
            board={board}
            searchQuery={searchQuery}
            readOnly
            onCardClick={(card) => setPreviewCard(card)}
            onUpdateCard={() => {}}
            onAddCard={() => {}}
          />
        )}

        {activeView === 'timeline' && (
          <TimelineGanttView
            board={board}
            searchQuery={searchQuery}
            onCardClick={(card) => setPreviewCard(card)}
          />
        )}

        {activeView === 'calendar' && (
          <CalendarView
            board={board}
            searchQuery={searchQuery}
            readOnly
            onCardClick={(card) => setPreviewCard(card)}
            onAddCardOnDate={() => {}}
          />
        )}
      </main>

      <Dialog
        isOpen={Boolean(previewCard)}
        onClose={() => setPreviewCard(null)}
        maxWidth="md"
        title={previewCard?.title || 'Detail Kartu'}
      >
        {previewCard && (
          <div className="space-y-4 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-lg border border-border bg-bar px-2 py-0.5 font-semibold text-text">
                Status: {previewColumnTitle}
              </span>
              <span className="rounded-lg bg-project-soft px-2 py-0.5 capitalize font-semibold text-project-solid">
                Prioritas: {previewCard.priority}
              </span>
              {(previewCard.startDate || previewCard.dueDate) && (
                <span className="inline-flex items-center gap-1 text-muted tabular-nums">
                  <Calendar className="h-3.5 w-3.5" />
                  {previewCard.startDate || '?'} — {previewCard.dueDate || '?'}
                </span>
              )}
            </div>

            {previewCard.tags.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {previewCard.tags.map((t) => (
                  <span
                    key={t.id}
                    className="rounded-full bg-project-soft px-2 py-0.5 text-[11px] font-medium text-project-accent"
                  >
                    {t.name}
                  </span>
                ))}
              </div>
            )}

            {previewCard.description ? (
              <div
                className="prose prose-sm max-w-none rounded-xl border border-border bg-bg p-3 text-text"
                dangerouslySetInnerHTML={{ __html: previewCard.description }}
              />
            ) : (
              <p className="italic text-muted">Tidak ada deskripsi.</p>
            )}

            {previewCard.checklist.length > 0 && (
              <div className="space-y-1.5 border-t border-border pt-3">
                <div className="flex items-center gap-1.5 font-semibold text-text">
                  <CheckSquare className="h-3.5 w-3.5 text-project-solid" />
                  <span>
                    Checklist ({previewCard.checklist.filter((i) => i.completed).length}/
                    {previewCard.checklist.length})
                  </span>
                </div>
                <div className="space-y-1">
                  {previewCard.checklist.map((item) => (
                    <div
                      key={item.id}
                      className={cn(
                        'flex items-center gap-2 text-xs',
                        item.completed ? 'line-through text-muted' : 'text-text'
                      )}
                    >
                      <span>{item.completed ? '☑' : '☐'}</span>
                      <span>{item.text}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </Dialog>

      <ToastContainer />
    </div>
  );
};
