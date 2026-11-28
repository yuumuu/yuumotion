import React from 'react';
import { Skeleton } from './Skeleton';

interface LoadingScreenProps {
  label?: string;
}

export const LoadingScreen: React.FC<LoadingScreenProps> = ({ label = 'Memuat Yuumotion...' }) => {
  return (
    <div className="flex min-h-screen w-full flex-col items-center justify-center bg-bg text-text select-none">
      <div className="relative flex flex-col items-center gap-4">
        <div className="relative flex h-16 w-16 items-center justify-center rounded-2xl shadow-lg yuu-logo-float">
          <svg viewBox="0 0 100 100" fill="none" className="h-16 w-16">
            <defs>
              <linearGradient id="yuu-load-blue" x1="0" y1="0" x2="100" y2="100" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#3B82F6" />
                <stop offset="55%" stopColor="#2563EB" />
                <stop offset="100%" stopColor="#1D4ED8" />
              </linearGradient>
            </defs>
            <rect width="100" height="100" rx="24" fill="url(#yuu-load-blue)" />
            <path
              d="M30 32L50 62L70 32"
              stroke="#FFFFFF"
              strokeWidth="10"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="yuu-logo-stroke"
            />
            <circle cx="50" cy="75" r="5.5" fill="#BFDBFE" className="yuu-logo-dot" />
          </svg>
        </div>
        <span className="text-xs font-medium tracking-wide text-muted">{label}</span>
      </div>
    </div>
  );
};

export type WorkspaceSkeletonVariant =
  | 'board'
  | 'workspace'
  | 'page'
  | 'calendar'
  | 'timeline'
  | 'table';

interface WorkspaceSkeletonProps {
  variant?: WorkspaceSkeletonVariant;
}

