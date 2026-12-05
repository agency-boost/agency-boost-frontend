'use client';

import { useId, useRef, useState, type ClipboardEvent } from 'react';
import { ErrorBanner } from '@/components/ui/field';
import { LineIcon } from '@/components/ui/line-icon';
import { useFigureLanguage, useMessages } from '@/i18n/language-provider';
import { settingsCampaignsMessages } from '@/i18n/messages/settings-campaigns';
import { toDisplayError, type ApiError } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { formatNumber } from '@/lib/format';
import { signedUploadForm } from '@/lib/signed-upload';
import {
  CAMPAIGN_PICTURE_MAX_BYTES, CAMPAIGN_PICTURE_TYPES, requestCampaignPosterUpload,
} from '@/lib/tenant-config';

/** The picture a form holds: the uploaded key a save names, and what the preview draws. */
export interface CampaignPicture {
  /** The storage key of a picture uploaded in this form, which the save sends as `poster.image`. */
  key: string | null;
  /** What the preview shows: a local `blob:` link for one just uploaded, the server's signed link for a stored one. */
  previewUrl: string | null;
}

const refusal = (code: string, message: string): ApiError => ({ code, message, requestId: '' });

/**
 * ***Gambar · opsional*** (P19.33-T4; UI-227 of 24 November, mockup H; ADR-0292 §7): **the picture in place of the emoji
 * and the colour**. A dashed tile — *Tempel atau unggah gambar · Ctrl+V / tahan lalu Tempel* — takes a picture pasted
 * into it (a screenshot, a phone's long-press *Tempel*) or chosen with the picker it opens; the bytes go straight to the
 * office's storage on the server's signature, and the form holds the key. Once there, the picture fills the tile with
 * *Ganti* at its corner and an ✕ that takes it off. A PNG, a JPEG or a WebP of at most 5 MB, refused here by name before
 * anything is sent — the server checks again.
 */
export function CampaignPictureField({
  value, onChange, disabled, title,
}: {
  value: CampaignPicture;
  onChange: (next: CampaignPicture) => void;
  disabled?: boolean;
  /** The campaign's title, for the picture's alternative text. */
  title: string;
}) {
  const t = useMessages(settingsCampaignsMessages);
  const figures = useFigureLanguage();
  const input = useRef<HTMLInputElement>(null);
  const hintId = useId();
  const [sending, setSending] = useState<string | null>(null);
  const [error, setError] = useState<ApiError | null>(null);

  const send = async (file: File | null | undefined) => {
    if (input.current) input.current.value = '';
    if (!file || disabled) return;
    setError(null);
    if (!CAMPAIGN_PICTURE_TYPES.includes(file.type)) {
      setError(refusal('ASSET_TYPE_NOT_ALLOWED', t.pictureNotImage({ name: file.name || 'clipboard' })));
      return;
    }
    if (file.size > CAMPAIGN_PICTURE_MAX_BYTES) {
      setError(refusal('ASSET_TOO_LARGE', t.pictureTooLarge({
        name: file.name || 'clipboard', max: formatNumber(CAMPAIGN_PICTURE_MAX_BYTES / 1024 / 1024, {}, figures),
      })));
      return;
    }
    const name = file.name || `picture.${file.type.split('/')[1]}`;
    setSending(name);
    try {
      const signed = await requestCampaignPosterUpload({ filename: name, mimeType: file.type, bytes: file.size });
      let sent: Response;
      try {
        sent = await fetch(signed.uploadUrl, { method: 'POST', body: signedUploadForm(signed, file) });
      } catch {
        sent = { ok: false } as Response;
      }
      if (!sent.ok) {
        setError(refusal('UPLOAD_FAILED', t.pictureSendFailed({ name })));
        return;
      }
      onChange({ key: signed.storageKey, previewUrl: typeof URL.createObjectURL === 'function' ? URL.createObjectURL(file) : null });
    } catch (err) {
      setError(toDisplayError(err));
    } finally {
      setSending(null);
    }
  };

  /** A picture pasted into the tile: the clipboard's first image, whatever else it holds. */
  const paste = (e: ClipboardEvent<HTMLElement>) => {
    const item = [...e.clipboardData.items].find((i) => i.kind === 'file' && i.type.startsWith('image/'));
    if (!item) return;
    e.preventDefault();
    void send(item.getAsFile());
  };

  const picker = (
    <input
      ref={input}
      type="file"
      accept={CAMPAIGN_PICTURE_TYPES.join(',')}
      className="sr-only"
      tabIndex={-1}
      aria-hidden="true"
      onChange={(e) => void send(e.target.files?.[0])}
    />
  );

  return (
    <div className="mt-3" data-campaign-picture="">
      <p className="mb-1 text-sm font-semibold text-navy">
        {t.picture} <em className="font-normal not-italic text-muted">{t.pictureOptional}</em>
      </p>
      {value.previewUrl ? (
        <div className="relative h-[7.5rem] overflow-hidden rounded-lg bg-secondary" onPaste={paste}>
          {/* eslint-disable-next-line @next/next/no-img-element -- a signed or local link, never optimised. */}
          <img src={value.previewUrl} alt={t.pictureAlt({ title })} className="h-full w-full object-cover" />
          <div className="absolute right-2 top-2 flex gap-1.5">
            <button
              type="button"
              disabled={disabled || sending !== null}
              onClick={() => input.current?.click()}
              className="min-h-9 rounded-pill bg-card px-3 text-sm font-semibold text-navy"
            >
              {t.pictureChange}
            </button>
            <button
              type="button"
              disabled={disabled || sending !== null}
              aria-label={t.pictureRemove}
              onClick={() => onChange({ key: null, previewUrl: null })}
              className="flex h-9 w-9 items-center justify-center rounded-pill bg-card text-navy"
            >
              <LineIcon name="close" className="h-4 w-4" />
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          disabled={disabled || sending !== null}
          aria-describedby={hintId}
          onClick={() => input.current?.click()}
          onPaste={paste}
          className={cn(
            'flex h-[7.5rem] w-full flex-col items-center justify-center gap-1 rounded-lg border-2 border-dashed border-line bg-base',
            'text-md text-muted',
          )}
        >
          <LineIcon name="photo" className="h-6 w-6 text-navy" />
          <b className="text-ink">{sending ? t.pictureUploading({ name: sending }) : t.pictureDrop}</b>
          <span id={hintId}>{t.pictureHow}</span>
        </button>
      )}
      {picker}
      {error && <div className="mt-2"><ErrorBanner {...error} /></div>}
    </div>
  );
}
