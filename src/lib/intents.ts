// Why two people connect (CLAUDE.md Phase 5G). Shared by the game and the emails.

export type Intent = 'coffee' | 'work' | 'ideas' | 'build' | 'hangout'

export const INTENTS: { id: Intent; emoji: string; label: string; verb: string }[] = [
  // The ids are stored in the database (connections.intent), so they keep their original names;
  // only what people see changed for Readers of Bengaluru.
  { id: 'coffee', emoji: '☕', label: 'TALK BOOKS OVER COFFEE', verb: 'talk books over coffee' },
  { id: 'work', emoji: '📖', label: 'READ TOGETHER', verb: 'read together' },
  { id: 'ideas', emoji: '🧠', label: 'SWAP RECOMMENDATIONS', verb: 'swap book recommendations' },
  { id: 'build', emoji: '🤝', label: 'START A BOOK CLUB', verb: 'start a book club' },
  { id: 'hangout', emoji: '🔁', label: 'SWAP BOOKS', verb: 'swap books' },
]

export const intentOf = (id: string) => INTENTS.find((i) => i.id === id) ?? INTENTS[0]
