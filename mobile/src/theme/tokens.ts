// Colour tokens — the single source of truth for the app's look.
// Matches the approved mockups: Lime is the default accent, Lavender is optional.

export type Palette = 'lime' | 'lavender';
export type Mode = 'dark' | 'light';

export interface Theme {
  bg: string;        // screen background
  card: string;      // cards, keypad keys, chips
  card2: string;     // tracks, inner cards
  line: string;      // outlines, dashed borders
  divider: string;   // list row separators
  text: string;
  muted: string;     // secondary text (passes 4.5:1 on bg)
  accent: string;    // the one strong colour
  onAccent: string;  // text/icons drawn on the accent
  positive: string;  // money received
  danger: string;    // over limit, delete
  nav: string;       // floating nav bar
  navActive: string; // sliding highlight pill
  navActiveIcon: string;
  navIcon: string;   // inactive nav icons
}

const themes: Record<Palette, Record<Mode, Theme>> = {
  lime: {
    dark: {
      bg: '#0E1014', card: '#191C22', card2: '#262A31', line: '#353A44', divider: '#22262D',
      text: '#F2F4F7', muted: '#9AA1AD', accent: '#D7F56B', onAccent: '#14170A',
      positive: '#D7F56B', danger: '#FF8F84', nav: '#1E2128', navIcon: '#9AA1AD', navActive: '#D7F56B', navActiveIcon: '#14170A',
    },
    light: {
      bg: '#F6F7F3', card: '#FFFFFF', card2: '#ECEEE8', line: '#C9CDC3', divider: '#ECEEE8',
      text: '#15181D', muted: '#5F6670', accent: '#15181D', onAccent: '#E4F79A',
      positive: '#4C7A12', danger: '#B42318', nav: '#15181D', navIcon: '#A3A9B3', navActive: '#D7F56B', navActiveIcon: '#15181D',
    },
  },
  lavender: {
    dark: {
      bg: '#111113', card: '#1C1C21', card2: '#29292F', line: '#3A3A43', divider: '#26262C',
      text: '#F3F2F7', muted: '#A09FAB', accent: '#B9A8FF', onAccent: '#17122E',
      positive: '#B9A8FF', danger: '#FF8F84', nav: '#212127', navIcon: '#A09FAB', navActive: '#B9A8FF', navActiveIcon: '#17122E',
    },
    light: {
      bg: '#F7F6FB', card: '#FFFFFF', card2: '#EEECF5', line: '#CFCBDD', divider: '#EEECF5',
      text: '#1A1824', muted: '#646179', accent: '#5B47C9', onAccent: '#FFFFFF',
      positive: '#5B47C9', danger: '#B42318', nav: '#1A1824', navIcon: '#A9A6BD', navActive: '#B9A8FF', navActiveIcon: '#1A1824',
    },
  },
};

// Category colours are only used in charts and progress bars.
export const chartColors: Record<Mode, string[]> = {
  dark: ['#D7F56B', '#8FB8FF', '#F5A3C7', '#FFC27A', '#B9A8FF', '#7FD9C4', '#FF9C7A', '#C4C9D2'],
  light: ['#7FA51F', '#3D6FD1', '#C7457E', '#C77A1E', '#6A56D6', '#1F8F78', '#B8452F', '#6B7280'],
};

/** Categories store their dark-mode colour; this gives the matching shade for the current mode. */
export function chartColor(stored: string, mode: Mode): string {
  const i = chartColors.dark.findIndex((c) => c.toLowerCase() === stored.toLowerCase());
  return i >= 0 ? chartColors[mode][i] : stored;
}

export function getTheme(palette: Palette, mode: Mode): Theme {
  return themes[palette][mode];
}

export const fonts = {
  regular: 'PlusJakartaSans_400Regular',
  medium: 'PlusJakartaSans_500Medium',
  semibold: 'PlusJakartaSans_600SemiBold',
  bold: 'PlusJakartaSans_700Bold',
  extrabold: 'PlusJakartaSans_800ExtraBold',
} as const;

export const radius = { chip: 999, card: 22, key: 16, button: 18 } as const;
