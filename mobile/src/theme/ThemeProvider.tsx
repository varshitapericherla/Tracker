import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';
import { useColorScheme } from 'react-native';
import { getTheme, type Mode, type Palette, type Theme } from './tokens';

type ModeSetting = Mode | 'auto';

interface ThemeContextValue {
  theme: Theme;
  mode: Mode;
  palette: Palette;
  modeSetting: ModeSetting;
  setPalette: (p: Palette) => void;
  setModeSetting: (m: ModeSetting) => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const system = useColorScheme();
  // Dark is the default look; "auto" follows the phone setting.
  const [modeSetting, setModeSetting] = useState<ModeSetting>('dark');
  const [palette, setPalette] = useState<Palette>('lime');

  const mode: Mode = modeSetting === 'auto' ? (system === 'light' ? 'light' : 'dark') : modeSetting;

  const value = useMemo(
    () => ({ theme: getTheme(palette, mode), mode, palette, modeSetting, setPalette, setModeSetting }),
    [palette, mode, modeSetting],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used inside <ThemeProvider>');
  return ctx;
}
