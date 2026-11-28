import React from 'react';
import { Editor } from '@tiptap/react';
import { Trash } from '@phosphor-icons/react';

interface DocTableToolbarProps {
  editor: Editor | null;
}

const CELL_BG_PRESETS = [
  { label: 'Default', value: null, swatch: 'transparent' },
  { label: 'Abu-abu', value: 'rgba(148, 163, 184, 0.16)', swatch: '#94a3b8' },
  { label: 'Biru', value: 'rgba(59, 130, 246, 0.14)', swatch: '#60a5fa' },
  { label: 'Hijau', value: 'rgba(16, 185, 129, 0.14)', swatch: '#34d399' },
  { label: 'Kuning', value: 'rgba(245, 158, 11, 0.16)', swatch: '#fbbf24' },
  { label: 'Merah', value: 'rgba(244, 63, 94, 0.14)', swatch: '#fb7185' },
  { label: 'Ungu', value: 'rgba(139, 92, 246, 0.14)', swatch: '#a78bfa' }
];

export const DocTableToolbar: React.FC<DocTableToolbarProps> = ({ editor }) => {
  if (!editor || !editor.isEditable || !editor.isActive('table')) return null;

  const btn =
    'rounded-md px-2 py-1 text-[11px] font-medium text-text hover:bg-hover transition-colors cursor-pointer whitespace-nowrap';

  return (
    <div
      onMouseDown={(e) => e.preventDefault()}
      className="sticky top-2 z-30 mb-3 flex flex-wrap items-center gap-1 rounded-xl border border-border bg-surface/95 px-2.5 py-1.5 shadow-card-rest backdrop-blur-xs"
    >
      <span className="text-[10px] font-bold uppercase tracking-wider text-project-solid mr-1">
        Tabel:
      </span>
      <button type="button" onClick={() => editor.chain().focus().addColumnBefore().run()} className={btn}>
        + Kolom Kiri
      </button>
      <button type="button" onClick={() => editor.chain().focus().addColumnAfter().run()} className={btn}>
        + Kolom Kanan
      </button>
      <button type="button" onClick={() => editor.chain().focus().deleteColumn().run()} className={btn}>
        - Kolom
      </button>
      <div className="h-3.5 w-px bg-border mx-0.5" />
      <button type="button" onClick={() => editor.chain().focus().addRowBefore().run()} className={btn}>
        + Baris Atas
      </button>
      <button type="button" onClick={() => editor.chain().focus().addRowAfter().run()} className={btn}>
        + Baris Bawah
      </button>
      <button type="button" onClick={() => editor.chain().focus().deleteRow().run()} className={btn}>
        - Baris
      </button>
      <div className="h-3.5 w-px bg-border mx-0.5" />
      <button type="button" onClick={() => editor.chain().focus().toggleHeaderRow().run()} className={btn}>
        Header Baris
      </button>
      <button type="button" onClick={() => editor.chain().focus().toggleHeaderColumn().run()} className={btn}>
        Header Kolom
      </button>
      <button type="button" onClick={() => editor.chain().focus().mergeOrSplit().run()} className={btn}>
        Gabung/Pisah
      </button>
      <div className="h-3.5 w-px bg-border mx-0.5" />
      <div className="flex items-center gap-1 px-1" title="Warna latar sel">
        <span className="text-[10px] text-muted">Sel:</span>
        {CELL_BG_PRESETS.map((preset) => (
          <button
            key={preset.label}
            type="button"
            title={`Latar sel: ${preset.label}`}
            onClick={() => editor.chain().focus().setCellAttribute('backgroundColor', preset.value).run()}
            style={{ backgroundColor: preset.swatch }}
            className="h-3.5 w-3.5 rounded-full border border-border hover:scale-115 transition-transform cursor-pointer"
          />
        ))}
      </div>
      <button
        type="button"
        onClick={() => editor.chain().focus().deleteTable().run()}
        className="ml-auto inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-danger hover:bg-danger/10 cursor-pointer"
        title="Hapus Tabel"
      >
        <Trash className="h-3.5 w-3.5" />
        <span>Hapus</span>
      </button>
    </div>
  );
};
