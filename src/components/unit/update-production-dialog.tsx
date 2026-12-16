'use client';

import { useRef, useState } from 'react';
import { Button, ErrorBanner, TextInput } from '@/components/ui/field';
import { Modal } from '@/components/ui/modal';
import { useFigureLanguage, useLanguage, useMessages } from '@/i18n/language-provider';
import { unitDashboardMessages } from '@/i18n/messages/unit-dashboard';
import { ApiRequestError, toDisplayError, type ApiError } from '@/lib/api-client';
import { moneyPrefix } from '@/lib/format';
import {
  dialogGroups, everyRow, inputsOf, prefill, productionChanges, regroup, rowName, updateUnitProduction,
  type ProductionCadence, type ProductionInputs, type UnitDashboardView,
} from '@/lib/unit-dashboard';

/**
 * *Update production* (the agent-app prototype at `:4679-4701`, `:7508-7555`; OD-137, ADR-0121): the month's APE achieved for
 * everybody on the roster, typed from the company report and saved together — and, beside it, **the year's, read-only**:
 * since P19.5-T2 (R4; ADR-0214 §10) a year to date is the sum of the months, and the server refuses one typed.
 *
 * **Each changed cell is a correction of the month table**, written under the reader's name through the
 * same function the month table's own correction uses, and seen by every screen that reads production.
 * So: prefilled with what the month table holds, blank where it holds nothing; whole rupiah typed, minor
 * units sent; **only the cells that changed are sent**, and an emptied box is left as it was — a leader
 * cannot clear a figure (ADR-0051). The toast counts the rows that changed, not every row (a Fix of
 * `:7554`).
 *
 * **A refusal stays in the dialog with what was typed** — a locked month or a revision somebody else
 * moved (409), a figure out of bounds (422) — and the box it names is marked. A stale revision reads the
 * dashboard again behind the dialog, so the next *Save all* is pinned to the new one; only what was typed
 * here is sent, so nobody else's figure is overwritten by a box nobody touched.
 *
 * **Its words are the catalogue's** (`messages/unit-dashboard.ts`, P18.10-T4); the money's mark in each heading is the
 * figures' (`moneyPrefix`), as the boxes beneath it are prefixed (P18.10-T3 AC-3).
 */
