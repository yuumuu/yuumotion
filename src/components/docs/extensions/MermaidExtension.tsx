import React, { useEffect, useId, useState } from 'react';
import { Node, mergeAttributes } from '@tiptap/core';
import { NodeViewWrapper, ReactNodeViewRenderer, type NodeViewProps } from '@tiptap/react';
import { TreeStructure, PencilSimple, Check } from '@phosphor-icons/react';

const DEFAULT_MERMAID = `graph TD
  A[Mulai] --> B(Proses)
  B --> C{Selesai?}
  C -->|Ya| D[Rilis]`;

const MermaidNodeView: React.FC<NodeViewProps> = ({ node, updateAttributes, editor }) => {
  const code = (node.attrs.code as string) || DEFAULT_MERMAID;
  const [isEditing, setIsEditing] = useState(false);
  const [draft, setDraft] = useState(code);
  const [svg, setSvg] = useState('');
  const [error, setError] = useState<string | null>(null);
  const renderId = useId().replace(/:/g, '');

  useEffect(() => {
    setDraft(code);
  }, [code]);

  useEffect(() => {
    let cancelled = false;
    const renderDiagram = async () => {
      try {
        const mermaid = (await import('mermaid')).default;
        mermaid.initialize({ startOnLoad: false, theme: 'neutral', securityLevel: 'strict' });
        const { svg: rendered } = await mermaid.render(`mmd-${renderId}-${Date.now()}`, code);
        if (!cancelled) {
          setSvg(rendered);
          setError(null);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Sintaks Mermaid tidak valid');
        }
      }
    };
    renderDiagram();
    return () => {
      cancelled = true;
    };
  }, [code, renderId]);

  const handleSave = () => {
    updateAttributes({ code: draft });
    setIsEditing(false);
  };

  return (
    <NodeViewWrapper
      data-type="mermaid-block"
      className="my-3 rounded-xl border border-border bg-surface p-3 shadow-2xs select-none"
    >
      <div className="mb-2 flex items-center justify-between text-[11px] text-muted">
        <span className="inline-flex items-center gap-1.5 font-semibold text-text">
          <TreeStructure className="h-3.5 w-3.5 text-project-solid" />
          Mermaid Diagram
        </span>
        {editor.isEditable && (
          <button
            type="button"
            onClick={() => (isEditing ? handleSave() : setIsEditing(true))}
            className="inline-flex items-center gap-1 rounded-lg border border-border bg-bar px-2 py-0.5 text-[11px] font-medium text-text hover:bg-hover cursor-pointer"
          >
            {isEditing ? (
              <>
                <Check className="h-3 w-3 text-status-done" />
                <span>Terapkan</span>
              </>
            ) : (
              <>
                <PencilSimple className="h-3 w-3" />
                <span>Edit Kode</span>
              </>
            )}
          </button>
        )}
      </div>

      {isEditing ? (
        <textarea
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          rows={5}
          spellCheck={false}
          className="w-full rounded-lg border border-border bg-bar p-2.5 font-mono text-xs text-text focus:border-project-accent focus:outline-none"
        />
      ) : error ? (
        <div className="rounded-lg border border-danger/30 bg-danger/10 p-2.5 text-xs text-danger">
          {error}
        </div>
      ) : (
        <div
          className="flex justify-center overflow-x-auto py-1 [&_svg]:max-w-full"
          dangerouslySetInnerHTML={{ __html: svg }}
        />
      )}
    </NodeViewWrapper>
  );
};

export const MermaidExtension = Node.create({
  name: 'mermaidBlock',
  group: 'block',
  atom: true,

  addAttributes() {
    return {
      code: {
        default: DEFAULT_MERMAID,
        parseHTML: (el) => el.getAttribute('data-code') || el.textContent || DEFAULT_MERMAID,
        renderHTML: (attrs) => ({ 'data-code': attrs.code })
      }
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-type="mermaid-block"]' }];
  },

  renderHTML({ HTMLAttributes, node }) {
    return ['div', mergeAttributes(HTMLAttributes, { 'data-type': 'mermaid-block' }), node.attrs.code || ''];
  },

  addNodeView() {
    return ReactNodeViewRenderer(MermaidNodeView);
  }
});
