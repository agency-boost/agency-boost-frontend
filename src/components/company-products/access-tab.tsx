'use client';

import { useCallback, useEffect, useId, useMemo, useState } from 'react';
import { EmptyState } from '@/components/ui/empty-state';
import { Button, ErrorBanner, TextInput } from '@/components/ui/field';
import { LineIcon } from '@/components/ui/line-icon';
import { Modal } from '@/components/ui/modal';
import { SkeletonCards } from '@/components/ui/skeleton';
import { Toast, useToast } from '@/components/ui/toast';
import { useMessages } from '@/i18n/language-provider';
import { companyProductsMessages } from '@/i18n/messages/company-products';
import { readTenantAdmins, type PlatformAdminRow } from '@/lib/admin';
import { toDisplayError, type ApiError } from '@/lib/api-client';
import {
  readProductDataGrants, revokeProductDataGrant, setProductDataGrant, type ProductDataGrantRow,
} from '@/lib/product-data-grants';

/**
 * ***Akses*** (P19.37-T1 AC-4; ADR-0296 §9; R7; the stop motion's C frame 9): who holds *Kelola data produk* for this
 * company — NAME, role, KPM, ✕ — and ***Beri akses***, which picks a KPM Owner or Admin and adds this company to their
 * grant. ✕ takes this company off it (the whole grant when it was the only one). **ADR-0260's grants, through its own
 * routes** (`/admin/product-data-grants`), so every change is audited `product_data_grant.*` with who and when, and a
 * granted user sees this page for the companies ticked only. The Super Admin's; the API refuses anybody else.
 */
