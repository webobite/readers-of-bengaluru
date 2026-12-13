import type { Status } from '../status'
// SAMPLE READERS — fictional people, for prototyping only. The books are real; the people are not.
// Replace with real, consented reader profiles before sharing publicly.
//
// The fields keep their database names but mean reading things here:
//   role = what kind of reader · company = where they read (home library or spot)
//   building = currently reading · previously = last finished · skills = favourite genres
//   openToWork = open to a reading buddy

export type Profile = {
  id: string
  name: string
  role: string
  company: string
  /** Where in Bengaluru they say they're from (not where they stand in the scene). */
  location: string
  building?: string
  previously?: string
  openToWork: boolean
  skills: string[]
  links: { portfolio?: string; linkedin?: string; x?: string }
  /** Character style from the roster. */
  character: string
  /** Where they spend time in the district. Either a fixed spot or a looping walk. */
  spot?: { x: number; z: number; face: number }
  path?: [number, number][]
  pause?: number
  /** Fictional sample person (not a real profile). */
  sample?: boolean
  /** Their status above the nameplate (Phase 5F): a short line + emoji. */
  status?: Status
}

const PI = Math.PI

export const PEOPLE: Profile[] = [
  // --- Cubbon Park -------------------------------------------------------------------
  {
    id: 'ananya',
    status: { emoji: '📚', text: 'Halfway through Parva. Ask me anything except the ending', expiresAt: null },
    name: 'ANANYA RAO',
    role: 'Kannada classics reader',
    company: 'State Central Library',
    location: 'Cubbon Park',
    building: 'Parva by S. L. Bhyrappa',
    previously: 'Samskara by U. R. Ananthamurthy',
    skills: ['Kannada fiction', 'Epics', 'Translation'],
    openToWork: true,
    links: {},
    character: 'designer',
    spot: { x: -4.6, z: -11.4, face: 0.2 },
  },
  {
    id: 'priya',
    status: { emoji: '🤝', text: 'Starting a Saturday book club. Two seats left', expiresAt: null },
    name: 'PRIYA NAIR',
    role: 'Book club host',
    company: 'Reading lawn',
    location: 'Cubbon Park',
    building: 'The God of Small Things by Arundhati Roy',
    skills: ['Literary fiction', 'Book clubs', 'Essays'],
    openToWork: true,
    links: {},
    character: 'founder',
    spot: { x: -29.8, z: 17.4, face: 0.6 },
  },
  {
    id: 'nikhil',
    name: 'NIKHIL JOSHI',
    role: 'History buff',
    company: 'State Central Library',
    location: 'Cubbon Park',
    building: 'The Anarchy by William Dalrymple',
    previously: 'India After Gandhi by Ramachandra Guha',
    skills: ['History', 'Biography', 'Old maps'],
    openToWork: false,
    links: {},
    character: 'investor',
    spot: { x: 21.6, z: 7.9, face: 0.1 },
  },
  {
    id: 'vikram',
    status: { emoji: '🎧', text: 'Audiobook on, walking laps. Wave if you like', expiresAt: null },
    name: 'VIKRAM REDDY',
    role: 'Audiobook walker',
    company: 'The avenue',
    location: 'Cubbon Park',
    previously: 'Sapiens by Yuval Noah Harari',
    skills: ['Non-fiction', 'Science', 'Audiobooks'],
    openToWork: false,
    links: {},
    character: 'pm',
    path: [
      [-30, 1.6],
      [30, 1.6],
    ],
    pause: 2,
  },
  {
    id: 'meera',
    status: { emoji: '✏️', text: 'Reading poems aloud at the bandstand, 5 PM', expiresAt: null },
    name: 'MEERA IYER',
    role: 'Poetry reader',
    company: 'The bandstand',
    location: 'Cubbon Park',
    building: 'Gitanjali by Rabindranath Tagore',
    previously: 'The Essential Rumi',
    skills: ['Poetry', 'Reading aloud', 'Kannada poetry'],
    openToWork: true,
    links: {},
    character: 'creative',
    path: [
      [38, 7],
      [38, 20.2],
      [26, 20.2],
    ],
    pause: 2.5,
  },
  {
    id: 'sam',
    name: "SAM D'SOUZA",
    role: 'Sci-fi reader',
    company: 'Bamboo grove',
    location: 'Cubbon Park',
    building: 'Project Hail Mary by Andy Weir',
    previously: 'The Left Hand of Darkness by Ursula K. Le Guin',
    skills: ['Science fiction', 'Fantasy', 'Short stories'],
    openToWork: true,
    links: {},
    character: 'bot',
    spot: { x: 31.8, z: -15, face: PI },
  },
  {
    id: 'aishwarya',
    status: { emoji: '🙋', text: 'Reading to my 6-year-old here on Sundays', expiresAt: null },
    name: 'AISHWARYA DAS',
    role: 'Parent and picture-book reader',
    company: 'Children’s Library',
    location: 'Cubbon Park',
    building: 'Malgudi Days by R. K. Narayan',
    skills: ['Children’s books', 'Picture books', 'Short stories'],
    openToWork: false,
    links: {},
    character: 'hero',
    spot: { x: -28.4, z: -13.8, face: PI },
  },
  // --- Koramangala ---------------------------------------------------------------------
  {
    id: 'karthik',
    status: { emoji: '🧠', text: 'Ask me for a thriller you can’t put down', expiresAt: null },
    name: 'KARTHIK SHETTY',
    role: 'Thriller reader',
    company: 'Neighbourhood library',
    location: 'Koramangala',
    building: 'The Silent Patient by Alex Michaelides',
    skills: ['Thrillers', 'Crime', 'Mystery'],
    openToWork: true,
    links: {},
    character: 'rockstar',
    path: [
      [13, 13],
      [27, 13],
      [27, 27],
      [13, 27],
    ],
    pause: 0.8,
  },
  {
    id: 'farah',
    status: { emoji: '', text: 'New in Bengaluru, looking for a reading buddy!', expiresAt: null },
    name: 'FARAH KHAN',
    role: 'Memoir reader',
    company: 'Café corner',
    location: 'Koramangala',
    building: 'Educated by Tara Westover',
    skills: ['Memoir', 'Essays', 'Travel writing'],
    openToWork: true,
    links: {},
    character: 'moonshot',
    spot: { x: 6.6, z: 16.6, face: 0 },
  },
  {
    id: 'rahul',
    name: 'RAHUL BHAT',
    role: 'Business books reader',
    company: 'Home shelf',
    location: 'Koramangala',
    building: 'The Psychology of Money by Morgan Housel',
    previously: 'Atomic Habits by James Clear',
    skills: ['Business', 'Self-help', 'Economics'],
    openToWork: false,
    links: {},
    character: 'developer',
    spot: { x: 11, z: -5.85, face: PI },
  },
  // --- HSR Layout ----------------------------------------------------------------------
  {
    id: 'arjun',
    status: { emoji: '☕', text: 'Reading at the café till 7. Come say hi', expiresAt: null },
    name: 'ARJUN MENON',
    role: 'Graphic novel reader',
    company: 'Brew Lab',
    location: 'HSR Layout',
    building: 'Persepolis by Marjane Satrapi',
    skills: ['Graphic novels', 'Comics', 'Manga'],
    openToWork: true,
    links: {},
    character: 'maker',
    spot: { x: -36, z: 9.4, face: 0 },
  },
  {
    id: 'rohan',
    name: 'ROHAN GOWDA',
    role: 'Science reader',
    company: 'Sector 2 park',
    location: 'HSR Layout',
    building: 'A Brief History of Time by Stephen Hawking',
    skills: ['Popular science', 'Physics', 'Space'],
    openToWork: false,
    links: {},
    character: 'designer',
    spot: { x: 20, z: 10.6, face: 0 },
  },
]
