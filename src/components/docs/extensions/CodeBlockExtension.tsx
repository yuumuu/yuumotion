import React, { useState } from 'react';
import CodeBlockLowlight from '@tiptap/extension-code-block-lowlight';
import { NodeViewWrapper, NodeViewContent, ReactNodeViewRenderer, type NodeViewProps } from '@tiptap/react';
import { common, createLowlight } from 'lowlight';
import { Copy, Check, Moon, Sun } from '@phosphor-icons/react';
import { cn } from '../../../lib/cn';

const lowlight = createLowlight(common);

const LANGUAGES = [
  { value: '', label: 'Auto' },
  { value: 'typescript', label: 'TypeScript' },
  { value: 'javascript', label: 'JavaScript' },
  { value: 'tsx', label: 'TSX / JSX' },
  { value: 'python', label: 'Python' },
  { value: 'bash', label: 'Bash / Shell' },
  { value: 'sql', label: 'SQL' },
  { value: 'json', label: 'JSON' },
  { value: 'html', label: 'HTML' },
  { value: 'css', label: 'CSS' },
  { value: 'markdown', label: 'Markdown' }
];

const CodeBlockView: React.FC<NodeViewProps> = ({ node, updateAttributes, editor }) => {
  const language = (node.attrs.language as string) || '';
  const theme = (node.attrs.theme as 'dark' | 'light') || 'dark';
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(node.textContent || '');
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // Abaikan jika clipboard ditolak browser
    }
  };

  const isDark = theme === 'dark';

  return (
    <NodeViewWrapper
      className={cn(
        'my-3 overflow-hidden rounded-xl border transition-colors',
        isDark
          ? 'yuu-code-dark border-slate-800 bg-slate-950 text-slate-100'
          : 'yuu-code-light border-border bg-bar text-text'
      )}
    >
      <div
        contentEditable={false}
        className={cn(
          'flex items-center justify-between border-b px-3 py-1.5 text-[11px] select-none',
          isDark ? 'border-slate-800 bg-slate-900/80 text-slate-300' : 'border-border bg-surface/70 text-muted'
        )}
      >
        <select
          aria-label="Bahasa pemrograman"
          disabled={!editor.isEditable}
          value={language}
          onChange={(e) => updateAttributes({ language: e.target.value })}
          className={cn(
            'rounded-md border px-2 py-0.5 text-[11px] font-medium focus:outline-none cursor-pointer',
            isDark
              ? 'border-slate-700 bg-slate-800 text-slate-200'
              : 'border-border bg-surface text-text'
          )}
        >
          {LANGUAGES.map((lang) => (
            <option key={lang.value} value={lang.value}>
              {lang.label}
            </option>
          ))}
        </select>

        <div className="flex items-center gap-1.5">
          {editor.isEditable && (
            <button
              type="button"
              onClick={() => updateAttributes({ theme: isDark ? 'light' : 'dark' })}
              className={cn(
                'inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] cursor-pointer transition-colors',
                isDark ? 'hover:bg-slate-800 text-slate-300' : 'hover:bg-hover text-muted'
              )}
              title={isDark ? 'Ubah ke tema terang' : 'Ubah ke tema gelap'}
            >
              {isDark ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
              <span>{isDark ? 'Terang' : 'Gelap'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleCopy}
            className={cn(
              'inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium cursor-pointer transition-colors',
              isDark ? 'hover:bg-slate-800 text-slate-200' : 'hover:bg-hover text-text'
            )}
            title="Salin kode"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-400" />
                <span>Tersalin</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                <span>Salin</span>
              </>
            )}
          </button>
        </div>
      </div>

      <pre className="!m-0 !border-0 !rounded-none !bg-transparent px-4 py-3 text-xs leading-relaxed overflow-x-auto">
        <code className={language ? `language-${language}` : undefined}>
          <NodeViewContent />
        </code>
      </pre>
    </NodeViewWrapper>
  );
};

export const CodeBlockExtension = CodeBlockLowlight.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      theme: {
        default: 'dark',
        parseHTML: (el) => el.getAttribute('data-theme') || 'dark',
        renderHTML: (attrs) => ({ 'data-theme': attrs.theme || 'dark' })
      }
    };
  },

  addKeyboardShortcuts() {
    return {
      ...this.parent?.(),
      Tab: () => {
        if (!this.editor.isActive('codeBlock')) return false;
        return this.editor.commands.insertContent('  ');
      }
    };
  },

  addNodeView() {
    return ReactNodeViewRenderer(CodeBlockView);
  }
}).configure({
  lowlight
});
