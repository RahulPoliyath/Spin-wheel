export interface Participant {
  id: string;
  name: string;
  active: boolean;
  colorIndex: number;
}

export interface ExclusionRule {
  id: string;
  personAId: string;
  personBId: string;
  mutual: boolean;
}

export type WheelMode = 'single' | 'pairs';

export type SoundTheme = 'classic' | 'musicbox' | 'muted';

export type SpinDurationKey = 'quick' | 'classic' | 'dramatic';

export type AppView = 'wheel' | 'participants' | 'results' | 'rules';

export interface DrawRecord {
  id: string;
  timestamp: number;
  mode: WheelMode;
  winnerId: string;
  winnerName: string;
  giverId?: string;
  giverName?: string;
  revealed: boolean;
}

export interface WheelSettings {
  mode: WheelMode;
  spinDuration: SpinDurationKey;
  autoRemoveWinner: boolean;
  soundTheme: SoundTheme;
  volume: number;
  hideResultUntilClick: boolean;
}

export interface AppState {
  participants: Participant[];
  exclusions: ExclusionRule[];
  history: DrawRecord[];
  settings: WheelSettings;
  currentGiverId: string | null;
}

export const MAX_PARTICIPANTS = 20;

export const SPIN_DURATION_MS: Record<SpinDurationKey, number> = {
  quick: 4200,
  classic: 6500,
  dramatic: 9200,
};

export interface WedgePalette {
  bg: string;
  bgInner: string;
  text: string;
  accent: string;
  label: string;
}

export const WHEEL_PALETTE: WedgePalette[] = [
  {
    bg: '#8C2326',
    bgInner: '#6D191B',
    text: '#F7EFE2',
    accent: '#E5C380',
    label: 'Venetian Crimson',
  },
  {
    bg: '#154437',
    bgInner: '#0F3027',
    text: '#F6EFE1',
    accent: '#DDBE7B',
    label: 'Alpine Evergreen',
  },
  {
    bg: '#EDE3D0',
    bgInner: '#DDD0B8',
    text: '#1D2B27',
    accent: '#9E7936',
    label: 'Warm Ivory',
  },
  {
    bg: '#4A1F2D',
    bgInner: '#361620',
    text: '#F6EDE0',
    accent: '#E2BE79',
    label: 'Mulled Burgundy',
  },
  {
    bg: '#233A3E',
    bgInner: '#182A2D',
    text: '#F4EDE1',
    accent: '#D8B774',
    label: 'Spruce Slate',
  },
  {
    bg: '#6E4E2E',
    bgInner: '#52381F',
    text: '#FBF4E7',
    accent: '#F0D395',
    label: 'Burnished Walnut',
  },
];

export const DEFAULT_PARTICIPANTS: Participant[] = [
  { id: 'p-elena', name: 'Elena', active: true, colorIndex: 0 },
  { id: 'p-marcus', name: 'Marcus', active: true, colorIndex: 1 },
  { id: 'p-sophia', name: 'Sophia', active: true, colorIndex: 2 },
  { id: 'p-julian', name: 'Julian', active: true, colorIndex: 3 },
  { id: 'p-claire', name: 'Claire', active: true, colorIndex: 4 },
  { id: 'p-mateo', name: 'Mateo', active: true, colorIndex: 5 },
  { id: 'p-nadia', name: 'Nadia', active: true, colorIndex: 0 },
  { id: 'p-arthur', name: 'Arthur', active: true, colorIndex: 1 },
];

export const DEFAULT_SETTINGS: WheelSettings = {
  mode: 'single',
  spinDuration: 'classic',
  autoRemoveWinner: false,
  soundTheme: 'classic',
  volume: 0.72,
  hideResultUntilClick: true,
};