export function AccessTab({ companyId, companyName }: { companyId: string; companyName: string }) {
  const t = useMessages(companyProductsMessages).access;
  const retry = useMessages(companyProductsMessages).retry;
  const [grants, setGrants] = useState<ProductDataGrantRow[] | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [giving, setGiving] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const { toast, show } = useToast();

  const load = useCallback(async () => {
    try {
      setGrants(await readProductDataGrants());
      setError(null);
    } catch (err) {
      setError(toDisplayError(err));
    }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const here = (grants ?? []).filter((g) => g.companies.some((c) => c.companyId === companyId));

  async function remove(grant: ProductDataGrantRow) {
    setBusy(grant.userId);
    try {
      const rest = grant.companies.map((c) => c.companyId).filter((id) => id !== companyId);
      if (rest.length === 0) await revokeProductDataGrant(grant.userId);
      else await setProductDataGrant(grant.userId, rest);
      show(t.removed({ name: grant.fullName }));
      await load();
    } catch (err) {
      setError(toDisplayError(err));
    } finally {
      setBusy(null);
    }
  }

  async function give(person: PlatformAdminRow) {
    const current = (grants ?? []).find((g) => g.userId === person.userId);
    const ids = [...new Set([...(current?.companies.map((c) => c.companyId) ?? []), companyId])];
    await setProductDataGrant(person.userId, ids);
    setGiving(false);
    show(t.given({ name: person.fullName }));
    await load();
  }

  return (
    <div className="max-w-2xl rounded-lg bg-card p-4">
      <h3 className="mb-2 font-bold text-navy">{t.title({ company: companyName })}</h3>
      {error && (
        <div className="mb-3 flex flex-col gap-2">
          <ErrorBanner {...error} />
          <Button variant="secondary" className="self-start" onClick={() => { void load(); }}>{retry}</Button>
        </div>
      )}
      {!grants && !error && <SkeletonCards count={2} label={t.loading} />}
      {grants && here.length === 0 && <EmptyState title={t.empty} />}
      {here.length > 0 && (
        <ul className="[&>li+li]:border-t [&>li+li]:border-divider">
          {here.map((g) => (
            <li key={g.userId} data-grant={g.userId} className="flex min-h-14 items-center gap-3 py-2">
              <span aria-hidden="true" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-pill bg-pill-grey text-sm font-bold text-navy">
                {initialsOf(g.fullName)}
              </span>
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate font-bold uppercase text-navy">{g.fullName}</span>
                <span className="truncate text-sm text-muted">
                  {t.line({ role: g.role ? t.role[g.role] : '', kpm: g.kpmLabel ?? '' })}
                </span>
              </span>
              <Button variant="icon" aria-label={t.remove({ name: g.fullName })} disabled={busy === g.userId} onClick={() => { void remove(g); }}>
                <LineIcon name="close" className="h-5 w-5" />
              </Button>
            </li>
          ))}
        </ul>
      )}
      <Button variant="secondary" className="mt-3 gap-1 max-md:w-full" onClick={() => setGiving(true)}>
        <LineIcon name="plus" className="h-4 w-4" />
        {t.give}
      </Button>
      {giving && (
        <GiveAccessDialog
          onClose={() => setGiving(false)}
          holders={new Set(here.map((g) => g.userId))}
          onPick={give}
        />
      )}
      <Toast toast={toast} />
    </div>
  );
}

function initialsOf(name: string): string {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase() ?? '').join('');
}

/** ***Beri akses***: the KPM Owners and Admins (*Kelola data produk* is only ever theirs, ADR-0260 §1), searched by name. */
function GiveAccessDialog({ onClose, holders, onPick }: {
  onClose: () => void;
  holders: ReadonlySet<string>;
  onPick: (person: PlatformAdminRow) => Promise<void>;
}) {
  const t = useMessages(companyProductsMessages).access;
  const searchId = useId();
  const [people, setPeople] = useState<PlatformAdminRow[] | null>(null);
  const [query, setQuery] = useState('');
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let live = true;
    readTenantAdmins()
      .then((rows) => { if (live) setPeople(rows); })
      .catch((err) => { if (live) setError(toDisplayError(err)); });
    return () => { live = false; };
  }, []);

  // One row a person: the first of their offices, and nobody who holds it here already.
  const shown = useMemo(() => {
    const seen = new Set<string>();
    const needle = query.trim().toLowerCase();
    return (people ?? []).filter((p) => {
      if (seen.has(p.userId) || holders.has(p.userId)) return false;
      seen.add(p.userId);
      return needle === '' || p.fullName.toLowerCase().includes(needle);
    });
  }, [people, query, holders]);

  async function pick(person: PlatformAdminRow) {
    setBusy(true);
    try {
      await onPick(person);
    } catch (err) {
      setError(toDisplayError(err));
      setBusy(false);
    }
  }

  return (
    <Modal open title={t.dialogTitle} placement="responsive" handle closeLabel={t.close} onClose={onClose}>
      <div className="flex flex-col gap-3">
        {error && <ErrorBanner {...error} />}
        <TextInput id={searchId} aria-label={t.search} placeholder={t.search} value={query} onChange={(e) => setQuery(e.target.value)} />
        {!people && !error && <SkeletonCards count={3} label={t.loading} />}
        {people && shown.length === 0 && <p className="text-md text-muted">{t.nobody}</p>}
        <ul className="max-h-80 overflow-y-auto [&>li+li]:border-t [&>li+li]:border-divider">
          {shown.map((p) => (
            <li key={p.userId}>
              <button
                type="button"
                disabled={busy}
                aria-label={t.pick({ name: p.fullName })}
                onClick={() => { void pick(p); }}
                className="flex min-h-14 w-full items-center gap-3 py-2 text-left hover:bg-hover-row"
              >
                <span aria-hidden="true" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-pill bg-pill-grey text-sm font-bold text-navy">
                  {p.initials}
                </span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate font-bold uppercase text-navy">{p.fullName}</span>
                  <span className="truncate text-sm text-muted">
                    {t.line({ role: p.isOwner ? t.role.owner : t.role.admin, kpm: p.kpmLabel })}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </Modal>
  );
}
