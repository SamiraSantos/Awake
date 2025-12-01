import React from "react";
import { View, Text, StyleSheet, Pressable, FlatList, Alert, Platform } from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import Header from "../../components/Header";
import { Ionicons } from "@expo/vector-icons";
import * as Notifications from "expo-notifications";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useProfile } from "../context/ProfileContext";
import { useCaffeine } from "../context/CaffeineContext";
import { theme } from "../theme";
import { LinearGradient } from "expo-linear-gradient";


function pad(n: number) { return String(n).padStart(2, "0"); }
function hm(d: Date) { return `${pad(d.getHours())}:${pad(d.getMinutes())}`; }
function parseHM(hmStr: string, base = new Date()) {
  const [h, m] = hmStr.split(":").map(Number);
  const d = new Date(base);
  d.setHours(h || 0, m || 0, 0, 0);
  return d;
}
function addMinutes(d: Date, min: number) { const x = new Date(d); x.setMinutes(x.getMinutes() + min); return x; }
function addDays(d: Date, days: number) { const x = new Date(d); x.setDate(x.getDate() + days); return x; }
function isBetween(t: Date, a: Date, b: Date) { return t.getTime() >= a.getTime() && t.getTime() <= b.getTime(); }


function normalizeWindow(startHM: string, endHM: string, base = new Date()) {
  const start = parseHM(startHM, base);
  let end = parseHM(endHM, base);
  if (end.getTime() <= start.getTime()) end = addDays(end, 1); 
  return { start, end };
}

function normalizeTarget(targetHM: string, anchorHM: string, base = new Date()) {
  const t = parseHM(targetHM, base);
  const anchor = parseHM(anchorHM, base);
  if (t.getTime() <= anchor.getTime()) return addDays(t, 1);
  return t;
}


type NapType = "Quick" | "Power" | "Recovery";
function defaultReasonBy(type: NapType, durationMin: number) {
  if (type === "Power")   return "Janela natural de sonolência";
  if (type === "Quick")   return `Impulso breve `;
         return "Ciclo completo para recuperação";
}
function safeReason(sug: { type: NapType; durationMin: number; reason?: string }) {
  const r = (sug.reason ?? "").trim();
  return r.length ? r : defaultReasonBy(sug.type, sug.durationMin);
}


type NapSuggestion = {
  type: NapType;
  at: Date;
  durationMin: number;
  penalty: number; 
  status: "recomendado" | "ok" | "evitar";
  reason: string;
};
type NapEntry = { id: string; type: NapType; start: number; end: number; durationMin: number };

const STORAGE = "@awake:naps_v1";


