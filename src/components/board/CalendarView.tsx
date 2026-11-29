import React, { useState } from 'react';
import { Board, Card } from '../../types/board';
import { CaretLeft, CaretRight, CalendarBlank as CalendarIcon } from '@phosphor-icons/react';
import { TAG_COLORS } from '../../lib/constants';
import { Button, ConfirmDialog, toast } from '../ui';
import { DailyHabitStrip } from './DailyHabitStrip';
import { cn } from '../../lib/cn';

interface CalendarViewProps {
  board: Board;
  searchQuery: string;
  readOnly?: boolean;
  onCardClick: (card: Card) => void;
  onAddCardOnDate: (columnId: string, title: string, dueDate: string) => void;
  onUpdateCard?: (updated: Card) => void;
}

function addDaysYMD(ymd: string, delta: number): string {
  const [y, m, d] = ymd.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + delta));
  return dt.toISOString().slice(0, 10);
}

function diffDaysYMD(fromYMD: string, toYMD: string): number {
  const [y1, m1, d1] = fromYMD.split('-').map(Number);
  const [y2, m2, d2] = toYMD.split('-').map(Number);
  const utc1 = Date.UTC(y1, m1 - 1, d1);
  const utc2 = Date.UTC(y2, m2 - 1, d2);
  return Math.round((utc2 - utc1) / 86_400_000);
}

