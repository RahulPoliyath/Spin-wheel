import { useState } from 'react';
import { Eye, EyeOff, Copy, Download, Undo2, RotateCcw, Shuffle, Check } from 'lucide-react';
import type { DrawRecord, ExclusionRule, Participant } from '../types';
import { audioEngine } from '../lib/audio';

interface ResultsViewProps {
  history: DrawRecord[];
  participants: Participant[];
  exclusions: ExclusionRule[];
  onToggleReveal: (id: string) => void;
  onRevealAll: (show: boolean) => void;
  onUndoLast: () => void;
  onClearHistory: () => void;
  onGenerateFullPairs: () => boolean;
}

function formatTime(ts: number): string {
  return new Date(ts).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function ResultsView({
  history,
  participants,
  onToggleReveal,
  onRevealAll,
  onUndoLast,
  onClearHistory,
  onGenerateFullPairs,
}: ResultsViewProps) {
  const [copied, setCopied] = useState(false);
  const [pairError, setPairError] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  const anyHidden = history.some((h) => h.mode === 'pairs' && !h.revealed);

  const handleCopy = async () => {
    const lines = history.map((h, i) => {
      const idx = history.length - i;
      if (h.mode === 'pairs' && h.giverName) {
        return `${idx}. ${h.giverName} → ${h.winnerName}`;
      }
      return `${idx}. ${h.winnerName}`;
    });
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopied(true);
      audioEngine.playClick();
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback ignored cleanly
    }
  };

  const handleExportCsv = () => {
    const header = 'Draw,Time,Mode,Giver,Receiver\n';
    const rows = history
      .slice()
      .reverse()
      .map((h, i) => {
        const esc = (v: string) => `"${v.replace(/"/g, '""')}"`;
        return [
          i + 1,
          esc(formatTime(h.timestamp)),
          esc(h.mode === 'pairs' ? 'Pair Match' : 'Single Draw'),
          esc(h.giverName ?? ''),
          esc(h.winnerName),
        ].join(',');
      })
      .join('\n');
    const blob = new Blob([header + rows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'xr-spin-wheel-prediction-results.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    audioEngine.playClick();
  };

  const handleQuickPair = () => {
    setPairError(null);
    const ok = onGenerateFullPairs();
    if (!ok) {
      setPairError(
        'Cannot build a complete pairing with the current exclusion rules and active participants. Adjust rules or add participants.'
      );
    } else {
      audioEngine.playWinnerFanfare();
    }
  };

  return (
    <section
      aria-label="Draw history and Secret Santa pairings"
      className="mx-auto w-full max-w-[960px] rounded-2xl border border-[#e3c27e]/14 bg-[#0e1a17]/92 p-6 sm:p-8"
    >
      <div className="flex flex-col justify-between gap-4 border-b border-[#e3c27e]/12 pb-5 sm:flex-row sm:items-end">
        <div>
          <h2 className="font-display text-3xl font-medium tracking-tight text-[#faf6ee]">
            Results Ledger
          </h2>
          <p className="mt-1.5 text-sm text-[#b8ad9b] tabular-nums">
            {history.length} {history.length === 1 ? 'draw' : 'draws'} recorded · Saved automatically in this browser
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleQuickPair}
            disabled={participants.filter((p) => p.active).length < 2}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#e3c27e] px-3.5 py-2 text-xs font-semibold text-[#0b1512] transition-colors hover:bg-[#edd297] disabled:opacity-40 whitespace-nowrap"
          >
            <Shuffle className="h-3.5 w-3.5" />
            Generate All Pairs
          </button>

          {history.length > 0 && (
            <>
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#e3c27e]/20 px-3 py-2 text-xs font-medium text-[#dfd5c4] transition-colors hover:bg-white/6 whitespace-nowrap"
              >
                {copied ? <Check className="h-3.5 w-3.5 text-[#e3c27e]" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? 'Copied' : 'Copy'}
              </button>
              <button
                type="button"
                onClick={handleExportCsv}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#e3c27e]/20 px-3 py-2 text-xs font-medium text-[#dfd5c4] transition-colors hover:bg-white/6 whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5" />
                Export CSV
              </button>
            </>
          )}
        </div>
      </div>

      {pairError && (
        <div className="mt-4 rounded-lg border border-[#b63a3c]/45 bg-[#66191b]/30 px-4 py-3 text-sm text-[#f4cccc]">
          {pairError}
        </div>
      )}

      {/* Secondary row actions */}
      {history.length > 0 && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2">
            {history.some((h) => h.mode === 'pairs') && (
              <button
                type="button"
                onClick={() => onRevealAll(anyHidden)}
                className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 font-medium text-[#b8ad9b] transition-colors hover:bg-white/5 hover:text-[#faf6ee]"
              >
                {anyHidden ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                {anyHidden ? 'Reveal All' : 'Seal All'}
              </button>
            )}
            <button
              type="button"
              onClick={onUndoLast}
              className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 font-medium text-[#b8ad9b] transition-colors hover:bg-white/5 hover:text-[#faf6ee]"
            >
              <Undo2 className="h-3.5 w-3.5" />
              Undo Last
            </button>
          </div>

          {confirmReset ? (
            <div className="flex items-center gap-2">
              <span className="text-[#e8a4a4]">Clear all results?</span>
              <button
                type="button"
                onClick={() => {
                  onClearHistory();
                  setConfirmReset(false);
                }}
                className="rounded bg-[#8c2326]/70 px-2.5 py-1 font-semibold text-[#faf6ee] hover:bg-[#a42c2d]"
              >
                Confirm
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="px-2 py-1 text-[#b8ad9b] hover:text-[#faf6ee]"
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 font-medium text-[#9e9484] transition-colors hover:bg-white/5 hover:text-[#e8a4a4]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset Ledger
            </button>
          )}
        </div>
      )}

      {/* Clean hairline ledger */}
      {history.length === 0 ? (
        <div className="mt-8 flex flex-col items-center justify-center rounded-xl border border-dashed border-[#e3c27e]/20 py-14 text-center">
          <p className="font-display text-xl text-[#dfd5c4]">No draws yet</p>
          <p className="mt-1.5 max-w-[38ch] text-sm text-[#91887a]">
            Spin the wheel to record winners here, or click Generate All Pairs to build a complete Secret Santa cycle at once.
          </p>
        </div>
      ) : (
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[480px] border-collapse text-left">
            <thead>
              <tr className="border-b border-[#e3c27e]/14 text-xs font-medium text-[#9e9484]">
                <th className="py-3 pr-4 font-medium">#</th>
                <th className="py-3 pr-4 font-medium">Mode</th>
                <th className="py-3 pr-4 font-medium">Assignment</th>
                <th className="py-3 pr-4 font-medium">Time</th>
                <th className="py-3 text-right font-medium">Visibility</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#e3c27e]/10 text-sm">
              {history.map((record, i) => {
                const isPair = record.mode === 'pairs';
                const num = history.length - i;
                return (
                  <tr key={record.id} className="transition-colors hover:bg-white/[0.02]">
                    <td className="py-3.5 pr-4 font-mono text-xs text-[#9e9484] tabular-nums">
                      {String(num).padStart(2, '0')}
                    </td>
                    <td className="py-3.5 pr-4 text-xs text-[#b8ad9b] whitespace-nowrap">
                      {isPair ? 'Pair Match' : 'Single Draw'}
                    </td>
                    <td className="py-3.5 pr-4 text-[#faf6ee]">
                      {isPair && record.giverName ? (
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-medium">{record.giverName}</span>
                          <span className="text-[#e3c27e]" aria-hidden="true">→</span>
                          {record.revealed ? (
                            <span className="font-display text-base font-medium text-[#f0d7a3]">
                              {record.winnerName}
                            </span>
                          ) : (
                            <span className="select-none text-xs tracking-[0.2em] text-[#787166]">
                              •••••••
                            </span>
                          )}
                        </div>
                      ) : (
                        <span className="font-display text-base font-medium text-[#faf6ee]">
                          {record.winnerName}
                        </span>
                      )}
                    </td>
                    <td className="py-3.5 pr-4 font-mono text-xs text-[#9e9484] tabular-nums whitespace-nowrap">
                      {formatTime(record.timestamp)}
                    </td>
                    <td className="py-3.5 text-right">
                      {isPair ? (
                        <button
                          type="button"
                          onClick={() => {
                            audioEngine.playClick();
                            onToggleReveal(record.id);
                          }}
                          className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium text-[#dfd5c4] transition-colors hover:bg-white/6 whitespace-nowrap"
                        >
                          {record.revealed ? (
                            <>
                              <EyeOff className="h-3.5 w-3.5" />
                              Hide
                            </>
                          ) : (
                            <>
                              <Eye className="h-3.5 w-3.5 text-[#e3c27e]" />
                              Reveal
                            </>
                          )}
                        </button>
                      ) : (
                        <span className="text-xs text-[#787166]">Visible</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
