import React, { useState, useEffect, useMemo } from 'react';
import { Board, Card, PriorityLevel } from '../../types/board';
import {
  Plus,
  Table as TableIcon,
  ArrowUp,
  ArrowDown,
  Columns,
  DownloadSimple,
  Rows
} from '@phosphor-icons/react';
import { CustomSelect, Button, Input, Badge } from '../ui';
import { cn } from '../../lib/cn';

interface TableDatabaseViewProps {
  board: Board;
  searchQuery: string;
  readOnly?: boolean;
  onCardClick: (card: Card) => void;
  onUpdateCard: (card: Card) => void;
  onAddCard: (columnId: string, title: string) => void;
}

type SortKey = 'title' | 'column' | 'priority' | 'startDate' | 'dueDate';
type DensityMode = 'compact' | 'normal' | 'comfortable';
type OptionalColumnKey = 'column' | 'priority' | 'tags' | 'startDate' | 'dueDate' | 'checklist' | 'attachments';

const OPTIONAL_COLUMNS: { key: OptionalColumnKey; label: string }[] = [
  { key: 'column', label: 'Status Kolom' },
  { key: 'priority', label: 'Prioritas' },
  { key: 'tags', label: 'Tags & Label' },
  { key: 'startDate', label: 'Mulai' },
  { key: 'dueDate', label: 'Deadline' },
  { key: 'checklist', label: 'Checklist' },
  { key: 'attachments', label: 'Lampiran' }
];

const PRIORITY_RANK: Record<PriorityLevel, number> = {
  urgent: 4,
  high: 3,
  medium: 2,
  low: 1
};