export function UpdateProductionDialog({
  view, onClose, onSaved, onStale,
}: {
  view: UnitDashboardView;
  onClose: () => void;
  /** Saved: how many rows changed, for the toast. */
  onSaved: (updated: number) => void;
  /** The month moved on somewhere else: read the dashboard again for its new revision. */
  onStale: () => void;
}) {
  const figures = useFigureLanguage();
  const language = useLanguage();
  const words = useMessages(unitDashboardMessages);
  const t = words.prototype;
  // What the dialog opened on: its groups, and the figures each box was prefilled with.
  const [opened] = useState(() => ({ groups: dialogGroups(view, language), rows: everyRow(view) }));
  const [inputs, setInputs] = useState<ProductionInputs>(() => inputsOf(opened.rows, figures));
  const [error, setError] = useState<ApiError | null>(null);
  const [saving, setSaving] = useState(false);
  /** The first box, which takes the focus as the dialog opens: the ✕ comes before it in the page. */
  const firstInput = useRef<HTMLElement | null>(null);
  const holdFirst = (cell: HTMLTableCellElement | null) => {
    if (cell) firstInput.current = cell.querySelector('input');
  };

  const type = (membershipId: string, cadence: ProductionCadence, typed: string) =>
    setInputs((current) => ({ ...current, [membershipId]: { ...current[membershipId], [cadence]: regroup(typed, figures) } }));

  /** The box a 422 names (`details.membershipId`), marked until the next save: this month's, the only one typed. */
  const refused = error?.details && typeof error.details.membershipId === 'string'
    ? { membershipId: error.details.membershipId }
    : null;

  async function save() {
    const rows = productionChanges(opened.rows, inputs);
    if (rows.length === 0) {
      onSaved(0);
      return;
    }
    setSaving(true);
    setError(null);
    try {
      // The unit on screen, when it is not the reader's own: the server refuses the office's read-only view (P19.3-T3 AC-3).
      const unit = view.head.isReader ? {} : { for: view.head.membershipId };
      const result = await updateUnitProduction({ month: view.production.month, revision: view.production.revision, ...unit, rows });
      onSaved(result.updated);
    } catch (err) {
      const shown = toDisplayError(err);
      setError(shown);
      // A month that moved, or was locked, while the dialog was open: re-read what is behind it, so the
      // next save carries the new revision and the button takes the lock's state once the dialog closes.
      if (err instanceof ApiRequestError && (shown.code === 'VERSION_CONFLICT' || shown.code === 'UPLOAD_MONTH_LOCKED')) onStale();
    } finally {
      setSaving(false);
    }
  }

  // The headings name the money as the boxes beneath them are prefixed: *Rp*, *IDR*.
  const unit = moneyPrefix(figures);
  const month = t.dialogMonth({ unit });
  const year = t.dialogYear({ unit });
  let first = true;
  return (
    <Modal
      open
      title={t.updateProduction}
      description={t.dialogHint}
      onClose={onClose}
      initialFocus={firstInput}
      className="relative max-w-[560px]"
      footer={(
        // `.bulk-modal-footer` (`:1638`): *Cancel* and *Save all*, at its end — held there as the table scrolls.
        <div className="flex justify-end gap-2.5">
          <Button variant="secondary" onClick={onClose}>{t.cancel}</Button>
          <Button onClick={() => void save()} disabled={saving}>
            {saving ? words.own.saving : t.saveAll}
          </Button>
        </div>
      )}
      eyebrow={(
        // `.bulk-close` (`:4686`): ✕ at the header's end, named *Close*.
        <Button
          variant="icon"
          aria-label={t.close}
          onClick={onClose}
          className="absolute right-4 top-4"
        >
          <span aria-hidden="true">✕</span>
        </Button>
      )}
    >
      <div className="-mx-6 max-h-[55vh] overflow-auto border-y border-hairline">
        <table className="relative w-full min-w-[440px] border-collapse text-left">
          <thead>
            <tr>
              {[t.dialogName, month, year].map((name) => (
                <th
                  key={name}
                  scope="col"
                  className="sticky top-0 z-[1] border-b border-hairline bg-card px-[22px] py-2.5 text-2xs font-bold uppercase tracking-wide text-muted"
                >
                  {name}
                </th>
              ))}
            </tr>
          </thead>
          {opened.groups.map((group) => (
            <tbody key={group.label}>
              <tr>
                <th
                  scope="rowgroup"
                  colSpan={3}
                  className="border-b border-hairline bg-secondary/[0.04] px-[22px] py-2 text-left text-sm font-bold text-navy"
                >
                  {group.label}
                </th>
              </tr>
              {group.rows.map(({ row, indent }) => {
                const name = rowName(row, language);
                const boxes = inputs[row.membershipId];
                return (
                  <tr key={row.membershipId} className="border-b border-hairline">
                    <th scope="row" className="px-[22px] py-2 text-left font-normal">
                      <span className="text-base font-semibold text-navy" style={indent ? { paddingLeft: indent * 18 } : undefined}>
                        {name}
                      </span>
                    </th>
                    {(() => {
                      const ref = first ? holdFirst : undefined;
                      first = false;
                      return (
                        <td ref={ref} className="px-[22px] py-2">
                          <TextInput
                            prefix={unit}
                            type="text"
                            inputMode="numeric"
                            autoComplete="off"
                            aria-label={`${month}, ${name}`}
                            value={boxes?.monthly ?? ''}
                            onChange={(e) => type(row.membershipId, 'monthly', e.target.value)}
                            invalid={refused?.membershipId === row.membershipId}
                            className="h-9 w-full"
                          />
                        </td>
                      );
                    })()}
                    {/*
                      * **The year, read-only** (P19.5-T2; R4, ADR-0214 §10): the sum of the months the office holds, which
                      * the server calculates and refuses to be sent. It follows the month once the dashboard reads again.
                      */}
                    <td data-year-read-only="" className="whitespace-nowrap px-[22px] py-2 text-right text-base font-semibold text-muted">
                      {/* Grouped as the boxes are, under the heading that names its money: `620,000,000` (IDR). */}
                      {prefill(row.production.ytd, figures) || '—'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          ))}
        </table>
      </div>

      {error && <div className="mt-4"><ErrorBanner {...error} /></div>}
    </Modal>
  );
}
