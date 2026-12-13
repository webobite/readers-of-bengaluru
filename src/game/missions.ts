// FIRST CHAPTER missions (the foundation's Day Zero): the first things a new reader does in the city.
// The rules, as plain functions (tested in missions.test.ts); the store that follows the game is missionsStore.ts.

export type MissionId = 'note' | 'shelf' | 'library' | 'reach' | 'cross' | 'invite'

// Reading missions: say what you're reading, bring your shelf, find the library, meet a reader, see another district.
// Ids are kept from the foundation's Day Zero so progress already saved in a browser still counts.
export const MISSIONS: { id: MissionId; title: string; hint: string; bonus?: boolean }[] = [
  { id: 'note', title: 'PUT YOUR BOOK UP', hint: 'Set a status about what you’re reading.' },
  { id: 'shelf', title: 'STOCK YOUR SHELF', hint: 'Import your shelf from your book library.' },
  { id: 'library', title: 'VISIT THE LIBRARY', hint: 'Walk up to the State Central Library and press B.' },
  { id: 'reach', title: 'SAY HI TO A READER', hint: 'Walk up to someone whose book you like and say hi.' },
  { id: 'cross', title: 'CROSS OVER', hint: 'Take the portal to another district.' },
  { id: 'invite', title: 'BRING A READER', hint: 'Share one of your invite codes.', bonus: true },
]

/** Newly true facts join the done list (in mission order); nothing ever leaves it. */
export function latch(done: MissionId[], facts: Partial<Record<MissionId, boolean>>): MissionId[] {
  const next = MISSIONS.filter((m) => done.includes(m.id) || facts[m.id]).map((m) => m.id)
  return next.length === done.length ? done : next
}

/** The first mission not done yet, or null when they all are. */
export const currentMission = (done: MissionId[]): MissionId | null => MISSIONS.find((m) => !done.includes(m.id))?.id ?? null

export const allDone = (done: MissionId[]) => currentMission(done) === null
