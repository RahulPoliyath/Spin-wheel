import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Play, Volume2, VolumeX, RotateCcw } from 'lucide-react';
import {
  DEFAULT_PARTICIPANTS,
  MAX_PARTICIPANTS,
  SPIN_DURATION_MS,
  WHEEL_PALETTE,
  type AppState,
  type AppView,
  type DrawRecord,
  type Participant,
  type WheelSettings,
} from './types';
import { generateId, loadAppState, saveAppState } from './lib/storage';
import { audioEngine } from './lib/audio';
import {
  generateCompletePairings,
  getAvailableReceiversPool,
  getLinkedPartnerName,
  getRemainingGivers,
  getSafeCandidatesForGiver,
  shuffleArray,
} from './lib/derangement';
import { AtmosphereCanvas } from './components/AtmosphereCanvas';
import { SpinWheel, type SpinWheelHandle } from './components/SpinWheel';
import { ParticipantPanel } from './components/ParticipantPanel';
import { RevealModal } from './components/RevealModal';
import { ResultsView } from './components/ResultsView';
import { RulesView } from './components/RulesView';

const SALON_BACKDROP = '/src/assets/images/salon_backdrop_texture_1797953268651.jpg';

const NAV_ITEMS: Array<{ id: AppView; label: string }> = [
  { id: 'wheel', label: 'Wheel' },
  { id: 'participants', label: 'Participants' },
  { id: 'results', label: 'Results' },
  { id: 'rules', label: 'Rules' },
];