export const TableDatabaseView: React.FC<TableDatabaseViewProps> = ({
  board,
  searchQuery,
  readOnly = false,
  onCardClick,
  onUpdateCard,
  onAddCard
}) => {
  const [newTitle, setNewTitle] = useState('');
  const [selectedColumn, setSelectedColumn] = useState(board.columns[0]?.id || 'col-todo');
  const [sortKey, setSortKey] = useState<SortKey>('column');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [density, setDensity] = useState<DensityMode>('normal');
  const [showColMenu, setShowColMenu] = useState(false);
  const [visibleCols, setVisibleCols] = useState<Record<OptionalColumnKey, boolean>>({
    column: true,
    priority: true,
    tags: true,
    startDate: true,
    dueDate: true,
    checklist: true,
    attachments: true
  });
  const [selectedCardIds, setSelectedCardIds] = useState<Set<string>>(new Set());
  const [editingTitleCardId, setEditingTitleCardId] = useState<string | null>(null);
  const [editingTitleDraft, setEditingTitleDraft] = useState('');

  useEffect(() => {
    setSelectedColumn(board.columns[0]?.id || 'col-todo');
    setSelectedCardIds(new Set());
  }, [board.id, board.columns]);

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir('asc');
    }
  };

  const sortedCards = useMemo(() => {
    const allCards = Object.values(board.cards);
    const filtered = allCards.filter((card) => {
      if (!searchQuery.trim()) return true;
      const q = searchQuery.toLowerCase();
      return (
        card.title.toLowerCase().includes(q) ||
        card.tags.some((t) => t.name.toLowerCase().includes(q))
      );
    });

    const colOrder = new Map(board.columns.map((c, idx) => [c.id, idx]));

    return [...filtered].sort((a, b) => {
      let cmp = 0;
      if (sortKey === 'title') {
        cmp = a.title.localeCompare(b.title);
      } else if (sortKey === 'column') {
        cmp = (colOrder.get(a.columnId) ?? 99) - (colOrder.get(b.columnId) ?? 99);
        if (cmp === 0) cmp = a.order - b.order;
      } else if (sortKey === 'priority') {
        cmp = (PRIORITY_RANK[a.priority] || 0) - (PRIORITY_RANK[b.priority] || 0);
      } else if (sortKey === 'startDate') {
        cmp = (a.startDate || '9999-99-99').localeCompare(b.startDate || '9999-99-99');
      } else if (sortKey === 'dueDate') {
        cmp = (a.dueDate || '9999-99-99').localeCompare(b.dueDate || '9999-99-99');
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });
  }, [board.cards, board.columns, searchQuery, sortKey, sortDir]);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (newTitle.trim()) {
      onAddCard(selectedColumn, newTitle.trim());
      setNewTitle('');
    }
  };

  const handleExportCsv = () => {
    const prefix = board.codePrefix || 'YUU';
    const colTitle = (colId: string) => board.columns.find((c) => c.id === colId)?.title || '-';
    const esc = (v: string) => `"${v.replace(/"/g, '""')}"`;
    const header = ['Kode', 'Judul', 'Status', 'Prioritas', 'Tags', 'Mulai', 'Deadline', 'Checklist'];
    const rows = sortedCards.map((c, idx) => [
      `${prefix}-${String(idx + 1).padStart(2, '0')}`,
      c.title,
      colTitle(c.columnId),
      c.priority,
      c.tags.map((t) => t.name).join('; '),
      c.startDate || '',
      c.dueDate || '',
      `${c.checklist.filter((i) => i.completed).length}/${c.checklist.length}`
    ]);
    const csv = [header, ...rows].map((r) => r.map(esc).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${board.title.toLowerCase().replace(/\s+/g, '-')}-tabel.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const toggleSelectAll = () => {
    if (selectedCardIds.size === sortedCards.length && sortedCards.length > 0) {
      setSelectedCardIds(new Set());
    } else {
      setSelectedCardIds(new Set(sortedCards.map((c) => c.id)));
    }
  };

  const applyBulkColumn = (columnId: string) => {
    selectedCardIds.forEach((id) => {
      const c = board.cards[id];
      if (c && c.columnId !== columnId) {
        onUpdateCard({ ...c, columnId, updatedAt: Date.now() });
      }
    });
    setSelectedCardIds(new Set());
  };

  const applyBulkPriority = (priority: PriorityLevel) => {
    selectedCardIds.forEach((id) => {
      const c = board.cards[id];
      if (c && c.priority !== priority) {
        onUpdateCard({ ...c, priority, updatedAt: Date.now() });
      }
    });
    setSelectedCardIds(new Set());
  };

  const renderSortIcon = (key: SortKey) => {
    if (sortKey !== key) return null;
    return sortDir === 'asc' ? (
      <ArrowUp className="inline h-3 w-3 ml-1 text-project-solid" />
    ) : (
      <ArrowDown className="inline h-3 w-3 ml-1 text-project-solid" />
    );
  };

  const rowPadClass =
    density === 'compact' ? 'py-1' : density === 'comfortable' ? 'py-3' : 'py-2';

  return (
    <div className="flex h-full flex-1 flex-col overflow-hidden bg-bg p-[var(--space-card-p)] sm:p-5 select-none">
      <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2">
          <TableIcon className="h-4 w-4 text-project-accent" />
          <h2 className="font-display text-base font-bold text-text">
            Database Spreadsheet
          </h2>
          <Badge variant="neutral">{sortedCards.length} data kartu</Badge>
        </div>

        <div className="relative flex items-center gap-1.5">
          <button
            type="button"
            onClick={() =>
              setDensity((d) =>
                d === 'compact' ? 'normal' : d === 'normal' ? 'comfortable' : 'compact'
              )
            }
            className="inline-flex items-center gap-1 rounded-xl border border-border bg-surface px-2.5 py-1 text-[11px] font-medium text-text hover:bg-hover cursor-pointer"
            title="Ubah kepadatan baris tabel"
          >
            <Rows className="h-3.5 w-3.5 text-muted" />
            <span>
              Baris: {density === 'compact' ? 'Ringkas' : density === 'comfortable' ? 'Lega' : 'Normal'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setShowColMenu((v) => !v)}
            className="inline-flex items-center gap-1 rounded-xl border border-border bg-surface px-2.5 py-1 text-[11px] font-medium text-text hover:bg-hover cursor-pointer"
            title="Atur kolom yang ditampilkan"
          >
            <Columns className="h-3.5 w-3.5 text-muted" />
            <span>Kolom</span>
          </button>

          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1 rounded-xl border border-border bg-surface px-2.5 py-1 text-[11px] font-medium text-text hover:bg-hover cursor-pointer"
            title="Ekspor tabel ke CSV"
          >
            <DownloadSimple className="h-3.5 w-3.5 text-muted" />
            <span className="hidden sm:inline">Export CSV</span>
          </button>

          {showColMenu && (
            <div className="absolute right-0 top-9 z-30 w-48 rounded-xl border border-border bg-surface p-2 shadow-card-hover space-y-1">
              <div className="px-1.5 py-1 text-[10px] font-bold uppercase tracking-wider text-muted">
                Tampilkan Kolom
              </div>
              {OPTIONAL_COLUMNS.map((col) => (
                <label
                  key={col.key}
                  className="flex items-center gap-2 rounded-lg px-2 py-1 text-xs text-text hover:bg-hover cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={visibleCols[col.key]}
                    onChange={() =>
                      setVisibleCols((prev) => ({ ...prev, [col.key]: !prev[col.key] }))
                    }
                    className="accent-project-solid cursor-pointer"
                  />
                  <span>{col.label}</span>
                </label>
              ))}
            </div>
          )}
        </div>
      </div>

      {selectedCardIds.size > 0 && (
        <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-project-ring bg-project-soft/60 px-3 py-2 text-xs">
          <span className="font-semibold text-project-solid">
            {selectedCardIds.size} kartu dipilih
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <select
              defaultValue=""
              onChange={(e) => {
                if (e.target.value) applyBulkColumn(e.target.value);
              }}
              className="rounded-lg border border-border bg-surface px-2 py-1 text-[11px] text-text cursor-pointer"
            >
              <option value="">Pindah ke Kolom...</option>
              {board.columns.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title}
                </option>
              ))}
            </select>
            <select
              defaultValue=""
              onChange={(e) => {
                if (e.target.value) applyBulkPriority(e.target.value as PriorityLevel);
              }}
              className="rounded-lg border border-border bg-surface px-2 py-1 text-[11px] text-text cursor-pointer"
            >
              <option value="">Ubah Prioritas...</option>
              <option value="urgent">Urgent</option>
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
            </select>
            <button
              type="button"
              onClick={() => setSelectedCardIds(new Set())}
              className="text-[11px] text-muted hover:text-text cursor-pointer"
            >
              Batal
            </button>
          </div>
        </div>
      )}

      <div className="flex-1 overflow-auto rounded-2xl border border-border bg-surface shadow-card-rest">
        <table className="w-full border-collapse text-left text-xs">
          <thead>
            <tr className="sticky top-0 z-10 border-b border-border bg-bar/95 font-medium text-muted backdrop-blur-xs">
              <th className="w-9 px-3 py-3 text-center">
                <input
                  type="checkbox"
                  aria-label="Pilih semua kartu"
                  checked={sortedCards.length > 0 && selectedCardIds.size === sortedCards.length}
                  onChange={toggleSelectAll}
                  className="accent-project-solid cursor-pointer"
                />
              </th>
              <th
                onClick={() => toggleSort('title')}
                className="px-4 py-3 min-w-64 font-display cursor-pointer hover:text-text"
              >
                Nama Tugas / Kartu {renderSortIcon('title')}
              </th>
              {visibleCols.column && (
                <th
                  onClick={() => toggleSort('column')}
                  className="px-4 py-3 w-44 font-display cursor-pointer hover:text-text"
                >
                  Status Kolom {renderSortIcon('column')}
                </th>
              )}
              {visibleCols.priority && (
                <th
                  onClick={() => toggleSort('priority')}
                  className="px-4 py-3 w-32 font-display cursor-pointer hover:text-text"
                >
                  Prioritas {renderSortIcon('priority')}
                </th>
              )}
              {visibleCols.tags && <th className="px-4 py-3 w-44 font-display">Tags &amp; Label</th>}
              {visibleCols.startDate && (
                <th
                  onClick={() => toggleSort('startDate')}
                  className="px-4 py-3 w-36 font-display cursor-pointer hover:text-text"
                >
                  Mulai {renderSortIcon('startDate')}
                </th>
              )}
              {visibleCols.dueDate && (
                <th
                  onClick={() => toggleSort('dueDate')}
                  className="px-4 py-3 w-36 font-display cursor-pointer hover:text-text"
                >
                  Deadline {renderSortIcon('dueDate')}
                </th>
              )}
              {visibleCols.checklist && <th className="px-4 py-3 w-24 font-display">Checklist</th>}
              {visibleCols.attachments && <th className="px-4 py-3 w-20 font-display">Lampiran</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {sortedCards.map((card, rowIdx) => {
              const completedChecklist = card.checklist.filter((i) => i.completed).length;
              const prefix = board.codePrefix || 'YUU';
              const shortCode = `${prefix}-${String(rowIdx + 1).padStart(2, '0')}`;
              const isSelected = selectedCardIds.has(card.id);

              return (
                <tr
                  key={card.id}
                  onClick={() => onCardClick(card)}
                  className={cn(
                    'hover:bg-hover transition-colors cursor-pointer group',
                    isSelected && 'bg-project-soft/30'
                  )}
                >
                  <td className="px-3 text-center" onClick={(e) => e.stopPropagation()}>
                    <input
                      type="checkbox"
                      aria-label={`Pilih ${card.title}`}
                      checked={isSelected}
                      onChange={() =>
                        setSelectedCardIds((prev) => {
                          const next = new Set(prev);
                          if (next.has(card.id)) next.delete(card.id);
                          else next.add(card.id);
                          return next;
                        })
                      }
                      className="accent-project-solid cursor-pointer"
                    />
                  </td>

                  <td className={cn('px-4 font-medium text-text', rowPadClass)}>
                    {editingTitleCardId === card.id ? (
                      <input
                        type="text"
                        autoFocus
                        value={editingTitleDraft}
                        onClick={(e) => e.stopPropagation()}
                        onChange={(e) => setEditingTitleDraft(e.target.value)}
                        onBlur={() => {
                          if (editingTitleDraft.trim() && editingTitleDraft.trim() !== card.title) {
                            onUpdateCard({ ...card, title: editingTitleDraft.trim(), updatedAt: Date.now() });
                          }
                          setEditingTitleCardId(null);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.currentTarget.blur();
                          } else if (e.key === 'Escape') {
                            setEditingTitleCardId(null);
                          }
                        }}
                        className="w-full rounded-lg border border-project-accent bg-surface px-2 py-0.5 text-xs text-text focus:outline-none"
                      />
                    ) : (
                      <div
                        className="flex items-center gap-2"
                        onDoubleClick={(e) => {
                          e.stopPropagation();
                          setEditingTitleCardId(card.id);
                          setEditingTitleDraft(card.title);
                        }}
                        title="Klik untuk detail, klik 2x untuk ubah judul"
                      >
                        <span className="tabular-nums text-[10px] text-muted">{shortCode}</span>
                        <span className="truncate">{card.title}</span>
                      </div>
                    )}
                  </td>

                  {visibleCols.column && (
                    <td className="px-3 py-1" onClick={(e) => e.stopPropagation()}>
                      {readOnly ? (
                        <span className="inline-flex rounded-md border border-border bg-bar/70 px-2 py-0.5 text-[11px] font-medium text-text">
                          {board.columns.find((col) => col.id === card.columnId)?.title || '-'}
                        </span>
                      ) : (
                        <select
                          aria-label={`Status ${card.title}`}
                          value={card.columnId}
                          onChange={(e) =>
                            onUpdateCard({
                              ...card,
                              columnId: e.target.value,
                              updatedAt: Date.now()
                            })
                          }
                          className="w-full rounded-lg border border-border bg-bar/70 px-2 py-1 text-[11px] font-medium text-text cursor-pointer focus:outline-none focus:border-project-accent"
                        >
                          {board.columns.map((col) => (
                            <option key={col.id} value={col.id}>
                              {col.title}
                            </option>
                          ))}
                        </select>
                      )}
                    </td>
                  )}

                  {visibleCols.priority && (
                    <td className="px-3 py-1" onClick={(e) => e.stopPropagation()}>
                      {readOnly ? (
                        <span className="capitalize text-[11px] text-muted">{card.priority}</span>
                      ) : (
                        <select
                          aria-label={`Prioritas ${card.title}`}
                          value={card.priority}
                          onChange={(e) =>
                            onUpdateCard({
                              ...card,
                              priority: e.target.value as PriorityLevel,
                              updatedAt: Date.now()
                            })
                          }
                          className="w-full rounded-lg border border-border bg-bar/70 px-2 py-1 text-[11px] capitalize text-text cursor-pointer focus:outline-none focus:border-project-accent"
                        >
                          <option value="urgent">Urgent</option>
                          <option value="high">High</option>
                          <option value="medium">Medium</option>
                          <option value="low">Low</option>
                        </select>
                      )}
                    </td>
                  )}

                  {visibleCols.tags && (
                    <td className={cn('px-4', rowPadClass)}>
                      <div className="flex flex-wrap gap-1">
                        {card.tags.map((tag) => (
                          <span
                            key={tag.id}
                            className="rounded-full bg-project-soft px-1.5 py-0.2 text-[10px] font-medium text-project-accent"
                          >
                            {tag.name}
                          </span>
                        ))}
                      </div>
                    </td>
                  )}

                  {visibleCols.startDate && (
                    <td className="px-3 py-1" onClick={(e) => e.stopPropagation()}>
                      {readOnly ? (
                        <span className="tabular-nums text-[11px] text-muted">{card.startDate || '-'}</span>
                      ) : (
                        <input
                          type="date"
                          aria-label={`Mulai ${card.title}`}
                          value={card.startDate || ''}
                          onChange={(e) =>
                            onUpdateCard({
                              ...card,
                              startDate: e.target.value || undefined,
                              updatedAt: Date.now()
                            })
                          }
                          className="w-full rounded-lg border border-transparent hover:border-border focus:border-project-accent bg-transparent px-1.5 py-0.5 tabular-nums text-[11px] text-muted focus:text-text focus:outline-none cursor-pointer"
                        />
                      )}
                    </td>
                  )}

                  {visibleCols.dueDate && (
                    <td className="px-3 py-1" onClick={(e) => e.stopPropagation()}>
                      {readOnly ? (
                        <span className="tabular-nums text-[11px] text-muted">{card.dueDate || '-'}</span>
                      ) : (
                        <input
                          type="date"
                          aria-label={`Deadline ${card.title}`}
                          value={card.dueDate || ''}
                          onChange={(e) =>
                            onUpdateCard({
                              ...card,
                              dueDate: e.target.value || undefined,
                              updatedAt: Date.now()
                            })
                          }
                          className="w-full rounded-lg border border-transparent hover:border-border focus:border-project-accent bg-transparent px-1.5 py-0.5 tabular-nums text-[11px] text-muted focus:text-text focus:outline-none cursor-pointer"
                        />
                      )}
                    </td>
                  )}

                  {visibleCols.checklist && (
                    <td className={cn('px-4 text-muted tabular-nums text-[11px]', rowPadClass)}>
                      {completedChecklist}/{card.checklist.length}
                    </td>
                  )}

                  {visibleCols.attachments && (
                    <td className={cn('px-4 text-muted text-[11px] tabular-nums', rowPadClass)}>
                      {card.attachments?.length || 0}
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {!readOnly && (
        <form
          onSubmit={handleCreate}
          className="mt-3 flex flex-wrap items-center gap-2 rounded-2xl border border-border bg-surface p-2.5 pr-4 sm:mr-16 shrink-0"
        >
          <div className="w-40 flex-shrink-0">
            <CustomSelect
              value={selectedColumn}
              onChange={(val) => setSelectedColumn(val)}
              options={board.columns.map((col) => ({ value: col.id, label: col.title }))}
            />
          </div>
          <Input
            placeholder="Tambah baris baru cepat..."
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            className="flex-1 min-w-[200px]"
          />
          <Button type="submit" variant="primary" size="sm" leftIcon={<Plus className="h-3.5 w-3.5" />}>
            Tambah Data
          </Button>
        </form>
      )}
    </div>
  );
};
