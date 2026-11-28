import React, { useState } from 'react';
import { Node, mergeAttributes } from '@tiptap/core';
import { NodeViewWrapper, NodeViewContent, ReactNodeViewRenderer, type NodeViewProps } from '@tiptap/react';
import { cn } from '../../../lib/cn';

export type CalloutType = 'info' | 'tips' | 'warning' | 'danger';

const DEFAULT_ICONS: Record<CalloutType, string> = {
  info: 'ℹ️',
  tips: '💡',
  warning: '⚠️',
  danger: '🚨'
};

const PRESET_CALLOUT_ICONS = ['ℹ️', '💡', '⚠️', '🚨', '📌', '✅', '🔥', '📝', '🚀', '💬'];

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    callout: {
      setCallout: (attrs?: { calloutType?: CalloutType; icon?: string }) => ReturnType;
      toggleCallout: (attrs?: { calloutType?: CalloutType; icon?: string }) => ReturnType;
    };
  }
}

const CalloutNodeView: React.FC<NodeViewProps> = ({ node, updateAttributes, editor }) => {
  const calloutType = (node.attrs.calloutType as CalloutType) || 'info';
  const icon = (node.attrs.icon as string) || DEFAULT_ICONS[calloutType] || 'ℹ️';
  const [showPicker, setShowPicker] = useState(false);

  return (
    <NodeViewWrapper
      data-type="callout"
      data-callout-type={calloutType}
      className="group/callout relative my-2.5 flex items-start gap-2.5 rounded-xl border px-3 py-2"
    >
      <div className="relative shrink-0 pt-0.5 select-none" contentEditable={false}>
        <button
          type="button"
          onClick={() => editor.isEditable && setShowPicker((v) => !v)}
          title={editor.isEditable ? 'Ganti ikon atau warna callout' : undefined}
          className={cn(
            'flex h-6 w-6 items-center justify-center rounded-lg text-sm transition-colors',
            editor.isEditable ? 'hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer' : 'cursor-default'
          )}
        >
          {icon}
        </button>

        {showPicker && editor.isEditable && (
          <div className="absolute left-0 top-7 z-40 w-52 rounded-xl border border-border bg-surface p-2 shadow-card-hover space-y-2">
            <div className="flex flex-wrap gap-1">
              {PRESET_CALLOUT_ICONS.map((em) => (
                <button
                  key={em}
                  type="button"
                  onClick={() => {
                    updateAttributes({ icon: em });
                    setShowPicker(false);
                  }}
                  className="flex h-7 w-7 items-center justify-center rounded-lg text-sm hover:bg-hover cursor-pointer"
                >
                  {em}
                </button>
              ))}
            </div>
            <div className="flex gap-1 border-t border-border pt-1.5 text-[10px]">
              {(['info', 'tips', 'warning', 'danger'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => {
                    updateAttributes({ calloutType: t });
                    setShowPicker(false);
                  }}
                  className={cn(
                    'flex-1 rounded-md py-1 capitalize font-medium cursor-pointer',
                    calloutType === t ? 'bg-project-soft text-project-solid' : 'text-muted hover:bg-hover'
                  )}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      <NodeViewContent className="min-w-0 flex-1 [&>p:first-child]:mt-0 [&>p:last-child]:mb-0" />
    </NodeViewWrapper>
  );
};

export const CalloutExtension = Node.create({
  name: 'callout',
  group: 'block',
  content: 'block+',
  defining: true,

  addAttributes() {
    return {
      calloutType: {
        default: 'info' as CalloutType,
        parseHTML: (element) => (element.getAttribute('data-callout-type') as CalloutType) || 'info',
        renderHTML: (attributes) => ({
          'data-callout-type': attributes.calloutType || 'info'
        })
      },
      icon: {
        default: 'ℹ️',
        parseHTML: (element) => element.getAttribute('data-icon') || 'ℹ️',
        renderHTML: (attributes) => ({
          'data-icon': attributes.icon || 'ℹ️'
        })
      }
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-type="callout"]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return ['div', mergeAttributes(HTMLAttributes, { 'data-type': 'callout' }), 0];
  },

  addNodeView() {
    return ReactNodeViewRenderer(CalloutNodeView);
  },

  addCommands() {
    return {
      setCallout:
        (attrs) =>
        ({ commands }) => {
          return commands.wrapIn(this.name, attrs);
        },
      toggleCallout:
        (attrs) =>
        ({ commands }) => {
          return commands.toggleWrap(this.name, attrs);
        }
    };
  }
});
