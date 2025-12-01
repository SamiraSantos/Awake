import React, { useEffect, useMemo, useState, useCallback } from "react";
import { View, Text, StyleSheet, Pressable, ScrollView, Modal, TextInput, Alert, DeviceEventEmitter } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Header from "../../components/Header";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useProfile } from "../context/ProfileContext";
import { DrinkKey, useCaffeine } from "../context/CaffeineContext";
import { theme } from "../theme";


function parseHM(hm: string) {
  const [h, m] = (hm || "").split(":").map(Number);
  return { h: isNaN(h) ? 0 : h, m: isNaN(m) ? 0 : m };
}
function startOfDay(d: Date) { const x = new Date(d); x.setHours(0,0,0,0); return x; }
function addDays(d: Date, days: number) { const x = new Date(d); x.setDate(x.getDate()+days); return x; }
function fmtHours(min: number) {
  const h = Math.floor(min/60); const m = min%60;
  return `${h}h ${m? `${m}m` : ""}`.trim();
}

function durationHM(startHM: string, endHM: string) {
  const base = new Date(); const {h:sh,m:sm} = parseHM(startHM); const {h:eh,m:em} = parseHM(endHM);
  const a = new Date(base); a.setHours(sh||0, sm||0,0,0);
  let b = new Date(base);   b.setHours(eh||0, em||0,0,0);
  if (b.getTime() <= a.getTime()) b = addDays(b,1);
  return Math.round((b.getTime()-a.getTime())/60000);
}
function clamp(n: number, lo=0, hi=100) { return Math.max(lo, Math.min(hi, n)); }
function computeEnergyPercent(sleptMin: number, goalPerDayMin: number) {
  if (!goalPerDayMin || goalPerDayMin <= 0) return 0;
  
  return Math.round(clamp((sleptMin / goalPerDayMin) * 100, 40, 100));
}


type SleepEntry = { id: string; start: number; end: number; minutes: number };
const SLEEP_STORAGE = "@awake:sleep_history_v1";


