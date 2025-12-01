
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { DrinkKey } from "./CaffeineContext";


export type WorkPattern = "5x2" | "6x1";
export type Weekday = "Dom" | "Seg" | "Ter" | "Qua" | "Qui" | "Sex" | "Sáb";

export type UserProfile = {
  
  notifySleepReminder: boolean;
  notifyCaffeineCutoff: boolean;
  notifyNapSuggestion: boolean;
  notifyAchievements: boolean;

  
  name: string;
  email?: string;
  avatarUri?: string | undefined;

  
  consecutiveDays: number;
  firstOpenAt: number;
  memberSince: string;     
  totalSleepMin: number;   
  energyPercent: number;   

  
  darkMode: boolean;
  notificationsEnabled: boolean;
  shareData: boolean;

  
  sleepGoalHours: number; 
  sleepWindow: { start: string; end: string }; 
  sleepReminderBeforeMin: number; 
  smartAlarms: boolean;

  
  caffeineDailyLimitMg: number; 
  preferredDrink: DrinkKey;
  cutoffLeadMinutes: number; 

  
  workHours: { start: string; end: string }; 
  workPattern: WorkPattern;
  workDays: Weekday[];
  lunch: { start: string; end: string };
  napsAllowed: boolean;

  
  lastOpenYMD?: string;
};

const STORAGE_KEY = "@profile_v2";

const DEFAULT_PROFILE: UserProfile = {
  
  notifySleepReminder: true,
  notifyCaffeineCutoff: true,
  notifyNapSuggestion: true,
  notifyAchievements: true,

  
  name: "",
  email: "",
  avatarUri: undefined,

  
  consecutiveDays: 1,
  firstOpenAt: Date.now(),
  memberSince: new Date().toISOString().slice(0, 7),
  totalSleepMin: 0,
  energyPercent: 82,

  
  darkMode: false,
  notificationsEnabled: true,
  shareData: false,

  
  sleepGoalHours: 8,
  sleepWindow: { start: "22:30", end: "06:00" },
  sleepReminderBeforeMin: 60,
  smartAlarms: false,

  
  caffeineDailyLimitMg: 400,
  preferredDrink: "coado",
  cutoffLeadMinutes: 300, 

  
  workHours: { start: "09:00", end: "18:00" },
  workPattern: "5x2",
  workDays: ["Seg", "Ter", "Qua", "Qui", "Sex"],
  lunch: { start: "12:00", end: "13:00" },
  napsAllowed: true,

  
  lastOpenYMD: undefined,
};


