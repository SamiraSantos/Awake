import React, { useEffect, useMemo, useState } from "react";
import { View, Text, StyleSheet, Pressable, ScrollView, Platform } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import Header from "../../components/Header";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { LinearGradient } from "expo-linear-gradient";
import { useProfile } from "../context/ProfileContext";
import { useCaffeine } from "../context/CaffeineContext";
import { theme } from "../theme";

import { Svg, Polyline, Line, Circle } from "react-native-svg";


const dayNames = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
function atNoon(d: Date) { const x = new Date(d); x.setHours(12,0,0,0); return x; }
function startOfDay(d: Date) { const x = new Date(d); x.setHours(0,0,0,0); return x; }
function endOfDay(d: Date) { const x = new Date(d); x.setHours(23,59,59,999); return x; }
function addDays(d: Date, days: number) { const x = new Date(d); x.setDate(x.getDate() + days); return x; }
function fmtHours(min: number) {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return `${h}h${m ? ` ${m}m` : ""}`;
}
function durationHM(startHM: string, endHM: string) {
  const base = new Date();
  const [sh, sm] = startHM.split(":").map(Number);
  const [eh, em] = endHM.split(":").map(Number);
  const a = new Date(base); a.setHours(sh||0, sm||0, 0, 0);
  let b = new Date(base);   b.setHours(eh||0, em||0, 0, 0);
  if (b.getTime() <= a.getTime()) b = addDays(b, 1);
  return Math.round((b.getTime() - a.getTime())/60000);
}


type SleepEntry = { id: string; start: number; end: number; minutes: number };
type NapEntry = { id: string; type: "Quick"|"Power"|"Recovery"; start: number; end: number; durationMin: number };
const NAP_STORAGE = "@awake:naps_v1";
const SLEEP_STORAGE = "@awake:sleep_history_v1";


function MiniLineChart({
  values, width = 320, height = 80, stroke = "#7B3AED", padX = 8, padY = 8,
}: { values: number[]; width?: number; height?: number; stroke?: string; padX?: number; padY?: number; }) {
  const W = width, H = height;
  const innerW = W - padX * 2;
  const innerH = H - padY * 2;
  const max = Math.max(1, ...values);
  const min = Math.min(...values, 0);
  const span = Math.max(1, max - min);
  const pts = values.map((v, i) => {
    const x = padX + (values.length === 1 ? innerW/2 : (i * innerW) / (values.length - 1));
    const y = padY + innerH - ((v - min) / span) * innerH;
    return `${x},${y}`;
  });
  const circles = values.map((v, i) => {
    const x = padX + (values.length === 1 ? innerW/2 : (i * innerW) / (values.length - 1));
    const y = padY + innerH - ((v - min) / span) * innerH;
    return { x, y };
  });
  return (
    <Svg width={W} height={H}>
      <Line x1={padX} y1={H - padY} x2={W - padX} y2={H - padY} stroke="#00000015" strokeWidth={1}/>
      <Polyline points={pts.join(" ")} fill="none" stroke={stroke} strokeWidth={2}/>
      {circles.map((c, i) => <Circle key={i} cx={c.x} cy={c.y} r={2.5} fill={stroke} />)}
    </Svg>
  );
}


