import React, { useState, useRef, useEffect, useMemo, useCallback } from 'react';
import { useEditor, EditorContent } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import TaskList from '@tiptap/extension-task-list';
import TaskItem from '@tiptap/extension-task-item';
import Placeholder from '@tiptap/extension-placeholder';
import { Table, TableRow } from '@tiptap/extension-table';
import { CustomTableCell, CustomTableHeader } from './extensions/CustomTableCells';
import { Details, DetailsSummary, DetailsContent } from '@tiptap/extension-details';
import DragHandle from '@tiptap/extension-drag-handle-react';
import type { Node as ProseMirrorNode } from '@tiptap/pm/model';
import type { Board } from '../../types/board';
import { hasActiveSession } from '../../lib/auth';
import {
  TextB as Bold,
  TextItalic as Italic,
  TextStrikethrough as Strikethrough,
  Code,
  ListBullets as List,
  CheckSquare,
  Quotes as Quote,
  Image as ImageIcon,
  ArrowCounterClockwise as Undo,
  ArrowClockwise as Redo,
  DownloadSimple,
  Table as TableIcon,
  Plus,
  DotsSixVertical
} from '@phosphor-icons/react';
import { cn } from '../../lib/cn';
import { createSlashCommands, SlashCategory, SlashCommandItem } from './docSlashCommands';
import { DocSlashMenu } from './DocSlashMenu';
import { DocBubbleToolbar } from './DocBubbleToolbar';
import { DocBlockMenu } from './DocBlockMenu';
import { DocTableToolbar } from './DocTableToolbar';
import { CalloutExtension } from './extensions/CalloutExtension';
import { MermaidExtension } from './extensions/MermaidExtension';
import { MathExtension } from './extensions/MathExtension';
import { CodeBlockExtension } from './extensions/CodeBlockExtension';
import { ResizableImageExtension } from './extensions/ResizableImageExtension';

export type EditorSaveStatus = 'idle' | 'saving' | 'saved';

interface TipTapEditorProps {
  content: string;
  workspaceId?: string;
  boards?: Board[];
  onChange: (html: string, json: Record<string, unknown>) => void;
  editable?: boolean;
  variant?: 'notion' | 'compact';
  onSaveStatusChange?: (status: EditorSaveStatus) => void;
  onRegisterExport?: (exportFn: () => void) => void;
}

