import React, { useEffect, useRef, useState } from 'react';
import { AlertCircle, Check, Copy, Upload, Wand2, X } from 'lucide-react';
import type { Arrangement } from '../types/arrangement';
import { serializeArrangement, validateArrangementJson } from '../lib/arrangementValidation';

interface JsonModalProps {
  isOpen: boolean;
  arrangement: Arrangement;
  onClose: () => void;
  onApplyArrangement: (next: Arrangement) => void;
  onValidationError: (errorMessage: string) => void;
}

export const JsonModal: React.FC<JsonModalProps> = ({
  isOpen,
  arrangement,
  onClose,
  onApplyArrangement,
  onValidationError,
}) => {
  const [draft, setDraft] = useState('');
  const [inlineError, setInlineError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      setDraft(serializeArrangement(arrangement));
      setInlineError(null);
      setCopied(false);
    }
  }, [isOpen, arrangement]);

  if (!isOpen) return null;

  const handleApply = () => {
    const result = validateArrangementJson(draft);
    if (!result.ok) {
      setInlineError(result.error);
      onValidationError(result.error);
      return;
    }
    setInlineError(null);
    onApplyArrangement(result.data);
    onClose();
  };

  const handleFormat = () => {
    try {
      const parsed = JSON.parse(draft);
      setDraft(JSON.stringify(parsed, null, 2));
      setInlineError(null);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Invalid JSON syntax';
      setInlineError(`Cannot format: ${msg}`);
    }
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(draft);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard blocked in sandbox
    }
  };

  const handleUploadInsideModal = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      setDraft(text);
      const check = validateArrangementJson(text);
      if (!check.ok) {
        setInlineError(check.error);
        onValidationError(check.error);
      } else {
        setInlineError(null);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="json-modal-title"
    >
      <div className="flex max-h-[88vh] w-full max-w-3xl flex-col rounded-xl border border-zinc-800 bg-zinc-950 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-4 border-b border-zinc-800 px-5 py-4">
          <div>
            <h2 id="json-modal-title" className="font-display text-base font-semibold text-zinc-100">
              Arrangement JSON
            </h2>
            <p className="mt-0.5 text-xs text-zinc-400">
              Schema v1.0 · Paste or edit directly, validated strictly before applying
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close JSON modal"
            className="flex h-8 w-8 items-center justify-center rounded-md text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Utility Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800/80 bg-zinc-900/50 px-5 py-2.5">
          <div className="flex items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              onChange={handleUploadInsideModal}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex h-7 items-center gap-1.5 rounded-md border border-zinc-800 bg-zinc-950 px-2.5 text-xs font-medium text-zinc-300 hover:border-zinc-700 hover:text-zinc-100"
            >
              <Upload className="h-3.5 w-3.5 text-zinc-400" />
              <span>Load .json</span>
            </button>
            <button
              type="button"
              onClick={handleFormat}
              className="flex h-7 items-center gap-1.5 rounded-md border border-zinc-800 bg-zinc-950 px-2.5 text-xs font-medium text-zinc-300 hover:border-zinc-700 hover:text-zinc-100"
            >
              <Wand2 className="h-3.5 w-3.5 text-zinc-400" />
              <span>Format</span>
            </button>
            <button
              type="button"
              onClick={handleCopy}
              className="flex h-7 items-center gap-1.5 rounded-md border border-zinc-800 bg-zinc-950 px-2.5 text-xs font-medium text-zinc-300 hover:border-zinc-700 hover:text-zinc-100"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-amber-400" />
                  <span className="text-amber-300">Copied</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5 text-zinc-400" />
                  <span>Copy</span>
                </>
              )}
            </button>
          </div>

          <span className="font-mono text-[11px] text-zinc-500">
            Optional per bar: pattern, melody[], or exact polyphonic notes[]
          </span>
        </div>

        {/* Monospace JSON Editor */}
        <div className="flex-1 overflow-hidden p-5">
          <textarea
            value={draft}
            onChange={(e) => {
              setDraft(e.target.value);
              if (inlineError) setInlineError(null);
            }}
            spellCheck={false}
            aria-label="Arrangement JSON editor"
            className="h-[46vh] w-full resize-none rounded-lg border border-zinc-800 bg-zinc-900/90 p-4 font-mono text-xs leading-relaxed text-zinc-100 focus:border-amber-500/60 focus:outline-none"
          />

          {inlineError && (
            <div
              role="alert"
              className="mt-3 flex items-start gap-2.5 rounded-lg border border-red-500/40 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-300"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
              <span>{inlineError}</span>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2.5 border-t border-zinc-800 px-5 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="h-9 rounded-md border border-zinc-800 bg-zinc-900 px-4 text-xs font-medium text-zinc-300 hover:border-zinc-700 hover:text-zinc-100"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleApply}
            className="h-9 rounded-md bg-amber-500 px-4 text-xs font-semibold text-zinc-950 transition-colors hover:bg-amber-400"
          >
            Apply JSON
          </button>
        </div>
      </div>
    </div>
  );
};
