import React, { useRef, useState } from 'react';
import Image from '@tiptap/extension-image';
import { NodeViewWrapper, ReactNodeViewRenderer, type NodeViewProps } from '@tiptap/react';
import { TextAlignLeft, TextAlignCenter, TextAlignRight } from '@phosphor-icons/react';
import { cn } from '../../../lib/cn';

const ResizableImageView: React.FC<NodeViewProps> = ({ node, updateAttributes, selected, editor }) => {
  const src = node.attrs.src as string;
  const alt = (node.attrs.alt as string) || 'Gambar';
  const width = (node.attrs.width as string) || '100%';
  const align = (node.attrs.align as 'left' | 'center' | 'right') || 'center';
  const containerRef = useRef<HTMLDivElement>(null);
  const [isResizing, setIsResizing] = useState(false);

  const handleResizeStart = (e: React.PointerEvent) => {
    if (!editor.isEditable) return;
    e.preventDefault();
    e.stopPropagation();
    const imgEl = containerRef.current;
    const parentEl = imgEl?.parentElement;
    if (!imgEl || !parentEl) return;

    const startX = e.clientX;
    const startWidth = imgEl.getBoundingClientRect().width;
    const maxWidth = parentEl.getBoundingClientRect().width || 700;
    setIsResizing(true);

    const handleMove = (moveEvent: PointerEvent) => {
      const nextPx = Math.max(120, Math.min(maxWidth, startWidth + (moveEvent.clientX - startX)));
      const pct = Math.round((nextPx / maxWidth) * 100);
      updateAttributes({ width: `${Math.max(15, Math.min(100, pct))}%` });
    };

    const handleUp = () => {
      setIsResizing(false);
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
    };

    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
  };

  return (
    <NodeViewWrapper
      className={cn(
        'my-3 flex w-full',
        align === 'left' ? 'justify-start' : align === 'right' ? 'justify-end' : 'justify-center'
      )}
    >
      <div
        ref={containerRef}
        style={{ width }}
        className={cn(
          'group/img relative max-w-full rounded-xl transition-shadow',
          (selected || isResizing) && 'ring-2 ring-project-solid'
        )}
      >
        <img
          src={src}
          alt={alt}
          draggable={false}
          className="!m-0 w-full h-auto rounded-xl border border-border block"
        />

        {editor.isEditable && (
          <>
            <div
              contentEditable={false}
              className="absolute top-2 left-1/2 -translate-x-1/2 flex items-center gap-1 rounded-xl border border-border bg-surface/95 px-2 py-1 text-[10px] font-medium text-text shadow-card-rest opacity-0 group-hover/img:opacity-100 transition-opacity backdrop-blur-xs"
            >
              {(['25%', '50%', '75%', '100%'] as const).map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => updateAttributes({ width: preset })}
                  className={cn(
                    'rounded-md px-1.5 py-0.5 cursor-pointer',
                    width === preset ? 'bg-project-soft text-project-solid font-bold' : 'text-muted hover:text-text hover:bg-hover'
                  )}
                >
                  {preset}
                </button>
              ))}
              <div className="h-3 w-px bg-border mx-0.5" />
              <button
                type="button"
                onClick={() => updateAttributes({ align: 'left' })}
                className={cn('p-0.5 rounded cursor-pointer', align === 'left' ? 'text-project-solid' : 'text-muted')}
                title="Rata Kiri"
              >
                <TextAlignLeft className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => updateAttributes({ align: 'center' })}
                className={cn('p-0.5 rounded cursor-pointer', align === 'center' ? 'text-project-solid' : 'text-muted')}
                title="Rata Tengah"
              >
                <TextAlignCenter className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => updateAttributes({ align: 'right' })}
                className={cn('p-0.5 rounded cursor-pointer', align === 'right' ? 'text-project-solid' : 'text-muted')}
                title="Rata Kanan"
              >
                <TextAlignRight className="h-3.5 w-3.5" />
              </button>
            </div>

            <div
              contentEditable={false}
              onPointerDown={handleResizeStart}
              title="Seret untuk ubah ukuran gambar"
              className="absolute right-1.5 top-1/2 -translate-y-1/2 h-10 w-2 rounded-full bg-project-solid/80 opacity-0 group-hover/img:opacity-100 cursor-ew-resize shadow-xs transition-opacity"
            />
          </>
        )}
      </div>
    </NodeViewWrapper>
  );
};

export const ResizableImageExtension = Image.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      width: {
        default: '100%',
        parseHTML: (el) => el.getAttribute('data-width') || el.style.width || '100%',
        renderHTML: (attrs) => ({
          'data-width': attrs.width || '100%',
          style: `width: ${attrs.width || '100%'}`
        })
      },
      align: {
        default: 'center',
        parseHTML: (el) => el.getAttribute('data-align') || 'center',
        renderHTML: (attrs) => ({ 'data-align': attrs.align || 'center' })
      }
    };
  },

  addNodeView() {
    return ReactNodeViewRenderer(ResizableImageView);
  }
}).configure({
  inline: false,
  allowBase64: true
});
