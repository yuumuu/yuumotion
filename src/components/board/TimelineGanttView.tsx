import React, { useState, useEffect, useRef } from 'react';
import { Board, Card } from '../../types/board';
import { Clock, CaretLeft, CaretRight } from '@phosphor-icons/react';
import { TAG_COLORS } from '../../lib/constants';
import { Button, toast } from '../ui';
import { cn } from '../../lib/cn';

interface TimelineGanttViewProps {
  board: Board;
  searchQuery: string;
  onCardClick: (card: Card) => void;
  onUpdateCard?: (updated: Card) => void;
}

interface TimelineDragState {
  card: Card;
  startX: number;
  trackWidth: number;
  deltaDays: number;
  hasMoved: boolean;
}

interface TimelineResizeState {
  card: Card;
  edge: 'left' | 'right';
  startX: number;
  trackWidth: number;
  deltaDays: number;
}

function formatYMD(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function parseYMD(ymd: string): Date {
  const [y, m, d] = ymd.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export const TimelineGanttView: React.FC<TimelineGanttViewProps> = ({
  board,
  searchQuery,
  onCardClick,
  onUpdateCard
}) => {
  const [timelineSpan, setTimelineSpan] = useState<14 | 21 | 30>(21);
  const [dayOffset, setDayOffset] = useState(0);
  const [dragState, setDragState] = useState<TimelineDragState | null>(null);
  const dragRef = useRef<TimelineDragState | null>(null);
  dragRef.current = dragState;
  const [resizeState, setResizeState] = useState<TimelineResizeState | null>(null);
  const resizeRef = useRef<TimelineResizeState | null>(null);
  resizeRef.current = resizeState;

  const baseDate = new Date();
  baseDate.setHours(0, 0, 0, 0);
  baseDate.setDate(baseDate.getDate() - 3 + dayOffset);

  const timelineDays: Date[] = [];
  for (let i = 0; i < timelineSpan; i++) {
    const d = new Date(baseDate);
    d.setDate(baseDate.getDate() + i);
    timelineDays.push(d);
  }

  const allCards = Object.values(board.cards);
  const filteredCards = allCards.filter((card) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return card.title.toLowerCase().includes(q) || card.tags.some((t) => t.name.toLowerCase().includes(q));
  });

  const getDayDiff = (d1: Date, d2: Date) => {
    const msPerDay = 1000 * 60 * 60 * 24;
    const utc1 = Date.UTC(d1.getFullYear(), d1.getMonth(), d1.getDate());
    const utc2 = Date.UTC(d2.getFullYear(), d2.getMonth(), d2.getDate());
    return Math.floor((utc2 - utc1) / msPerDay);
  };

  const calculateCardPosition = (card: Card, extraStartDays = 0, extraEndDays = 0) => {
    const baseStart = card.startDate ? parseYMD(card.startDate) : new Date(card.updatedAt);
    const baseDue = card.dueDate
      ? parseYMD(card.dueDate)
      : new Date(baseStart.getTime() + 1000 * 60 * 60 * 24 * 3);

    let startDate = new Date(baseStart);
    startDate.setDate(baseStart.getDate() + extraStartDays);
    let dueDate = new Date(baseDue);
    dueDate.setDate(baseDue.getDate() + extraEndDays);

    if (dueDate < startDate) {
      if (extraStartDays !== 0 && extraEndDays === 0) startDate = new Date(dueDate);
      else dueDate = new Date(startDate);
    }

    const startOffset = getDayDiff(timelineDays[0], startDate);
    const duration = Math.max(1, getDayDiff(startDate, dueDate) + 1);

    const leftPercent = Math.max(0, Math.min(100, (startOffset / timelineSpan) * 100));
    const widthPercent = Math.max(4, Math.min(100 - leftPercent, (duration / timelineSpan) * 100));

    return { leftPercent, widthPercent, isVisible: startOffset + duration > 0 && startOffset < timelineSpan };
  };

  useEffect(() => {
    if (!dragState) return;

    const handlePointerMove = (e: PointerEvent) => {
      const prev = dragRef.current;
      if (!prev) return;
      const dx = e.clientX - prev.startX;
      const hasMoved = prev.hasMoved || Math.abs(dx) > 5;
      const deltaDays = Math.round((dx / Math.max(prev.trackWidth, 200)) * timelineSpan);
      setDragState({ ...prev, deltaDays, hasMoved });
    };

    const handlePointerUp = () => {
      const current = dragRef.current;
      if (current) {
        if (!current.hasMoved) {
          onCardClick(current.card);
        } else if (current.deltaDays !== 0 && onUpdateCard) {
          const origStart = current.card.startDate
            ? parseYMD(current.card.startDate)
            : new Date(current.card.updatedAt);
          const origDue = current.card.dueDate
            ? parseYMD(current.card.dueDate)
            : new Date(origStart.getTime() + 1000 * 60 * 60 * 24 * 3);

          const nextStart = new Date(origStart);
          nextStart.setDate(origStart.getDate() + current.deltaDays);
          const nextDue = new Date(origDue);
          nextDue.setDate(origDue.getDate() + current.deltaDays);

          const startStr = formatYMD(nextStart);
          const dueStr = formatYMD(nextDue);

          onUpdateCard({
            ...current.card,
            startDate: startStr,
            dueDate: dueStr,
            updatedAt: Date.now()
          });
          toast.success(`Jadwal diperbarui: ${startStr} s/d ${dueStr}`);
        }
      }
      setDragState(null);
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerUp);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerUp);
    };
  }, [Boolean(dragState), timelineSpan, onCardClick, onUpdateCard]);

  useEffect(() => {
    if (!resizeState) return;
    const handleMove = (e: PointerEvent) => {
      const prev = resizeRef.current;
      if (!prev) return;
      const dx = e.clientX - prev.startX;
      const deltaDays = Math.round((dx / Math.max(prev.trackWidth, 200)) * timelineSpan);
      setResizeState({ ...prev, deltaDays });
    };
    const handleUp = () => {
      const current = resizeRef.current;
      if (current && current.deltaDays !== 0 && onUpdateCard) {
        const origStart = current.card.startDate
          ? parseYMD(current.card.startDate)
          : new Date(current.card.updatedAt);
        const origDue = current.card.dueDate
          ? parseYMD(current.card.dueDate)
          : new Date(origStart.getTime() + 1000 * 60 * 60 * 24 * 3);

        let nextStart = new Date(origStart);
        let nextDue = new Date(origDue);
        if (current.edge === 'left') {
          nextStart.setDate(origStart.getDate() + current.deltaDays);
          if (nextStart > nextDue) nextStart = new Date(nextDue);
        } else {
          nextDue.setDate(origDue.getDate() + current.deltaDays);
          if (nextDue < nextStart) nextDue = new Date(nextStart);
        }
        const startStr = formatYMD(nextStart);
        const dueStr = formatYMD(nextDue);
        onUpdateCard({
          ...current.card,
          startDate: startStr,
          dueDate: dueStr,
          updatedAt: Date.now()
        });
        toast.success(`Durasi diperbarui: ${startStr} s/d ${dueStr}`);
      }
      setResizeState(null);
    };
    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
    window.addEventListener('pointercancel', handleUp);
    return () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
      window.removeEventListener('pointercancel', handleUp);
    };
  }, [Boolean(resizeState), timelineSpan, onUpdateCard]);

  return (
    <div className="flex h-full flex-1 flex-col overflow-hidden bg-bg p-4 sm:p-5 select-none">
      <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <Clock className="h-4 w-4 text-project-solid" />
          <h2 className="font-display text-base font-bold tracking-tight text-text">
            Timeline &amp; Gantt Roadmap
          </h2>
          <div className="flex items-center gap-1 rounded-xl border border-border bg-surface p-0.5">
            <Button
              variant="ghost"
              size="xs"
              onClick={() => setDayOffset((d) => d - 7)}
              title="Geser 1 pekan ke belakang"
            >
              <CaretLeft className="h-3.5 w-3.5" />
            </Button>
            <Button variant="ghost" size="xs" onClick={() => setDayOffset(0)}>
              Hari Ini
            </Button>
            <Button
              variant="ghost"
              size="xs"
              onClick={() => setDayOffset((d) => d + 7)}
              title="Geser 1 pekan ke depan"
            >
              <CaretRight className="h-3.5 w-3.5" />
            </Button>
          </div>
          <div className="flex items-center gap-0.5 rounded-xl border border-border bg-surface p-0.5 text-[11px]">
            {([14, 21, 30] as const).map((span) => (
              <button
                key={span}
                type="button"
                onClick={() => setTimelineSpan(span)}
                className={cn(
                  'rounded-lg px-2 py-0.5 font-medium cursor-pointer transition-colors',
                  timelineSpan === span
                    ? 'bg-project-soft text-project-solid'
                    : 'text-muted hover:text-text'
                )}
              >
                {span}H
              </button>
            ))}
          </div>
        </div>
        <div className="text-xs text-muted tabular-nums">
          Geser bar untuk pindah jadwal • Tarik tepi untuk ubah durasi
        </div>
      </div>

      <div className="flex flex-1 flex-col overflow-hidden rounded-2xl border border-border bg-surface shadow-2xs">
        <div className="flex border-b border-border bg-bar text-xs font-semibold text-muted">
          <div className="w-72 flex-shrink-0 border-r border-border px-4 py-2.5">
            Tugas &amp; Deliverables
          </div>
          <div className="flex flex-1 overflow-x-hidden">
            {timelineDays.map((d) => {
              const isToday = d.toDateString() === new Date().toDateString();
              const isWeekend = d.getDay() === 0 || d.getDay() === 6;
              return (
                <div
                  key={d.toISOString()}
                  className={cn(
                    'flex-1 border-r border-border/50 py-1.5 text-center text-[10px]',
                    isToday
                      ? 'bg-project-soft font-bold text-project-solid'
                      : isWeekend
                      ? 'bg-bar/50'
                      : ''
                  )}
                >
                  <div>{d.toLocaleDateString('id-ID', { weekday: 'narrow' })}</div>
                  <div className="tabular-nums">{d.getDate()}</div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto">
          {board.columns.map((column) => {
            const columnCards = filteredCards.filter((c) => c.columnId === column.id);

            return (
              <div key={column.id} className="border-b border-border/50 last:border-b-0">
                <div className="sticky top-0 z-10 flex items-center gap-2 bg-bar/85 px-4 py-1.5 text-[11px] font-semibold text-muted backdrop-blur-xs">
                  <span className="h-3 w-1 rounded-full" style={{ backgroundColor: column.color }} />
                  <span>{column.title}</span>
                  <span className="tabular-nums text-[10px]">({columnCards.length})</span>
                </div>

                <div className="divide-y divide-border/30">
                  {columnCards.map((card) => {
                    const isDraggingThis = dragState?.card.id === card.id;
                    const isResizingThis = resizeState?.card.id === card.id;
                    const extraStartDays = isDraggingThis
                      ? dragState.deltaDays
                      : isResizingThis && resizeState.edge === 'left'
                      ? resizeState.deltaDays
                      : 0;
                    const extraEndDays = isDraggingThis
                      ? dragState.deltaDays
                      : isResizingThis && resizeState.edge === 'right'
                      ? resizeState.deltaDays
                      : 0;
                    const { leftPercent, widthPercent, isVisible } = calculateCardPosition(
                      card,
                      extraStartDays,
                      extraEndDays
                    );
                    const tag = card.tags[0];
                    const style = tag ? TAG_COLORS[tag.color] || TAG_COLORS.purple : TAG_COLORS.purple;

                    return (
                      <div
                        key={card.id}
                        className="flex h-[var(--space-row-h)] items-center transition-colors hover:bg-hover/60"
                      >
                        <div className="w-72 flex-shrink-0 truncate border-r border-border/50 px-4 text-xs font-medium text-text">
                          <button
                            type="button"
                            onClick={() => onCardClick(card)}
                            className="truncate hover:text-project-solid hover:underline cursor-pointer"
                          >
                            {card.title}
                          </button>
                        </div>

                        <div className="relative flex-1 h-full flex items-center px-1">
                          {isVisible ? (
                            <div
                              onPointerDown={(e) => {
                                if (e.button !== 0) return;
                                const track = e.currentTarget.parentElement;
                                if (!track) return;
                                setDragState({
                                  card,
                                  startX: e.clientX,
                                  trackWidth: track.getBoundingClientRect().width,
                                  deltaDays: 0,
                                  hasMoved: false
                                });
                              }}
                              style={{
                                left: `${leftPercent}%`,
                                width: `${widthPercent}%`
                              }}
                              className={cn(
                                'group/bar absolute h-6 rounded-lg px-2.5 flex items-center justify-between text-[10px] font-semibold text-white shadow-2xs select-none',
                                isDraggingThis || isResizingThis
                                  ? 'cursor-grabbing ring-2 ring-project-accent brightness-110 z-20 shadow-card-drag'
                                  : 'cursor-grab hover:brightness-105 transition-[left,width,brightness] duration-75',
                                style.dot
                              )}
                              title="Geser bar untuk pindah jadwal, tarik tepi kiri/kanan untuk ubah durasi"
                            >
                              <div
                                onPointerDown={(e) => {
                                  e.stopPropagation();
                                  if (e.button !== 0) return;
                                  const track = e.currentTarget.parentElement?.parentElement;
                                  setResizeState({
                                    card,
                                    edge: 'left',
                                    startX: e.clientX,
                                    trackWidth: track?.getBoundingClientRect().width ?? 400,
                                    deltaDays: 0
                                  });
                                }}
                                className="absolute left-0 top-0 h-full w-2.5 cursor-ew-resize rounded-l-lg hover:bg-black/25"
                                title="Tarik untuk ubah tanggal mulai"
                              />
                              <span className="truncate px-1">{card.title}</span>
                              {(isDraggingThis || isResizingThis) &&
                                (dragState?.deltaDays || resizeState?.deltaDays) !== 0 && (
                                  <span className="ml-1.5 rounded bg-black/30 px-1 tabular-nums text-[9px] shrink-0">
                                    {(() => {
                                      const d = isDraggingThis
                                        ? dragState!.deltaDays
                                        : resizeState!.deltaDays;
                                      return d > 0 ? `+${d}h` : `${d}h`;
                                    })()}
                                  </span>
                                )}
                              <div
                                onPointerDown={(e) => {
                                  e.stopPropagation();
                                  if (e.button !== 0) return;
                                  const track = e.currentTarget.parentElement?.parentElement;
                                  setResizeState({
                                    card,
                                    edge: 'right',
                                    startX: e.clientX,
                                    trackWidth: track?.getBoundingClientRect().width ?? 400,
                                    deltaDays: 0
                                  });
                                }}
                                className="absolute right-0 top-0 h-full w-2.5 cursor-ew-resize rounded-r-lg hover:bg-black/25"
                                title="Tarik untuk ubah tenggat waktu"
                              />
                            </div>
                          ) : (
                            <span className="text-[10px] text-muted italic px-2">Diluar rentang waktu</span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                  {columnCards.length === 0 && (
                    <div className="py-2 px-4 text-xs text-muted italic">
                      Tidak ada kartu di kolom ini
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
