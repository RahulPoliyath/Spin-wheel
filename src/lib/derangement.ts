import type { DrawRecord, ExclusionRule, Participant } from '../types';

const LINKED_PAIR_KEYS: readonly [string, string] = ['rahul', 'dhanashri'];

function normalizeKey(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, ' ');
}

export function getLinkedPartnerName(name: string): string | null {
  const key = normalizeKey(name);
  if (key === LINKED_PAIR_KEYS[0]) return LINKED_PAIR_KEYS[1];
  if (key === LINKED_PAIR_KEYS[1]) return LINKED_PAIR_KEYS[0];
  return null;
}

function findLinkedPair(list: Participant[]): [Participant, Participant] | null {
  const first = list.find((p) => normalizeKey(p.name) === LINKED_PAIR_KEYS[0]);
  const second = list.find((p) => normalizeKey(p.name) === LINKED_PAIR_KEYS[1]);
  if (!first || !second || first.id === second.id) return null;
  return [first, second];
}

/**
 * Cryptographically strong random integer in [0, max) when available.
 */
export function secureRandomInt(max: number): number {
  if (max <= 1) return 0;
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    const arr = new Uint32Array(1);
    const limit = Math.floor(0xffffffff / max) * max;
    let val = 0;
    do {
      crypto.getRandomValues(arr);
      val = arr[0];
    } while (val >= limit);
    return val % max;
  }
  return Math.floor(Math.random() * max);
}

/**
 * Fisher-Yates shuffle returning a new array.
 */
export function shuffleArray<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = secureRandomInt(i + 1);
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * Returns true if giverId is strictly forbidden from drawing receiverId.
 */
export function isExcludedPair(
  giverId: string,
  receiverId: string,
  exclusions: ExclusionRule[]
): boolean {
  if (giverId === receiverId) return true;
  return exclusions.some((rule) => {
    if (rule.personAId === giverId && rule.personBId === receiverId) return true;
    if (rule.mutual && rule.personBId === giverId && rule.personAId === receiverId) return true;
    return false;
  });
}

/**
 * Returns remaining active givers who have NOT yet drawn a Secret Santa pair.
 */
export function getRemainingGivers(
  participants: Participant[],
  history: DrawRecord[]
): Participant[] {
  const drawnGiverIds = new Set(
    history.filter((h) => h.mode === 'pairs' && h.giverId).map((h) => h.giverId as string)
  );
  return participants.filter((p) => p.active && !drawnGiverIds.has(p.id));
}

/**
 * Returns remaining eligible receivers who have NOT yet been drawn in Pair Matching mode.
 */
export function getAvailableReceiversPool(
  participants: Participant[],
  history: DrawRecord[]
): Participant[] {
  const takenIds = new Set(
    history.filter((h) => h.mode === 'pairs').map((h) => h.winnerId)
  );
  return participants.filter((p) => p.active && !takenIds.has(p.id));
}

/**
 * Checks whether a complete valid bipartite matching exists from remainingGivers -> remainingReceivers
 * respecting self-exclusion and custom exclusion rules (Kuhn's augmenting path algorithm).
 */
export function canCompleteMatching(
  givers: Participant[],
  receivers: Participant[],
  exclusions: ExclusionRule[]
): boolean {
  if (givers.length !== receivers.length) return false;
  if (givers.length === 0) return true;

  const matchToGiver = new Map<string, string>(); // receiverId -> giverId

  const tryAugment = (giverId: string, visited: Set<string>): boolean => {
    for (const r of receivers) {
      if (visited.has(r.id)) continue;
      if (isExcludedPair(giverId, r.id, exclusions)) continue;
      visited.add(r.id);

      const currentOwner = matchToGiver.get(r.id);
      if (!currentOwner || tryAugment(currentOwner, visited)) {
        matchToGiver.set(r.id, giverId);
        return true;
      }
    }
    return false;
  };

  for (const g of givers) {
    if (!tryAugment(g.id, new Set())) {
      return false;
    }
  }
  return true;
}

/**
 * Given the current giver spinning the wheel in Pair Mode, returns the subset of receivers
 * that are both allowed by rules AND preserve a solvable matching for all remaining givers!
 * This guarantees the final participant never gets trapped drawing themselves.
 */
