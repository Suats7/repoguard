import { useEffect, useRef, useState } from 'react';
import { Eye, EyeOff, KeyRound, Laptop, Moon, ShieldCheck, Sun, Trash2, X } from 'lucide-react';
import type {
  ColorSchemePreference,
  GeminiModelId,
  RepoGuardSettings,
} from '../types.ts';
import {
  applySchemeToMeta,
  getStoredSchemePreference,
  getSystemScheme,
} from '../services/themeService.ts';

declare module 'react' {
  interface DialogHTMLAttributes<T> {
    closedby?: 'any' | 'closerequest' | 'none';
  }
}

interface SettingsDialogProps {
  open: boolean;
  onClose: () => void;
  settings: RepoGuardSettings;
  onSaveSettings: (next: RepoGuardSettings) => void;
  onSchemeChange?: (pref: ColorSchemePreference) => void;
}

export function SettingsDialog({
  open,
  onClose,
  settings,
  onSaveSettings,
  onSchemeChange,
}: SettingsDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [githubToken, setGithubToken] = useState(settings.githubToken);
  const [geminiApiKey, setGeminiApiKey] = useState(settings.geminiApiKey);
  const [geminiModel, setGeminiModel] = useState<GeminiModelId>(settings.geminiModel);
  const [schemePref, setSchemePref] = useState<ColorSchemePreference>(
    getStoredSchemePreference()
  );
  const [systemScheme, setSystemScheme] = useState<'light' | 'dark'>(getSystemScheme());
  const [showGithubToken, setShowGithubToken] = useState(false);
  const [showGeminiKey, setShowGeminiKey] = useState(false);

  // Live listener for OS prefers-color-scheme changes (read-only display; never mutates stored override)
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') {
      return;
    }
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const handleChange = () => {
      setSystemScheme(mq.matches ? 'dark' : 'light');
    };
    mq.addEventListener('change', handleChange);
    return () => mq.removeEventListener('change', handleChange);
  }, []);

  // Open/close native modal dialog via showModal() / close()
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) {
      return;
    }

    if (open && !dialog.open) {
      setGithubToken(settings.githubToken);
      setGeminiApiKey(settings.geminiApiKey);
      setGeminiModel(settings.geminiModel);
      setSchemePref(getStoredSchemePreference());
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open, settings]);

  // Progressive-enhancement fallback for Safari when `closedby` is unsupported
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || 'closedBy' in HTMLDialogElement.prototype) {
      return;
    }

    const isOutside = (e: PointerEvent) => {
      const r = dialog.getBoundingClientRect();
      return (
        e.clientX < r.left ||
        e.clientX > r.right ||
        e.clientY < r.top ||
        e.clientY > r.bottom
      );
    };

    let pressedOutside = false;
    const handlePointerDown = (e: PointerEvent) => {
      pressedOutside = isOutside(e);
    };
    const handlePointerUp = (e: PointerEvent) => {
      if (pressedOutside && isOutside(e)) {
        dialog.close();
      }
      pressedOutside = false;
    };

    dialog.addEventListener('pointerdown', handlePointerDown);
    dialog.addEventListener('pointerup', handlePointerUp);
    return () => {
      dialog.removeEventListener('pointerdown', handlePointerDown);
      dialog.removeEventListener('pointerup', handlePointerUp);
    };
  }, []);

  const handleDialogClose = () => {
    const dialog = dialogRef.current;
    if (!dialog) {
      onClose();
      return;
    }

    const action = dialog.returnValue;
    dialog.returnValue = '';

    if (action === 'save') {
      applySchemeToMeta(schemePref);
      onSchemeChange?.(schemePref);
      onSaveSettings({
        githubToken: githubToken.trim(),
        geminiApiKey: geminiApiKey.trim(),
        geminiModel,
      });
    } else if (action === 'clear') {
      setGithubToken('');
      setGeminiApiKey('');
      onSaveSettings({
        githubToken: '',
        geminiApiKey: '',
        geminiModel,
      });
    }

    onClose();
  };

  const handleSchemeSelect = (next: ColorSchemePreference) => {
    setSchemePref(next);
    applySchemeToMeta(next);
    onSchemeChange?.(next);
  };

  const systemLabel = systemScheme === 'dark' ? 'Koyu' : 'Açık';

  return (
    <dialog
      ref={dialogRef}
      id="settings-dialog"
      closedby="any"
      aria-labelledby="settings-dialog-title"
      onClose={handleDialogClose}
      className="m-auto w-[min(94vw,34rem)] rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-0 text-[var(--text-primary)] shadow-2xl"
    >
      <div className="flex items-center justify-between border-b border-[var(--border-muted)] px-5 py-4">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--accent-soft)] text-[var(--accent)]">
            <KeyRound className="h-4 w-4" aria-hidden="true" />
          </div>
          <h1 id="settings-dialog-title" className="text-base font-bold">
            Ayarlar &amp; API Anahtarları
          </h1>
        </div>

        <form method="dialog">
          <button
            type="submit"
            value="cancel"
            aria-label="Ayarlar penceresini kapat"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </form>
      </div>

      <form method="dialog" className="space-y-5 px-5 py-5">
        {/* 3-State Color Scheme Control in Settings Surface */}
        <fieldset className="space-y-2">
          <legend className="text-xs font-semibold tracking-wide uppercase text-[var(--text-secondary)]">
            Tema Tercihi
          </legend>
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                {
                  id: 'system',
                  label: 'Sistem',
                  sub: `Şu an: ${systemLabel}`,
                  icon: Laptop,
                },
                { id: 'dark', label: 'Koyu', sub: 'Sabit koyu', icon: Moon },
                { id: 'light', label: 'Açık', sub: 'Sabit açık', icon: Sun },
              ] as const
            ).map((option) => {
              const Icon = option.icon;
              const selected = schemePref === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => handleSchemeSelect(option.id)}
                  aria-pressed={selected}
                  className={`flex flex-col items-start gap-1 rounded-xl border p-2.5 text-left text-xs transition-colors cursor-pointer ${
                    selected
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
                      : 'border-[var(--border-default)] bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:border-[var(--text-muted)]'
                  }`}
                >
                  <span className="inline-flex items-center gap-1.5 font-semibold">
                    <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                    {option.label}
                  </span>
                  <span className="text-[11px] opacity-80">{option.sub}</span>
                </button>
              );
            })}
          </div>
        </fieldset>

        {/* Privacy Notice */}
        <div className="flex items-start gap-2.5 rounded-xl border border-[var(--border-muted)] bg-[var(--bg-subtle)] p-3 text-xs text-[var(--text-secondary)]">
          <ShieldCheck
            className="mt-0.5 h-4 w-4 shrink-0 text-[var(--success)]"
            aria-hidden="true"
          />
          <p>
            Anahtarlar yalnızca bu tarayıcının{' '}
            <code className="rounded bg-[var(--bg-surface)] px-1 py-0.5">localStorage</code>{' '}
            alanında tutulur; harici bir sunucuya gönderilmez.
          </p>
        </div>

        {/* GitHub Token */}
        <div className="space-y-1.5">
          <label
            htmlFor="rg-github-token"
            className="block text-sm font-medium text-[var(--text-primary)]"
          >
            GitHub Personal Access Token (Opsiyonel)
          </label>
          <div className="relative">
            <input
              id="rg-github-token"
              type={showGithubToken ? 'text' : 'password'}
              autoFocus
              value={githubToken}
              onChange={(e) => setGithubToken(e.target.value)}
              placeholder="github_pat_... veya ghp_..."
              autoComplete="off"
              className="w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] py-2 pl-3 pr-10 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
            />
            <button
              type="button"
              onClick={() => setShowGithubToken((v) => !v)}
              aria-label={showGithubToken ? 'Tokenı gizle' : 'Tokenı göster'}
              className="absolute inset-y-0 right-2 flex items-center px-1 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              {showGithubToken ? (
                <EyeOff className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Eye className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          </div>
          <p className="text-xs text-[var(--text-secondary)]">
            Anonim taramada saatte 60 istek limiti vardır. Token ekleyerek saatlik 5.000
            istek ve özel depo desteği açabilirsin.
          </p>
        </div>

        {/* Gemini API Key & Model */}
        <div className="space-y-3 border-t border-[var(--border-muted)] pt-4">
          <div className="space-y-1.5">
            <label
              htmlFor="rg-gemini-key"
              className="block text-sm font-medium text-[var(--text-primary)]"
            >
              Gemini API Anahtarı (Opsiyonel — AI Mülakat Brifingi)
            </label>
            <div className="relative">
              <input
                id="rg-gemini-key"
                type={showGeminiKey ? 'text' : 'password'}
                value={geminiApiKey}
                onChange={(e) => setGeminiApiKey(e.target.value)}
                placeholder="AIza..."
                autoComplete="off"
                className="w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] py-2 pl-3 pr-10 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowGeminiKey((v) => !v)}
                aria-label={showGeminiKey ? 'Anahtarı gizle' : 'Anahtarı göster'}
                className="absolute inset-y-0 right-2 flex items-center px-1 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                {showGeminiKey ? (
                  <EyeOff className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Eye className="h-4 w-4" aria-hidden="true" />
                )}
              </button>
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="rg-gemini-model"
              className="block text-sm font-medium text-[var(--text-primary)]"
            >
              Gemini Modeli (Interactions API)
            </label>
            <select
              id="rg-gemini-model"
              value={geminiModel}
              onChange={(e) => setGeminiModel(e.target.value as GeminiModelId)}
              className="w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3 py-2 text-sm text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
            >
              <option value="gemini-4-hydrogen">
                gemini-4-hydrogen (Varsayılan — Hızlı &amp; Dengeli)
              </option>
              <option value="gemini-4-argon">
                gemini-4-argon (Verimli Akıl Yürütme)
              </option>
              <option value="gemini-3.5-flash-lite">
                gemini-3.5-flash-lite (En Düşük Gecikme)
              </option>
            </select>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-muted)] pt-4">
          <button
            type="submit"
            value="clear"
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-default)] px-3 py-2 text-xs font-medium text-[var(--danger)] hover:bg-[var(--danger-soft)] cursor-pointer"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            Anahtarları Temizle
          </button>

          <div className="flex items-center gap-2">
            <button
              type="submit"
              value="cancel"
              className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] px-4 py-2 text-sm font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
            >
              Vazgeç
            </button>
            <button
              type="submit"
              value="save"
              className="rounded-xl bg-[var(--accent)] px-4 py-2 text-sm font-semibold text-white hover:bg-[var(--accent-hover)] cursor-pointer"
            >
              Kaydet
            </button>
          </div>
        </div>
      </form>
    </dialog>
  );
}
