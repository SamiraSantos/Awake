import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Alert, Platform } from 'react-native';
import * as Haptics from 'expo-haptics';
import { useProfile } from "../context/ProfileContext";
export type DrinkKey = 'espresso' | 'cappuccino' | 'coado' | 'leite';

export const DRINKS: Record<DrinkKey, { name: string; mg: number }> = {
  espresso:   { name: 'Espresso',       mg: 65 },
  cappuccino: { name: 'Cappuccino',     mg: 80 },
  coado:      { name: 'Café Coado',     mg: 95 },
  leite:      { name: 'Café com Leite', mg: 50 },
};

export type Entry = {
  id: string;
  mg: number;
  ts: number;
  drink?: DrinkKey;     
  label?: string;       
};

type CaffeineState = {
  entries: Entry[];
  todayEntries: Entry[];
  todayTotal: number;
  cupsToday: number;
  DAILY_LIMIT: number;


  removeLastToday: () => Promise<void>;
  removeEntry: (id: string) => Promise<void>;
  addDrink: (drink: DrinkKey) => Promise<void>;
  addCustom: (label: string, mg: number) => Promise<void>;
  clearDay: (date?: Date) => Promise<void>;
};

const STORAGE_KEY = '@caffeine_entries_v2';
const Ctx = createContext<CaffeineState | null>(null);

function isSameLocalDay(a: Date, b: Date) {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}
function newId() {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export const CaffeineProvider: React.FC<React.PropsWithChildren> = ({ children }) => {
  const [entries, setEntries] = useState<Entry[]>([]);
  const { update: updateProfile, profile } = useProfile();
  const DAILY_LIMIT = profile?.caffeineDailyLimitMg ?? 400;

  useEffect(() => {
    (async () => {
      try {
        const raw = await AsyncStorage.getItem(STORAGE_KEY);
        if (raw) setEntries(JSON.parse(raw));
      } catch (e) { console.warn('Falha ao carregar cafeína:', e); }
    })();
  }, []);

  useEffect(() => {
    (async () => {
      try { await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(entries)); }
      catch (e) { console.warn('Falha ao salvar cafeína:', e); }
    })();
  }, [entries]);

  
  const todayEntries = useMemo(() => {
    const today = new Date();
    return entries
      .filter(e => isSameLocalDay(new Date(e.ts), today))
      .sort((a, b) => b.ts - a.ts);
  }, [entries]);

  const todayTotal = useMemo(() => todayEntries.reduce((s, e) => s + e.mg, 0), [todayEntries]);
  const cupsToday = todayEntries.length;

  const vibrate = useCallback(async () => {
    if (Platform.OS !== 'web') {
      try { await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); } catch {}
    }
  }, []);

  const postAddCheck = useCallback((newTotal: number) => {
    if (newTotal > DAILY_LIMIT) {
      Alert.alert(
        'Atenção com a cafeína',
        `Você ultrapassou o limite diário de ${DAILY_LIMIT} mg.\nTotal de hoje: ${newTotal} mg.`
      );
    }
  }, [DAILY_LIMIT]);

const addDrink = useCallback(async (drink: DrinkKey) => {
  const def = DRINKS[drink];
  const entry: Entry = { id: newId(), mg: def.mg, ts: Date.now(), drink };
  setEntries(prev => [entry, ...prev]);
  await vibrate();
  postAddCheck(todayTotal + def.mg);
  
  try { await updateProfile({ energyPercent: 100 }); } catch {}
}, [postAddCheck, todayTotal, vibrate, updateProfile]);

const addCustom = useCallback(async (label: string, mg: number) => {
  const entry: Entry = { id: newId(), mg, ts: Date.now(), label };
  setEntries(prev => [entry, ...prev]);
  await vibrate();
  postAddCheck(todayTotal + mg);
  
  try { await updateProfile({ energyPercent: 100 }); } catch {}
}, [postAddCheck, todayTotal, vibrate, updateProfile]);

  const clearDay = useCallback(async (date?: Date) => {
    const d = date ?? new Date();
    setEntries(prev => prev.filter(e => !isSameLocalDay(new Date(e.ts), d)));
  }, []);

  const removeLastToday = useCallback(async () => {
    setEntries((prev) => {
      const today = new Date();
      const idx = prev.findIndex((e) => isSameLocalDay(new Date(e.ts), today));
      if (idx === -1) return prev;
      const copy = [...prev];
      copy.splice(idx, 1);
      return copy;
    });
    if (Platform.OS !== 'web') { try { await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); } catch {} }
  }, []);

  const removeEntry = useCallback(async (id: string) => {
    setEntries((prev) => prev.filter((e) => e.id !== id));
    if (Platform.OS !== 'web') { try { await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); } catch {} }
  }, []);

  const value: CaffeineState = {
    entries, todayEntries, todayTotal, cupsToday, DAILY_LIMIT,
    addDrink, addCustom, clearDay,
    removeLastToday, removeEntry,
  };

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
};

export function useCaffeine() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useCaffeine deve ser usado dentro de <CaffeineProvider>');
  return ctx;
}