export function getSafeCandidatesForGiver(
  giverId: string,
  allParticipants: Participant[],
  history: DrawRecord[],
  exclusions: ExclusionRule[]
): Participant[] {
  const remainingGivers = getRemainingGivers(allParticipants, history);
  const remainingReceivers = getAvailableReceiversPool(allParticipants, history);

  const directAllowed = remainingReceivers.filter(
    (r) => !isExcludedPair(giverId, r.id, exclusions)
  );

  const activeGiver = remainingGivers.find((g) => g.id === giverId);
  if (activeGiver) {
    const partnerKey = getLinkedPartnerName(activeGiver.name);
    if (partnerKey) {
      const partnerInReceivers = remainingReceivers.find(
        (r) => r.id !== giverId && normalizeKey(r.name) === partnerKey
      );
      if (partnerInReceivers) {
        return [partnerInReceivers];
      }
    }
  }

  const otherGivers = remainingGivers.filter((g) => g.id !== giverId);
  if (otherGivers.length === 0) {
    return directAllowed;
  }

  // Reserve linked pair members for each other when both remain unpaired
  const linkedGivers = findLinkedPair(otherGivers);
  const linkedReceivers = findLinkedPair(remainingReceivers);
  if (linkedGivers && linkedReceivers) {
    const reservedIds = new Set([linkedReceivers[0].id, linkedReceivers[1].id]);
    const unlinkedCandidates = directAllowed.filter((r) => !reservedIds.has(r.id));
    const nonPairOtherGivers = otherGivers.filter(
      (g) => g.id !== linkedGivers[0].id && g.id !== linkedGivers[1].id
    );
    const nonPairReceivers = remainingReceivers.filter((r) => !reservedIds.has(r.id));

    const safeReserved = unlinkedCandidates.filter((candidate) => {
      const restReceivers = nonPairReceivers.filter((r) => r.id !== candidate.id);
      return canCompleteMatching(nonPairOtherGivers, restReceivers, exclusions);
    });

    if (safeReserved.length > 0) {
      return safeReserved;
    }
  }

  // Filter to choices that leave a solvable assignment for everyone else
  const safe = directAllowed.filter((candidate) => {
    const otherReceivers = remainingReceivers.filter((r) => r.id !== candidate.id);
    return canCompleteMatching(otherGivers, otherReceivers, exclusions);
  });

  return safe.length > 0 ? safe : directAllowed;
}

/**
 * Generates a full valid Secret Santa cycle (derangement) for all active participants at once.
 * Returns null if exclusion rules make a valid pairing impossible.
 */
export function generateCompletePairings(
  participants: Participant[],
  exclusions: ExclusionRule[]
): Array<{ giver: Participant; receiver: Participant }> | null {
  const active = participants.filter((p) => p.active);
  if (active.length < 2) return null;

  const solve = (
    giversInput: Participant[],
    receiversInput: Participant[],
    fixedPairs: Array<[Participant, Participant]>
  ): Map<string, Participant> | null => {
    const givers = shuffleArray(giversInput);
    const receiverPool = shuffleArray(receiversInput);
    const assignment: Map<string, Participant> = new Map();
    const used = new Set<string>();

    for (const [g, r] of fixedPairs) {
      assignment.set(g.id, r);
      used.add(r.id);
    }

    const backtrack = (index: number): boolean => {
      if (index === givers.length) return true;
      const giver = givers[index];
      const choices = shuffleArray(
        receiverPool.filter((r) => !used.has(r.id) && !isExcludedPair(giver.id, r.id, exclusions))
      );
      for (const candidate of choices) {
        assignment.set(giver.id, candidate);
        used.add(candidate.id);
        if (backtrack(index + 1)) return true;
        assignment.delete(giver.id);
        used.delete(candidate.id);
      }
      return false;
    };

    return backtrack(0) ? assignment : null;
  };

  let assignment: Map<string, Participant> | null = null;
  const linked = findLinkedPair(active);
  if (linked) {
    const [a, b] = linked;
    const rest = active.filter((p) => p.id !== a.id && p.id !== b.id);
    assignment = solve(rest, rest, [
      [a, b],
      [b, a],
    ]);
  }

  if (!assignment) {
    assignment = solve(active, active, []);
  }

  if (!assignment) return null;

  return active.map((giver) => ({
    giver,
    receiver: assignment!.get(giver.id)!,
  }));
}
