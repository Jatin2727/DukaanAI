import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { useColorScheme } from 'react-native';
import { dark, light, Palette } from '@/constants/theme';

export type ThemePref = 'system' | 'light' | 'dark';
type Ctx = { c: Palette; isDark: boolean; pref: ThemePref; setPref: (p: ThemePref) => void };

const ThemeCtx = createContext<Ctx>({ c: dark, isDark: true, pref: 'system', setPref: () => {} });
const KEY = 'dukaanai.theme';

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const system = useColorScheme();
  const [pref, setPrefState] = useState<ThemePref>('dark');

  useEffect(() => {
    AsyncStorage.getItem(KEY).then((v) => {
      if (v === 'light' || v === 'dark' || v === 'system') setPrefState(v);
    });
  }, []);

  const value = useMemo(() => {
    const isDark = pref === 'system' ? system !== 'light' : pref === 'dark';
    return {
      c: isDark ? dark : light,
      isDark,
      pref,
      setPref: (p: ThemePref) => {
        setPrefState(p);
        AsyncStorage.setItem(KEY, p);
      },
    };
  }, [pref, system]);

  return <ThemeCtx.Provider value={value}>{children}</ThemeCtx.Provider>;
}

export const useTheme = () => useContext(ThemeCtx);
