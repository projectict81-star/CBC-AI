import { useEffect, useRef, useState } from 'react';
import { Camera, Loader2, Trash2, Upload } from 'lucide-react';
import { estimateDataUrlKb, processAvatarFile } from '../lib/avatarUpload';
import { isValidAvatarDataUrl } from '../shared/communityTypes';

export function AvatarUploadField({
  value,
  displayName,
  onChange,
  disabled = false,
  saving = false,
  label = 'Profile Photo',
  helperText = 'Choose a photo from your gallery or computer (JPG, PNG, WebP, or GIF). It will be cropped into a crisp square automatically.',
}: {
  value: string;
  displayName: string;
  onChange: (nextPhotoValue: string) => void | Promise<void>;
  disabled?: boolean;
  saving?: boolean;
  label?: string;
  helperText?: string;
}) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [processing, setProcessing] = useState(false);
  const [imgError, setImgError] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [localSuccess, setLocalSuccess] = useState<string | null>(null);

  useEffect(() => {
    setImgError(false);
  }, [value]);

  const busy = disabled || processing || saving;
  const initial = (displayName || 'C').trim().slice(0, 1).toUpperCase() || 'C';
  const showImage = Boolean(value) && !imgError;

  async function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    // Reset input so choosing the same file again still triggers onChange
    e.target.value = '';
    if (!file) return;

    setLocalError(null);
    setLocalSuccess(null);
    setProcessing(true);
    try {
      const dataUrl = await processAvatarFile(file);
      const kb = estimateDataUrlKb(dataUrl);
      await onChange(dataUrl);
      setLocalSuccess(`Photo ready (${kb} KB).`);
    } catch (err) {
      setLocalError(
        err instanceof Error ? err.message : 'Could not load that image. Please try another photo.'
      );
    } finally {
      setProcessing(false);
    }
  }

  async function handleRemove() {
    setLocalError(null);
    setLocalSuccess(null);
    try {
      await onChange('');
      setLocalSuccess('Photo removed.');
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Could not remove photo.');
    }
  }

  const isUploadedFile = value && isValidAvatarDataUrl(value);

  return (
    <div className="space-y-2">
      <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
        {label}
      </label>

      <div className="flex flex-wrap items-center gap-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 p-3.5">
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={busy}
          title="Choose photo from gallery or files"
          className="group relative h-16 w-16 rounded-full bg-[#0b1d36] text-white overflow-hidden flex items-center justify-center text-xl font-bold shrink-0 ring-2 ring-white dark:ring-slate-800 shadow-sm focus:outline-none focus:ring-[#0d6a45] disabled:opacity-60"
        >
          {showImage ? (
            <img
              src={value}
              alt=""
              onError={() => setImgError(true)}
              className="h-full w-full object-cover"
            />
          ) : (
            <span>{initial}</span>
          )}
          <span className="absolute inset-0 bg-black/45 opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 transition-opacity flex items-center justify-center">
            {processing || saving ? (
              <Loader2 className="h-5 w-5 text-white animate-spin" />
            ) : (
              <Camera className="h-5 w-5 text-white" />
            )}
          </span>
        </button>

        <div className="flex-1 min-w-[200px] space-y-2">
          <input
            ref={inputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif"
            onChange={(e) => void handleFileSelect(e)}
            className="hidden"
          />
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              disabled={busy}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0d6a45] text-white text-xs font-semibold hover:bg-[#0a5236] disabled:opacity-60"
            >
              {processing || saving ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Upload className="h-3.5 w-3.5" />
              )}
              <span>
                {processing
                  ? 'Optimizing...'
                  : saving
                  ? 'Saving...'
                  : showImage
                  ? 'Change Photo'
                  : 'Upload Photo'}
              </span>
            </button>

            {value && (
              <button
                type="button"
                onClick={() => void handleRemove()}
                disabled={busy}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-60"
              >
                <Trash2 className="h-3.5 w-3.5 text-red-600 dark:text-red-400" />
                <span>Remove</span>
              </button>
            )}
          </div>

          <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
            {helperText}
            {isUploadedFile ? ` · Optimized (${estimateDataUrlKb(value)} KB)` : ''}
          </p>
        </div>
      </div>

      {localError && (
        <p className="text-xs text-red-600 dark:text-red-400">{localError}</p>
      )}
      {localSuccess && !localError && (
        <p className="text-xs text-[#0d6a45] dark:text-emerald-400">{localSuccess}</p>
      )}
    </div>
  );
}
