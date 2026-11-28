import React from 'react';
import { NotionPage } from '../../types/board';
import { TipTapEditor } from './TipTapEditor';
import { Globe, ArrowLeft, Clock } from '@phosphor-icons/react';
import { Button } from '../ui';

interface PublicPageShareViewProps {
  page: NotionPage;
  onExitShare: () => void;
}

export const PublicPageShareView: React.FC<PublicPageShareViewProps> = ({
  page,
  onExitShare
}) => {
  return (
    <div className="flex min-h-screen w-full flex-col bg-bg text-text">
      <header className="sticky top-0 z-20 flex h-14 items-center justify-between border-b border-border bg-bar/90 px-4 sm:px-6 backdrop-blur-md">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="inline-flex items-center gap-1.5 rounded-lg bg-project-soft px-2.5 py-1 text-[11px] font-semibold text-project-solid shrink-0">
            <Globe className="h-3.5 w-3.5" />
            <span>Dokumen Publik</span>
          </span>
          <h1 className="truncate font-display text-sm font-bold text-text">
            {page.title || 'Untitled Document'}
          </h1>
        </div>
        <Button
          type="button"
          variant="secondary"
          size="xs"
          onClick={onExitShare}
          leftIcon={<ArrowLeft className="h-3.5 w-3.5" />}
        >
          Kembali ke Yuumotion
        </Button>
      </header>

      <main className="flex-1 overflow-y-auto">
        {page.coverImage && (
          <div className="h-44 w-full border-b border-border bg-bar overflow-hidden">
            {page.coverImage.startsWith('linear-gradient') || page.coverImage.startsWith('#') ? (
              <div style={{ background: page.coverImage }} className="h-full w-full" />
            ) : (
              <img src={page.coverImage} alt="Cover" className="h-full w-full object-cover" />
            )}
          </div>
        )}

        <div className="mx-auto max-w-[740px] px-5 py-8 space-y-6">
          <div>
            <h2 className="font-display text-[32px] font-bold tracking-tight text-text">
              {page.title || 'Untitled Document'}
            </h2>
            <div className="mt-2 flex items-center gap-2 text-xs text-muted tabular-nums">
              <Clock className="h-3.5 w-3.5" />
              <span>Diperbarui {new Date(page.updatedAt).toLocaleDateString('id-ID')}</span>
            </div>
          </div>

          <TipTapEditor
            content={page.contentHtml}
            editable={false}
            variant="notion"
            onChange={() => {}}
          />
        </div>
      </main>
    </div>
  );
};
