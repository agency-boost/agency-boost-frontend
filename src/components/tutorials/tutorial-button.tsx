'use client';

import dynamic from 'next/dynamic';
import { useState } from 'react';
import { useMessages } from '@/i18n/language-provider';
import { tutorialMessages } from '@/i18n/messages/tutorials';
import { cn } from '@/lib/cn';
import type { TutorialCode } from '@/lib/tutorials';
import { useTutorials } from './use-tutorials';

const TutorialPlayer = dynamic(() => import('./tutorial-player').then((m) => m.TutorialPlayer), { ssr: false });

/**
 * **A feature page's *▶ Cara …*** (the prototype's flow D: *"Halaman fitur punya tombolnya sendiri"*): the same video as
 * Home's card and the *Panduan* page. Drawn only for a reader the video is offered to.
 */
export function TutorialButton({ code, className }: { code: TutorialCode; className?: string }) {
  const t = useMessages(tutorialMessages);
  const { list } = useTutorials();
  const [open, setOpen] = useState(false);
  if (!list.some((x) => x.code === code)) return null;
  return (
    <>
      <button
        type="button"
        data-tutorial-button={code}
        onClick={() => setOpen(true)}
        className={cn(
          'inline-flex min-h-11 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-pill border border-primary bg-card px-3.5',
          'text-base font-semibold text-primary-ink hover:bg-primary/10 lg:min-h-9',
          className,
        )}
      >
        <span aria-hidden="true" className="text-xs">▶</span>
        {t.how[code]}
      </button>
      {open && <TutorialPlayer code={code} onClose={() => setOpen(false)} />}
    </>
  );
}
