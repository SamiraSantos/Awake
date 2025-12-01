import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Haptics from "expo-haptics";
import { useProfile } from "./ProfileContext";

const STORAGE_KEY = "@sleep_v1";

export type SleepSession = {
  id: string;
  startTs: number;          
  endTs: number;            
  durationMin: number;      
  plannedStart: string;     
  plannedEnd: string;
  cyclesPlanned: number;    
  source: "manual" | "alarm";
};

type ActiveSleep = {
  startedAt: number;
  plannedStart: string;
  plannedEnd: string;
  cyclesPlanned: number;
};

type SleepState = {
  active?: ActiveSleep;
  sessions: SleepSession[];

  startSleep: (plan: { start: string; end: string; cycles: number }) => Promise<void>;
  stopSleep: (source?: "manual" | "alarm") => Promise<SleepSession | null>;
  clearHistory: () => Promise<void>;
};

const Ctx = createContext<SleepState | null>(null);

function minsBetween(a: number, b: number) {
  return Math.max(0, Math.round((b - a) / 60000));
}
function newId() {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export const SleepProvider: React.FC<React.PropsWithChildren> = ({ children }) => {
  const [active, setActive] = useState<ActiveSleep | undefined>(undefined);
  const [sessions, setSessions] = useState<SleepSession[]>([]);
  const { profile, update } = useProfile();

  useEffect(() => {
    (async () => {
      try {
        const raw = await AsyncStorage.getItem(STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          setActive(parsed.active ?? undefined);
          setSessions(parsed.sessions ?? []);
        }
      } catch {}
    })();
  }, []);

  useEffect(() => {
    (async () => {
      try {
        await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify({ active, sessions }));
      } catch {}
    })();
  }, [active, sessions]);

  const startSleep = useCallback(async (plan: { start: string; end: string; cycles: number }) => {
    setActive({
      startedAt: Date.now(),
      plannedStart: plan.start,
      plannedEnd: plan.end,
      cyclesPlanned: plan.cycles,
    });
    try { await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); } catch {}
  }, []);

  const stopSleep = useCallback(async (source: "manual" | "alarm" = "manual") => {
    if (!active) return null;
    const endTs = Date.now();
    const durationMin = minsBetween(active.startedAt, endTs);
    const session: SleepSession = {
      id: newId(),
      startTs: active.startedAt,
      endTs,
      durationMin,
      plannedStart: active.plannedStart,
      plannedEnd: active.plannedEnd,
      cyclesPlanned: active.cyclesPlanned,
      source,
    };
    setSessions((prev) => [session, ...prev]);
    setActive(undefined);

    
    await update({ totalSleepMin: profile.totalSleepMin + durationMin });

    try { await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success); } catch {}
    return session;
  }, [active, profile.totalSleepMin, update]);

  const clearHistory = useCallback(async () => {
    setSessions([]);
    setActive(undefined);
  }, []);

  const value = useMemo(() => ({ active, sessions, startSleep, stopSleep, clearHistory }), [
    active, sessions, startSleep, stopSleep, clearHistory
  ]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
};

export function useSleep() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useSleep deve ser usado dentro de <SleepProvider>");
  return ctx;
}