export const CalendarView: React.FC<CalendarViewProps> = ({
  board,
  searchQuery,
  readOnly = false,
  onCardClick,
  onAddCardOnDate,
  onUpdateCard
}) => {
  const [currentDate, setCurrentDate] = useState(new Date());
  const [promptDate, setPromptDate] = useState<string | null>(null);
  const [dragInfo, setDragInfo] = useState<{ cardId: string; originDate: string } | null>(null);
  const [hoverDate, setHoverDate] = useState<string | null>(null);

  const year = currentDate.getFullYear();
  const month = currentDate.getMonth();

  const firstDayOfMonth = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  const monthNames = [
    'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
    'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
  ];

  const handlePrevMonth = () => setCurrentDate(new Date(year, month - 1, 1));
  const handleNextMonth = () => setCurrentDate(new Date(year, month + 1, 1));
  const handleToday = () => setCurrentDate(new Date());

  const allCards = Object.values(board.cards);
  const filteredCards = allCards.filter((card) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return card.title.toLowerCase().includes(q) || card.tags.some((t) => t.name.toLowerCase().includes(q));
  });

  const getCardsForDate = (dateStr: string) => {
    return filteredCards.filter((card) => {
      if (card.startDate && card.dueDate) {
        const minDate = card.startDate <= card.dueDate ? card.startDate : card.dueDate;
        const maxDate = card.startDate <= card.dueDate ? card.dueDate : card.startDate;
        return dateStr >= minDate && dateStr <= maxDate;
      }
      const targetDate = card.dueDate || card.startDate;
      return targetDate === dateStr;
    });
  };

  const handleDropOnDate = (targetDateStr: string) => {
    if (!dragInfo || !onUpdateCard) return;
    const card = board.cards[dragInfo.cardId];
    if (!card) return;
    const delta = diffDaysYMD(dragInfo.originDate, targetDateStr);
    if (delta === 0) {
      setDragInfo(null);
      setHoverDate(null);
      return;
    }

    const nextStart = card.startDate ? addDaysYMD(card.startDate, delta) : undefined;
    const nextDue = card.dueDate ? addDaysYMD(card.dueDate, delta) : targetDateStr;

    onUpdateCard({
      ...card,
      startDate: nextStart,
      dueDate: nextDue,
      updatedAt: Date.now()
    });
    toast.success(`Jadwal "${card.title}" dipindah ke ${nextDue}.`);
    setDragInfo(null);
    setHoverDate(null);
  };

  const daysOfWeek = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];

  return (
    <div className="flex h-full flex-1 flex-col overflow-hidden bg-bg p-4 sm:p-5">
      <div className="mb-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <h2 className="font-display text-lg font-bold tracking-tight text-text">
            {monthNames[month]} {year}
          </h2>
          <div className="flex items-center gap-1 rounded-xl border border-border bg-surface p-0.5">
            <Button variant="ghost" size="xs" onClick={handlePrevMonth} title="Bulan Sebelumnya">
              <CaretLeft className="h-4 w-4" />
            </Button>
            <Button variant="ghost" size="xs" onClick={handleToday}>
              Hari Ini
            </Button>
            <Button variant="ghost" size="xs" onClick={handleNextMonth} title="Bulan Berikutnya">
              <CaretRight className="h-4 w-4" />
            </Button>
          </div>
        </div>

        <div className="flex items-center gap-1.5 text-xs text-muted">
          <CalendarIcon className="h-3.5 w-3.5 text-project-solid" />
          <span>Klik tanggal untuk buat kartu, atau seret event ke hari lain</span>
        </div>
      </div>

      {!readOnly && <DailyHabitStrip />}

      <div className="flex flex-1 flex-col overflow-hidden rounded-2xl border border-border bg-border">
        <div className="grid grid-cols-7 gap-px text-center text-xs font-semibold uppercase tracking-wider text-muted shrink-0">
          {daysOfWeek.map((day) => (
            <div key={day} className="bg-bar py-2.5">
              {day}
            </div>
          ))}
        </div>

        <div className="grid flex-1 grid-cols-7 gap-px overflow-y-auto">
        {Array.from({ length: firstDayOfMonth }).map((_, i) => (
          <div key={`pad-${i}`} className="min-h-[var(--space-cell-h)] bg-surface/30 p-[calc(var(--space-card-p)*0.55)] opacity-40" />
        ))}

        {Array.from({ length: daysInMonth }).map((_, i) => {
          const day = i + 1;
          const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
          const dayCards = getCardsForDate(dateStr);
          const now = new Date();
          const isToday =
            now.getDate() === day &&
            now.getMonth() === month &&
            now.getFullYear() === year;
          const isDragOver = hoverDate === dateStr && dragInfo !== null;

          return (
            <div
              key={day}
              onClick={() => {
                if (!readOnly) setPromptDate(dateStr);
              }}
              onDragOver={(e) => {
                if (!dragInfo) return;
                e.preventDefault();
                if (hoverDate !== dateStr) setHoverDate(dateStr);
              }}
              onDragLeave={() => {
                if (hoverDate === dateStr) setHoverDate(null);
              }}
              onDrop={(e) => {
                e.preventDefault();
                handleDropOnDate(dateStr);
              }}
              className={cn(
                'min-h-[var(--space-cell-h)] p-[calc(var(--space-card-p)*0.55)] transition-colors cursor-pointer',
                isToday
                  ? 'bg-blue-50/90 dark:bg-blue-950/45 ring-2 ring-inset ring-project-solid/70'
                  : 'bg-surface hover:bg-hover',
                isDragOver && 'bg-project-soft/60 ring-2 ring-inset ring-project-solid'
              )}
            >
              <div className="mb-1.5 flex items-center justify-between">
                <span
                  className={cn(
                    'flex h-5 w-5 items-center justify-center rounded-full text-xs font-semibold tabular-nums',
                    isToday ? 'bg-project-solid text-white shadow-xs' : 'text-muted'
                  )}
                >
                  {day}
                </span>
                {dayCards.length > 0 && (
                  <span className="text-[10px] text-muted tabular-nums">{dayCards.length}</span>
                )}
              </div>

              <div className="space-y-1">
                {dayCards.map((card) => {
                  const tag = card.tags[0];
                  const style = tag ? TAG_COLORS[tag.color] || TAG_COLORS.neutral : TAG_COLORS.neutral;

                  return (
                    <div
                      key={`${card.id}-${dateStr}`}
                      draggable={Boolean(onUpdateCard)}
                      onDragStart={(e) => {
                        e.stopPropagation();
                        setDragInfo({ cardId: card.id, originDate: dateStr });
                      }}
                      onDragEnd={() => {
                        setDragInfo(null);
                        setHoverDate(null);
                      }}
                      onClick={(e) => {
                        e.stopPropagation();
                        onCardClick(card);
                      }}
                      className={cn(
                        'truncate rounded-lg px-2 py-0.5 text-[10px] font-medium leading-normal cursor-grab active:cursor-grabbing transition-transform hover:scale-[1.01] border border-border/40',
                        style.bg,
                        style.text
                      )}
                      title={`${card.title} (Seret untuk pindah tanggal)`}
                    >
                      {card.startDate && card.dueDate && card.startDate !== card.dueDate
                        ? dateStr === card.startDate
                          ? `▶ ${card.title}`
                          : dateStr === card.dueDate
                            ? `◀ ${card.title}`
                            : `• ${card.title}`
                        : card.title}
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
        </div>
      </div>

      <ConfirmDialog
        isOpen={Boolean(promptDate)}
        onClose={() => setPromptDate(null)}
        title={`Jadwalkan Tugas (${promptDate || ''})`}
        mode="prompt"
        placeholder="Judul tugas baru..."
        confirmLabel="Jadwalkan"
        onConfirm={(title) => {
          if (title && promptDate) {
            onAddCardOnDate(board.columns[0]?.id || 'col-todo', title, promptDate);
          }
        }}
      />
    </div>
  );
};
