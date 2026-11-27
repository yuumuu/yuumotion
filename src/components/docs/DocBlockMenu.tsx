import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Editor } from '@tiptap/react';
import { Node as ProseMirrorNode } from '@tiptap/pm/model';
import {
  TextHOne as Heading1,
  TextHTwo as Heading2,
  TextHThree as Heading3,
  ListBullets as List,
  CheckSquare,
  Quotes as Quote,
  Terminal,
  Copy,
  Trash
} from '@phosphor-icons/react';

interface DocBlockMenuProps {
  editor: Editor | null;
  isOpen: boolean;
  position: { top: number; left: number };
  node: ProseMirrorNode | null;
  nodePos: number | null;
  onClose: () => void;
}

export const DocBlockMenu: React.FC<DocBlockMenuProps> = ({
  editor,
  isOpen,
  position,
  node,
  nodePos,
  onClose
}) => {
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      window.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [isOpen, onClose]);

  if (!isOpen || !editor || nodePos === null || !node) return null;

  const focusBlock = () => {
    const targetPos = Math.min(nodePos + 1, editor.state.doc.content.size);
    editor.chain().focus().setTextSelection(targetPos).run();
  };

  const turnInto = (fn: () => void) => {
    focusBlock();
    fn();
    onClose();
  };

  const handleDuplicate = () => {
    const insertPos = Math.min(nodePos + node.nodeSize, editor.state.doc.content.size);
    editor.chain().focus().insertContentAt(insertPos, node.toJSON()).run();
    onClose();
  };

  const handleDelete = () => {
    const endPos = Math.min(nodePos + node.nodeSize, editor.state.doc.content.size);
    editor.chain().focus().deleteRange({ from: nodePos, to: endPos }).run();
    onClose();
  };

  const safeTop = Math.min(position.top, window.innerHeight - 320);
  const safeLeft = Math.min(position.left, window.innerWidth - 220);

  return createPortal(
    <div
      ref={menuRef}
      style={{
        position: 'fixed',
        top: `${Math.max(12, safeTop)}px`,
        left: `${Math.max(12, safeLeft)}px`,
        zIndex: 9999
      }}
      className="w-52 rounded-2xl border border-border bg-surface p-1.5 shadow-card-drag animate-yuu-crossfade text-xs"
      onMouseDown={(e) => e.preventDefault()}
    >
      <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-muted">
        Ubah Blok Menjadi
      </div>
      <div className="space-y-0.5 mb-1.5">
        <button
          type="button"
          onClick={() => turnInto(() => editor.chain().focus().setParagraph().run())}
          className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-text hover:bg-hover cursor-pointer"
        >
          <span className="w-4 text-center font-serif font-bold text-xs">T</span>
          <span>Teks Paragraf</span>
        </button>
        <button
          type="button"
          onClick={() => turnInto(() => editor.chain().focus().toggleHeading({ level: 1 }).run())}
          className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-text hover:bg-hover cursor-pointer"
        >
          <Heading1 className="h-3.5 w-3.5 text-muted" />
          <span>Heading 1</span>
        </button>
        <button
          type="button"
          onClick={() => turnInto(() => editor.chain().focus().toggleHeading({ level: 2 }).run())}
          className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-text hover:bg-hover cursor-pointer"
        >
          <Heading2 className="h-3.5 w-3.5 text-muted" />
          <span>Heading 2</span>
        </button>
        <button
          type="button"
          onClick={() => turnInto(() => editor.chain().focus().toggleHeading({ level: 3 }).run())}
          className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-text hover:bg-hover cursor-pointer"
        >
          <Heading3 className="h-3.5 w-3.5 text-muted" />
          <span>Heading 3</span>
        </button>
        <button
          type="button"
          onClick={() => turnInto(() => editor.chain().focus().toggleTaskList().run())}
          className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-text hover:bg-hover cursor-pointer"
        >
          <CheckSquare className="h-3.5 w-3.5 text-muted" />
          <span>To-do Checklist</span>
        </button>
        <button
          type="button"
          onClick={() => turnInto(() => editor.chain().focus().toggleBulletList().run())}
          className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-text hover:bg-hover cursor-pointer"
        >
          <List className="h-3.5 w-3.5 text-muted" />
          <span>Bullet List</span>
        </button>
        <button
          type="button"
          onClick={() => turnInto(() => editor.chain().focus().toggleBlockquote().run())}
          className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-text hover:bg-hover cursor-pointer"
        >
          <Quote className="h-3.5 w-3.5 text-muted" />
          <span>Kutipan</span>
        </button>
        <button
          type="button"
          onClick={() => turnInto(() => editor.chain().focus().toggleCodeBlock().run())}
          className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-text hover:bg-hover cursor-pointer"
        >
          <Terminal className="h-3.5 w-3.5 text-muted" />
          <span>Code Block</span>
        </button>
      </div>

      <div className="border-t border-border/70 pt-1 space-y-0.5">
        <button
          type="button"
          onClick={handleDuplicate}
          className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-text hover:bg-hover cursor-pointer"
        >
          <Copy className="h-3.5 w-3.5 text-muted" />
          <span>Duplikat Blok</span>
        </button>
        <button
          type="button"
          onClick={handleDelete}
          className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-danger hover:bg-danger/10 cursor-pointer"
        >
          <Trash className="h-3.5 w-3.5" />
          <span>Hapus Blok</span>
        </button>
      </div>
    </div>,
    document.body
  );
};
