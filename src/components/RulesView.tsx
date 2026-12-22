import { useState } from 'react';
import { Plus, Trash2, CheckCircle2, AlertTriangle } from 'lucide-react';
import type { ExclusionRule, Participant } from '../types';
import { canCompleteMatching } from '../lib/derangement';
import { audioEngine } from '../lib/audio';

interface RulesViewProps {
  participants: Participant[];
  exclusions: ExclusionRule[];
  onAddExclusion: (personAId: string, personBId: string, mutual: boolean) => void;
  onRemoveExclusion: (id: string) => void;
}

export function RulesView({
  participants,
  exclusions,
  onAddExclusion,
  onRemoveExclusion,
}: RulesViewProps) {
  const active = participants.filter((p) => p.active);
  const [personA, setPersonA] = useState(active[0]?.id ?? '');
  const [personB, setPersonB] = useState(active[1]?.id ?? '');
  const [mutual, setMutual] = useState(true);

  const selectedA = participants.some((p) => p.id === personA) ? personA : active[0]?.id ?? '';
  const selectedB =
    participants.some((p) => p.id === personB) && personB !== selectedA
      ? personB
      : active.find((p) => p.id !== selectedA)?.id ?? '';

  const isSolvable =
    active.length < 2 ? true : canCompleteMatching(active, active, exclusions);

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedA || !selectedB || selectedA === selectedB) return;
    audioEngine.playClick();
    onAddExclusion(selectedA, selectedB, mutual);
  };

  const getName = (id: string) =>
    participants.find((p) => p.id === id)?.name ?? 'Removed participant';

  return (
    <section
      aria-label="Exclusion rules for Secret Santa matching"
      className="mx-auto w-full max-w-[960px] rounded-2xl border border-[#e3c27e]/14 bg-[#0e1a17]/92 p-6 sm:p-8"
    >
      <div className="flex flex-col justify-between gap-4 border-b border-[#e3c27e]/12 pb-5 sm:flex-row sm:items-end">
        <div>
          <h2 className="font-display text-3xl font-medium tracking-tight text-[#faf6ee]">
            Exclusion Rules
          </h2>
          <p className="mt-1.5 text-sm text-[#b8ad9b]">
            Keep partners, siblings, or teammates from drawing one another in Pair Matching mode.
          </p>
        </div>

        {/* Solvability status — paired icon + explicit text */}
        <div
          className={`flex items-center gap-2 text-xs font-medium whitespace-nowrap ${
            isSolvable ? 'text-[#9bd0bc]' : 'text-[#f2a8a9]'
          }`}
        >
          {isSolvable ? (
            <>
              <CheckCircle2 className="h-4 w-4" />
              <span>Valid pairings possible</span>
            </>
          ) : (
            <>
              <AlertTriangle className="h-4 w-4" />
              <span>Too restrictive to pair everyone</span>
            </>
          )}
        </div>
      </div>

      {/* Add exclusion form */}
      <form
        onSubmit={handleAdd}
        className="mt-6 grid grid-cols-1 items-end gap-3 sm:grid-cols-[1fr_auto_1fr_auto]"
      >
        <div>
          <label htmlFor="rule-person-a" className="mb-1.5 block text-xs font-medium text-[#b8ad9b]">
            First person
          </label>
          <select
            id="rule-person-a"
            value={selectedA}
            onChange={(e) => setPersonA(e.target.value)}
            className="h-11 w-full rounded-lg border border-[#e3c27e]/18 bg-[#09120f] px-3 text-sm text-[#faf6ee] focus:border-[#e3c27e]/55 focus:outline-none"
          >
            {participants.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          onClick={() => setMutual((m) => !m)}
          className="h-11 rounded-lg border border-[#e3c27e]/20 bg-[#09120f] px-3.5 text-xs font-medium text-[#e3c27e] transition-colors hover:bg-[#142722] whitespace-nowrap"
          title="Toggle one-way or mutual exclusion"
        >
          {mutual ? 'Cannot pair ↔' : 'Cannot draw →'}
        </button>

        <div>
          <label htmlFor="rule-person-b" className="mb-1.5 block text-xs font-medium text-[#b8ad9b]">
            Second person
          </label>
          <select
            id="rule-person-b"
            value={selectedB}
            onChange={(e) => setPersonB(e.target.value)}
            className="h-11 w-full rounded-lg border border-[#e3c27e]/18 bg-[#09120f] px-3 text-sm text-[#faf6ee] focus:border-[#e3c27e]/55 focus:outline-none"
          >
            {participants
              .filter((p) => p.id !== selectedA)
              .map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
          </select>
        </div>

        <button
          type="submit"
          disabled={!selectedA || !selectedB || selectedA === selectedB}
          className="inline-flex h-11 items-center justify-center gap-1.5 rounded-lg bg-[#e3c27e] px-5 text-sm font-semibold text-[#0b1512] transition-colors hover:bg-[#edd297] disabled:opacity-40 whitespace-nowrap"
        >
          <Plus className="h-4 w-4" />
          Add Rule
        </button>
      </form>

      {/* Self-draw reminder */}
      <p className="mt-4 text-xs text-[#91887a]">
        Self-matching is always blocked automatically in Pair Matching mode, and the wheel protects against last-person deadlocks.
      </p>

      {/* Existing rules list */}
      <div className="mt-6">
        {exclusions.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[#e3c27e]/20 py-12 text-center">
            <p className="font-display text-lg text-[#dfd5c4]">No custom exclusions</p>
            <p className="mt-1 text-sm text-[#91887a]">
              Everyone can currently draw anyone else except themselves.
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-[#e3c27e]/10 border-t border-[#e3c27e]/10">
            {exclusions.map((rule) => (
              <li
                key={rule.id}
                className="flex items-center justify-between gap-4 py-3.5 text-sm"
              >
                <div className="flex flex-wrap items-center gap-2 text-[#faf6ee]">
                  <span className="font-medium">{getName(rule.personAId)}</span>
                  <span className="text-[#e3c27e]" aria-hidden="true">
                    {rule.mutual ? '↔' : '→'}
                  </span>
                  <span className="font-medium">{getName(rule.personBId)}</span>
                  <span className="text-xs text-[#9e9484]">
                    · {rule.mutual ? 'Cannot draw each other' : 'One-way restriction'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => onRemoveExclusion(rule.id)}
                  aria-label={`Delete exclusion between ${getName(rule.personAId)} and ${getName(rule.personBId)}`}
                  className="flex h-8 w-8 items-center justify-center rounded-md text-[#9e9484] transition-colors hover:bg-[#8c2326]/25 hover:text-[#f1b4b5]"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