export default function Home() {
  const { profile, update } = useProfile();
  const { addDrink, todayEntries } = useCaffeine();

  const dark = profile.darkMode;
  const colors = useMemo(() => ({
    bg: dark ? "#000" : "#fff",
    text: dark ? "#EDEAFF" : "#2F056C",
    sub: dark ? "#BFB6E8" : "#6B5CA5",
    card: dark ? "#16122A" : "#fff",
    border: dark ? "#26223F" : "#EEE6FF",
    chipBg: dark ? "#211A3A" : "#F3E8FF",
    primary: theme.colors.primary,
  }), [dark]);

  
  const now = useMemo(() => new Date(), []);
  const horas = now.getHours();
  const saud = horas < 12 ? "Bom dia" : horas < 18 ? "Boa tarde" : "Boa noite";
  const dataStr = useMemo(() => {
    const opts: Intl.DateTimeFormatOptions = { weekday: "long", day: "numeric", month: "long" };
    return new Intl.DateTimeFormat("pt-BR", opts).format(now);
  }, [now]);

  
  const sleepTips = [
    "Mantenha o quarto escuro e fresco (18–20°C).",
    "Evite cafeína 5h antes de dormir.",
    "Use a técnica 4-7-8 para adormecer.",
    "Crie um ritual simples: banho morno + livro.",
    "Acorde no mesmo horário todos os dias.",
    "Evite sonecas longas após 16h.",
    "Se não dormir em 20 min, levante e leia algo calmo.",
  ];
  const sleepTipOfDay = sleepTips[(now.getDay()+1) % sleepTips.length];

  
  const [sleepHistory, setSleepHistory] = useState<SleepEntry[]>([]);

  const loadHistory = useCallback(async () => {
    try {
      const raw = await AsyncStorage.getItem(SLEEP_STORAGE);
      setSleepHistory(raw ? JSON.parse(raw) : []);
    } catch {
      setSleepHistory([]);
    }
  }, []);

  useEffect(() => { loadHistory(); }, [loadHistory]);

  useEffect(() => {
    const sub = DeviceEventEmitter.addListener("sleep:changed", () => {
      loadHistory(); 
    });
    return () => sub.remove();
  }, [loadHistory]);

  const today0 = useMemo(() => startOfDay(now), [now]);
  const yesterday0 = useMemo(() => addDays(today0, -1), [today0]);
  function atNoon(d: Date) { const x = new Date(d); x.setHours(12,0,0,0); return x; }
  const windowStart = useMemo(() => atNoon(yesterday0), [yesterday0]); 
  const windowEnd   = useMemo(() => atNoon(today0), [today0]);         
  const windowStartTs = windowStart.getTime();
  const windowEndTs   = windowEnd.getTime();

  
  const sleepYesterdayMin = useMemo(() => {
    let total = 0;
    for (const e of sleepHistory) {
      const a = Math.max(e.start, windowStartTs);
      const b = Math.min(e.end, windowEndTs);
      if (b > a) total += Math.round((b - a) / 60000);
    }
    return total;
  }, [sleepHistory, windowStartTs, windowEndTs]);

    
  const energyPct = Math.max(0, Math.min(100, profile.energyPercent ?? 0));
  const energyTag = energyPct >= 85 ? "Ótima" : energyPct >= 70 ? "Boa" : "Baixa";

  
  useEffect(() => {
    const totalMin = sleepHistory.reduce(
      (s, e) => s + (e.minutes ?? Math.round((e.end - e.start) / 60000)),
      0
    );
    const goalPerDayMin = durationHM(profile.sleepWindow.start, profile.sleepWindow.end);
    const newEnergy = computeEnergyPercent(sleepYesterdayMin, goalPerDayMin);

    const currentTotal = profile.totalSleepMin ?? 0;
    const currentEnergy = clamp(profile.energyPercent ?? 0, 0, 100);

    
    if (currentTotal !== totalMin || currentEnergy !== newEnergy) {
      (async () => {
        try { await update({ totalSleepMin: totalMin, energyPercent: newEnergy }); }
        catch {}
      })();
    }
  }, [sleepHistory, sleepYesterdayMin, profile.sleepWindow.start, profile.sleepWindow.end, profile.totalSleepMin, profile.energyPercent, update]);

  
  const cupsToday = todayEntries.length;

  
  const horaDormir = profile.sleepWindow.start;
  const horaAcordar = profile.sleepWindow.end;

  
  const [modalOpen, setModalOpen] = useState(false);
  const [inBed, setInBed] = useState("22:30");
  const [outBed, setOutBed] = useState("06:30");

  
  const [sleepDate, setSleepDate] = useState<Date>(() => addDays(startOfDay(now), -1));

  async function onSaveSleep() {
    const { h: sh, m: sm } = parseHM(inBed);
    const { h: eh, m: em } = parseHM(outBed);

    const start = new Date(sleepDate); start.setHours(sh||0, sm||0, 0, 0);
    let end = new Date(sleepDate); end.setHours(eh||0, em||0, 0, 0);
    if (end.getTime() <= start.getTime()) end = addDays(end, 1); 

    const minutes = Math.max(1, Math.round((end.getTime() - start.getTime())/60000));
    const entry: SleepEntry = { id: `${end.getTime()}`, start: start.getTime(), end: end.getTime(), minutes };

    try {
      const next = [entry, ...sleepHistory];
      await AsyncStorage.setItem(SLEEP_STORAGE, JSON.stringify(next));
      setSleepHistory(next);

      
      const totalMin = next.reduce((s, e) => s + (e.minutes ?? Math.round((e.end - e.start)/60000)), 0);
      const goalPerDayMin = durationHM(profile.sleepWindow.start, profile.sleepWindow.end);

      
      const today0Local = startOfDay(now);
      const yesterday0Local = addDays(today0Local, -1);
      const ws = new Date(yesterday0Local); ws.setHours(12,0,0,0);
      const we = new Date(today0Local);     we.setHours(12,0,0,0);
      const wsTs = ws.getTime(); const weTs = we.getTime();

      let dayMin = 0;
      for (const e of next) {
        const a = Math.max(e.start, wsTs);
        const b = Math.min(e.end, weTs);
        if (b > a) dayMin += Math.round((b - a)/60000);
      }

      const newEnergy = computeEnergyPercent(dayMin, goalPerDayMin);
      await update({ totalSleepMin: totalMin, energyPercent: newEnergy });

      
      DeviceEventEmitter.emit("sleep:changed");

      setModalOpen(false);
    } catch {
      Alert.alert("Erro", "Não foi possível salvar seu sono. Tente novamente.");
    }
  }

  
  async function onQuickCoffee() {
    const kind: DrinkKey = (profile?.preferredDrink as DrinkKey) ?? "coado";
    try {
      await addDrink(kind);
    } catch {}
  }

  
  return (
    <SafeAreaView edges={["top"]} style={{ flex:1, backgroundColor: colors.bg }}>
      <Header title="Awake" compact showBell />

      <ScrollView contentContainerStyle={{ padding:16, paddingBottom:40 }}>
        {}
        <View style={{ alignItems:"center", marginTop: 4, marginBottom: 8 }}>
          <Text style={[styles.h1, { color: colors.text }]}>{saud}, {profile.name || "Usuário"}</Text>
          <Text style={[styles.sub, { color: colors.sub, textTransform: "capitalize" }]}>{dataStr}</Text>
        </View>

        {}
        <View style={[styles.pill, { backgroundColor: colors.chipBg, borderColor: colors.border }]}>
          <Ionicons name="chatbubble-ellipses" size={18} color={colors.primary} />
          <Text style={{ marginLeft:8, color: colors.text, fontWeight: "700" }}>Você dormiu bem ontem?</Text>
        </View>

        {}
        <View style={{ flexDirection:"row", gap:10, marginTop:10 }}>
          <View style={[styles.smallCard, { backgroundColor: dark ? "#1A142C" : "#FEF9F5", borderColor: colors.border }]}>
            <Ionicons name="moon" size={18} color={colors.primary} />
            <Text style={[styles.smallTitle, { color: colors.text }]}>Sono ontem</Text>
            <Text style={[styles.smallValue, { color: colors.text }]}>{fmtHours(sleepYesterdayMin || 0)}</Text>
          </View>
          <View style={[styles.smallCard, { backgroundColor: dark ? "#1A142C" : "#FEF9F5", borderColor: colors.border }]}>
            <Ionicons name="flash" size={18} color={colors.primary} />
            <Text style={[styles.smallTitle, { color: colors.text }]}>Energia</Text>
            <View style={{ flexDirection:"row", alignItems:"center", gap:6 }}>
              <Text style={[styles.smallValue, { color: colors.text }]}>{energyPct}%</Text>
              <Text style={{ color: colors.sub, fontWeight:"800" }}>{energyTag}</Text>
            </View>
          </View>
        </View>

        {}
        <View style={[styles.coffeeCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <View style={{ flexDirection:"row", alignItems:"center" }}>
            <Ionicons name="cafe" size={18} color={colors.primary} />
            <Text style={[styles.metricTitle, { color: colors.text, marginLeft:6 }]}>Cafeína hoje</Text>
          </View>

          <View style={{ marginTop:8, flexDirection:"row", alignItems:"center", justifyContent:"space-between" }}>
            <Text style={{ color: colors.text, fontWeight:"900", fontSize:18 }}>{cupsToday} xícaras</Text>
            <View style={{ width:120, height:6, borderRadius:999, backgroundColor: dark ? "#241C3F" : "#EDE9FE" }}>
              {}
              <View style={{ width: `${Math.min(100, Math.round((cupsToday/5)*100))}%`, height:6, borderRadius:999, backgroundColor: colors.primary }}/>
            </View>
          </View>
        </View>

        {}
        <View style={[styles.tipCard, { backgroundColor: dark ? "#1A142C" : "#FFF7ED", borderColor: colors.border }]}>
          <View style={{ flexDirection:"row", alignItems:"center" }}>
            <Ionicons name="bulb" size={18} color={colors.primary} />
            <Text style={[styles.metricTitle, { color: colors.text, marginLeft:6 }]}>Dica do Dia</Text>
          </View>
          <Text style={{ color: colors.sub, marginTop:6 }}>{sleepTipOfDay}</Text>
        </View>

        {}
        <Text style={[styles.sectionTitle, { color: colors.text }]}>Ações Rápidas</Text>
        <Pressable onPress={() => setModalOpen(true)} style={[styles.primaryBtn, { backgroundColor: colors.primary }]}>
          <Ionicons name="add" size={16} color="#fff" /><Text style={styles.primaryBtnTxt}>Adicionar Sono</Text>
        </Pressable>
        <Pressable onPress={onQuickCoffee} style={[styles.outlineBtn, { borderColor: colors.border }]}>
          <Ionicons name="cafe" size={16} color={colors.text} /><Text style={[styles.outlineBtnTxt, { color: colors.text }]}>Registrar Café</Text>
        </Pressable>

        {}
        <View style={[styles.infoCard, { backgroundColor: dark ? "#1A142C" : "#FEF3C7", borderColor: colors.border }]}>
          <View style={{ flexDirection:"row", alignItems:"center", marginBottom:6 }}>
            <Ionicons name="star" size={16} color={colors.primary} />
            <Text style={{ marginLeft:6, color: colors.text, fontWeight:"800" }}>Você Sabia?</Text>
          </View>
          <Text style={{ color: colors.sub, marginBottom:6 }}>• {sleepTipOfDay}</Text>
          <Text style={{ color: colors.sub }}>• Cochilos de 10–20 min são mais revigorantes do que 30–60 min.</Text>
        </View>

        {}
        <LinearGradient
          colors={["#4C1D95", "#9D4EDD"]}
          start={{ x:0,y:0 }} end={{ x:1,y:1 }}
          style={{ borderRadius:16, padding:16, marginTop:8 }}
        >
          <Text style={{ color:"#E9D5FF", fontWeight:"800" }}>Hora ideal para dormir</Text>
          <Text style={{ color:"#fff", fontSize:26, fontWeight:"900", marginTop:4 }}>{horaDormir}</Text>
          <Text style={{ color:"#E9D5FF", marginTop:4 }}>Para acordar às {horaAcordar} descansado</Text>
        </LinearGradient>
      </ScrollView>

      {}
      <Modal visible={modalOpen} transparent animationType="fade" onRequestClose={()=>setModalOpen(false)}>
        <View style={styles.backdrop}>
          <View style={[styles.sheet, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text style={[styles.sheetTitle, { color: colors.text }]}>Adicionar Sono</Text>
            <Text style={{ color: colors.sub, marginBottom:8 }}>Escolha a data e os horários</Text>

            {}
            <View style={{ flexDirection:"row", alignItems:"center", justifyContent:"space-between", marginBottom: 8 }}>
              <Pressable onPress={() => setSleepDate(d => addDays(d, -1))} style={{ padding: 8 }}>
                <Ionicons name="chevron-back" size={18} color={colors.text} />
              </Pressable>
              <Text style={{ fontWeight:"800", color: colors.text }}>
                {sleepDate.toLocaleDateString("pt-BR")}
              </Text>
              <Pressable onPress={() => setSleepDate(d => addDays(d, +1))} style={{ padding: 8 }}>
                <Ionicons name="chevron-forward" size={18} color={colors.text} />
              </Pressable>
            </View>

            <View style={{ flexDirection:"row", gap:10 }}>
              <View style={{ flex:1 }}>
                <Text style={{ color: colors.sub, marginBottom:4 }}>Dormiu</Text>
                <TextInput
                  value={inBed} onChangeText={setInBed}
                  placeholder="22:30" placeholderTextColor={colors.sub}
                  keyboardType="numeric"
                  style={[styles.input, { color: colors.text, borderColor: colors.border }]}
                />
              </View>
              <View style={{ flex:1 }}>
                <Text style={{ color: colors.sub, marginBottom:4 }}>Acordou</Text>
                <TextInput
                  value={outBed} onChangeText={setOutBed}
                  placeholder="06:30" placeholderTextColor={colors.sub}
                  keyboardType="numeric"
                  style={[styles.input, { color: colors.text, borderColor: colors.border }]}
                />
              </View>
            </View>

            <Pressable onPress={onSaveSleep} style={[styles.primaryBtn, { backgroundColor: colors.primary, marginTop:12 }]}>
              <Ionicons name="save" size={16} color="#fff" /><Text style={styles.primaryBtnTxt}>Salvar</Text>
            </Pressable>
            <Pressable onPress={()=>setModalOpen(false)} style={[styles.cancelBtn]}>
              <Text style={{ color: colors.sub, fontWeight:"700" }}>Cancelar</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}


const styles = StyleSheet.create({
  h1: { fontSize: 28, fontWeight: "900" },
  sub: { marginTop: 2 },
  sectionTitle: { marginTop: 12, marginBottom: 6, fontWeight: "900" },

  pill: {
    borderRadius: 12, padding: 12, borderWidth: 1, flexDirection:"row", alignItems:"center"
  },
  metricTitle: { fontWeight: "800", fontSize: 14 },
  smallCard: {
    flex:1, borderRadius: 12, padding: 12, borderWidth: 1
  },
  smallTitle: { marginTop:6, fontWeight:"700" },
  smallValue: { fontSize: 18, fontWeight:"900", marginTop: 4 },

  coffeeCard: { marginTop:10, borderRadius:12, padding:12, borderWidth:1 },

  tipCard: {
    borderRadius: 12, padding: 12, borderWidth: 1, marginTop: 10
  },

  primaryBtn: {
    marginTop: 6, borderRadius: 12, paddingVertical: 12,
    alignItems:"center", flexDirection:"row", justifyContent:"center", gap:8
  },
  primaryBtnTxt: { color:"#fff", fontWeight:"900" },

  outlineBtn: {
    marginTop: 8, borderRadius: 12, paddingVertical: 12, borderWidth: 1,
    alignItems:"center", flexDirection:"row", justifyContent:"center", gap:8
  },
  outlineBtnTxt: { fontWeight:"900" },

  infoCard: { borderRadius:12, padding:12, borderWidth:1, marginTop: 10 },

  
  backdrop: { flex:1, backgroundColor:"rgba(0,0,0,0.2)", justifyContent:"center", padding:16 },
  sheet: { borderRadius:16, padding:16, borderWidth:1 },
  sheetTitle: { fontSize:16, fontWeight:"900" },
  input: { borderWidth:1, borderRadius:10, paddingHorizontal:12, paddingVertical:10 },
  cancelBtn: { alignItems:"center", paddingVertical:10, marginTop:4 },
});
