import { useState } from 'react';
import {
  Plus,
  Shuffle,
  ArrowDownAZ,
  Trash2,
  ListPlus,
  Volume2,
  VolumeX,
  Pencil,
  Check,
  X,
  RotateCcw,
} from 'lucide-react';
import {
  MAX_PARTICIPANTS,
  WHEEL_PALETTE,
  type Participant,
  type SoundTheme,
  type SpinDurationKey,
  type WheelSettings,
} from '../types';
import { audioEngine } from '../lib/audio';

interface ParticipantPanelProps {
  participants: Participant[];
  settings: WheelSettings;
  isSpinning: boolean;
  expanded?: boolean;
  onAddParticipant: (name: string) => void;
  onBulkAdd: (names: string[]) => void;
  onToggleActive: (id: string) => void;
  onRename: (id: string, newName: string) => void;
  onRemove: (id: string) => void;
  onShuffle: () => void;
  onSort: () => void;
  onClearAll: () => void;
  onLoadSample: () => void;
  onUpdateSettings: (patch: Partial<WheelSettings>) => void;
}

export function ParticipantPanel({
  participants,
  settings,
  isSpinning,
  expanded = false,
  onAddParticipant,
  onBulkAdd,
  onToggleActive,
  onRename,
  onRemove,
  onShuffle,
  onSort,
  onClearAll,
  onLoadSample,
  onUpdateSettings,
}: ParticipantPanelProps) {
  const [nameInput, setNameInput] = useState('');
  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkText, setBulkText] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingValue, setEditingValue] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);
  const [limitNotice, setLimitNotice] = useState<string | null>(null);

  const activeCount = participants.filter((p) => p.active).length;
  const remainingSlots = Math.max(0, MAX_PARTICIPANTS - participants.length);
  const isFull = remainingSlots === 0;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = nameInput.trim();
    if (!cleaned) return;
    if (isFull) {
      setLimitNotice(`Maximum of ${MAX_PARTICIPANTS} names reached.`);
      return;
    }
    setLimitNotice(null);
    audioEngine.playClick();
    onAddParticipant(cleaned);
    setNameInput('');
  };

  const handleBulkSubmit = () => {
    const names = bulkText
      .split(/[\n,;]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (names.length === 0) return;
    if (isFull) {
      setLimitNotice(`Maximum of ${MAX_PARTICIPANTS} names reached.`);
      setBulkOpen(false);
      return;
    }
    audioEngine.playClick();
    if (names.length > remainingSlots) {
      setLimitNotice(
        `Added the first ${remainingSlots} ${remainingSlots === 1 ? 'name' : 'names'} to stay within the ${MAX_PARTICIPANTS}-name limit.`
      );
    } else {
      setLimitNotice(null);
    }
    onBulkAdd(names);
    setBulkText('');
    setBulkOpen(false);
  };

  const startEdit = (p: Participant) => {
    setEditingId(p.id);
    setEditingValue(p.name);
  };

  const commitEdit = () => {
    if (editingId && editingValue.trim()) {
      onRename(editingId, editingValue.trim());
    }
    setEditingId(null);
    setEditingValue('');
  };

  const handleSoundPreview = (theme: SoundTheme) => {
    onUpdateSettings({ soundTheme: theme });
    audioEngine.configure(theme, settings.volume);
    if (theme !== 'muted') {
      audioEngine.unlock();
      audioEngine.playTick(0.2, true);
    }
  };

  return (
    <section
      aria-label="Participants and wheel settings"
      className={`flex flex-col rounded-2xl border border-[#e3c27e]/14 bg-[#0e1a17]/90 backdrop-blur-sm ${
        expanded ? 'w-full p-6 sm:p-8' : 'w-full p-5 sm:p-6'
      }`}
    >
      {/* Header row with unboxed typographic metadata */}
      <div className="flex items-baseline justify-between gap-4 border-b border-[#e3c27e]/12 pb-4">
        <h2 className="font-display text-2xl font-medium tracking-tight text-[#faf6ee]">
          Participants
        </h2>
        <div className="flex items-center gap-2 text-xs text-[#b8ad9b] tabular-nums whitespace-nowrap">
          <span>{activeCount} on wheel</span>
          <span aria-hidden="true">·</span>
          <span className={isFull ? 'text-[#f0d7a3]' : ''}>
            {participants.length}/{MAX_PARTICIPANTS}
          </span>
        </div>
      </div>

      {/* Add single name input */}
      <form onSubmit={handleSubmit} className="mt-5 flex gap-2">
        <label htmlFor="participant-name-input" className="sr-only">
          Add participant name
        </label>
        <input
          id="participant-name-input"
          type="text"
          value={nameInput}
          onChange={(e) => {
            setNameInput(e.target.value);
            if (limitNotice) setLimitNotice(null);
          }}
          disabled={isFull}
          placeholder={isFull ? `Limit reached (${MAX_PARTICIPANTS} max)` : 'Add a name (e.g. Clara)'}
          maxLength={40}
          className="h-11 min-w-0 flex-1 rounded-lg border border-[#e3c27e]/18 bg-[#09120f] px-3.5 text-sm text-[#faf6ee] placeholder-[#7f786c] transition-colors focus:border-[#e3c27e]/55 focus:outline-none disabled:cursor-not-allowed disabled:opacity-55"
        />
        <button
          type="submit"
          disabled={!nameInput.trim() || isFull}
          className="inline-flex h-11 shrink-0 items-center justify-center gap-1.5 rounded-lg bg-[#e3c27e] px-4 text-sm font-semibold text-[#0b1512] transition-all hover:bg-[#edd297] disabled:cursor-not-allowed disabled:opacity-40 whitespace-nowrap"
        >
          <Plus className="h-4 w-4" />
          Add
        </button>
      </form>

      {limitNotice && (
        <p className="mt-2 text-xs text-[#f0d7a3]" role="status">
          {limitNotice}
        </p>
      )}

      {/* Secondary utility toolbar */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-1">
          <button
            type="button"
            disabled={isFull}
            onClick={() => setBulkOpen((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 font-medium transition-colors whitespace-nowrap disabled:cursor-not-allowed disabled:opacity-40 ${
              bulkOpen
                ? 'bg-[#e3c27e]/15 text-[#f0d7a3]'
                : 'text-[#b8ad9b] hover:bg-white/5 hover:text-[#faf6ee]'
            }`}
          >
            <ListPlus className="h-3.5 w-3.5" />
            Paste List
          </button>
          <button
            type="button"
            onClick={() => {
              audioEngine.playClick();
              onShuffle();
            }}
            disabled={isSpinning || participants.length < 2}
            className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 font-medium text-[#b8ad9b] transition-colors hover:bg-white/5 hover:text-[#faf6ee] disabled:opacity-40 whitespace-nowrap"
          >
            <Shuffle className="h-3.5 w-3.5" />
            Shuffle
          </button>
          <button
            type="button"
            onClick={() => {
              audioEngine.playClick();
              onSort();
            }}
            disabled={isSpinning || participants.length < 2}
            className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 font-medium text-[#b8ad9b] transition-colors hover:bg-white/5 hover:text-[#faf6ee] disabled:opacity-40 whitespace-nowrap"
          >
            <ArrowDownAZ className="h-3.5 w-3.5" />
            Sort
          </button>
        </div>

        <div className="flex items-center gap-1">
          {participants.length === 0 ? (
            <button
              type="button"
              onClick={onLoadSample}
              className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 font-medium text-[#e3c27e] transition-colors hover:bg-[#e3c27e]/10 whitespace-nowrap"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Load Sample
            </button>
          ) : confirmClear ? (
            <div className="flex items-center gap-1.5">
              <span className="text-[#e8a4a4]">Clear all?</span>
              <button
                type="button"
                onClick={() => {
                  onClearAll();
                  setConfirmClear(false);
                }}
                className="rounded px-2 py-1 font-semibold text-[#f8d7d7] bg-[#8c2326]/65 hover:bg-[#a42c2d]"
              >
                Confirm
              </button>
              <button
                type="button"
                onClick={() => setConfirmClear(false)}
                className="rounded px-2 py-1 text-[#b8ad9b] hover:text-[#faf6ee]"
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmClear(true)}
              disabled={isSpinning}
              className="rounded-md px-2.5 py-1.5 font-medium text-[#9e9484] transition-colors hover:bg-white/5 hover:text-[#e8a4a4] disabled:opacity-40 whitespace-nowrap"
            >
              Clear
            </button>
          )}
        </div>
      </div>

      {/* Bulk Paste Drawer */}
      {bulkOpen && (
        <div className="mt-3 rounded-xl border border-[#e3c27e]/18 bg-[#09120f] p-3.5">
          <label htmlFor="bulk-paste-area" className="block text-xs font-medium text-[#c8beac]">
            Enter names separated by new lines or commas · {remainingSlots} {remainingSlots === 1 ? 'spot' : 'spots'} left
          </label>
          <textarea
            id="bulk-paste-area"
            rows={4}
            value={bulkText}
            onChange={(e) => setBulkText(e.target.value)}
            placeholder={'Olivia\nLiam\nAmelia\nNoah'}
            className="mt-2 w-full resize-none rounded-lg border border-[#e3c27e]/16 bg-[#0d1916] px-3 py-2 text-sm text-[#faf6ee] placeholder-[#6f695f] focus:border-[#e3c27e]/50 focus:outline-none"
          />
          <div className="mt-2.5 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setBulkOpen(false)}
              className="rounded-lg px-3 py-1.5 text-xs font-medium text-[#b8ad9b] hover:text-[#faf6ee]"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleBulkSubmit}
              className="rounded-lg bg-[#e3c27e] px-3.5 py-1.5 text-xs font-semibold text-[#0b1512] hover:bg-[#edd297]"
            >
              Add Names
            </button>
          </div>
        </div>
      )}

      {/* Participant List */}
      <div
        className={`salon-scroll mt-4 overflow-y-auto pr-1 ${
          expanded ? 'max-h-[460px]' : 'max-h-[268px]'
        }`}
      >
        {participants.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[#e3c27e]/20 py-10 text-center">
            <p className="text-sm font-medium text-[#dfd5c4]">No participants yet</p>
            <p className="mt-1 max-w-[26ch] text-xs text-[#91887a]">
              Type names above, paste a guest list, or load a sample group to start spinning.
            </p>
          </div>
        ) : (
          <ul
            className={`divide-y divide-[#e3c27e]/10 ${
              expanded ? 'sm:grid sm:grid-cols-2 sm:gap-x-8 sm:divide-y-0' : ''
            }`}
          >
            {participants.map((p) => {
              const swatch = WHEEL_PALETTE[p.colorIndex % WHEEL_PALETTE.length];
              const isEditing = editingId === p.id;
              return (
                <li
                  key={p.id}
                  className={`group flex items-center justify-between gap-2 py-2.5 ${
                    expanded ? 'border-b border-[#e3c27e]/10' : ''
                  }`}
                >
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    <button
                      type="button"
                      onClick={() => onToggleActive(p.id)}
                      aria-label={p.active ? `Exclude ${p.name} from wheel` : `Include ${p.name} on wheel`}
                      className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-[#e3c27e]/30 transition-transform hover:scale-105"
                      style={{
                        backgroundColor: p.active ? swatch.bg : 'transparent',
                      }}
                    >
                      {p.active && (
                        <Check
                          className="h-3 w-3"
                          style={{ color: swatch.text }}
                        />
                      )}
                    </button>

                    {isEditing ? (
                      <div className="flex min-w-0 flex-1 items-center gap-1.5">
                        <input
                          type="text"
                          value={editingValue}
                          onChange={(e) => setEditingValue(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') commitEdit();
                            if (e.key === 'Escape') setEditingId(null);
                          }}
                          autoFocus
                          maxLength={40}
                          className="h-8 min-w-0 flex-1 rounded border border-[#e3c27e]/45 bg-[#09120f] px-2 text-sm text-[#faf6ee] focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={commitEdit}
                          aria-label="Save name"
                          className="rounded p-1 text-[#e3c27e] hover:bg-white/5"
                        >
                          <Check className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          aria-label="Cancel rename"
                          className="rounded p-1 text-[#9e9484] hover:bg-white/5"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ) : (
                      <span
                        className={`truncate text-sm transition-colors ${
                          p.active ? 'font-medium text-[#f2ebe0]' : 'text-[#7f776a] line-through'
                        }`}
                      >
                        {p.name}
                      </span>
                    )}
                  </div>

                  {!isEditing && (
                    <div className="flex shrink-0 items-center gap-0.5 opacity-80 transition-opacity group-hover:opacity-100">
                      <button
                        type="button"
                        onClick={() => startEdit(p)}
                        aria-label={`Rename ${p.name}`}
                        className="flex h-8 w-8 items-center justify-center rounded-md text-[#9e9484] transition-colors hover:bg-white/6 hover:text-[#faf6ee]"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onRemove(p.id)}
                        disabled={isSpinning}
                        aria-label={`Remove ${p.name}`}
                        className="flex h-8 w-8 items-center justify-center rounded-md text-[#9e9484] transition-colors hover:bg-[#8c2326]/25 hover:text-[#f1b4b5] disabled:opacity-35"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {/* Compact Controls & Sound Section (shown inside side panel) */}
      {!expanded && (
        <div className="mt-5 space-y-4 border-t border-[#e3c27e]/12 pt-5">
          {/* Spin Duration segmented buttons */}
          <div className="flex items-center justify-between gap-3">
            <span className="text-xs font-medium text-[#b8ad9b]">Spin Pace</span>
            <div className="flex items-center gap-1 rounded-lg bg-[#09120f] p-1">
              {(
                [
                  { key: 'quick', label: 'Quick' },
                  { key: 'classic', label: 'Classic' },
                  { key: 'dramatic', label: 'Dramatic' },
                ] as Array<{ key: SpinDurationKey; label: string }>
              ).map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => onUpdateSettings({ spinDuration: opt.key })}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                    settings.spinDuration === opt.key
                      ? 'bg-[#1a332c] text-[#f0d7a3]'
                      : 'text-[#9e9484] hover:text-[#dfd5c4]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Sound Theme selector */}
          <div className="flex items-center justify-between gap-3">
            <span className="text-xs font-medium text-[#b8ad9b]">Sound</span>
            <div className="flex items-center gap-1 rounded-lg bg-[#09120f] p-1">
              {(
                [
                  { key: 'classic', label: 'Salon' },
                  { key: 'musicbox', label: 'Chimes' },
                  { key: 'muted', label: 'Mute' },
                ] as Array<{ key: SoundTheme; label: string }>
              ).map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => handleSoundPreview(opt.key)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                    settings.soundTheme === opt.key
                      ? 'bg-[#1a332c] text-[#f0d7a3]'
                      : 'text-[#9e9484] hover:text-[#dfd5c4]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Volume Slider */}
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() =>
                handleSoundPreview(settings.soundTheme === 'muted' ? 'classic' : 'muted')
              }
              aria-label={settings.soundTheme === 'muted' ? 'Unmute audio' : 'Mute audio'}
              className="text-[#b8ad9b] transition-colors hover:text-[#e3c27e]"
            >
              {settings.soundTheme === 'muted' ? (
                <VolumeX className="h-4 w-4" />
              ) : (
                <Volume2 className="h-4 w-4" />
              )}
            </button>
            <input
              type="range"
              min={0}
              max={1}
              step={0.01}
              aria-label="Sound effect volume"
              value={settings.soundTheme === 'muted' ? 0 : settings.volume}
              onChange={(e) => {
                const v = parseFloat(e.target.value);
                onUpdateSettings({
                  volume: v,
                  soundTheme: v > 0 && settings.soundTheme === 'muted' ? 'classic' : settings.soundTheme,
                });
              }}
              className="brass-slider flex-1"
            />
            <span className="w-8 text-right font-mono text-[11px] text-[#9e9484] tabular-nums">
              {settings.soundTheme === 'muted' ? '0%' : `${Math.round(settings.volume * 100)}%`}
            </span>
          </div>

          {/* Context-aware toggle */}
          {settings.mode === 'single' ? (
            <label className="flex cursor-pointer items-center justify-between gap-3 pt-1">
              <span className="text-xs font-medium text-[#b8ad9b]">Remove winner after spin</span>
              <button
                type="button"
                role="switch"
                aria-checked={settings.autoRemoveWinner}
                onClick={() =>
                  onUpdateSettings({ autoRemoveWinner: !settings.autoRemoveWinner })
                }
                className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${
                  settings.autoRemoveWinner ? 'bg-[#c9a156]' : 'bg-[#192b26]'
                }`}
              >
                <span
                  className={`block h-4 w-4 rounded-full bg-[#faf6ee] shadow transition-transform ${
                    settings.autoRemoveWinner ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
            </label>
          ) : (
            <label className="flex cursor-pointer items-center justify-between gap-3 pt-1">
              <span className="text-xs font-medium text-[#b8ad9b]">Seal matches until clicked</span>
              <button
                type="button"
                role="switch"
                aria-checked={settings.hideResultUntilClick}
                onClick={() =>
                  onUpdateSettings({
                    hideResultUntilClick: !settings.hideResultUntilClick,
                  })
                }
                className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${
                  settings.hideResultUntilClick ? 'bg-[#c9a156]' : 'bg-[#192b26]'
                }`}
              >
                <span
                  className={`block h-4 w-4 rounded-full bg-[#faf6ee] shadow transition-transform ${
                    settings.hideResultUntilClick ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
            </label>
          )}
        </div>
      )}
    </section>
  );
}