function ymd(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
    d.getDate()
  ).padStart(2, "0")}`;
}

function minutes(hhmm: string) {
  const [h, m] = hhmm.split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
}

function hhmm(totalMin: number) {
  const m = ((totalMin % (24 * 60)) + 24 * 60) % (24 * 60);
  const h = Math.floor(m / 60);
  const mm = String(m % 60).padStart(2, "0");
  return `${String(h).padStart(2, "0")}:${mm}`;
}


function bestCycles(goalHours: number, wake: string) {
  const cycles = [3, 4, 5, 6, 7, 8].map((c) => ({ cycles: c, min: c * 90 }));
  const target = goalHours * 60;
  const ranked = cycles.sort(
    (a, b) => Math.abs(a.min - target) - Math.abs(b.min - target)
  );
  const w = minutes(wake);
  return ranked.map((o) => ({ ...o, start: hhmm(w - o.min), end: wake }));
}


function cutoffFromWindow(win: { start: string; end: string }, leadMin: number) {
  const cut = minutes(win.start) - leadMin;
  return hhmm(cut);
}



type SleepWindowOption = { cycles: number; start: string; end: string };

type ProfileState = {
  profile: UserProfile;
  loaded: boolean;
  update: (patch: Partial<UserProfile>) => Promise<void>;
  reset: () => Promise<void>;
  getBestSleepWindows: () => SleepWindowOption[];
  cutoffTime: string;
};

const Ctx = createContext<ProfileState | null>(null);

export const ProfileProvider: React.FC<React.PropsWithChildren> = ({ children }) => {
  const [profile, setProfile] = useState<UserProfile>(DEFAULT_PROFILE);
  const [loaded, setLoaded] = useState(false);

  
  useEffect(() => {
    (async () => {
      try {
        const raw = await AsyncStorage.getItem(STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as Partial<UserProfile>;
          setProfile((prev) => ({
            ...prev,
            ...parsed,
            
            notifySleepReminder: parsed.notifySleepReminder ?? true,
            notifyCaffeineCutoff: parsed.notifyCaffeineCutoff ?? true,
            notifyNapSuggestion:  parsed.notifyNapSuggestion  ?? true,
            notifyAchievements:   parsed.notifyAchievements   ?? true,
            
            memberSince:
              parsed.memberSince ??
              new Date((parsed.firstOpenAt ?? prev.firstOpenAt)).toISOString().slice(0, 7),
          }));
        } else {
          
          setProfile((p) => ({
            ...p,
            lastOpenYMD: ymd(),
            memberSince: new Date(p.firstOpenAt).toISOString().slice(0, 7),
          }));
        }
      } catch (e) {
        console.warn("Profile load fail:", e);
      } finally {
        setLoaded(true);
      }
    })();
  }, []);

  
  useEffect(() => {
    if (!loaded) return;
    const today = ymd();
    setProfile((prev) => {
      if (!prev.lastOpenYMD) return { ...prev, lastOpenYMD: today };
      if (prev.lastOpenYMD === today) return prev;
      const last = new Date(prev.lastOpenYMD + "T00:00:00");
      const now = new Date(today + "T00:00:00");
      const diff = Math.round((+now - +last) / (1000 * 60 * 60 * 24));
      const consecutiveDays = diff === 1 ? prev.consecutiveDays + 1 : 1;
      return { ...prev, lastOpenYMD: today, consecutiveDays };
    });
  }, [loaded]);

  
  useEffect(() => {
    if (!loaded) return;
    (async () => {
      try {
        await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(profile));
      } catch (e) {
        console.warn("Profile save fail:", e);
      }
    })();
  }, [profile, loaded]);

  const update = useCallback(async (patch: Partial<UserProfile>) => {
    setProfile((prev) => ({ ...prev, ...patch }));
  }, []);

  const reset = useCallback(async () => {
    const base: UserProfile = {
      ...DEFAULT_PROFILE,
      firstOpenAt: Date.now(),
      memberSince: new Date().toISOString().slice(0, 7),
      lastOpenYMD: ymd(),
    };
    setProfile(base);
    try {
      await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(base));
    } catch {}
  }, []);

  
  const getBestSleepWindows = useCallback((): SleepWindowOption[] => {
    const workStartMin = minutes(profile.workHours.start);
    const workEndMin = minutes(profile.workHours.end);

    const wakeMin = workStartMin - 60;            
    const earliestStartMin = workEndMin + 60;     

    const wake = hhmm(wakeMin);
    const candidates = bestCycles(profile.sleepGoalHours, wake);

    
    const W = ((wakeMin % 1440) + 1440) % 1440;        
    const E = ((earliestStartMin % 1440) + 1440) % 1440;

    const withAbs = candidates.map((r) => {
      const s = minutes(r.start);
      const sAbs = s <= W ? s + 1440 : s; 
      return { ...r, _sAbs: sAbs, _eAbs: E };
    });

    let list = withAbs.filter((r) => (r as any)._sAbs >= (r as any)._eAbs); 

    if (list.length < 3) {
      const E30 = E + 30;
      list = withAbs.filter((r) => (r as any)._sAbs >= E30);
    }
    if (list.length === 0) list = withAbs;

    return list.slice(0, 5).map((r) => ({
      cycles: (r as any).cycles,
      start: (r as any).start,
      end: (r as any).end,
    }));
  }, [profile.sleepGoalHours, profile.workHours.start, profile.workHours.end]);

  
  const cutoffTime = useMemo(
    () => cutoffFromWindow(profile.sleepWindow, profile.cutoffLeadMinutes),
    [profile.sleepWindow, profile.cutoffLeadMinutes]
  );

  const value: ProfileState = {
    profile,
    loaded,
    update,
    reset,
    getBestSleepWindows,
    cutoffTime,
  };

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
};

export function useProfile() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useProfile deve ser usado dentro de <ProfileProvider>");
  return ctx;
}