export default function Metricas() {
  const { profile, update } = useProfile();
  const { entries: cafEntries } = useCaffeine();
  const [tab, setTab] = useState<"tendencias" | "conquistas">("tendencias");

  const dark = profile.darkMode;
  const colors = useMemo(() => ({
    bg: dark ? "#000" : "#fff",
    text: dark ? "#EDEAFF" : "#2F056C",
    sub: dark ? "#BFB6E8" : "#6B5CA5",
    card: dark ? "#16122A" : "#fff",
    border: dark ? "#26223F" : "#EEE6FF",
    chipBg: dark ? "#211A3A" : "#F3E8FF",
    progressBg: dark ? "#241C3F" : "#EDE9FE",
    goodBg: "#dcfce7", goodFg: "#22c55e",
    warnBg: "#fef3c7", warnFg: "#b45309",
    primary: theme.colors.primary,
  }), [dark]);

  
  const [sleepHistory, setSleepHistory] = useState<SleepEntry[]>([]);
  useEffect(() => {
    (async () => {
      try {
        const raw = await AsyncStorage.getItem(SLEEP_STORAGE);
        setSleepHistory(raw ? JSON.parse(raw) : []);
      } catch {
        setSleepHistory([]);
      }
    })();
  }, []);

  const sleepGoalMinPerDay = useMemo(
    () => durationHM(profile.sleepWindow.start, profile.sleepWindow.end),
    [profile.sleepWindow.start, profile.sleepWindow.end]
  );

  const last7 = useMemo(() => {
    
    const today = startOfDay(new Date());
    const days = Array.from({ length: 7 }).map((_, i) => startOfDay(addDays(today, -i))).reverse();

    return days.map(d0 => {
      
      const winEnd = atNoon(d0);                  
      const winStart = atNoon(addDays(d0, -1));   
      const ws = winStart.getTime();
      const we = winEnd.getTime();

      
      let totalMin = 0;
      for (const e of sleepHistory) {
        const a = Math.max(e.start, ws);
        const b = Math.min(e.end, we);
        if (b > a) totalMin += Math.round((b - a) / 60000);
      }

      return { day: dayNames[d0.getDay()], date: d0, totalMin };
    });
  }, [sleepHistory]);

  const weekSleepMin = useMemo(() => last7.reduce((s, d) => s + d.totalMin, 0), [last7]);
  const weekSleepGoalMin = sleepGoalMinPerDay * 7;
  const sleepPct = weekSleepGoalMin > 0 ? Math.min(100, Math.round((weekSleepMin / weekSleepGoalMin) * 100)) : 0;

  
  const energyPct = useMemo(() => {
    if (!last7.length || sleepGoalMinPerDay <= 0) return 0;
    const daily = last7.map(d => Math.max(40, Math.min(100, Math.round((d.totalMin / sleepGoalMinPerDay) * 100))));
    return Math.round(daily.reduce((a,b)=>a+b,0) / daily.length);
  }, [last7, sleepGoalMinPerDay]);
  React.useEffect(() => {
    
    update({ energyPercent: energyPct });
  }, [energyPct, update]);
  
  const now = new Date();
  const sevenAgo = addDays(now, -6);
  const prev14Start = addDays(now, -13);
  const prev7End = addDays(now, -7);

  const weekCafMg = cafEntries
    .filter(e => {
      const d = new Date(e.ts);
      return d >= startOfDay(sevenAgo) && d <= endOfDay(now);
    })
    .reduce((s, e) => s + e.mg, 0);

  const prevWeekCafMg = cafEntries
    .filter(e => {
      const d = new Date(e.ts);
      return d >= startOfDay(prev14Start) && d <= endOfDay(prev7End);
    })
    .reduce((s, e) => s + e.mg, 0);

  const cafReductionPct = useMemo(() => {
    if (prevWeekCafMg <= 0) return weekCafMg > 0 ? -100 : 0;
    const delta = prevWeekCafMg - weekCafMg;
    return Math.round((delta / prevWeekCafMg) * 100);
  }, [weekCafMg, prevWeekCafMg]);

  
  const sleepSeries = last7.map(d => Math.round(d.totalMin / 60)); // horas
  const energySeries = last7.map(d =>
    sleepGoalMinPerDay > 0
      ? Math.max(40, Math.min(100, Math.round((d.totalMin / sleepGoalMinPerDay) * 100)))
      : 0
  );
  const caffeineSeries = (() => {
    const days = last7.map(d => ({ d0: startOfDay(d.date), d1: endOfDay(d.date) }));
    return days.map(({ d0, d1 }) =>
      cafEntries
        .filter(e => {
          const t = new Date(e.ts).getTime();
          return t >= d0.getTime() && t <= d1.getTime();
        })
        .reduce((s, e) => s + e.mg, 0)
    );
  })();

  
  const [napHistory, setNapHistory] = useState<NapEntry[]>([]);
  useEffect(() => {
    (async () => {
      try {
        const rawNap = await AsyncStorage.getItem(NAP_STORAGE);
        setNapHistory(rawNap ? JSON.parse(rawNap) : []);
      } catch {
        setNapHistory([]);
      }
    })();
  }, []);

  const consistentSleeper = last7.every(d => d.totalMin >= 7 * 60);
  const caffeineMaster   = cafReductionPct >= 10;
  const highEnergy       = energyPct >= 90;

  const last30Start = startOfDay(addDays(now, -29));
  const napsLast30  = napHistory.filter(n => n.start >= last30Start.getTime());
  const napsThisWeek = napHistory.filter(n => n.start >= startOfDay(addDays(now, -6)).getTime());

  const napMaster = napsLast30.length >= 10;                 
  const powerPro  = napsThisWeek.filter(n => n.type === "Power").length >= 3; 

  
  const tileShadow = Platform.select({
    ios:  { shadowColor: "#000", shadowOpacity: 0.05, shadowRadius: 8, shadowOffset: { width: 0, height: 4 } },
    android: { elevation: 2 },
    default: {},
  });

  return (
    <SafeAreaView edges={["top"]} style={{ flex: 1, backgroundColor: colors.bg }}>
      <Header title="Awake" compact showBell />

      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }}>
        {}
        <Text style={[styles.h1, { color: colors.text }]}>Metas e Métricas</Text>
        <Text style={[styles.sub, { color: colors.sub }]}>Acompanhe seu progresso</Text>

        {}
        <View style={[styles.summaryBox, { backgroundColor: dark ? "#1A142C" : "#FEF9F5", borderColor: colors.border }, tileShadow]}>
          <LinearGradient
            colors={dark ? ["#211A3A", "#1A142C"] : ["#FFF7ED", "#FFFDF9"]}
            start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
            style={{ borderRadius: 16, padding: 16, alignItems: "center" }}
          >
            <View style={{ width: 56, height:56, borderRadius:28, backgroundColor: colors.chipBg, alignItems:"center", justifyContent:"center", marginBottom:8 }}>
              <Ionicons name="trophy" size={28} color={colors.primary} />
            </View>
            <Text style={[styles.summaryTitle, { color: colors.text }]}>Semana Atual</Text>

            <View style={{ flexDirection: "row", gap: 24, marginTop: 12 }}>
              <View style={{ alignItems: "center" }}>
                <Text style={[styles.summaryNumbers, { color: colors.text }]}>
                  {[consistentSleeper, caffeineMaster, highEnergy, napMaster].filter(Boolean).length}/4
                </Text>
                <Text style={[styles.summarySub, { color: colors.sub }]}>Metas atingidas</Text>
              </View>
              <View style={{ alignItems: "center" }}>
                <Text style={[styles.summaryNumbers, { color: colors.text }]}>{energyPct}%</Text>
                <Text style={[styles.summarySub, { color: colors.sub }]}>Energia média</Text>
              </View>
            </View>
          </LinearGradient>
        </View>

        {}
        <View style={[styles.metricBox, { backgroundColor: colors.card, borderColor: colors.border }, tileShadow]}>
          <View style={styles.metricHeader}>
            <Ionicons name="moon" size={18} color={colors.primary} />
            <Text style={[styles.metricTitle, { color: colors.text }]}>Horas de Sono</Text>
            <Text style={[styles.metricBadge, { backgroundColor: colors.chipBg, color: colors.primary }]}>{sleepPct}%</Text>
          </View>
          <Text style={[styles.metricDesc, { color: colors.sub }]}>
            {fmtHours(weekSleepMin)} de {fmtHours(weekSleepGoalMin)} • Meta: {Math.round(sleepGoalMinPerDay/60)}h/dia
          </Text>
          <View style={[styles.progressBar, { backgroundColor: colors.progressBg }]}>
            <View style={[styles.progressFill, { width: `${sleepPct}%`, backgroundColor: colors.primary }]} />
          </View>

          {}
          <View style={{ flexDirection: "row", justifyContent:"space-between", marginTop: 8 }}>
            {last7.map((d, i) => {
              const pct = sleepGoalMinPerDay>0 ? Math.min(100, Math.round((d.totalMin/sleepGoalMinPerDay)*100)) : 0;
              return (
                <View key={i} style={{ alignItems: "center", width: 40 }}>
                  <Text style={{ color: colors.sub, fontSize: 11 }}>{dayNames[d.date.getDay()]}</Text>
                  <View style={{ height: 6, width: 36, borderRadius: 999, backgroundColor: colors.progressBg, marginTop: 4 }}>
                    <View style={{ height: 6, width: `${pct}%`, borderRadius: 999, backgroundColor: colors.primary }} />
                  </View>
                </View>
              );
            })}
          </View>
        </View>

        {}
        <View style={[styles.metricBox, { backgroundColor: colors.card, borderColor: colors.border }, tileShadow]}>
          <View style={styles.metricHeader}>
            <Ionicons name="flash" size={18} color={colors.primary} />
            <Text style={[styles.metricTitle, { color: colors.text }]}>Nível de Energia</Text>
            <Text style={[styles.metricBadge, { backgroundColor: colors.chipBg, color: colors.primary }]}>{energyPct}%</Text>
          </View>
          <Text style={[styles.metricDesc, { color: colors.sub }]}>Média semanal • Meta: 80%+</Text>
          <View style={[styles.progressBar, { backgroundColor: colors.progressBg }]}>
            <View style={[styles.progressFill, { width: `${energyPct}%`, backgroundColor: colors.primary }]} />
          </View>
        </View>

        {}
        <View style={[styles.metricBox, { backgroundColor: colors.card, borderColor: colors.border }, tileShadow]}>
          <View style={styles.metricHeader}>
            <Ionicons name="cafe" size={18} color={colors.primary} />
            <Text style={[styles.metricTitle, { color: colors.text }]}>Redução de Cafeína</Text>
            <Text style={[
              styles.metricBadge,
              { backgroundColor: cafReductionPct >= 0 ? colors.goodBg : colors.warnBg,
                color: cafReductionPct >= 0 ? colors.goodFg : colors.warnFg }
            ]}>
              {cafReductionPct >= 0 ? "+" : ""}{cafReductionPct}%
            </Text>
          </View>
          <Text style={[styles.metricDesc, { color: colors.sub }]}>
            {cafReductionPct >= 0 ? "Você reduziu" : "Aumento de"} {Math.abs(cafReductionPct)}% em relação à semana passada
          </Text>
          <View style={[styles.progressBar, { backgroundColor: colors.progressBg }]}>
            {(() => {
              const frac = prevWeekCafMg > 0 ? Math.max(0, Math.min(1, weekCafMg / prevWeekCafMg)) : 0;
              return <View style={[styles.progressFill, { width: `${Math.round((1-frac)*100)}%`, backgroundColor: colors.primary }]} />;
            })()}
          </View>
          <Text style={{ color: colors.sub, fontSize: 12, marginTop: 4 }}>
            Atual: {weekCafMg} mg • Semana anterior: {prevWeekCafMg} mg
          </Text>
        </View>

        {}
        <View style={[styles.tabs, { backgroundColor: colors.chipBg }]}>
          <Pressable
            style={[styles.tab, tab === "tendencias" && { backgroundColor: colors.card, borderColor: colors.border, borderWidth: 1 }]}
            onPress={() => setTab("tendencias")}
          >
            <Text style={[styles.tabText, { color: tab === "tendencias" ? colors.primary : colors.sub }]}>
              Tendências
            </Text>
          </Pressable>
          <Pressable
            style={[styles.tab, tab === "conquistas" && { backgroundColor: colors.card, borderColor: colors.border, borderWidth: 1 }]}
            onPress={() => setTab("conquistas")}
          >
            <Text style={[styles.tabText, { color: tab === "conquistas" ? colors.primary : colors.sub }]}>
              Conquistas
            </Text>
          </Pressable>
        </View>

        {}
        {tab === "tendencias" ? (
          <View style={[styles.trendBox, { backgroundColor: colors.card, borderColor: colors.border }, tileShadow]}>
            <Text style={[styles.metricTitle, { color: colors.text }]}>Últimos 7 dias</Text>

            <Text style={[styles.metricDesc, { color: colors.sub, marginTop: 10 }]}>Sono (h/dia)</Text>
            <MiniLineChart values={sleepSeries} stroke={colors.primary} />

            <Text style={[styles.metricDesc, { color: colors.sub, marginTop: 12 }]}>Energia (%)</Text>
            <MiniLineChart values={energySeries} stroke={colors.primary} />

            <Text style={[styles.metricDesc, { color: colors.sub, marginTop: 12 }]}>Cafeína (mg/dia)</Text>
            <MiniLineChart values={caffeineSeries} stroke={colors.primary} />
          </View>
        ) : (
          <View style={[styles.trendBox, { backgroundColor: colors.card, borderColor: colors.border }, tileShadow]}>
            <Text style={[styles.metricTitle, { color: colors.text }]}>Conquistas</Text>

            <View style={[styles.achievement, { opacity: consistentSleeper ? 1 : 0.6 }]}>
              <Ionicons name="moon" size={16} color={colors.primary} />
              <Text style={[styles.achText, { color: colors.text }]}>Dorminhoco Consistente</Text>
              <Text style={[styles.badgeMini, { backgroundColor: consistentSleeper ? colors.goodBg : colors.chipBg, color: consistentSleeper ? colors.goodFg : colors.sub }]}>
                {consistentSleeper ? "Conquistado!" : "7 dias 7h+"}
              </Text>
            </View>

            <View style={[styles.achievement, { opacity: caffeineMaster ? 1 : 0.6 }]}>
              <Ionicons name="cafe" size={16} color={colors.primary} />
              <Text style={[styles.achText, { color: colors.text }]}>Café Controlado</Text>
              <Text style={[styles.badgeMini, { backgroundColor: caffeineMaster ? colors.goodBg : colors.chipBg, color: caffeineMaster ? colors.goodFg : colors.sub }]}>
                {caffeineMaster ? "Conquistado!" : "Reduzir 10%+"}
              </Text>
            </View>

            <View style={[styles.achievement, { opacity: highEnergy ? 1 : 0.6 }]}>
              <Ionicons name="flash" size={16} color={colors.primary} />
              <Text style={[styles.achText, { color: colors.text }]}>Energia Máxima</Text>
              <Text style={[styles.badgeMini, { backgroundColor: highEnergy ? colors.goodBg : colors.chipBg, color: highEnergy ? colors.goodFg : colors.sub }]}>
                {highEnergy ? "Conquistado!" : "Média 90%+"}
              </Text>
            </View>

            <View style={[styles.achievement, { opacity: napMaster ? 1 : 0.6 }]}>
              <Ionicons name="bed" size={16} color={colors.primary} />
              <Text style={[styles.achText, { color: colors.text }]}>Mestre dos Cochilos</Text>
              <Text style={[styles.badgeMini, { backgroundColor: napMaster ? colors.goodBg : colors.chipBg, color: napMaster ? colors.goodFg : colors.sub }]}>
                {napMaster ? "Conquistado!" : "10 cochilos"}
              </Text>
            </View>
          </View>
        )}
          <View style={[styles.achievement, { opacity: powerPro ? 1 : 0.6 }]}>
            <Ionicons name="flash" size={16} color={colors.primary} />
            <Text style={[styles.achText, { color: colors.text }]}>Pro dos Power Naps</Text>
            <Text style={[styles.badgeMini, { backgroundColor: powerPro ? colors.goodBg : colors.chipBg, color: powerPro ? colors.goodFg : colors.sub }]}>
              {powerPro ? "Conquistado!" : "3 Power Naps na semana"}
            </Text>
          </View>

        {}
        <View style={{ flexDirection: "row", gap: 8, marginTop: 8 }}>
          <View style={[styles.bottomCard, { backgroundColor: dark ? "#1A142C" : "#FEF9F5", borderColor: colors.border }, tileShadow]}>
            <Ionicons name="calendar" size={20} color={colors.primary} />
            <Text style={[styles.bottomNumber, { color: colors.text }]}>{last7.filter(d => d.totalMin > 0).length}</Text>
            <Text style={[styles.bottomLabel, { color: colors.sub }]}>Dias ativos</Text>
          </View>
          <View style={[styles.bottomCard, { backgroundColor: dark ? "#1A142C" : "#FEF9F5", borderColor: colors.border }, tileShadow]}>
            <Ionicons name="checkmark-circle" size={20} color={colors.primary} />
            <Text style={[styles.bottomNumber, { color: colors.text }]}>{sleepPct}%</Text>
            <Text style={[styles.bottomLabel, { color: colors.sub }]}>Meta de sono</Text>
          </View>
          <View style={[styles.bottomCard, { backgroundColor: dark ? "#1A142C" : "#FEF9F5", borderColor: colors.border }, tileShadow]}>
            <Ionicons name="trending-up" size={20} color={colors.primary} />
            <Text style={[styles.bottomNumber, { color: colors.text }]}>
              {cafReductionPct >= 0 ? "+" : ""}{cafReductionPct}%
            </Text>
            <Text style={[styles.bottomLabel, { color: colors.sub }]}>Melhoria café</Text>
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}


