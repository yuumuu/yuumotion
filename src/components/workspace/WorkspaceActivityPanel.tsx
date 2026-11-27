import React, { useState } from 'react';
import { CaretDown } from '@phosphor-icons/react';
import { WorkspaceMember } from '../../types/board';
import { cn } from '../../lib/cn';

interface ActivityItem {
  id: string;
  userName: string;
  summary: string;
  createdAt: number;
}

interface WorkspaceActivityPanelProps {
  stats: { todo: number; inProgress: number; done: number; total: number };
  recentActivities: ActivityItem[];
  members: WorkspaceMember[];
  onOpenMembers: () => void;
}

export const WorkspaceActivityPanel: React.FC<WorkspaceActivityPanelProps> = ({
  stats,
  recentActivities,
  members,
  onOpenMembers
}) => {
  const [isActivityCollapsed, setIsActivityCollapsed] = useState(false);
  const [showAllActivities, setShowAllActivities] = useState(false);

  const maxBar = Math.max(1, stats.todo, stats.inProgress, stats.done);
  const completionPct = stats.total > 0 ? Math.round((stats.done / stats.total) * 100) : 0;
  const visibleActivities = showAllActivities ? recentActivities : recentActivities.slice(0, 3);

  return (
    <aside className="space-y-[var(--space-card-gap)]">
      <div className="rounded-2xl border border-border bg-surface p-[var(--space-card-p)] space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-xs font-bold uppercase tracking-wider text-muted">
            Progres Tugas
          </h2>
          <span className="font-mono text-xs font-bold tabular-nums text-project-solid">
            {completionPct}%
          </span>
        </div>

        <div className="grid grid-cols-3 gap-3 items-end h-32 pt-2 px-2 rounded-xl bg-bar/50 border border-border/60">
          {[
            {
              label: 'Todo',
              value: stats.todo,
              barClass: 'bg-gradient-to-t from-slate-400/50 to-slate-400/85 dark:from-slate-500/40 dark:to-slate-400/75'
            },
            {
              label: 'Proses',
              value: stats.inProgress,
              barClass: 'bg-gradient-to-t from-sky-500/60 to-sky-500'
            },
            {
              label: 'Selesai',
              value: stats.done,
              barClass: 'bg-gradient-to-t from-emerald-500/60 to-emerald-500'
            }
          ].map((bar) => {
            const hPct = stats.total > 0 ? Math.max(12, Math.round((bar.value / maxBar) * 100)) : 12;
            const barPct = stats.total > 0 ? Math.round((bar.value / stats.total) * 100) : 0;
            return (
              <div key={bar.label} className="flex flex-col items-center justify-end h-full gap-1 pb-2">
                <span className="font-mono text-[10px] font-semibold tabular-nums text-text">
                  {bar.value}
                  <span className="text-muted font-normal ml-0.5">({barPct}%)</span>
                </span>
                <div className="w-full flex items-end justify-center flex-1">
                  <div
                    className={cn(
                      'w-8 rounded-t-lg transition-[height] duration-300 ease-[cubic-bezier(0.23,1,0.32,1)]',
                      bar.barClass
                    )}
                    style={{ height: `${hPct}%` }}
                  />
                </div>
                <span className="text-[10px] text-muted">{bar.label}</span>
              </div>
            );
          })}
        </div>
      </div>

      <div className="rounded-2xl border border-border bg-surface p-[var(--space-card-p)] space-y-2.5">
        <button
          type="button"
          onClick={() => setIsActivityCollapsed((v) => !v)}
          className="flex w-full items-center justify-between text-left cursor-pointer group"
        >
          <span className="flex items-center gap-1.5 font-display text-xs font-bold uppercase tracking-wider text-muted group-hover:text-text transition-colors">
            <span>Aktivitas Terbaru</span>
            {recentActivities.length > 0 && (
              <span className="rounded-md bg-bar px-1.5 py-0.5 font-mono text-[10px] tabular-nums">
                {recentActivities.length}
              </span>
            )}
          </span>
          <CaretDown
            className={cn(
              'h-3.5 w-3.5 text-muted transition-transform duration-150',
              isActivityCollapsed && '-rotate-90'
            )}
          />
        </button>

        {!isActivityCollapsed && (
          <>
            {recentActivities.length === 0 ? (
              <p className="text-[11px] text-muted py-2">Belum ada aktivitas tercatat.</p>
            ) : (
              <div className="space-y-2">
                {visibleActivities.map((act) => (
                  <div
                    key={act.id}
                    className="rounded-xl border border-border/60 bg-bar/40 px-3 py-2 text-[11px]"
                  >
                    <div className="font-medium text-text line-clamp-2">{act.summary}</div>
                    <div className="mt-1 flex items-center justify-between text-[10px] text-muted font-mono tabular-nums">
                      <span className="truncate">{act.userName}</span>
                      <span>
                        {new Date(act.createdAt).toLocaleTimeString('id-ID', {
                          hour: '2-digit',
                          minute: '2-digit'
                        })}
                      </span>
                    </div>
                  </div>
                ))}

                {recentActivities.length > 3 && (
                  <button
                    type="button"
                    onClick={() => setShowAllActivities((v) => !v)}
                    className="w-full rounded-xl border border-border/70 bg-bar/40 py-1.5 text-[11px] font-medium text-muted hover:text-text hover:bg-hover transition-colors active:scale-[0.98] cursor-pointer"
                  >
                    {showAllActivities
                      ? 'Lebih sedikit'
                      : `Lihat semua (${recentActivities.length})`}
                  </button>
                )}
              </div>
            )}
          </>
        )}
      </div>

      <div className="rounded-2xl border border-border bg-surface p-[var(--space-card-p)] space-y-2.5">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-xs font-bold uppercase tracking-wider text-muted">
            Tim ({members.length})
          </h2>
          <button
            type="button"
            onClick={onOpenMembers}
            className="text-[11px] font-medium text-project-solid hover:underline cursor-pointer"
          >
            Kelola
          </button>
        </div>
        <div className="space-y-1">
          {members.slice(0, 4).map((m) => (
            <div
              key={m.id}
              className="flex items-center justify-between gap-2 rounded-xl px-2 py-1.5 text-xs transition-colors hover:bg-hover/60"
            >
              <div className="flex items-center gap-2 min-w-0">
                <div className="relative shrink-0">
                  <div
                    style={{ backgroundColor: m.color || '#2563EB' }}
                    className="flex h-6 w-6 items-center justify-center rounded-full text-[10px] font-bold text-white"
                  >
                    {m.avatarEmoji || m.avatar || m.name[0]?.toUpperCase() || 'U'}
                  </div>
                  <span
                    title={m.presenceStatus || 'online'}
                    className={cn(
                      'absolute -bottom-0.5 -right-0.5 h-2 w-2 rounded-full border border-surface',
                      m.presenceStatus === 'busy'
                        ? 'bg-rose-500'
                        : m.presenceStatus === 'away'
                          ? 'bg-amber-400'
                          : 'bg-emerald-500'
                    )}
                  />
                </div>
                <span className="truncate font-medium text-text">{m.name}</span>
              </div>
              <span className="text-[10px] uppercase font-mono text-muted shrink-0">{m.role}</span>
            </div>
          ))}
        </div>
      </div>
    </aside>
  );
};
