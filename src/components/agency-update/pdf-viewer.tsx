'use client';

import { useEffect, useRef, useState } from 'react';
import { Skeleton } from '@/components/ui/skeleton';
import { useMessages } from '@/i18n/language-provider';
import { agencyUpdateMessages } from '@/i18n/messages/agency-update';
import { openPdf, type DrawnPage, type OpenedPdf } from '@/lib/pdf-pages';

/** The backing store's density over the screen's: twice the device's, at most three — sharp when pinched to zoom. */
const sharpness = () => Math.min(3, (typeof window === 'undefined' ? 1 : window.devicePixelRatio || 1) * 2);

/** A blob's bytes, wherever `Blob.arrayBuffer` is missing. */
const bytesOf = (file: Blob): Promise<ArrayBuffer> =>
  typeof file.arrayBuffer === 'function' ? file.arrayBuffer() : new Response(file).arrayBuffer();

/**
 * **The in-app PDF viewer** (P19.40-T1 AC-2; R9 *"Tap a post = the PDF opens in the in-app viewer"*; the stop motion's
 * `viewer`): each page of the very file the API served, drawn by `pdf.js` (`lib/pdf-pages.ts`, the proposal's own) at the
 * width of the screen and **in its own shape** — a flyer is not forced to A4 — on the viewer's grey ground. Each page is an
 * image named *Halaman n dari N*, with its words beside it for a screen reader (WCAG 1.1.1). Nothing here fetches: `file` is
 * the blob the page holds, the one *Unduh* saves. `onPages` tells the page how many there are (*PDF · 2 halaman*).
 */
export function PdfViewer({ file, onPages, onFailed }: { file: Blob; onPages: (n: number) => void; onFailed: () => void }) {
  const t = useMessages(agencyUpdateMessages);
  const box = useRef<HTMLDivElement>(null);
  const canvases = useRef<(HTMLCanvasElement | null)[]>([]);
  const [opened, setOpened] = useState<OpenedPdf | null>(null);
  const [drawn, setDrawn] = useState<DrawnPage[] | null>(null);
  const handlers = useRef({ onPages, onFailed });
  handlers.current = { onPages, onFailed };

  useEffect(() => {
    let live = true;
    let held: OpenedPdf | null = null;
    setOpened(null);
    setDrawn(null);
    bytesOf(file)
      .then(openPdf)
      .then((pdf) => {
        if (!live) return pdf.close();
        held = pdf;
        setOpened(pdf);
        handlers.current.onPages(pdf.pages);
      })
      .catch(() => { if (live) handlers.current.onFailed(); });
    return () => {
      live = false;
      held?.close();
    };
  }, [file]);

  useEffect(() => {
    if (!opened) return;
    let live = true;
    const width = box.current?.clientWidth || 360;
    (async () => {
      const pages: DrawnPage[] = [];
      for (let n = 1; n <= opened.pages; n += 1) {
        const canvas = canvases.current[n - 1];
        if (canvas) pages.push(await opened.draw(n, canvas, width, sharpness()));
      }
      if (live) setDrawn(pages);
    })().catch(() => { if (live) handlers.current.onFailed(); });
    return () => { live = false; };
  }, [opened]);

  const count = opened?.pages ?? 0;
  return (
    <div ref={box} data-agency-update-pages={count} role="group" aria-label={t.pages({ n: count })} className="flex flex-col gap-3">
      {!drawn && (
        <Skeleton label={t.pdfLoading}>
          <div className="aspect-[210/297] w-full rounded-md bg-card" />
        </Skeleton>
      )}
      {Array.from({ length: count }, (_, i) => (
        <figure key={i} className={drawn ? 'm-0' : 'sr-only'}>
          <canvas
            ref={(el) => { canvases.current[i] = el; }}
            role="img"
            aria-label={t.page({ n: i + 1, count })}
            style={drawn?.[i] ? { aspectRatio: `${drawn[i].cssWidth} / ${drawn[i].cssHeight}` } : undefined}
            className="block h-auto w-full rounded-md bg-card shadow-bar"
          />
          {drawn?.[i]?.text && <figcaption className="sr-only">{drawn[i].text}</figcaption>}
        </figure>
      ))}
    </div>
  );
}
