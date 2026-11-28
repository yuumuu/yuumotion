import React, { useEffect, useState } from 'react';
import { Node, mergeAttributes } from '@tiptap/core';
import { NodeViewWrapper, ReactNodeViewRenderer, type NodeViewProps } from '@tiptap/react';
import { Sigma, PencilSimple, Check } from '@phosphor-icons/react';

const DEFAULT_FORMULA = 'f(x) = \\int_{-\\infty}^{\\infty} \\hat{f}(\\xi)\\,e^{2 \\pi i \\xi x}\\,d\\xi';

const MathNodeView: React.FC<NodeViewProps> = ({ node, updateAttributes, editor }) => {
  const formula = (node.attrs.formula as string) || DEFAULT_FORMULA;
  const [isEditing, setIsEditing] = useState(false);
  const [draft, setDraft] = useState(formula);
  const [html, setHtml] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setDraft(formula);
  }, [formula]);

  useEffect(() => {
    let cancelled = false;
    const renderMath = async () => {
      try {
        const katex = (await import('katex')).default;
        // @ts-expect-error Vite bundles CSS dynamically without TS module declarations
        await import('katex/dist/katex.min.css');
        const rendered = katex.renderToString(formula, {
          displayMode: true,
          throwOnError: false
        });
        if (!cancelled) {
          setHtml(rendered);
          setError(null);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Rumus LaTeX tidak valid');
        }
      }
    };
    renderMath();
    return () => {
      cancelled = true;
    };
  }, [formula]);

  const handleSave = () => {
    updateAttributes({ formula: draft });
    setIsEditing(false);
  };

  return (
    <NodeViewWrapper
      data-type="math-block"
      className="my-3 rounded-xl border border-border bg-surface p-3 shadow-2xs select-none"
    >
      <div className="mb-1.5 flex items-center justify-between text-[11px] text-muted">
        <span className="inline-flex items-center gap-1.5 font-semibold text-text">
          <Sigma className="h-3.5 w-3.5 text-project-solid" />
          Rumus Matematika (KaTeX)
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
                <span>Edit Rumus</span>
              </>
            )}
          </button>
        )}
      </div>

      {isEditing ? (
        <input
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') handleSave();
          }}
          className="w-full rounded-lg border border-border bg-bar px-2.5 py-2 font-mono text-xs text-text focus:border-project-accent focus:outline-none"
          placeholder="Tulis ekspresi LaTeX..."
        />
      ) : error ? (
        <div className="rounded-lg border border-danger/30 bg-danger/10 p-2 text-xs text-danger">
          {error}
        </div>
      ) : (
        <div
          className="overflow-x-auto py-1 text-center text-text"
          dangerouslySetInnerHTML={{ __html: html }}
        />
      )}
    </NodeViewWrapper>
  );
};

export const MathExtension = Node.create({
  name: 'mathBlock',
  group: 'block',
  atom: true,

  addAttributes() {
    return {
      formula: {
        default: DEFAULT_FORMULA,
        parseHTML: (el) => el.getAttribute('data-formula') || el.textContent || DEFAULT_FORMULA,
        renderHTML: (attrs) => ({ 'data-formula': attrs.formula })
      }
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-type="math-block"]' }];
  },

  renderHTML({ HTMLAttributes, node }) {
    return ['div', mergeAttributes(HTMLAttributes, { 'data-type': 'math-block' }), node.attrs.formula || ''];
  },

  addNodeView() {
    return ReactNodeViewRenderer(MathNodeView);
  }
});