export default function Cochilos() {
  const insets = useSafeAreaInsets();
  const { profile } = useProfile();
  const { todayEntries } = useCaffeine();

  const dark = profile.darkMode;
  const colors = React.useMemo(
    () => ({
      bg: dark ? "#000" : "#fff",
      text: dark ? "#EDEAFF" : "#2F056C",
      sub: dark ? "#BFB6E8" : "#6B5CA5",
      card: dark ? "#16122A" : "#fff",
      border: dark ? "#26223F" : "#EEE6FF",
      primary: theme.colors.primary,
      danger: "#EF4444",
    }),
    [dark]
  );

  const ui = React.useMemo(() => ({
    section: { marginBottom: 12 } as const,
    tileBg: dark ? "#16122A" : "#F7F3FF",
    tileBorder: dark ? "#26223F" : "#EEE6FF",
  }), [dark]);


  const tileShadow = React.useMemo(() => Platform.select({
    ios:  { shadowColor: "#000", shadowOpacity: 0.06, shadowRadius: 6, shadowOffset: { width: 0, height: 3 } },
    android: { elevation: 2 },
    default: {},
  }), []);

  const [history, setHistory] = React.useState<NapEntry[]>([]);
  const loadHistory = React.useCallback(async () => {
    try {
      const raw = await AsyncStorage.getItem(STORAGE);
      setHistory(raw ? JSON.parse(raw) : []);
    } catch {}
  }, []);
  const saveHistory = React.useCallback(async (next: NapEntry[]) => {
    setHistory(next);
    try { await AsyncStorage.setItem(STORAGE, JSON.stringify(next)); } catch {}
  }, []);
  React.useEffect(() => { loadHistory(); }, [loadHistory]);


  const wakeAt  = React.useMemo(() => parseHM(profile.sleepWindow.end), [profile.sleepWindow.end]);
  const sleepAt = React.useMemo(
    () => normalizeTarget(profile.sleepWindow.start, profile.sleepWindow.end),
    [profile.sleepWindow.start, profile.sleepWindow.end]
  );

  const work = React.useMemo(
    () => normalizeWindow(profile.workHours.start, profile.workHours.end),
    [profile.workHours.start, profile.workHours.end]
  );
  const lunch = React.useMemo(
    () => normalizeWindow(profile.lunch.start, profile.lunch.end),
    [profile.lunch.start, profile.lunch.end]
  );

  const AFTER_WAKE_MIN = 4 * 60;   
  const AFTER_CAF_MIN  = 3 * 60;   
  const BEFORE_SLEEP_MIN = 5 * 60; 

  const lastCaffeineAt = React.useMemo(() => {
    if (!todayEntries.length) return null as Date | null;
    const last = todayEntries.reduce((a, b) => (a.ts > b.ts ? a : b));
    return new Date(last.ts);
  }, [todayEntries]);

  const withinWorkHours = React.useCallback((d: Date) => {
    return isBetween(d, work.start, work.end) && !isBetween(d, lunch.start, lunch.end);
  }, [work.start, work.end, lunch.start, lunch.end]);

  const notTooLate = React.useCallback((d: Date) => {
    return d.getTime() <= addMinutes(sleepAt, -BEFORE_SLEEP_MIN).getTime();
  }, [sleepAt, BEFORE_SLEEP_MIN]);

  const afterWakeRule = React.useCallback((d: Date) => {
    return d.getTime() >= addMinutes(wakeAt, AFTER_WAKE_MIN).getTime();
  }, [wakeAt, AFTER_WAKE_MIN]);

  const afterCaffeineRule = React.useCallback((d: Date) => {
    if (!lastCaffeineAt) return true;
    return d.getTime() >= addMinutes(lastCaffeineAt, AFTER_CAF_MIN).getTime();
  }, [lastCaffeineAt, AFTER_CAF_MIN]);


  const afternoonDipTargets = React.useMemo(() => {
    const start = addMinutes(wakeAt, 6 * 60);
    const end   = addMinutes(wakeAt, 8 * 60);
    return { start, end };
  }, [wakeAt]);


  const suggestions = React.useMemo<NapSuggestion[]>(() => {
    const now = new Date();
    const HORIZON_MIN = 6 * 60;
    const STEP_MIN = 15;
    const start = addMinutes(now, 10);
    const end   = addMinutes(now, HORIZON_MIN);


    const grid: Date[] = [];
    for (let t = start.getTime(); t <= end.getTime(); t += STEP_MIN * 60000) {
      grid.push(new Date(t));
    }


    function scoreFor(at: Date, type: NapType) {
      let penalty = 0;
      const reasons: string[] = [];


      if (!afterWakeRule(at))     { penalty += 1; reasons.push("Cedo demais após acordar"); }
      if (!afterCaffeineRule(at)) { penalty += 1; reasons.push("Sob efeito da cafeína"); }
      if (!notTooLate(at))        { penalty += 2; reasons.push("Muito perto de dormir"); }


      if (!withinWorkHours(at))   { penalty += 1; reasons.push("Fora do horário de trabalho"); }


      if (type === "Quick") {
        const nearEnd = addMinutes(work.end, -120).getTime() <= at.getTime() && at.getTime() <= work.end.getTime();
        if (!nearEnd) penalty += 1; else reasons.unshift("Impulso final");
      } else if (type === "Power") {
        if (isBetween(at, afternoonDipTargets.start, afternoonDipTargets.end)) {
          reasons.unshift("Janela natural de sonolência");
        } else {
          penalty += 1;
        }
        const endAt = addMinutes(at, 20);
        if (!notTooLate(endAt)) penalty += 1;
        if (!withinWorkHours(endAt)) penalty += 1;
      } else { 
        const endAt = addMinutes(at, 90);
        if (!(withinWorkHours(at) && withinWorkHours(endAt))) penalty += 2;
        if (!notTooLate(endAt)) penalty += 2;
        if (at.getHours() >= 15) penalty += 1;
        reasons.unshift("Ciclo completo");
      }

      return { penalty, reasons };
    }


    const bestByType: Record<NapType, NapSuggestion | null> = { Quick: null, Power: null, Recovery: null };
    (["Power","Recovery","Quick"] as NapType[]).forEach((type) => {
      let best: NapSuggestion | null = null;
      for (const at of grid) {
        const { penalty, reasons } = scoreFor(at, type);
        const durationMin = type === "Quick" ? 10 : type === "Power" ? 20 : 90;
        const status: NapSuggestion["status"] = penalty >= 2 ? "evitar" : penalty === 1 ? "ok" : "recomendado";
        const reasonText = reasons.length ? reasons.join(" · ") : defaultReasonBy(type, durationMin);
        const cand: NapSuggestion = { type, at, durationMin, penalty, status, reason: reasonText };
        if (!best || cand.penalty < best.penalty || (cand.penalty === best.penalty && cand.at.getTime() < best.at.getTime())) {
          best = cand;
        }
      }
      bestByType[type] = best;
    });


    const uniq = (["Power","Recovery","Quick"] as NapType[])
      .map(t => bestByType[t])
      .filter((x): x is NapSuggestion => !!x)
      .reduce<NapSuggestion[]>((acc, s) => {
        if (!acc.some(u => Math.abs(u.at.getTime() - s.at.getTime()) < 10 * 60 * 1000)) acc.push(s);
        return acc;
      }, []);

    const need = Math.max(0, 3 - uniq.length);
    const missingTypes = (["Power","Recovery","Quick"] as NapType[]).filter(t => !uniq.some(u => u.type === t));
    for (let i = 0; i < need; i++) {
      const type = missingTypes[i] ?? "Quick";
      const at = addMinutes(start, i * 15);
      const durationMin = type === "Quick" ? 10 : type === "Power" ? 20 : 90;
      uniq.push({
        type,
        at,
        durationMin,
        penalty: 3,
        status: "ok",
        reason: defaultReasonBy(type, durationMin),
      });
    }


    return uniq.sort((a, b) => a.penalty - b.penalty || a.at.getTime() - b.at.getTime());
  }, [
    work.end,
    withinWorkHours,
    notTooLate,
    afterWakeRule,
    afterCaffeineRule,
    afternoonDipTargets.start,
    afternoonDipTargets.end,
  ]);


  const featured = React.useMemo(
    () =>
      suggestions.length
        ? suggestions.reduce((best, s) =>
            s.penalty < best.penalty || (s.penalty === best.penalty && s.at < best.at) ? s : best,
          suggestions[0])
        : null,
    [suggestions]
  );

  React.useEffect(() => {
    (async () => {
      if (!featured) {
        await AsyncStorage.removeItem("@awake:nap_featured_v1");
        return;
      }
      const payload = {
        type: featured.type,                  
        at: featured.at.getTime(),           
        durationMin: featured.durationMin,
        status: featured.status,             
        reason: safeReason(featured),        
      };
      await AsyncStorage.setItem("@awake:nap_featured_v1", JSON.stringify(payload));
    })();
  }, [featured]);


  const [running, setRunning] = React.useState<null | { type: NapType; startAt: number; endsAt: number }>(null);
  const [countdownLabel, setCountdownLabel] = React.useState("00:00");
  const timerRef = React.useRef<ReturnType<typeof setInterval> | null>(null);

  const onStopNap = React.useCallback(async () => {
    if (!running) return;
    const end = Date.now();
    const duration = Math.max(1, Math.round((end - running.startAt) / 60000));
    const entry: NapEntry = {
      id: `${end}`,
      type: running.type,
      start: running.startAt,
      end,
      durationMin: duration,
    };
    setHistory(prev => {
      const next = [entry, ...prev];
      saveHistory(next);
      return next;
    });
    setRunning(null);
  }, [running, saveHistory]);

  React.useEffect(() => {
    if (!running) {
      if (timerRef.current) { clearInterval(timerRef.current); timerRef.current = null; }
      setCountdownLabel("00:00");
      return;
    }
    if (timerRef.current) { clearInterval(timerRef.current); timerRef.current = null; }
    const tick = () => {
      const ms = Math.max(0, running.endsAt - Date.now());
      const totalSec = Math.floor(ms / 1000);
      const mm = Math.floor(totalSec / 60);
      const ss = totalSec % 60;
      setCountdownLabel(`${pad(mm)}:${pad(ss)}`);
      if (ms <= 0) onStopNap();
    };
    tick();
    timerRef.current = setInterval(tick, 500);
    return () => {
      if (timerRef.current) { clearInterval(timerRef.current); timerRef.current = null; }
    };
  }, [running, onStopNap]);

  async function onStartNap(sug: NapSuggestion) {
    const { status } = await Notifications.requestPermissionsAsync();
    if (status !== "granted") {
      Alert.alert("Permissão negada", "Ative as notificações para usar o alarme.");
      return;
    }
    const startAt = new Date();
    const endAt = addMinutes(startAt, sug.durationMin);

    await Notifications.scheduleNotificationAsync({
      content: {
        title: "Fim do cochilo",
        body: `${sug.type} concluído (${sug.durationMin} min)`,
        sound: "default",
        priority: Notifications.AndroidNotificationPriority.HIGH,
        vibrate: [0, 300, 250, 300],
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: endAt,
      },
    });

    setRunning({ type: sug.type, startAt: startAt.getTime(), endsAt: endAt.getTime() });
  }

  function onDelete(item: NapEntry) {
    Alert.alert(
      "Excluir registro?",
      `${item.type} • ${hm(new Date(item.start))}–${hm(new Date(item.end))} (${item.durationMin} min)`,
      [
        { text: "Cancelar", style: "cancel" },
        { text: "Excluir", style: "destructive", onPress: async () => {
          const next = history.filter(h => h.id !== item.id);
          await saveHistory(next);
        } }
      ]
    );
  }


  const badge = (st: NapSuggestion["status"]) => {
    switch (st) {
      case "recomendado":
        return { bg: "#9D4EDD", fg: "#ffffffff" };
      case "ok":
        return { bg: "#9D4EDD", fg: "#ffffffff" };
      default:
        return { bg: "#9D4EDD", fg: "#ffffffff" };
    }
  };

  const toneFor = (sug: NapSuggestion) => {
    if (sug.status === "recomendado") return { fg: "#16a34a", bullet: "#22c55e" }; // verde
    if (sug.status === "ok")         return { fg: "#b45309", bullet: "#f59e0b" }; // amarelo
    return { fg: "#b91c1c", bullet: "#ef4444" };                                   // vermelho
  };


  return (
    <SafeAreaView edges={["top"]} style={{ flex: 1, backgroundColor: colors.bg }}>
      <Header title="Awake" compact showBell />

      <FlatList
        ListHeaderComponent={
          <>

            <View style={{ paddingTop: 12, paddingHorizontal: 16, marginBottom: 8 }}>
              <Text style={[styles.h1, { color: colors.text, textAlign: "center" }]}>Cochilos Estratégicos</Text>
              <Text style={[styles.sub, { color: colors.sub, textAlign: "center" }]}>
                Sugestões que respeitam seu trabalho, cafeína e sono
              </Text>
            </View>


            {running && (
              <View
                style={[
                  ui.section,
                  { padding: 12, borderRadius: 12, borderWidth: 1, backgroundColor: ui.tileBg, borderColor: ui.tileBorder },
                  tileShadow,
                ]}
              >
                <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
                  <View style={{ flexDirection: "row", alignItems: "center" }}>
                    <View style={{ paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12, backgroundColor: `${colors.primary}22` }}>
                      <Text style={{ color: colors.primary, fontWeight: "800" }}>{running.type}</Text>
                    </View>
                    <Text style={{ marginLeft: 8, color: colors.text }}>
                      Termina em · {countdownLabel}
                    </Text>
                  </View>
                  <Pressable onPress={onStopNap} style={[styles.btn, { backgroundColor: colors.danger }]}>
                    <Ionicons name="stop" size={16} color="#fff" />
                    <Text style={styles.btnTxt}>Parar</Text>
                  </Pressable>
                </View>
              </View>
            )}


            {featured && (
              <View style={[ui.section, { borderRadius: 16, overflow: "hidden" }, tileShadow]}>
                <LinearGradient
                  colors={["#4C1D95", "#9D4EDD"]}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={{ padding: 16 }}
                >
                  <Text style={{ color: "#E9D5FF", fontWeight: "700" }}>
                    {featured.status === "evitar" ? "Não recomendado agora" : "Recomendado agora"}
                  </Text>
                  <Text style={{ color: "#fff", fontWeight: "900", fontSize: 22, marginTop: 4 }}>
                    {featured.type === "Power" ? "Power Nap" : featured.type === "Recovery" ? "Recovery Nap" : "Quick Boost"}
                  </Text>

                  <View style={{ flexDirection: "row", alignItems: "center", marginTop: 8 }}>
                    <Ionicons name="time" size={16} color="#fff" />
                    <Text style={{ color: "#fff", marginLeft: 6 }}>{featured.durationMin} min</Text>
                    <Ionicons name="flash" size={16} color="#fff" style={{ marginLeft: 14 }} />
                    <Text style={{ color: "#fff", marginLeft: 6 }}>
                      {featured.type === "Quick" ? "+40%" : featured.type === "Power" ? "+75%" : "+95%"} energia
                    </Text>
                  </View>

                  {(() => {
                    const tone = toneFor(featured);
                    const lines = safeReason(featured).split(" · ");
                    return (
                      <View style={{ marginTop: 8 }}>
                        {lines.map((r, idx) => (
                          <Text key={idx} style={{ color: tone.fg }}>
                            • {r}
                          </Text>
                        ))}
                      </View>
                    );
                  })()}

                  <Pressable
                    onPress={() => onStartNap(featured)}
                    style={{
                      marginTop: 12,
                      backgroundColor: "#fff",
                      borderRadius: 999,
                      paddingVertical: 10,
                      alignItems: "center",
                    }}
                  >
                    <Text style={{ color: "#6C2BD9", fontWeight: "900" }}>Iniciar Cochilo</Text>
                  </Pressable>
                </LinearGradient>
              </View>
            )}


            <View style={ui.section}>
              <Text style={[styles.sectionTitle, { color: colors.text }]}>Todas as Opções</Text>
            </View>


            {suggestions.map((sug, i) => {
              const b = badge(sug.status);
              return (
                <View
                  key={i}
                  style={[
                    styles.sugRow,
                    { backgroundColor: ui.tileBg, borderColor: ui.tileBorder },
                    ui.section,
                    tileShadow,
                  ]}
                >
                  <View style={{ flex: 1, marginRight: 8 }}>
                    <View style={{ flexDirection: "row", alignItems: "center", flexWrap: "wrap" }}>
                      <View style={{ paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12, backgroundColor: b.bg }}>
                        <Text style={{ fontWeight: "800", color: b.fg }}>
                          {sug.type === "Power" ? "Power Nap" : sug.type === "Recovery" ? "Recovery Nap" : "Quick Boost"}
                        </Text>
                      </View>
                      <Text style={{ marginLeft: 8, color: colors.text, fontWeight: "800" }}>
                        {sug.durationMin} min
                      </Text>
                    </View>


                    {(() => {
                      const tone = toneFor(sug);
                      const lines = safeReason(sug).split(" · ");
                      return (
                        <View style={{ marginTop: 4 }}>
                          {lines.map((r, idx) => (
                            <Text key={idx} style={{ color: tone.fg }}>
                              • {r}
                            </Text>
                          ))}
                        </View>
                      );
                    })()}


                    <View style={{ marginTop: 6, flexDirection: "row", alignItems: "center" }}>
                      <Text style={{ fontWeight: "800", color: colors.text }}>
                        {hm(sug.at)} • {sug.durationMin} min
                      </Text>
                      <View style={{ marginLeft: 10, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, backgroundColor: `${colors.primary}22` }}>
                        <Text style={{ color: colors.primary, fontWeight: "800" }}>
                          {sug.type === "Quick" ? "+40%" : sug.type === "Power" ? "+75%" : "+95%"}
                        </Text>
                      </View>
                    </View>
                  </View>

                  <Pressable
                    onPress={() => onStartNap(sug)}
                    style={[styles.btn, { backgroundColor: colors.primary, alignSelf: "center", flexShrink: 0 }]}
                  >
                    <Ionicons name="bed" size={16} color="#fff" />
                    <Text style={styles.btnTxt}>Começar</Text>
                  </Pressable>
                </View>
              );
            })}


            <View
              style={[
                ui.section,
                { padding: 12, borderRadius: 12, borderWidth: 1, backgroundColor: ui.tileBg, borderColor: ui.tileBorder },
                tileShadow,
              ]}
            >
              <Text style={[styles.sectionTitle, { color: colors.text }]}>Seu dia</Text>
              <View style={styles.rowInfo}>
                <Ionicons name="sunny" size={16} color={colors.primary} />
                <Text style={{ marginLeft: 8, color: colors.text }}>
                  Acorda: <Text style={{ fontWeight: "800" }}>{hm(wakeAt)}</Text>
                </Text>
              </View>
              <View style={styles.rowInfo}>
                <Ionicons name="briefcase" size={16} color={colors.primary} />
                <Text style={{ marginLeft: 8, color: colors.text }}>
                  Trabalho: <Text style={{ fontWeight: "800" }}>{hm(work.start)}–{hm(work.end)}</Text>
                </Text>
              </View>
              <View style={styles.rowInfo}>
                <Ionicons name="restaurant" size={16} color={colors.primary} />
                <Text style={{ marginLeft: 8, color: colors.text }}>
                  Almoço: <Text style={{ fontWeight: "800" }}>{hm(lunch.start)}–{hm(lunch.end)}</Text>
                </Text>
              </View>
              <View style={styles.rowInfo}>
                <Ionicons name="moon" size={16} color={colors.primary} />
                <Text style={{ marginLeft: 8, color: colors.text }}>
                  Dormir: <Text style={{ fontWeight: "800" }}>{hm(sleepAt)}</Text>
                </Text>
              </View>
            </View>

            <Text style={[styles.sectionTitle, { color: colors.text, marginLeft: 16 }]}>Histórico</Text>
          </>
        }
        data={history}
        keyExtractor={(it) => it.id}
        contentContainerStyle={{ paddingBottom: insets.bottom + 24, paddingHorizontal: 16 }}
        renderItem={({ item }) => (
          <View
            style={[
              styles.historyItem,
              { backgroundColor: ui.tileBg, borderColor: ui.tileBorder },
              ui.section,
              tileShadow,
            ]}
          >
            <View style={{ flex: 1 }}>
              <Text style={{ fontWeight: "800", color: colors.text }}>
                {item.type === "Quick" ? "Quick Boost" : item.type === "Power" ? "Power Nap" : "Recovery Nap"}
              </Text>
              <Text style={{ color: colors.sub }}>
                {hm(new Date(item.start))} → {hm(new Date(item.end))} • {item.durationMin} min
              </Text>
            </View>
            <Pressable onPress={() => onDelete(item)} hitSlop={10} style={{ paddingLeft: 6, paddingVertical: 4 }}>
              <Ionicons name="trash-outline" size={18} color={dark ? "#ff7b86" : "#bb2d3b"} />
            </Pressable>
          </View>
        )}
        ListEmptyComponent={
          <Text style={{ textAlign: "center", marginTop: 8, color: colors.sub }}>
            Sem cochilos ainda
          </Text>
        }
      />
    </SafeAreaView>
  );
}


const styles = StyleSheet.create({
  h1: {  fontSize: 28, fontWeight: "900", textAlign: 'center' },
  sub: { marginTop: 2, textAlign: 'center', marginBottom:8  },

  sectionTitle: { fontSize: 16, fontWeight: "900", marginBottom: 8 },

  sugRow: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },

  btn: {
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 999,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  btnTxt: { color: "#fff", fontWeight: "800", marginLeft: 4 },

  rowInfo: { flexDirection: "row", alignItems: "center", marginBottom: 6 },

  historyItem: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    flexDirection: "row",
    alignItems: "center",
  },
});