const styles = StyleSheet.create({
  h1: {  fontSize: 28, fontWeight: "900", textAlign: 'center' },
  sub: { marginTop: 2, textAlign: 'center', marginBottom:8  },

  summaryBox: {
    borderRadius: 16,
    borderWidth: 1,
    marginBottom: 14,
  },
  summaryTitle: { fontSize: 16, fontWeight: "800" },
  summaryNumbers: { fontSize: 20, fontWeight: "900" },
  summarySub: { fontSize: 12 },

  metricBox: {
    borderRadius: 12,
    padding: 14,
    marginBottom: 12,
    borderWidth: 1,
  },
  metricHeader: { flexDirection: "row", alignItems: "center", marginBottom: 4 },
  metricTitle: { fontWeight: "800", marginLeft: 6, flex: 1 },
  metricBadge: {
    fontWeight: "800",
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
    fontSize: 12,
    overflow: "hidden",
  },
  metricDesc: { fontSize: 13 },

  progressBar: {
    height: 8,
    borderRadius: 999,
    marginTop: 6,
    overflow: "hidden",
  },
  progressFill: {
    height: "100%",
    borderRadius: 999,
  },

  tabs: {
    flexDirection: "row",
    borderRadius: 999,
    padding: 4,
    marginTop: 8,
    marginBottom: 12,
  },
  tab: { flex: 1, alignItems: "center", paddingVertical: 8, borderRadius: 999 },
  tabText: { fontWeight: "800" },

  trendBox: {
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    marginBottom: 16,
  },
  achievement: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingVertical: 8,
  },
  achText: { flex: 1, fontWeight: "700" },
  badgeMini: {
    paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, fontSize: 12, fontWeight: "800",
  },

  bottomCard: {
    flex: 1,
    borderRadius: 12,
    padding: 12,
    alignItems: "center",
    borderWidth: 1,
  },
  bottomNumber: { fontSize: 18, fontWeight: "900" },
  bottomLabel: { fontSize: 12 },
});