export const TipTapEditor: React.FC<TipTapEditorProps> = ({
  content,
  workspaceId,
  boards = [],
  onChange,
  editable = true,
  variant = 'compact',
  onSaveStatusChange,
  onRegisterExport
}) => {
  const [showSlashMenu, setShowSlashMenu] = useState(false);
  const [slashQuery, setSlashQuery] = useState('');
  const [slashCategory, setSlashCategory] = useState<SlashCategory>('Semua');
  const [menuPosition, setMenuPosition] = useState({ top: 0, left: 0 });
  const [bubblePosition, setBubblePosition] = useState<{ top: number; left: number } | null>(null);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [saveStatus, setSaveStatus] = useState<EditorSaveStatus>('idle');
  const [hoveredNode, setHoveredNode] = useState<ProseMirrorNode | null>(null);
  const [hoveredPos, setHoveredPos] = useState<number | null>(null);
  const [activeBlockMenu, setActiveBlockMenu] = useState<{
    top: number;
    left: number;
    node: ProseMirrorNode;
    pos: number;
  } | null>(null);
  const [taskPickerOpen, setTaskPickerOpen] = useState(false);
  const [taskSearchQuery, setTaskSearchQuery] = useState('');
  const [linkPickerOpen, setLinkPickerOpen] = useState(false);
  const [linkUrlDraft, setLinkUrlDraft] = useState('https://');

  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    return () => {
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    };
  }, []);

  const updateSaveStatus = useCallback(
    (next: EditorSaveStatus) => {
      setSaveStatus(next);
      onSaveStatusChange?.(next);
    },
    [onSaveStatusChange]
  );

  const editor = useEditor({
    editable,
    extensions: [
      StarterKit.configure({
        heading: { levels: [1, 2, 3] },
        codeBlock: false
      }),
      CodeBlockExtension,
      TaskList,
      TaskItem.configure({ nested: true }),
      Placeholder.configure({
        placeholder: "Ketik '/' untuk perintah blok Notion-style atau mulai menulis..."
      }),
      ResizableImageExtension,
      Table.configure({ resizable: true }),
      TableRow,
      CustomTableHeader,
      CustomTableCell,
      Details.configure({ persist: true }),
      DetailsSummary,
      DetailsContent,
      CalloutExtension,
      MermaidExtension,
      MathExtension
    ],
    content: content || '<p></p>',
    onSelectionUpdate: ({ editor: currentEditor }) => {
      if (!editable) {
        setBubblePosition(null);
        return;
      }
      const { from, to, empty } = currentEditor.state.selection;
      if (empty || to - from < 1) {
        setBubblePosition(null);
        return;
      }
      const start = currentEditor.view.coordsAtPos(from);
      const end = currentEditor.view.coordsAtPos(to);
      const left = Math.max(140, Math.min((start.left + end.left) / 2, window.innerWidth - 140));
      const top = Math.max(52, Math.min(start.top, end.top) - 10);
      setBubblePosition({ top, left });
    },
    onBlur: ({ editor: currentEditor }) => {
      setTimeout(() => {
        if (!currentEditor.isFocused) {
          setBubblePosition(null);
        }
      }, 120);
    },
    onUpdate: ({ editor: currentEditor }) => {
      updateSaveStatus('saving');
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
      saveTimerRef.current = setTimeout(() => updateSaveStatus('saved'), 1200);
      onChange(currentEditor.getHTML(), currentEditor.getJSON() as Record<string, unknown>);

      const { from } = currentEditor.state.selection;
      const textBefore = currentEditor.state.doc.textBetween(Math.max(0, from - 30), from, '\n', '\0');
      const slashMatch = textBefore.match(/\/([a-zA-Z0-9-]*)$/);

      if (slashMatch) {
        setSlashQuery(slashMatch[1].toLowerCase());
        setSelectedIndex(0);
        const coords = currentEditor.view.coordsAtPos(from);
        const menuW = 320;
        const menuH = 340;
        const spaceBelow = window.innerHeight - coords.bottom;
        const top = spaceBelow < menuH + 16
          ? Math.max(12, coords.top - menuH - 8)
          : coords.bottom + 8;
        const left = Math.max(12, Math.min(coords.left, window.innerWidth - menuW - 12));
        setMenuPosition({ top, left });
        setShowSlashMenu(true);
      } else {
        setShowSlashMenu(false);
      }
    }
  });

  useEffect(() => {
    if (editor && editor.isEditable !== editable) {
      editor.setEditable(editable);
    }
  }, [editable, editor]);

  useEffect(() => {
    const nextHtml = content || '<p></p>';
    if (editor && editor.getHTML() !== nextHtml && !editor.isFocused) {
      editor.commands.setContent(nextHtml, { emitUpdate: false });
    }
  }, [content, editor]);

  const handleExportMarkdown = useCallback(() => {
    if (!editor) return;
    const parsedDoc = new DOMParser().parseFromString(editor.getHTML(), 'text/html');

    const convert = (el: Element): string => {
      const tag = el.tagName?.toLowerCase();
      if (tag === 'img') {
        const alt = el.getAttribute('alt') || 'gambar';
        const src = el.getAttribute('src') || '';
        return `![${alt}](${src})\n\n`;
      }
      if (tag === 'table') {
        const rows = Array.from(el.querySelectorAll('tr'));
        if (rows.length === 0) return '';
        const lines = rows.map((tr) => {
          const cells = Array.from(tr.querySelectorAll('th, td')).map((c) =>
            (c.textContent || '').trim().replace(/\|/g, '\\|')
          );
          return `| ${cells.join(' | ')} |`;
        });
        if (lines.length > 0) {
          const colCount = rows[0].querySelectorAll('th, td').length || 1;
          lines.splice(1, 0, `| ${Array(colCount).fill('---').join(' | ')} |`);
        }
        return `${lines.join('\n')}\n\n`;
      }
      if (tag === 'li' && el.getAttribute('data-type') === 'taskItem') {
        const checked = el.getAttribute('data-checked') === 'true';
        const text = Array.from(el.childNodes)
          .filter((n) => (n as Element).tagName?.toLowerCase() !== 'label')
          .map((n) => (n.nodeType === Node.TEXT_NODE ? n.textContent || '' : convert(n as Element)))
          .join('')
          .trim();
        return `- [${checked ? 'x' : ' '}] ${text}\n`;
      }

      const inner = Array.from(el.childNodes)
        .map((n) => (n.nodeType === Node.TEXT_NODE ? n.textContent || '' : convert(n as Element)))
        .join('');

      if (tag === 'h1') return `# ${inner}\n\n`;
      if (tag === 'h2') return `## ${inner}\n\n`;
      if (tag === 'h3') return `### ${inner}\n\n`;
      if (tag === 'p') return `${inner}\n\n`;
      if (tag === 'strong' || tag === 'b') return `**${inner}**`;
      if (tag === 'em' || tag === 'i') return `*${inner}*`;
      if (tag === 's') return `~~${inner}~~`;
      if (tag === 'code') return `\`${inner}\``;
      if (tag === 'pre') return `\`\`\`\n${inner}\n\`\`\`\n\n`;
      if (tag === 'div' && el.getAttribute('data-type') === 'callout') {
        const innerCallout = Array.from(el.childNodes)
          .map((n) => (n.nodeType === Node.TEXT_NODE ? n.textContent || '' : convert(n as Element)))
          .join('')
          .trim();
        return `> ${innerCallout.replace(/\n+/g, '\n> ')}\n\n`;
      }
      if (tag === 'div' && el.getAttribute('data-type') === 'mermaid-block') {
        const code = el.getAttribute('data-code') || el.textContent || '';
        return `\`\`\`mermaid\n${code.trim()}\n\`\`\`\n\n`;
      }
      if (tag === 'div' && el.getAttribute('data-type') === 'math-block') {
        const formula = el.getAttribute('data-formula') || el.textContent || '';
        return `$$\n${formula.trim()}\n$$\n\n`;
      }
      if (tag === 'blockquote') return `> ${inner}\n\n`;
      if (tag === 'summary') return `**${inner}**\n\n`;
      if (tag === 'details') return `${inner}\n`;
      if (tag === 'li') return `- ${inner}\n`;
      if (tag === 'ul' || tag === 'ol') return `${inner}\n`;
      if (tag === 'br') return '\n';
      if (tag === 'hr') return '---\n\n';
      return inner;
    };

    const md = convert(parsedDoc.body).replace(/\n{3,}/g, '\n\n').trim();
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'dokumen.md';
    a.click();
    URL.revokeObjectURL(url);
  }, [editor]);

  useEffect(() => {
    onRegisterExport?.(handleExportMarkdown);
  }, [onRegisterExport, handleExportMarkdown]);

  const allCommands = useMemo(
    () =>
      createSlashCommands(
        () => {
          setShowSlashMenu(false);
          fileInputRef.current?.click();
        },
        () => {
          setShowSlashMenu(false);
          setTaskSearchQuery('');
          setTaskPickerOpen(true);
        },
        () => {
          setShowSlashMenu(false);
          setLinkUrlDraft('https://');
          setLinkPickerOpen(true);
        }
      ),
    []
  );

  const filteredCommands = useMemo(
    () =>
      allCommands.filter((cmd) => {
        if (slashCategory !== 'Semua' && cmd.category !== slashCategory) return false;
        if (!slashQuery) return true;
        return (
          cmd.title.toLowerCase().includes(slashQuery) ||
          cmd.description.toLowerCase().includes(slashQuery) ||
          (cmd.keywords || '').toLowerCase().includes(slashQuery)
        );
      }),
    [allCommands, slashCategory, slashQuery]
  );

  const handleSelectCommand = (cmd: SlashCommandItem) => {
    if (editor) {
      cmd.run(editor);
      setShowSlashMenu(false);
    }
  };

  const handleKeyDownCapture = (e: React.KeyboardEvent) => {
    if (!showSlashMenu) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      e.stopPropagation();
      setSelectedIndex((prev) => (prev + 1) % Math.max(1, filteredCommands.length));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      e.stopPropagation();
      setSelectedIndex((prev) => (prev - 1 + filteredCommands.length) % Math.max(1, filteredCommands.length));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      e.stopPropagation();
      if (filteredCommands[selectedIndex]) {
        handleSelectCommand(filteredCommands[selectedIndex]);
      }
    } else if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      setShowSlashMenu(false);
    }
  };

  const compressImageToDataUrl = (file: File): Promise<string> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Gagal membaca file gambar'));
      reader.onload = () => {
        const rawUrl = reader.result as string;
        const img = new window.Image();
        img.onerror = () => resolve(rawUrl);
        img.onload = () => {
          const maxDim = 1280;
          const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
          const w = Math.max(1, Math.round(img.width * scale));
          const h = Math.max(1, Math.round(img.height * scale));
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve(rawUrl);
            return;
          }
          ctx.drawImage(img, 0, 0, w, h);
          const out = canvas.toDataURL('image/webp', 0.82);
          resolve(out.length < rawUrl.length ? out : rawUrl);
        };
        img.src = rawUrl;
      };
      reader.readAsDataURL(file);
    });

  const handleImageFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !editor) return;

    updateSaveStatus('saving');
    let finalSrc = '';

    if (hasActiveSession()) {
      try {
        const form = new FormData();
        form.append('file', file);
        if (workspaceId) form.append('workspaceId', workspaceId);
        const res = await fetch('/api/uploads', {
          method: 'POST',
          credentials: 'include',
          body: form
        });
        if (res.ok) {
          const data = (await res.json()) as { url?: string };
          if (data.url) finalSrc = data.url;
        }
      } catch {
        // Fallback ke data URL terkompresi jika server upload tidak tersedia
      }
    }

    if (!finalSrc) {
      finalSrc = await compressImageToDataUrl(file);
    }

    editor.chain().focus().setImage({ src: finalSrc, alt: file.name }).run();
    onChange(editor.getHTML(), editor.getJSON() as Record<string, unknown>);
    updateSaveStatus('saved');
    setShowSlashMenu(false);
  };

  const handleAddBlockBelow = () => {
    if (!editor || hoveredPos === null || !hoveredNode) return;
    const insertAt = Math.min(hoveredPos + hoveredNode.nodeSize, editor.state.doc.content.size);
    editor.chain().focus().insertContentAt(insertAt, '<p>/</p>').run();
    const cursorPos = Math.min(insertAt + 2, editor.state.doc.content.size);
    editor.commands.setTextSelection(cursorPos);
    const coords = editor.view.coordsAtPos(cursorPos);
    const menuW = 320;
    const menuH = 340;
    const spaceBelow = window.innerHeight - coords.bottom;
    setMenuPosition({
      top: spaceBelow < menuH + 16 ? Math.max(12, coords.top - menuH - 8) : coords.bottom + 8,
      left: Math.max(12, Math.min(coords.left, window.innerWidth - menuW - 12))
    });
    setSlashQuery('');
    setSelectedIndex(0);
    setShowSlashMenu(true);
  };

  const isNotion = variant === 'notion';

  return (
    <div onKeyDownCapture={handleKeyDownCapture} className="relative w-full select-text">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        onChange={handleImageFileChange}
        className="hidden"
      />

      {!isNotion && editable && editor && (
        <div className="mb-3 flex flex-wrap items-center gap-0.5 rounded-xl border border-border bg-bar p-1 shadow-2xs">
          {([1, 2, 3] as const).map((level) => (
            <button
              key={level}
              type="button"
              onClick={() => editor.chain().focus().toggleHeading({ level }).run()}
              className={cn(
                'px-2 py-1 rounded-lg text-[11px] font-bold cursor-pointer',
                editor.isActive('heading', { level })
                  ? 'bg-project-soft text-project-solid'
                  : 'text-muted hover:text-text hover:bg-hover'
              )}
              title={`Heading ${level}`}
            >
              H{level}
            </button>
          ))}
          <div className="h-4 w-px bg-border mx-1" />
          <button
            type="button"
            onClick={() => editor.chain().focus().toggleBold().run()}
            className={cn('p-1.5 rounded-lg text-muted hover:text-text hover:bg-hover cursor-pointer', editor.isActive('bold') && 'bg-surface text-text font-bold')}
            title="Tebal (Ctrl+B)"
          >
            <Bold className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => editor.chain().focus().toggleItalic().run()}
            className={cn('p-1.5 rounded-lg text-muted hover:text-text hover:bg-hover cursor-pointer', editor.isActive('italic') && 'bg-surface text-text font-bold')}
            title="Miring (Ctrl+I)"
          >
            <Italic className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => editor.chain().focus().toggleStrike().run()}
            className={cn('p-1.5 rounded-lg text-muted hover:text-text hover:bg-hover cursor-pointer', editor.isActive('strike') && 'bg-surface text-text font-bold')}
            title="Coret"
          >
            <Strikethrough className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => editor.chain().focus().toggleCode().run()}
            className={cn('p-1.5 rounded-lg text-muted hover:text-text hover:bg-hover cursor-pointer', editor.isActive('code') && 'bg-surface text-text font-bold')}
            title="Inline Code"
          >
            <Code className="h-3.5 w-3.5" />
          </button>
          <div className="h-4 w-px bg-border mx-1" />
          <button
            type="button"
            onClick={() => editor.chain().focus().toggleBulletList().run()}
            className={cn('p-1.5 rounded-lg text-muted hover:text-text hover:bg-hover cursor-pointer', editor.isActive('bulletList') && 'bg-surface text-text font-bold')}
            title="Daftar Poin"
          >
            <List className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => editor.chain().focus().toggleTaskList().run()}
            className={cn('p-1.5 rounded-lg text-muted hover:text-text hover:bg-hover cursor-pointer', editor.isActive('taskList') && 'bg-surface text-text font-bold')}
            title="Checklist"
          >
            <CheckSquare className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => editor.chain().focus().toggleBlockquote().run()}
            className={cn('p-1.5 rounded-lg text-muted hover:text-text hover:bg-hover cursor-pointer', editor.isActive('blockquote') && 'bg-surface text-text font-bold')}
            title="Kutipan"
          >
            <Quote className="h-3.5 w-3.5" />
          </button>
          <div className="h-4 w-px bg-border mx-1" />
          <button
            type="button"
            onClick={() => editor.chain().focus().undo().run()}
            disabled={!editor.can().undo()}
            className="p-1.5 rounded-lg text-muted hover:text-text hover:bg-hover disabled:opacity-30 cursor-pointer"
            title="Undo"
          >
            <Undo className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => editor.chain().focus().redo().run()}
            disabled={!editor.can().redo()}
            className="p-1.5 rounded-lg text-muted hover:text-text hover:bg-hover disabled:opacity-30 cursor-pointer"
            title="Redo"
          >
            <Redo className="h-3.5 w-3.5" />
          </button>
          <div className="h-4 w-px bg-border mx-1" />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="p-1.5 rounded-lg text-muted hover:text-text hover:bg-hover cursor-pointer"
            title="Sisipkan Gambar"
          >
            <ImageIcon className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()}
            className={cn('p-1.5 rounded-lg text-muted hover:text-text hover:bg-hover cursor-pointer', editor.isActive('table') && 'bg-surface text-text font-bold')}
            title="Sisipkan Tabel 3x3"
          >
            <TableIcon className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={handleExportMarkdown}
            className="p-1.5 rounded-lg text-muted hover:text-text hover:bg-hover cursor-pointer"
            title="Export ke Markdown (.md)"
          >
            <DownloadSimple className="h-3.5 w-3.5" />
          </button>
          <span
            title="Setiap perubahan otomatis tersimpan"
            className={cn(
              'ml-auto pr-1.5 text-[10px] font-medium transition-opacity duration-300',
              saveStatus === 'saving' ? 'text-muted animate-pulse' : 'text-status-done'
            )}
          >
            {saveStatus === 'saving' ? 'Auto-save • Menyimpan...' : '✓ Auto-save'}
          </span>
        </div>
      )}

      {isNotion && editable && editor && (
        <DragHandle
          editor={editor}
          computePositionConfig={{ placement: 'left-start', strategy: 'absolute' }}
          onNodeChange={({ node, pos }) => {
            setHoveredNode(node);
            setHoveredPos(pos);
          }}
        >
          <div className="flex items-center gap-0.5 pr-1.5 pt-0.5 select-none">
            <button
              type="button"
              onClick={handleAddBlockBelow}
              title="Tambah blok di bawah"
              className="flex h-6 w-5 items-center justify-center rounded-md text-muted hover:bg-hover hover:text-text cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={(e) => {
                if (!hoveredNode || hoveredPos === null) return;
                const rect = e.currentTarget.getBoundingClientRect();
                setActiveBlockMenu({
                  top: rect.bottom + 4,
                  left: Math.max(12, rect.left),
                  node: hoveredNode,
                  pos: hoveredPos
                });
              }}
              title="Seret untuk pindah atau klik untuk menu blok"
              className="flex h-6 w-5 items-center justify-center rounded-md text-muted hover:bg-hover hover:text-text cursor-grab active:cursor-grabbing"
            >
              <DotsSixVertical className="h-4 w-4" weight="bold" />
            </button>
          </div>
        </DragHandle>
      )}

      {isNotion && <DocTableToolbar editor={editor} />}

      <EditorContent
        editor={editor}
        className={cn(
          'max-w-none focus:outline-none min-h-[260px]',
          isNotion && 'pb-40',
          isNotion && editable && 'pl-10 sm:pl-12',
          !editable && 'opacity-90 pointer-events-none'
        )}
      />

      {taskPickerOpen && editable && (
        <div
          style={{ top: menuPosition.top, left: menuPosition.left }}
          className="fixed z-[9999] w-80 rounded-2xl border border-border bg-surface p-2.5 shadow-card-hover space-y-2"
        >
          <div className="flex items-center justify-between text-xs font-semibold text-text">
            <span>Tautkan Kartu Tugas</span>
            <button
              type="button"
              onClick={() => setTaskPickerOpen(false)}
              className="text-[11px] text-muted hover:text-text cursor-pointer"
            >
              Tutup
            </button>
          </div>
          <input
            type="text"
            autoFocus
            value={taskSearchQuery}
            onChange={(e) => setTaskSearchQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') setTaskPickerOpen(false);
            }}
            placeholder="Cari berdasarkan judul kartu..."
            className="w-full rounded-xl border border-border bg-bar/70 px-2.5 py-1.5 text-xs text-text placeholder:text-muted focus:border-project-accent focus:outline-none"
          />
          <div className="max-h-52 overflow-y-auto space-y-1">
            {(() => {
              const q = taskSearchQuery.trim().toLowerCase();
              const matches = boards.flatMap((b) => {
                const prefix = b.codePrefix || 'YUU';
                return Object.values(b.cards || {})
                  .filter((c) => !q || c.title.toLowerCase().includes(q))
                  .map((c) => ({
                    boardTitle: b.title,
                    prefix,
                    card: c,
                    colTitle: b.columns.find((col) => col.id === c.columnId)?.title || ''
                  }));
              }).slice(0, 12);

              if (matches.length === 0) {
                return (
                  <div className="py-4 text-center text-[11px] text-muted">
                    Tidak ada kartu yang cocok.
                  </div>
                );
              }
              return matches.map(({ boardTitle, prefix, card, colTitle }) => {
                const code = `${prefix}-${card.id.replace(/\D/g, '').slice(-3) || '101'}`;
                return (
                  <button
                    key={card.id}
                    type="button"
                    onClick={() => {
                      editor?.chain().focus().insertContent(
                        `<code>[${code}] ${card.title}</code> `
                      ).run();
                      setTaskPickerOpen(false);
                    }}
                    className="flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 text-left text-xs hover:bg-hover cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="truncate font-medium text-text">{card.title}</div>
                      <div className="text-[10px] text-muted truncate">
                        {boardTitle} • {colTitle}
                      </div>
                    </div>
                    <span className="shrink-0 rounded-md bg-project-soft px-1.5 py-0.5 text-[10px] font-semibold text-project-solid">
                      {code}
                    </span>
                  </button>
                );
              });
            })()}
          </div>
        </div>
      )}

      {linkPickerOpen && editable && (
        <form
          style={{ top: menuPosition.top, left: menuPosition.left }}
          onSubmit={(e) => {
            e.preventDefault();
            const safeUrl = linkUrlDraft.trim();
            if (safeUrl && safeUrl !== 'https://') {
              editor?.chain().focus().insertContent(
                `<p><a href="${safeUrl}" target="_blank" rel="noopener noreferrer">${safeUrl}</a></p>`
              ).run();
            }
            setLinkPickerOpen(false);
          }}
          className="fixed z-[9999] w-80 rounded-2xl border border-border bg-surface p-3 shadow-card-hover space-y-2"
        >
          <div className="flex items-center justify-between text-xs font-semibold text-text">
            <span>Sisipkan Tautan Web</span>
            <button
              type="button"
              onClick={() => setLinkPickerOpen(false)}
              className="text-[11px] text-muted hover:text-text cursor-pointer"
            >
              Batal
            </button>
          </div>
          <div className="flex gap-1.5">
            <input
              type="url"
              autoFocus
              value={linkUrlDraft}
              onChange={(e) => setLinkUrlDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') setLinkPickerOpen(false);
              }}
              placeholder="https://..."
              className="flex-1 rounded-xl border border-border bg-bar/70 px-2.5 py-1.5 text-xs text-text focus:border-project-accent focus:outline-none"
            />
            <button
              type="submit"
              className="rounded-xl bg-project-solid px-3 py-1.5 text-xs font-medium text-white cursor-pointer"
            >
              Sisipkan
            </button>
          </div>
        </form>
      )}

      <DocBubbleToolbar editor={editor} position={bubblePosition} />

      <DocBlockMenu
        editor={editor}
        isOpen={Boolean(activeBlockMenu)}
        position={activeBlockMenu ? { top: activeBlockMenu.top, left: activeBlockMenu.left } : { top: 0, left: 0 }}
        node={activeBlockMenu?.node || null}
        nodePos={activeBlockMenu?.pos ?? null}
        onClose={() => setActiveBlockMenu(null)}
      />

      <DocSlashMenu
        isOpen={showSlashMenu && editable}
        position={menuPosition}
        slashQuery={slashQuery}
        activeCategory={slashCategory}
        onSelectCategory={(cat) => {
          setSlashCategory(cat);
          setSelectedIndex(0);
        }}
        commands={filteredCommands}
        selectedIndex={selectedIndex}
        onSelectCommand={handleSelectCommand}
      />
    </div>
  );
};
