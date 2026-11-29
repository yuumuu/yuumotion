import React, { useState, useEffect, useRef } from 'react';
import { Timer, Play, Pause, ArrowCounterClockwise, X } from '@phosphor-icons/react';
import { toast } from '../ui';
import { cn } from '../../lib/cn';

interface FocusTimerWidgetProps {
  externalTarget?: { title: string; nonce: number } | null;
  onSessionComplete?: (minutes: number, taskTitle?: string) => void;
}

const PRESETS = [
  { label: '25m Fokus', minutes: 25, mode: 'focus' as const },
  { label: '15m Cepat', minutes: 15, mode: 'focus' as const },
  { label: '5m Istirahat', minutes: 5, mode: 'break' as const }
];

function playSoftChime() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(587.33, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.25);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.6);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.6);
  } catch {
    // Abaikan jika browser memblokir autoplay audio
  }
}

export const FocusTimerWidget: React.FC<FocusTimerWidgetProps> = ({
  externalTarget,
  onSessionComplete
}) => {
  const [open, setOpen] = useState(false);
  const [durationMin, setDurationMin] = useState(25);
  const [secondsLeft, setSecondsLeft] = useState(25 * 60);
  const [isRunning, setIsRunning] = useState(false);
  const [taskTitle, setTaskTitle] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (externalTarget && externalTarget.title) {
      setTaskTitle(externalTarget.title);
      setDurationMin(25);
      setSecondsLeft(25 * 60);
      setIsRunning(true);
      setOpen(true);
    }
  }, [externalTarget]);

  useEffect(() => {
    if (!isRunning) return;
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setIsRunning(false);
          playSoftChime();
          onSessionComplete?.(durationMin, taskTitle || undefined);
          toast.success(
            taskTitle
              ? `Sesi fokus ${durationMin} menit untuk "${taskTitle}" selesai!`
              : `Sesi fokus ${durationMin} menit selesai!`
          );
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [isRunning, durationMin, taskTitle, onSessionComplete]);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    window.addEventListener('mousedown', handleOutside);
    return () => window.removeEventListener('mousedown', handleOutside);
  }, [open]);

  const mins = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const secs = String(secondsLeft % 60).padStart(2, '0');

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className={cn(
          'inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer',
          isRunning
            ? 'border-project-ring bg-project-soft text-project-solid font-semibold'
            : 'border-border bg-surface/60 text-muted hover:bg-hover hover:text-text'
        )}
        title="Timer Fokus / Pomodoro"
      >
        <Timer className={cn('h-3.5 w-3.5', isRunning && 'animate-pulse')} />
        <span className="tabular-nums">{isRunning || secondsLeft < durationMin * 60 ? `${mins}:${secs}` : 'Fokus'}</span>
      </button>

      {open && (
        <div className="absolute right-0 top-10 z-50 w-72 rounded-2xl border border-border bg-surface p-3.5 shadow-card-hover space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-text font-display flex items-center gap-1.5">
              <Timer className="h-4 w-4 text-project-solid" />
              Timer Fokus
            </span>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="p-0.5 rounded-md text-muted hover:text-text hover:bg-hover cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="rounded-xl border border-border bg-bar/60 py-3 text-center">
            <div className="font-display text-3xl font-bold tracking-tight text-text tabular-nums">
              {mins}:{secs}
            </div>
            {taskTitle && (
              <div className="mt-1 px-3 truncate text-[11px] font-medium text-project-solid">
                {taskTitle}
              </div>
            )}
          </div>

          <input
            type="text"
            value={taskTitle}
            onChange={(e) => setTaskTitle(e.target.value)}
            placeholder="Sedang fokus mengerjakan apa?"
            className="w-full rounded-xl border border-border bg-bg px-2.5 py-1.5 text-xs text-text placeholder:text-muted focus:border-project-accent focus:outline-none"
          />

          <div className="grid grid-cols-3 gap-1">
            {PRESETS.map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() => {
                  setIsRunning(false);
                  setDurationMin(p.minutes);
                  setSecondsLeft(p.minutes * 60);
                }}
                className={cn(
                  'rounded-lg border py-1 text-[10px] font-medium cursor-pointer transition-colors',
                  durationMin === p.minutes
                    ? 'border-project-ring bg-project-soft text-project-solid font-semibold'
                    : 'border-border bg-surface text-muted hover:text-text'
                )}
              >
                {p.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setIsRunning((r) => !r)}
              className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-project-solid py-1.5 text-xs font-semibold text-white cursor-pointer hover:brightness-95"
            >
              {isRunning ? (
                <>
                  <Pause className="h-3.5 w-3.5" weight="fill" />
                  <span>Jeda</span>
                </>
              ) : (
                <>
                  <Play className="h-3.5 w-3.5" weight="fill" />
                  <span>{secondsLeft === 0 ? 'Mulai Ulang' : 'Mulai'}</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => {
                setIsRunning(false);
                setSecondsLeft(durationMin * 60);
              }}
              className="flex h-8 w-8 items-center justify-center rounded-xl border border-border bg-surface text-muted hover:text-text hover:bg-hover cursor-pointer"
              title="Reset Timer"
            >
              <ArrowCounterClockwise className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
