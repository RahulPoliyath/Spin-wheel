import { useEffect, useState } from 'react';
import { Eye, EyeOff, RotateCcw, Trash2, ArrowRight, X } from 'lucide-react';
import type { DrawRecord } from '../types';
import { audioEngine } from '../lib/audio';

interface RevealModalProps {
  record: DrawRecord | null;
  hideUntilClick: boolean;
  autoRemoveActive: boolean;
  onClose: () => void;
  onKeep: () => void;
  onRemoveWinner: () => void;
  onSpinAgain: () => void;
  onUnmask: (recordId: string) => void;
  hasMoreGivers?: boolean;
}

const WAX_SEAL_IMG = '/src/assets/images/wax_seal_gift_1797953269173.jpg';

export function RevealModal({
  record,
  hideUntilClick,
  autoRemoveActive,
  onClose,
  onKeep,
  onRemoveWinner,
  onSpinAgain,
  onUnmask,
  hasMoreGivers = false,
}: RevealModalProps) {
  const [sealed, setSealed] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    if (!record) return;
    const shouldHide = record.mode === 'pairs' && hideUntilClick && !record.revealed;
    setSealed(shouldHide);
  }, [record, hideUntilClick]);

  useEffect(() => {
    if (!record) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [record, onClose]);

  if (!record) return null;

  const isPairMode = record.mode === 'pairs';

  const handleRevealClick = () => {
    audioEngine.playRevealSeal();
    setSealed(false);
    onUnmask(record.id);
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-4 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="reveal-heading"
    >
      {/* Atmospheric dimmed backdrop */}
      <div
        onClick={onClose}
        className="animate-backdrop-enter absolute inset-0 bg-[#050a09]/80 backdrop-blur-md"
      />

      {/* Salon Reveal Card */}
      <div className="animate-modal-enter relative z-10 w-full max-w-[460px] overflow-hidden rounded-2xl border border-[#e3c27e]/28 bg-[#0e1b17] shadow-[0_32px_90px_rgba(0,0,0,0.72)]">
        {/* Diagonal gold sheen sweep */}
        <div
          aria-hidden="true"
          className="animate-sheen-sweep pointer-events-none absolute inset-y-0 left-0 w-1/3 bg-gradient-to-r from-transparent via-[#f5e1b3]/10 to-transparent"
        />

        {/* Close affordance */}
        <button
          type="button"
          onClick={onClose}
          aria-label="Close reveal"
          className="absolute right-4 top-4 z-20 flex h-9 w-9 items-center justify-center rounded-full text-[#dfd5c4]/70 transition-colors hover:bg-white/8 hover:text-[#faf6ee]"
        >
          <X className="h-4 w-4" />
        </button>

        {/* Wax seal gift photography header with soft scrim */}
        <div className="relative flex flex-col items-center px-8 pt-9 pb-2">
          <div className="relative mb-6 h-32 w-32 overflow-hidden rounded-full border border-[#e3c27e]/45 shadow-[0_14px_38px_rgba(0,0,0,0.55)]">
            {!imgFailed ? (
              <img
                src={WAX_SEAL_IMG}
                alt="Ivory holiday gift box sealed with crimson ribbon and brushed brass pine star"
                referrerPolicy="no-referrer"
                onError={() => setImgFailed(true)}
                className={`h-full w-full object-cover transition-transform duration-500 ${
                  sealed ? 'scale-100' : 'scale-105'
                }`}
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-[#6d191b] via-[#154437] to-[#0d1916]">
                <svg
                  width="40"
                  height="40"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="#e3c27e"
                  strokeWidth="1.4"
                  aria-hidden="true"
                >
                  <path d="M12 2L14.5 9.5L22 12L14.5 14.5L12 22L9.5 14.5L2 12L9.5 9.5L12 2Z" />
                </svg>
              </div>
            )}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 rounded-full ring-1 ring-inset ring-black/25"
            />
          </div>

          <p className="text-xs font-medium tracking-[0.14em] text-[#e3c27e]">
            {isPairMode ? 'Secret Santa Assignment' : 'Selected Name'}
          </p>

          {isPairMode && record.giverName && (
            <p className="mt-2 text-sm text-[#c8beac]">
              For <span className="font-semibold text-[#faf6ee]">{record.giverName}</span>
            </p>
          )}
        </div>

        {/* Name stage */}
        <div className="relative px-8 pb-8 pt-2 text-center">
          {sealed ? (
            <div className="mt-3 flex flex-col items-center">
              <div className="w-full rounded-xl border border-[#e3c27e]/20 bg-[#09120f] px-6 py-7">
                <p className="font-display text-xl text-[#dfd5c4]">
                  Match Sealed for Privacy
                </p>
                <p className="mt-2 text-sm leading-relaxed text-[#a89f90]">
                  Pass the screen to {record.giverName}, then tap below to break the seal.
                </p>
                <button
                  type="button"
                  onClick={handleRevealClick}
                  className="mt-5 inline-flex items-center justify-center gap-2 rounded-lg bg-[#e3c27e] px-5 py-2.5 text-sm font-semibold text-[#0b1512] transition-all hover:bg-[#edd297] active:scale-[0.98] whitespace-nowrap"
                >
                  <Eye className="h-4 w-4" />
                  Reveal Secret Match
                </button>
              </div>
            </div>
          ) : (
            <div className="mt-2 flex flex-col items-center">
              <div className="relative w-full py-5">
                <div
                  aria-hidden="true"
                  className="animate-soft-glow pointer-events-none absolute left-1/2 top-1/2 h-24 w-64 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#e3c27e]/14 blur-2xl"
                />
                <h2
                  id="reveal-heading"
                  className="animate-winner-pop text-balance relative font-display text-4xl font-semibold tracking-tight text-[#faf6ee] sm:text-5xl"
                >
                  {record.winnerName}
                </h2>
                <div className="mx-auto mt-4 h-px w-24 bg-gradient-to-r from-transparent via-[#e3c27e]/65 to-transparent" />
              </div>

              {isPairMode ? (
                <p className="mt-1 text-sm text-[#b8ad9b]">
                  {record.giverName} is buying a gift for {record.winnerName}.
                </p>
              ) : (
                <p className="mt-1 text-sm text-[#b8ad9b]">
                  {autoRemoveActive
                    ? 'Removed from the active wheel automatically.'
                    : 'Ready to keep on the wheel or remove for the next draw.'}
                </p>
              )}

              {/* Actions */}
              {isPairMode ? (
                <div className="mt-7 flex w-full flex-col gap-2.5 sm:flex-row">
                  <button
                    type="button"
                    onClick={() => setSealed(true)}
                    className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg border border-[#e3c27e]/25 bg-transparent px-4 py-2.5 text-sm font-medium text-[#dfd5c4] transition-colors hover:bg-white/6 whitespace-nowrap"
                  >
                    <EyeOff className="h-4 w-4" />
                    Hide Match
                  </button>
                  <button
                    type="button"
                    onClick={onClose}
                    className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg bg-[#e3c27e] px-4 py-2.5 text-sm font-semibold text-[#0b1512] transition-all hover:bg-[#edd297] active:scale-[0.98] whitespace-nowrap"
                  >
                    {hasMoreGivers ? 'Next Person' : 'View Results'}
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              ) : (
                <div className="mt-7 flex w-full flex-col gap-2.5 sm:flex-row">
                  {!autoRemoveActive && (
                    <button
                      type="button"
                      onClick={onRemoveWinner}
                      className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg border border-[#b63a3c]/50 bg-[#7a1e20]/30 px-4 py-2.5 text-sm font-medium text-[#f5d5d5] transition-colors hover:bg-[#8c2326]/55 whitespace-nowrap"
                    >
                      <Trash2 className="h-4 w-4" />
                      Remove Name
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={onKeep}
                    className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg border border-[#e3c27e]/25 bg-transparent px-4 py-2.5 text-sm font-medium text-[#dfd5c4] transition-colors hover:bg-white/6 whitespace-nowrap"
                  >
                    {autoRemoveActive ? 'Done' : 'Keep on Wheel'}
                  </button>
                  <button
                    type="button"
                    onClick={onSpinAgain}
                    className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg bg-[#e3c27e] px-4 py-2.5 text-sm font-semibold text-[#0b1512] transition-all hover:bg-[#edd297] active:scale-[0.98] whitespace-nowrap"
                  >
                    <RotateCcw className="h-4 w-4" />
                    Spin Again
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