export const WorkspaceSkeleton: React.FC<WorkspaceSkeletonProps> = ({ variant = 'board' }) => {
  if (variant === 'page') {
    return (
      <div className="flex h-full w-full justify-center gap-6 overflow-hidden bg-bg px-6 py-8">
        <div className="w-full max-w-[740px] space-y-5">
          <div className="flex items-center justify-between">
            <Skeleton className="h-12 w-12 rounded-2xl" />
            <div className="flex items-center gap-2">
              <Skeleton className="h-7 w-24 rounded-lg" />
              <Skeleton className="h-7 w-20 rounded-lg" />
              <Skeleton className="h-7 w-20 rounded-lg" />
            </div>
          </div>
          <div className="space-y-2.5">
            <Skeleton className="h-9 w-2/3 rounded-xl" />
            <Skeleton className="h-3 w-36" />
          </div>
          <div className="space-y-3 pt-4">
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-11/12" />
            <Skeleton className="h-4 w-4/5" />
            <Skeleton className="h-16 w-full rounded-xl" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-5/6" />
            <Skeleton className="h-4 w-3/4" />
          </div>
        </div>
        <div className="hidden xl:flex w-52 shrink-0 flex-col gap-2.5 pt-2">
          <Skeleton className="h-3.5 w-24" />
          <Skeleton className="h-3 w-40" />
          <Skeleton className="h-3 w-32 ml-3" />
          <Skeleton className="h-3 w-36" />
          <Skeleton className="h-3 w-28 ml-3" />
        </div>
      </div>
    );
  }

  if (variant === 'workspace') {
    return (
      <div className="flex h-full w-full flex-col gap-5 overflow-hidden bg-bg p-6">
        <div className="flex items-center justify-between rounded-2xl border border-border bg-surface/80 p-5">
          <div className="flex items-center gap-3.5">
            <Skeleton className="h-12 w-12 rounded-2xl" />
            <div className="space-y-2">
              <Skeleton className="h-5 w-48" />
              <Skeleton className="h-3 w-64" />
            </div>
          </div>
          <div className="flex gap-2">
            <Skeleton className="h-8 w-24 rounded-xl" />
            <Skeleton className="h-8 w-28 rounded-xl" />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="space-y-3 rounded-2xl border border-border bg-surface p-4">
              <Skeleton className="h-4 w-32" />
              <Skeleton className="h-3 w-20" />
              <Skeleton className="h-14 w-full rounded-xl" />
            </div>
          ))}
        </div>

        <div className="grid flex-1 grid-cols-1 gap-4 lg:grid-cols-2">
          <div className="space-y-3 rounded-2xl border border-border bg-surface p-4">
            <Skeleton className="h-4 w-36" />
            <Skeleton className="h-32 w-full rounded-xl" />
          </div>
          <div className="space-y-3 rounded-2xl border border-border bg-surface p-4">
            <Skeleton className="h-4 w-36" />
            {[0, 1, 2, 3].map((row) => (
              <Skeleton key={row} className="h-7 w-full rounded-lg" />
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (variant === 'calendar') {
    return (
      <div className="flex h-full w-full flex-col gap-3.5 overflow-hidden bg-bg p-5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Skeleton className="h-6 w-36" />
            <Skeleton className="h-7 w-28 rounded-xl" />
          </div>
          <Skeleton className="h-4 w-56" />
        </div>
        <div className="grid flex-1 grid-cols-7 gap-px overflow-hidden rounded-2xl border border-border bg-border">
          {Array.from({ length: 7 }).map((_, i) => (
            <div key={`h-${i}`} className="bg-bar py-2.5 px-3">
              <Skeleton className="mx-auto h-3 w-8" />
            </div>
          ))}
          {Array.from({ length: 28 }).map((_, i) => (
            <div key={`c-${i}`} className="bg-surface p-2 space-y-1.5">
              <Skeleton className="h-4 w-4 rounded-full" />
              {i % 3 === 0 && <Skeleton className="h-4 w-full rounded-md" />}
              {i % 5 === 0 && <Skeleton className="h-4 w-4/5 rounded-md" />}
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (variant === 'timeline') {
    return (
      <div className="flex h-full w-full flex-col gap-3.5 overflow-hidden bg-bg p-5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Skeleton className="h-6 w-48" />
            <Skeleton className="h-7 w-28 rounded-xl" />
            <Skeleton className="h-7 w-24 rounded-xl" />
          </div>
          <Skeleton className="h-4 w-52" />
        </div>
        <div className="flex flex-1 flex-col overflow-hidden rounded-2xl border border-border bg-surface">
          <div className="flex border-b border-border bg-bar px-4 py-3 gap-4">
            <Skeleton className="h-4 w-56 shrink-0" />
            <Skeleton className="h-4 flex-1" />
          </div>
          <div className="flex-1 divide-y divide-border/50 p-3 space-y-3">
            {[0, 1, 2, 3, 4, 5].map((row) => (
              <div key={row} className="flex items-center gap-4 pt-2">
                <Skeleton className="h-4 w-56 shrink-0" />
                <div
                  className="flex-1"
                >
                  <div
                    style={{
                      width: `${28 + ((row * 17) % 35)}%`,
                      marginLeft: `${(row * 13) % 45}%`
                    }}
                  >
                    <Skeleton className="h-6 w-full rounded-lg" />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (variant === 'table') {
    return (
      <div className="flex h-full w-full flex-col gap-3.5 overflow-hidden bg-bg p-5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Skeleton className="h-5 w-44" />
            <Skeleton className="h-5 w-20 rounded-full" />
          </div>
          <Skeleton className="h-3.5 w-52" />
        </div>
        <div className="flex-1 overflow-hidden rounded-2xl border border-border bg-surface p-3 space-y-2.5">
          <div className="grid grid-cols-6 gap-3 border-b border-border pb-2.5">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-4 w-full" />
            ))}
          </div>
          {Array.from({ length: 7 }).map((_, r) => (
            <div key={r} className="grid grid-cols-6 gap-3 py-1.5">
              {Array.from({ length: 6 }).map((_, c) => (
                <Skeleton key={c} className="h-6 w-full rounded-lg" />
              ))}
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full w-full flex-col gap-4 p-5 bg-bg">
      <div className="flex items-center justify-between gap-4 rounded-2xl border border-border bg-surface/70 p-4">
        <div className="space-y-2">
          <Skeleton className="h-3 w-28" />
          <Skeleton className="h-6 w-56" />
        </div>
        <div className="flex items-center gap-2">
          <Skeleton className="h-8 w-20 rounded-xl" />
          <Skeleton className="h-8 w-20 rounded-xl" />
          <Skeleton className="h-8 w-24 rounded-xl" />
        </div>
      </div>

      <div className="grid flex-1 grid-cols-1 gap-4 md:grid-cols-3">
        {[0, 1, 2].map((col) => (
          <div key={col} className="flex flex-col gap-3 rounded-2xl border border-border bg-bar/40 p-3">
            <div className="flex items-center justify-between px-1">
              <Skeleton className="h-4 w-28" />
              <Skeleton className="h-4 w-6 rounded-full" />
            </div>
            {[0, 1, 2].map((card) => (
              <div key={card} className="space-y-2.5 rounded-xl border border-border bg-surface p-3.5">
                <Skeleton className="h-3 w-16" />
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-3 w-3/4" />
                <div className="flex items-center justify-between pt-1">
                  <Skeleton className="h-4 w-12 rounded-full" />
                  <Skeleton className="h-4 w-10" />
                </div>
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
};