export default function App() {
  const [appState, setAppState] = useState<AppState>(() => loadAppState());
  const [view, setView] = useState<AppView>('wheel');
  const [isSpinning, setIsSpinning] = useState(false);
  const [liveTickName, setLiveTickName] = useState<string>('');
  const [activeReveal, setActiveReveal] = useState<DrawRecord | null>(null);
  const [burstKey, setBurstKey] = useState(0);
  const [highlightedId, setHighlightedId] = useState<string | null>(null);
  const [backdropFailed, setBackdropFailed] = useState(false);
  const [pairNotice, setPairNotice] = useState<string | null>(null);

  const wheelRef = useRef<SpinWheelHandle | null>(null);

  const { participants, exclusions, history, settings, currentGiverId } = appState;

  // Persist automatically on every state mutation
  useEffect(() => {
    saveAppState(appState);
  }, [appState]);

  // Keep Web Audio synthesizer synced with user settings
  useEffect(() => {
    audioEngine.configure(settings.soundTheme, settings.volume);
  }, [settings.soundTheme, settings.volume]);

  // Compute remaining givers & receivers for Pair Matching mode
  const remainingGivers = useMemo(
    () => getRemainingGivers(participants, history),
    [participants, history]
  );

  const activeGiver = useMemo(() => {
    if (remainingGivers.length === 0) return null;
    const match = remainingGivers.find((g) => g.id === currentGiverId);
    return match ?? remainingGivers[0];
  }, [remainingGivers, currentGiverId]);

  // Which participants are physically displayed on the wheel
  const wheelParticipants = useMemo(() => {
    if (settings.mode === 'pairs') {
      return getAvailableReceiversPool(participants, history);
    }
    return participants.filter((p) => p.active);
  }, [participants, history, settings.mode]);

  // Deadlock-free allowed recipients for the wheel
  const safeWinnerIds = useMemo(() => {
    if (settings.mode === 'pairs') {
      if (!activeGiver) return undefined;
      const safe = getSafeCandidatesForGiver(activeGiver.id, participants, history, exclusions);
      return safe.map((p) => p.id);
    }

    const singleDraws = history.filter((h) => h.mode === 'single');
    const last = singleDraws[0];
    const prev = singleDraws[1];
    if (last) {
      const targetKey = getLinkedPartnerName(last.winnerName);
      if (targetKey) {
        const prevKey = prev ? prev.winnerName.trim().toLowerCase().replace(/\s+/g, ' ') : '';
        if (prevKey !== targetKey) {
          const match = wheelParticipants.find(
            (p) => p.name.trim().toLowerCase().replace(/\s+/g, ' ') === targetKey
          );
          if (match) return [match.id];
        }
      }
    }
    return undefined;
  }, [settings.mode, activeGiver, participants, history, exclusions, wheelParticipants]);

  const canSpin =
    !isSpinning &&
    wheelParticipants.length >= 1 &&
    (settings.mode === 'single' || (Boolean(activeGiver) && (safeWinnerIds?.length ?? 0) > 0));

  const lastSingleRecord = useMemo(
    () => history.find((h) => h.mode === 'single') ?? null,
    [history]
  );

  const updateSettings = useCallback((patch: Partial<WheelSettings>) => {
    setPairNotice(null);
    setAppState((prev) => ({
      ...prev,
      settings: { ...prev.settings, ...patch },
    }));
  }, []);

  const handleAddParticipant = useCallback((name: string) => {
    setAppState((prev) => {
      if (prev.participants.length >= MAX_PARTICIPANTS) return prev;
      const nextColor = prev.participants.length % WHEEL_PALETTE.length;
      const newP: Participant = {
        id: generateId('p'),
        name,
        active: true,
        colorIndex: nextColor,
      };
      return {
        ...prev,
        participants: [...prev.participants, newP],
        currentGiverId: prev.currentGiverId ?? newP.id,
      };
    });
  }, []);

  const handleBulkAdd = useCallback((names: string[]) => {
    setAppState((prev) => {
      const remainingSlots = Math.max(0, MAX_PARTICIPANTS - prev.participants.length);
      if (remainingSlots === 0) return prev;
      const accepted = names.slice(0, remainingSlots);
      const additions: Participant[] = accepted.map((name, idx) => ({
        id: generateId(`p${idx}`),
        name,
        active: true,
        colorIndex: (prev.participants.length + idx) % WHEEL_PALETTE.length,
      }));
      return {
        ...prev,
        participants: [...prev.participants, ...additions],
        currentGiverId: prev.currentGiverId ?? additions[0]?.id ?? null,
      };
    });
  }, []);

  const handleToggleActive = useCallback((id: string) => {
    setAppState((prev) => ({
      ...prev,
      participants: prev.participants.map((p) =>
        p.id === id ? { ...p, active: !p.active } : p
      ),
    }));
  }, []);

  const handleRename = useCallback((id: string, newName: string) => {
    setAppState((prev) => ({
      ...prev,
      participants: prev.participants.map((p) =>
        p.id === id ? { ...p, name: newName } : p
      ),
    }));
  }, []);

  const handleRemove = useCallback((id: string) => {
    setAppState((prev) => ({
      ...prev,
      participants: prev.participants.filter((p) => p.id !== id),
      exclusions: prev.exclusions.filter((r) => r.personAId !== id && r.personBId !== id),
      currentGiverId: prev.currentGiverId === id ? null : prev.currentGiverId,
    }));
  }, []);

  const handleShuffle = useCallback(() => {
    setAppState((prev) => ({
      ...prev,
      participants: shuffleArray(prev.participants),
    }));
  }, []);

  const handleSort = useCallback(() => {
    setAppState((prev) => ({
      ...prev,
      participants: [...prev.participants].sort((a, b) => a.name.localeCompare(b.name)),
    }));
  }, []);

  const handleClearAll = useCallback(() => {
    setHighlightedId(null);
    setLiveTickName('');
    setAppState((prev) => ({
      ...prev,
      participants: [],
      exclusions: [],
      currentGiverId: null,
    }));
  }, []);

  const handleLoadSample = useCallback(() => {
    audioEngine.playClick();
    setAppState((prev) => ({
      ...prev,
      participants: DEFAULT_PARTICIPANTS,
      currentGiverId: DEFAULT_PARTICIPANTS[0].id,
    }));
  }, []);

  const handleAddExclusion = useCallback(
    (personAId: string, personBId: string, mutual: boolean) => {
      setAppState((prev) => {
        const exists = prev.exclusions.some(
          (r) =>
            (r.personAId === personAId && r.personBId === personBId) ||
            ((r.mutual || mutual) && r.personAId === personBId && r.personBId === personAId)
        );
        if (exists) return prev;
        return {
          ...prev,
          exclusions: [
            ...prev.exclusions,
            { id: generateId('ex'), personAId, personBId, mutual },
          ],
        };
      });
    },
    []
  );

  const handleRemoveExclusion = useCallback((id: string) => {
    setAppState((prev) => ({
      ...prev,
      exclusions: prev.exclusions.filter((r) => r.id !== id),
    }));
  }, []);

  const handleSpinRequest = useCallback(() => {
    setPairNotice(null);
    if (view !== 'wheel') {
      setView('wheel');
      window.setTimeout(() => {
        if (!wheelRef.current?.isSpinning()) {
          wheelRef.current?.spin({ allowedWinnerIds: safeWinnerIds });
        }
      }, 60);
      return;
    }

    if (settings.mode === 'pairs') {
      if (!activeGiver) {
        setPairNotice('Everyone has already been matched. View Results or start a new round.');
        return;
      }
      if (!safeWinnerIds || safeWinnerIds.length === 0) {
        setPairNotice(
          `No valid match remains for ${activeGiver.name} with the current exclusion rules.`
        );
        return;
      }
      wheelRef.current?.spin({ allowedWinnerIds: safeWinnerIds });
    } else {
      wheelRef.current?.spin({ allowedWinnerIds: safeWinnerIds });
    }
  }, [view, settings.mode, activeGiver, safeWinnerIds]);

  const handleSpinStart = useCallback(() => {
    setIsSpinning(true);
    setHighlightedId(null);
    setPairNotice(null);
  }, []);

  const handleWinner = useCallback(
    (winner: Participant) => {
      setIsSpinning(false);
      setLiveTickName(winner.name);
      setHighlightedId(winner.id);

      const isPairs = settings.mode === 'pairs' && activeGiver;
      const newRecord: DrawRecord = {
        id: generateId('draw'),
        timestamp: Date.now(),
        mode: isPairs ? 'pairs' : 'single',
        winnerId: winner.id,
        winnerName: winner.name,
        giverId: isPairs ? activeGiver.id : undefined,
        giverName: isPairs ? activeGiver.name : undefined,
        revealed: isPairs ? !settings.hideResultUntilClick : true,
      };

      setAppState((prev) => {
        const nextHistory = [newRecord, ...prev.history];
        const nextParticipants =
          !isPairs && prev.settings.autoRemoveWinner
            ? prev.participants.map((p) =>
                p.id === winner.id ? { ...p, active: false } : p
              )
            : prev.participants;

        let nextGiverId = prev.currentGiverId;
        if (isPairs) {
          const left = getRemainingGivers(nextParticipants, nextHistory);
          nextGiverId = left[0]?.id ?? null;
        }

        return {
          ...prev,
          participants: nextParticipants,
          history: nextHistory,
          currentGiverId: nextGiverId,
        };
      });

      // Dramatic holiday celebration audio + confetti foil burst!
      if (!isPairs || !settings.hideResultUntilClick) {
        audioEngine.playWinnerFanfare();
        setBurstKey((k) => k + 1);
      } else {
        // Softer chime while sealed so the reveal burst hits when breaking the wax seal!
        audioEngine.playClick();
      }

      window.setTimeout(() => {
        setActiveReveal(newRecord);
      }, 420);
    },
    [settings.mode, settings.hideResultUntilClick, activeGiver]
  );

  const handleUnmaskRecord = useCallback((recordId: string) => {
    setAppState((prev) => ({
      ...prev,
      history: prev.history.map((r) =>
        r.id === recordId ? { ...r, revealed: true } : r
      ),
    }));
    setActiveReveal((prev) =>
      prev && prev.id === recordId ? { ...prev, revealed: true } : prev
    );
    // Fire celebratory burst right as the user breaks the seal!
    setBurstKey((k) => k + 1);
    audioEngine.playWinnerFanfare();
  }, []);

  const handleRemoveWinnerFromReveal = useCallback(() => {
    if (!activeReveal) return;
    audioEngine.playClick();
    setAppState((prev) => ({
      ...prev,
      participants: prev.participants.map((p) =>
        p.id === activeReveal.winnerId ? { ...p, active: false } : p
      ),
    }));
    setHighlightedId(null);
    setActiveReveal(null);
  }, [activeReveal]);

  const handleRevealSpinAgain = useCallback(() => {
    setActiveReveal(null);
    setHighlightedId(null);
    window.setTimeout(() => {
      handleSpinRequest();
    }, 180);
  }, [handleSpinRequest]);

  const handleCloseReveal = useCallback(() => {
    const wasFinalPair =
      activeReveal?.mode === 'pairs' && remainingGivers.length === 0;
    setActiveReveal(null);
    if (wasFinalPair) {
      setView('results');
    }
  }, [activeReveal, remainingGivers.length]);

  const handleToggleRevealRow = useCallback((id: string) => {
    setAppState((prev) => ({
      ...prev,
      history: prev.history.map((h) =>
        h.id === id ? { ...h, revealed: !h.revealed } : h
      ),
    }));
  }, []);

  const handleRevealAll = useCallback((show: boolean) => {
    audioEngine.playClick();
    setAppState((prev) => ({
      ...prev,
      history: prev.history.map((h) =>
        h.mode === 'pairs' ? { ...h, revealed: show } : h
      ),
    }));
  }, []);

  const handleUndoLast = useCallback(() => {
    audioEngine.playClick();
    setAppState((prev) => {
      if (prev.history.length === 0) return prev;
      const [removed, ...rest] = prev.history;
      // Restore winner if single draw auto-remove had deactivated them
      const restoredParticipants =
        removed.mode === 'single'
          ? prev.participants.map((p) =>
              p.id === removed.winnerId ? { ...p, active: true } : p
            )
          : prev.participants;
      return {
        ...prev,
        participants: restoredParticipants,
        history: rest,
        currentGiverId: removed.giverId ?? prev.currentGiverId,
      };
    });
  }, []);

  const handleClearHistory = useCallback(() => {
    audioEngine.playClick();
    setHighlightedId(null);
    setLiveTickName('');
    setAppState((prev) => ({
      ...prev,
      history: [],
      participants: prev.participants.map((p) => ({ ...p, active: true })),
      currentGiverId: prev.participants[0]?.id ?? null,
    }));
  }, []);

  const handleGenerateFullPairs = useCallback(() => {
    const pairs = generateCompletePairings(participants, exclusions);
    if (!pairs) return false;
    const now = Date.now();
    const newRecords: DrawRecord[] = pairs.map((pair, idx) => ({
      id: generateId(`pair${idx}`),
      timestamp: now,
      mode: 'pairs',
      giverId: pair.giver.id,
      giverName: pair.giver.name,
      winnerId: pair.receiver.id,
      winnerName: pair.receiver.name,
      revealed: false,
    }));
    setAppState((prev) => ({
      ...prev,
      history: [...newRecords, ...prev.history],
      currentGiverId: null,
    }));
    setBurstKey((k) => k + 1);
    return true;
  }, [participants, exclusions]);

  const handleRestoreAllToWheel = useCallback(() => {
    audioEngine.playClick();
    setAppState((prev) => ({
      ...prev,
      participants: prev.participants.map((p) => ({ ...p, active: true })),
    }));
  }, []);

  // Global keyboard shortcuts (Space to Spin, M to Mute)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inField =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);
      if (inField || activeReveal) return;

      if (e.code === 'Space') {
        e.preventDefault();
        if (canSpin) handleSpinRequest();
      } else if (e.key.toLowerCase() === 'm') {
        updateSettings({
          soundTheme: settings.soundTheme === 'muted' ? 'classic' : 'muted',
        });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeReveal, canSpin, handleSpinRequest, settings.soundTheme, updateSettings]);

  const activeTotal = participants.filter((p) => p.active).length;
  const muted = settings.soundTheme === 'muted';

  return (
    <div className="relative flex min-h-screen flex-col bg-[#09110f] text-[#f2ebe0]">
      {/* Generated Salon Backdrop Layer with measured contrast scrim */}
      <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
        {!backdropFailed ? (
          <img
            src={SALON_BACKDROP}
            alt=""
            aria-hidden="true"
            referrerPolicy="no-referrer"
            onError={() => setBackdropFailed(true)}
            className="h-full w-full object-cover opacity-50"
          />
        ) : null}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-b from-[#08110e]/82 via-[#09120f]/76 to-[#070e0c]/92"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-radial from-transparent via-[#09120f]/35 to-[#060b0a]/88"
        />
      </div>

      {/* Subtle falling snow bokeh + confetti foil bursts */}
      <AtmosphereCanvas burstKey={burstKey} />

      {/* Top Bar Contract: strictly 3 zones separated by gap-8 */}
      <header className="relative z-20 mx-auto flex h-18 w-full max-w-[1280px] items-center justify-between gap-3 border-b border-[#e3c27e]/14 px-4 sm:gap-6 sm:px-8 lg:gap-8">
        {/* Zone 1: Single text wordmark */}
        <button
          type="button"
          onClick={() => setView('wheel')}
          className="font-display text-base font-semibold tracking-tight text-[#faf6ee] transition-opacity hover:opacity-85 whitespace-nowrap shrink-0 sm:text-xl lg:text-2xl"
        >
          Xr Spin Wheel Prediction
        </button>

        {/* Zone 2: Clean single-line text nav links */}
        <nav
          aria-label="Primary navigation"
          className="hidden items-center gap-7 text-sm font-medium md:flex"
        >
          {NAV_ITEMS.map((item) => {
            const active = view === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setView(item.id)}
                className={`relative py-1 transition-colors whitespace-nowrap shrink-0 ${
                  active ? 'text-[#f0d7a3]' : 'text-[#b8ad9b] hover:text-[#faf6ee]'
                }`}
              >
                {item.label}
                {active && (
                  <span className="absolute inset-x-0 -bottom-0.5 h-px bg-[#e3c27e]" />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Single primary action */}
        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={handleSpinRequest}
            disabled={!canSpin}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#e3c27e] px-4 py-2 text-sm font-semibold text-[#0b1512] transition-all hover:bg-[#edd297] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap shrink-0"
          >
            <Play className="h-3.5 w-3.5 fill-current" />
            {isSpinning ? 'Spinning…' : 'Spin Wheel'}
          </button>
        </div>
      </header>

      {/* Mobile inline navigation row (only on small screens) */}
      <nav
        aria-label="Mobile navigation"
        className="relative z-20 flex items-center justify-center gap-5 border-b border-[#e3c27e]/10 px-4 py-2.5 text-xs font-medium md:hidden"
      >
        {NAV_ITEMS.map((item) => {
          const active = view === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setView(item.id)}
              className={`py-0.5 transition-colors whitespace-nowrap shrink-0 ${
                active ? 'text-[#f0d7a3] border-b border-[#e3c27e]' : 'text-[#a89f90]'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </nav>

      {/* Main Content Workspace */}
      <main className="relative z-10 mx-auto flex w-full max-w-[1280px] flex-1 flex-col justify-center px-5 py-8 sm:px-8 lg:py-10">
        {view === 'wheel' && (
          <div className="grid grid-cols-1 items-start gap-10 lg:grid-cols-[minmax(0,1.22fr)_minmax(340px,420px)] lg:gap-12">
            {/* Left Dominant Focal Stage: Secret Santa Spin Wheel */}
            <div className="flex flex-col items-center">
              {/* Quiet Editorial Heading + Unboxed Metadata */}
              <div className="mb-5 w-full text-center lg:mb-6">
                <h1 className="text-balance font-display text-3xl font-medium tracking-tight text-[#faf6ee] sm:text-4xl lg:text-[2.75rem] lg:leading-[1.1]">
                  Secret Santa Wheel
                </h1>
                <div className="mt-2 flex flex-wrap items-center justify-center gap-2 text-xs text-[#b8ad9b] tabular-nums">
                  <span>{wheelParticipants.length} on wheel</span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {settings.spinDuration === 'quick'
                      ? 'Quick spin'
                      : settings.spinDuration === 'dramatic'
                      ? 'Dramatic spin'
                      : 'Classic spin'}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{history.length} drawn</span>
                </div>

                {/* Mode Switcher Toolbar (Single Draw vs Pair Matching) */}
                <div className="mt-4 inline-flex items-center gap-1 rounded-lg border border-[#e3c27e]/14 bg-[#0b1613]/90 p-1">
                  <button
                    type="button"
                    onClick={() => updateSettings({ mode: 'single' })}
                    className={`rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                      settings.mode === 'single'
                        ? 'bg-[#1a332c] text-[#f0d7a3]'
                        : 'text-[#a89f90] hover:text-[#faf6ee]'
                    }`}
                  >
                    Single Draw
                  </button>
                  <button
                    type="button"
                    onClick={() => updateSettings({ mode: 'pairs' })}
                    className={`rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                      settings.mode === 'pairs'
                        ? 'bg-[#1a332c] text-[#f0d7a3]'
                        : 'text-[#a89f90] hover:text-[#faf6ee]'
                    }`}
                  >
                    Pair Matching
                  </button>
                </div>

                {/* Pair Mode: Current Giver selector */}
                {settings.mode === 'pairs' && (
                  <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5 text-sm">
                    {activeGiver ? (
                      <>
                        <span className="text-[#b8ad9b]">Spinning for:</span>
                        <select
                          aria-label="Choose who is spinning"
                          value={activeGiver.id}
                          disabled={isSpinning}
                          onChange={(e) =>
                            setAppState((prev) => ({
                              ...prev,
                              currentGiverId: e.target.value,
                            }))
                          }
                          className="h-9 rounded-lg border border-[#e3c27e]/30 bg-[#0d1a16] px-3 text-sm font-medium text-[#f0d7a3] focus:border-[#e3c27e] focus:outline-none"
                        >
                          {remainingGivers.map((g) => (
                            <option key={g.id} value={g.id}>
                              {g.name}
                            </option>
                          ))}
                        </select>
                        <span className="text-xs text-[#91887a] tabular-nums">
                          · {remainingGivers.length} left
                        </span>
                      </>
                    ) : (
                      <div className="flex items-center gap-3 text-sm text-[#e3c27e]">
                        <span>All participants have been matched.</span>
                        <button
                          type="button"
                          onClick={() => setView('results')}
                          className="underline underline-offset-4 hover:text-[#faf6ee]"
                        >
                          Open Results
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {pairNotice && (
                  <p className="mt-3 text-xs text-[#f2a8a9]">{pairNotice}</p>
                )}
              </div>

              {/* Flagship Tactile Spin Wheel */}
              <div className="w-full max-w-[540px]">
                <SpinWheel
                  ref={wheelRef}
                  participants={wheelParticipants}
                  durationMs={SPIN_DURATION_MS[settings.spinDuration]}
                  disabled={!canSpin}
                  allowedWinnerIds={safeWinnerIds}
                  highlightedId={highlightedId}
                  onSpinStart={handleSpinStart}
                  onWinner={handleWinner}
                  onTickNameChange={setLiveTickName}
                />
              </div>

              {/* Live Readout + Primary Control Bar */}
              <div className="mt-6 flex w-full max-w-[520px] flex-col items-center gap-3.5 text-center">
                <div className="h-6 text-sm text-[#c8beac]" aria-live="polite">
                  {isSpinning && liveTickName ? (
                    <span>
                      Passing <strong className="font-semibold text-[#f0d7a3]">{liveTickName}</strong>
                    </span>
                  ) : settings.mode === 'single' && lastSingleRecord ? (
                    <span>
                      Last drawn:{' '}
                      <strong className="font-display text-base font-medium text-[#faf6ee]">
                        {lastSingleRecord.winnerName}
                      </strong>
                    </span>
                  ) : wheelParticipants.length === 0 && participants.length > 0 ? (
                    <button
                      type="button"
                      onClick={handleRestoreAllToWheel}
                      className="inline-flex items-center gap-1.5 text-sm font-medium text-[#e3c27e] underline underline-offset-4 hover:text-[#faf6ee]"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      Restore all {participants.length} names to wheel
                    </button>
                  ) : (
                    <span className="text-xs text-[#91887a]">
                      Click the brass hub, flick the rim, or press Space to spin
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={handleSpinRequest}
                    disabled={!canSpin}
                    className="inline-flex h-12 min-w-[196px] items-center justify-center gap-2 rounded-lg bg-[#e3c27e] px-7 text-sm font-semibold text-[#0b1512] shadow-[0_10px_28px_rgba(227,194,126,0.18)] transition-all hover:bg-[#edd297] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40 whitespace-nowrap"
                  >
                    <Play className="h-4 w-4 fill-current" />
                    {isSpinning ? 'Spinning…' : 'Spin the Wheel'}
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      updateSettings({ soundTheme: muted ? 'classic' : 'muted' })
                    }
                    aria-label={muted ? 'Unmute sound effects' : 'Mute sound effects'}
                    className="inline-flex h-12 items-center justify-center gap-2 rounded-lg border border-[#e3c27e]/20 bg-[#0d1916]/80 px-4 text-sm font-medium text-[#dfd5c4] transition-colors hover:border-[#e3c27e]/40 hover:text-[#faf6ee] whitespace-nowrap"
                  >
                    {muted ? (
                      <>
                        <VolumeX className="h-4 w-4" />
                        Muted
                      </>
                    ) : (
                      <>
                        <Volume2 className="h-4 w-4 text-[#e3c27e]" />
                        Sound On
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>

            {/* Right Single-Elevation Participant & Controls Panel */}
            <aside className="w-full lg:sticky lg:top-8">
              <ParticipantPanel
                participants={participants}
                settings={settings}
                isSpinning={isSpinning}
                onAddParticipant={handleAddParticipant}
                onBulkAdd={handleBulkAdd}
                onToggleActive={handleToggleActive}
                onRename={handleRename}
                onRemove={handleRemove}
                onShuffle={handleShuffle}
                onSort={handleSort}
                onClearAll={handleClearAll}
                onLoadSample={handleLoadSample}
                onUpdateSettings={updateSettings}
              />
            </aside>
          </div>
        )}

        {view === 'participants' && (
          <div className="mx-auto w-full max-w-[960px]">
            <ParticipantPanel
              participants={participants}
              settings={settings}
              isSpinning={isSpinning}
              expanded
              onAddParticipant={handleAddParticipant}
              onBulkAdd={handleBulkAdd}
              onToggleActive={handleToggleActive}
              onRename={handleRename}
              onRemove={handleRemove}
              onShuffle={handleShuffle}
              onSort={handleSort}
              onClearAll={handleClearAll}
              onLoadSample={handleLoadSample}
              onUpdateSettings={updateSettings}
            />
          </div>
        )}

        {view === 'results' && (
          <ResultsView
            history={history}
            participants={participants}
            exclusions={exclusions}
            onToggleReveal={handleToggleRevealRow}
            onRevealAll={handleRevealAll}
            onUndoLast={handleUndoLast}
            onClearHistory={handleClearHistory}
            onGenerateFullPairs={handleGenerateFullPairs}
          />
        )}

        {view === 'rules' && (
          <RulesView
            participants={participants}
            exclusions={exclusions}
            onAddExclusion={handleAddExclusion}
            onRemoveExclusion={handleRemoveExclusion}
          />
        )}
      </main>

      {/* Quiet Editorial Footer */}
      <footer className="relative z-10 mx-auto flex w-full max-w-[1280px] flex-col items-center justify-between gap-2 border-t border-[#e3c27e]/10 px-5 py-5 text-xs text-[#8f8678] sm:flex-row sm:px-8">
        <span>Xr Spin Wheel Prediction · Private client-side Secret Santa drawing</span>
        <span className="tabular-nums">
          {activeTotal} active · {exclusions.length} {exclusions.length === 1 ? 'rule' : 'rules'}
        </span>
      </footer>

      {/* Theatrical Secret Santa Reveal Overlay */}
      <RevealModal
        record={activeReveal}
        hideUntilClick={settings.hideResultUntilClick}
        autoRemoveActive={settings.autoRemoveWinner}
        onClose={handleCloseReveal}
        onKeep={() => {
          setHighlightedId(null);
          setActiveReveal(null);
        }}
        onRemoveWinner={handleRemoveWinnerFromReveal}
        onSpinAgain={handleRevealSpinAgain}
        onUnmask={handleUnmaskRecord}
        hasMoreGivers={remainingGivers.length > 0}
      />
    </div>
  );
}
