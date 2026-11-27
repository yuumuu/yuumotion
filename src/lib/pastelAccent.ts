export interface PastelAccent {
  container: string;
  iconBg: string;
  bar: string;
}

const PASTEL_PALETTE: Record<'sky' | 'violet' | 'emerald' | 'amber' | 'rose', PastelAccent> = {
  sky: {
    container:
      'bg-gradient-to-b from-sky-50/90 to-surface border-sky-200/75 dark:from-sky-950/35 dark:to-surface dark:border-sky-800/45',
    iconBg: 'bg-sky-500/15 text-sky-600 dark:text-sky-400',
    bar: 'bg-sky-500'
  },
  violet: {
    container:
      'bg-gradient-to-b from-violet-50/90 to-surface border-violet-200/75 dark:from-violet-950/35 dark:to-surface dark:border-violet-800/45',
    iconBg: 'bg-violet-500/15 text-violet-600 dark:text-violet-400',
    bar: 'bg-violet-500'
  },
  emerald: {
    container:
      'bg-gradient-to-b from-emerald-50/90 to-surface border-emerald-200/75 dark:from-emerald-950/35 dark:to-surface dark:border-emerald-800/45',
    iconBg: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400',
    bar: 'bg-emerald-500'
  },
  amber: {
    container:
      'bg-gradient-to-b from-amber-50/90 to-surface border-amber-200/75 dark:from-amber-950/35 dark:to-surface dark:border-amber-800/45',
    iconBg: 'bg-amber-500/15 text-amber-600 dark:text-amber-400',
    bar: 'bg-amber-500'
  },
  rose: {
    container:
      'bg-gradient-to-b from-rose-50/90 to-surface border-rose-200/75 dark:from-rose-950/35 dark:to-surface dark:border-rose-800/45',
    iconBg: 'bg-rose-500/15 text-rose-600 dark:text-rose-400',
    bar: 'bg-rose-500'
  }
};

const PALETTE_KEYS = ['sky', 'violet', 'emerald', 'amber', 'rose'] as const;

export function getBoardPastelAccent(title: string, pct: number, index: number): PastelAccent {
  if (pct === 100) return PASTEL_PALETTE.emerald;
  const t = title.toLowerCase();
  if (t.includes('design') || t.includes('ui') || t.includes('roadmap')) return PASTEL_PALETTE.violet;
  if (t.includes('sprint') || t.includes('frontend') || t.includes('web')) return PASTEL_PALETTE.sky;
  if (t.includes('bug') || t.includes('ops') || t.includes('urgent')) return PASTEL_PALETTE.amber;
  return PASTEL_PALETTE[PALETTE_KEYS[index % PALETTE_KEYS.length]];
}

export function getDocPastelAccent(icon: string | undefined, index: number): PastelAccent {
  switch (icon) {
    case 'book':
      return PASTEL_PALETTE.amber;
    case 'layers':
      return PASTEL_PALETTE.violet;
    case 'compass':
      return PASTEL_PALETTE.sky;
    case 'code':
    case 'workflow':
      return PASTEL_PALETTE.emerald;
    case 'shield':
      return PASTEL_PALETTE.rose;
    default:
      return PASTEL_PALETTE[PALETTE_KEYS[index % PALETTE_KEYS.length]];
  }
}
