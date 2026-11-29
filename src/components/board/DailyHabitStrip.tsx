import React, { useState, useEffect } from 'react';
import { Sparkle, Check } from '@phosphor-icons/react';
import { getStoredAuthUser, hasActiveSession } from '../../lib/auth';
import { cn } from '../../lib/cn';

interface DailyEntry {
  mood?: string;
  habits: string[];
  note: string;
}

const MOODS = [
  { id: 'fokus', label: '😊 Fokus' },
  { id: 'produktif', label: '⚡ Produktif' },
  { id: 'santai', label: '🌿 Santai' },
  { id: 'lelah', label: '😴 Lelah' }
];

const HABITS = [
  { id: 'review', label: 'Review tugas' },
  { id: 'deepwork', label: 'Kerja fokus' },
  { id: 'rest', label: 'Istirahat cukup' }
];

function getTodayYMD(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export const DailyHabitStrip: React.FC = () => {
  const today = getTodayYMD();
  const userScope = hasActiveSession() ? getStoredAuthUser().id : 'guest';
  const storageKey = `yuumotion_daily_${userScope}`;

  const [entry, setEntry] = useState<DailyEntry>(() => {
    try {
      const all = JSON.parse(localStorage.getItem(storageKey) || '{}');
      return all[today] || { habits: [], note: '' };
    } catch {
      return { habits: [], note: '' };
    }
  });

  useEffect(() => {
    try {
      const all = JSON.parse(localStorage.getItem(storageKey) || '{}');
      all[today] = entry;
      localStorage.setItem(storageKey, JSON.stringify(all));
    } catch {
      // Abaikan jika storage penuh
    }
  }, [entry, storageKey, today]);

  const toggleHabit = (habitId: string) => {
    setEntry((prev) => ({
      ...prev,
      habits: prev.habits.includes(habitId)
        ? prev.habits.filter((h) => h !== habitId)
        : [...prev.habits, habitId]
    }));
  };

  return (
    <div className="mb-3 flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-border bg-surface px-3.5 py-2 text-xs shadow-2xs">
      <div className="flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center gap-1 font-semibold text-text">
          <Sparkle className="h-3.5 w-3.5 text-project-solid" />
          <span>Hari Ini:</span>
        </span>
        <div className="flex flex-wrap items-center gap-1">
          {MOODS.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setEntry((prev) => ({ ...prev, mood: prev.mood === m.id ? undefined : m.id }))}
              className={cn(
                'rounded-lg px-2 py-0.5 text-[11px] font-medium cursor-pointer transition-colors border',
                entry.mood === m.id
                  ? 'border-project-ring bg-project-soft text-project-solid'
                  : 'border-transparent bg-bar/70 text-muted hover:text-text'
              )}
            >
              {m.label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        {HABITS.map((h) => {
          const done = entry.habits.includes(h.id);
          return (
            <button
              key={h.id}
              type="button"
              onClick={() => toggleHabit(h.id)}
              className={cn(
                'inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 text-[11px] font-medium cursor-pointer transition-colors',
                done
                  ? 'border-status-done/40 bg-status-done/10 text-status-done'
                  : 'border-border bg-bg text-muted hover:text-text'
              )}
            >
              {done && <Check className="h-3 w-3" weight="bold" />}
              <span>{h.label}</span>
            </button>
          );
        })}

        <input
          type="text"
          value={entry.note}
          onChange={(e) => setEntry((prev) => ({ ...prev, note: e.target.value }))}
          placeholder="Catatan singkat hari ini..."
          className="h-7 w-48 rounded-lg border border-border bg-bg px-2.5 text-[11px] text-text placeholder:text-muted focus:border-project-accent focus:outline-none"
        />
      </div>
    </div>
  );
};
