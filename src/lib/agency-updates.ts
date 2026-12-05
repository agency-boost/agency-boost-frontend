import { api, apiBlob } from './api-client';
import type { SignedUpload } from './signed-upload';

/**
 * ***Agency Update*** (P19.40-T1; ADR-0299; R9; UI-259 (26 Nov); `functional/agency-update.md`): a KPM's posts — a title
 * and exactly one PDF — to the whole KPM. Every rule is the server's: who may post, the seven days a post is new, which
 * post Home shows. Flat interfaces, read as `contract.spec.ts` reads the others.
 */

/** One post on the list: the title and *Baru* — no author, role or date (R9). */
export interface AgencyUpdateRow {
  updateId: string;
  title: string;
  isNew: boolean;
  canEdit: boolean;
  canDelete: boolean;
}

/** One post opened, for the viewer. */
export interface AgencyUpdateView extends AgencyUpdateRow {
  file: { name: string; bytes: number };
  postedOn: string;
}

/** What *Kirim* answers. */
export interface AgencyUpdatePosted extends AgencyUpdateView {
  recipientCount: number;
}

/** Home's card: the newest post while it is new, or `null`. */
export interface AgencyUpdateLatest {
  update: { updateId: string; title: string; postedOn: string } | null;
}

/** *Ke seluruh <KPM> · n orang*. */
export interface AgencyUpdateAudience {
  kpmName: string;
  recipients: number;
}

/** The one file type a post takes (R9: *"exactly 1 PDF"*); the server refuses anything else twice. */
export const AGENCY_UPDATE_PDF = 'application/pdf';

const id = (updateId: string) => encodeURIComponent(updateId);

export const readAgencyUpdates = () => api<AgencyUpdateRow[]>('/agency-updates');
export const readLatestAgencyUpdate = () => api<AgencyUpdateLatest>('/agency-updates/latest');
export const readAgencyUpdate = (updateId: string) => api<AgencyUpdateView>(`/agency-updates/${id(updateId)}`);
/** The PDF's bytes, through the API: the viewer draws them, *Unduh* saves the same blob. */
export const readAgencyUpdateFile = (updateId: string) => apiBlob(`/agency-updates/${id(updateId)}/file`);
export const readAgencyUpdateAudience = () => api<AgencyUpdateAudience>('/agency-updates/audience');
export const signAgencyUpdatePdf = (body: { filename: string; mimeType: string; bytes: number }) =>
  api<SignedUpload>('/agency-updates/uploads', { method: 'POST', body });
export const postAgencyUpdate = (body: { title: string; storageKey: string }) =>
  api<AgencyUpdatePosted>('/agency-updates', { method: 'POST', body });
export const changeAgencyUpdate = (updateId: string, body: { title?: string; storageKey?: string }) =>
  api<AgencyUpdateView>(`/agency-updates/${id(updateId)}`, { method: 'PATCH', body });
export const deleteAgencyUpdate = (updateId: string) =>
  api<{ updateId: string }>(`/agency-updates/${id(updateId)}`, { method: 'DELETE' });

/** A PDF, by its type or — where a desktop reports none — its name. */
export const isPdfFile = (file: File) => file.type === AGENCY_UPDATE_PDF || (file.type === '' && /\.pdf$/i.test(file.name));

/**
 * **WhatsApp's share** (R9 *"Unduh and WhatsApp share"*; OD-359: AgencyBoost sends nothing): the phone's own share sheet
 * with the PDF itself where it can carry a file, else WhatsApp's chat picker with the title and the link to the post in
 * the app — which opens for a member of the KPM, signed in, and for nobody else.
 */
export async function shareAgencyUpdate(file: Blob | null, title: string, fileName: string, link: string): Promise<'shared' | 'whatsapp'> {
  if (file && typeof navigator !== 'undefined' && typeof navigator.canShare === 'function' && typeof File !== 'undefined') {
    const shared = new File([file], fileName, { type: AGENCY_UPDATE_PDF });
    if (navigator.canShare({ files: [shared] })) {
      try {
        await navigator.share({ files: [shared], title });
        return 'shared';
      } catch {
        // Cancelled, or refused: WhatsApp's own link below.
      }
    }
  }
  window.open(`https://wa.me/?text=${encodeURIComponent(`${title}\n${link}`)}`, '_blank', 'noopener');
  return 'whatsapp';
}
