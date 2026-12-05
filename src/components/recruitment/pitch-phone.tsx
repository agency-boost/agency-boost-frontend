'use client';

import { PlanIcon } from '@/components/plan/plan-icons';
import { usePitchOpen } from '@/components/recruitment/pitch-open';
import { ErrorBanner } from '@/components/ui/field';
import { useFigureLanguage, useMessages } from '@/i18n/language-provider';
import { recruitmentPitchMessages } from '@/i18n/messages/recruitment-pitch';
import { cn } from '@/lib/cn';
import { formatShortDay } from '@/lib/format';
import { isHtmlDocument } from '@/lib/html-document';
import type { PitchMaterialsView, PitchSlot } from '@/lib/recruitment-pitch';

/**
 * **Pitch Materials on a phone** (UI V1, UI-107; `attack-plan-mobile` 6; Mobile only, the agents' tab): since P19.33-T5
 * (UI-234) one list of all six, equal — the ring, its line and the *Wajib* / *Opsional* groups gone — one row per document: a file glyph, the document's English name as the app
 * names it (the server's title, UI-107), then the file's name and day with a small *Lihat*, or *Belum diunggah*.
 *
 * **No state pills** (the owner: there is no *Terunggah* or *Perlu konfirmasi* to an agent) and no file size (*< 1 KB*
 * dropped). **The ring counts the required documents with a file** (*2/4 = required materials uploaded*), so a document
 * whose checklist the office has not finished counts as uploaded here; the server's own summary, which counts it as
 * not yet done, still draws the banner from 768px and the office's page. *Lihat* opens the PDF as the card's *Lihat
 * PDF* does: a link signed on the tap, in a new tab.
 */
export function PhonePitch({ view }: { view: PitchMaterialsView }) {
  const t = useMessages(recruitmentPitchMessages);
  /*
   * **All six equal** (P19.33-T5 AC-3; UI-234 of 24 November, mockup M): one list in the office's order — no ring, no
   * *Recruitment Pitch belum lengkap · n belum ada* line, no *Wajib* and *Opsional* groups.
   */
  return (
    <div data-layout="phone-pitch">
      <ul aria-label={t.allMaterials} className="m-0 mt-3 list-none overflow-hidden rounded-lg bg-card p-0">
        {view.slots.map((slot) => <Row key={slot.slot} slot={slot} />)}
      </ul>
    </div>
  );
}

function Row({ slot }: { slot: PitchSlot }) {
  const t = useMessages(recruitmentPitchMessages);
  const figures = useFigureLanguage();
  // A link, a page, a download or a file in a tab, by what the material is (P19.21-T3 AC-6, ADR-0274).
  const opener = usePitchOpen(slot);
  const { opening, error } = opener;
  const html = isHtmlDocument(slot.file?.mimeType);
  const has = slot.file !== null || !!slot.link;
  const open = opener.open;

  return (
    <li className="border-t border-divider px-3 py-2 first:border-t-0" data-slot={slot.slot}>
      <div className="flex min-h-11 items-center gap-2.5">
        <span
          aria-hidden="true"
          className={cn(
            'flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px]',
            has ? 'bg-pill-red text-pill-red-ink' : 'bg-pill-grey text-signal-grey',
          )}
        >
          <PlanIcon name={has ? 'file' : 'fileOff'} className="h-[1.125rem] w-[1.125rem]" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="m-0 text-md font-bold text-ink">{slot.title}</p>
          <p className="m-0 mt-0.5 truncate text-sm text-muted">
            {slot.link
              ? t.linkLine({ day: formatShortDay(slot.link.addedOn, { year: true }, figures) })
              : slot.file
                ? `${slot.file.name} · ${formatShortDay(slot.file.uploadedOn, { year: true }, figures)}`
                : t.noFile}
          </p>
        </div>
        {has && (
          <button
            type="button"
            onClick={() => void open()}
            aria-label={opener.kind === 'link' ? t.openLinkName({ title: slot.title })
              : opener.kind === 'download' ? t.downloadName({ title: slot.title })
                : html ? t.viewPageName({ title: slot.title }) : t.viewName({ title: slot.title })}
            aria-disabled={opening || undefined}
            className="relative flex h-[2.125rem] shrink-0 items-center rounded-pill border-[1.5px] border-hairline px-3 text-base font-bold text-navy after:absolute after:-inset-y-[5px] after:inset-x-0 after:content-['']"
          >
            {opening ? t.opening : t.view}
          </button>
        )}
      </div>
      {error && <div className="mt-2"><ErrorBanner {...error} /></div>}
      {opener.dialog}
    </li>
  );
}
