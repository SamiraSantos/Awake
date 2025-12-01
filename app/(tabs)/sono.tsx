import React, { useEffect, useMemo, useRef, useState, useCallback } from "react";
import { View, Text, StyleSheet, Pressable, FlatList, Alert, DeviceEventEmitter } from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { useFocusEffect } from "@react-navigation/native";
import * as Notifications from "expo-notifications";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import Header from "../../components/Header";
import { theme } from "../theme";
import { useProfile } from "../context/ProfileContext";
import Card from "../../components/card";


type SleepEntry = {
  id: string;
  start: number;   
  end: number;     
  minutes: number; 
};
const STORAGE = "@awake:sleep_history_v1";


function pad(n: number) { return String(n).padStart(2, "0"); }
function fmtHM(ts: number) {
  const d = new Date(ts);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
function fmtDur(min: number) {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return `${h}h ${pad(m)}m`;
}


export default function Sono() {
  const insets = useSafeAreaInsets();
  const { profile, getBestSleepWindows, update } = useProfile();

  
  const [history, setHistory] = useState<SleepEntry[]>([]);
  const loadHistory = async () => {
    try {
      const raw = await AsyncStorage.getItem(STORAGE);
      setHistory(raw ? JSON.parse(raw) : []);
    } catch {}
  };
  const saveHistory = async (next: SleepEntry[]) => {
  setHistory(next);
  try {
    await AsyncStorage.setItem(STORAGE, JSON.stringify(next));
  } catch {}

  
  const totalMin = next.reduce(
    (s, e) => s + (e.minutes ?? Math.round((e.end - e.start) / 60000)),
    0
  );
  try {
    await update({ totalSleepMin: totalMin });
  } catch {}
  DeviceEventEmitter.emit("sleep:changed");
};

  useEffect(() => { loadHistory(); }, []);
  useFocusEffect(
    useCallback(() => {
      
      loadHistory();
    }, [])
  );
  
  const [isSleeping, setIsSleeping] = useState(false);
  const [sleepStart, setSleepStart] = useState<number | null>(null);

  
  const [elapsedLabel, setElapsedLabel] = useState("00:00");
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
    useEffect(() => {
      if (!isSleeping || !sleepStart) { setElapsedLabel("00:00"); return; }

      if (timer.current) { clearInterval(timer.current); timer.current = null; }

      const tick = () => {
        const sec = Math.max(0, Math.floor((Date.now() - sleepStart) / 1000));
        const mm = Math.floor(sec / 60);
        const ss = sec % 60;
        setElapsedLabel(`${pad(mm)}:${pad(ss)}`);
      };
      tick();
      timer.current = setInterval(tick, 1000);

      return () => { if (timer.current) { clearInterval(timer.current); timer.current = null; } };
    }, [isSleeping, sleepStart]);

  
  const windows = useMemo(() => getBestSleepWindows(), [getBestSleepWindows]);

  
  const selected = { start: profile.sleepWindow.start, end: profile.sleepWindow.end };

  
  const selectWindow = async (w: { start: string; end: string }) => {
  await update({ sleepWindow: { start: w.start, end: w.end } });
    
    
    
    
    
    
    
  };

  
  async function definirAlarmes() {
    
    const { status } = await Notifications.requestPermissionsAsync();
    if (status !== "granted") {
      Alert.alert("Permissão negada", "Ative notificações para criar alarmes.");
      return;
    }
    
    const now = new Date();
    const [sh, sm] = selected.start.split(":").map(Number);
    const [eh, em] = selected.end.split(":").map(Number);
    const sleepAt = new Date(now); 
    sleepAt.setHours(sh, sm, 0, 0);
    
    if (sleepAt.getTime() <= now.getTime()) sleepAt.setDate(sleepAt.getDate() + 1);

    const wakeAt = new Date(sleepAt); 
    wakeAt.setHours(eh, em, 0, 0);
    
    if (wakeAt.getTime() <= sleepAt.getTime()) wakeAt.setDate(wakeAt.getDate() + 1);

    await Notifications.scheduleNotificationAsync({
      content: {
        title: "Hora de dormir 😴",
        body: `Vá para a cama agora para acordar às ${selected.end}.`,
        sound: 'default',
        priority: Notifications.AndroidNotificationPriority.HIGH,
      },
      trigger: {
    type: Notifications.SchedulableTriggerInputTypes.DATE,
    date: sleepAt,}
    });

    await Notifications.scheduleNotificationAsync({
      content: {
        title: "Hora de acordar ⏰",
        body: "Alarme Awake",
        sound: 'default',
        priority: Notifications.AndroidNotificationPriority.HIGH,
      },
      trigger: {
    type: Notifications.SchedulableTriggerInputTypes.DATE,
    date: wakeAt,
  },
    });

    Alert.alert(
      "Alarmes definidos",
      `Dormir: ${selected.start}\nAcordar: ${selected.end}`
    );
  }

  
  function onDormir() {
    if (isSleeping) return;
    setIsSleeping(true);
    setSleepStart(Date.now());
  }

  async function onAcordar() {
    if (!isSleeping || !sleepStart) return;
    const end = Date.now();
    const minutes = Math.max(1, Math.round((end - sleepStart) / 60000));
    const entry: SleepEntry = {
      id: `${end}`,
      start: sleepStart,
      end,
      minutes,
    };
    const next = [entry, ...history];
    await saveHistory(next);
    setIsSleeping(false);
    setSleepStart(null);
    setElapsedLabel("00:00");
  }

  
  function onLongDelete(item: SleepEntry) {
    Alert.alert(
      "Excluir registro?",
      `Sono de ${fmtHM(item.start)} a ${fmtHM(item.end)} (${fmtDur(item.minutes)})`,
      [
        { text: "Cancelar", style: "cancel" },
        {
          text: "Excluir",
          style: "destructive",
          onPress: async () => {
            const next = history.filter(h => h.id !== item.id);
            await saveHistory(next);
          },
        },
      ]
    );
  }

  return (
    <SafeAreaView edges={["top"]} style={{ flex: 1, backgroundColor: profile.darkMode ? "#000" : "#fff" }}>
      <Header title="Awake" compact showBell />

      <FlatList
ListHeaderComponent={
  <>
    {}
    <View style={{ paddingTop: 12, paddingHorizontal: 16, marginBottom: 8 }}>
      <Text style={[
        styles.h1,
        { color: profile.darkMode ? "#EDEAFF" : "#2F056C", textAlign: "center" }
      ]}>
        Sono Inteligente
      </Text>
      <Text style={[
        styles.sub,
        { color: profile.darkMode ? "#BFB6E8" : "#6B5CA5", textAlign: "center" }
      ]}>
        Sugestões baseadas nos seus ciclos de sono
      </Text>
    </View>

    {}
    <LinearGradient
      colors={profile.darkMode ? ["#3b2170", "#6c2bd9"] : ["#7B3AED", "#A855F7"]}
      start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
      style={styles.hero}
    >
      <View style={{ flexDirection: "row", justifyContent: "center", alignItems: "center" }}>
        <Text style={styles.heroTitle}>Alarme</Text>
        {isSleeping && <Text style={styles.timer}>  ·  {elapsedLabel}</Text>}
      </View>

      <View style={styles.timesRow}>
        <View style={styles.timeBox}>
          <Text style={styles.timeLabel}>Dormir</Text>
          <Text style={styles.timeValue}>{selected.start}</Text>
        </View>
        <View style={styles.timeBox}>
          <Text style={styles.timeLabel}>Acordar</Text>
          <Text style={styles.timeValue}>{selected.end}</Text>
        </View>
      </View>

      <View style={styles.actionsRow}>
        <Pressable
          onPress={isSleeping ? onAcordar : onDormir}
          style={[styles.btn, isSleeping ? styles.btnDanger : styles.btnLight, { flex: 1, marginRight: 8 }]}
        >
          <Ionicons
            name={isSleeping ? "sunny" : "moon"}
            size={16}
            color={isSleeping ? "#fff" : "#7B3AED"}
          />
          <Text style={[styles.btnTxt, isSleeping ? { color: "#fff" } : { color: "#7B3AED" }]}>
            {isSleeping ? "Acordar" : "Dormir"}
          </Text>
        </Pressable>

        <Pressable onPress={definirAlarmes} style={[styles.btn, styles.btnOutline, { flex: 1, marginLeft: 8 }]}>
          <Ionicons name="alarm" size={16} color="#fff" />
          <Text style={[styles.btnTxt, { color: "#fff" }]}>Definir Alarme</Text>
        </Pressable>
      </View>
    </LinearGradient>

    {}
    <Card
      style={{
        marginHorizontal: 16,
        marginTop: 8,
        padding: 12,
        backgroundColor: profile.darkMode ? "#16122A" : "#F8F5FF",
        borderRadius: 14
      }}
    >
      <Text
        style={{
          fontWeight: "800",
          marginBottom: 8,
          color: profile.darkMode ? "#E7E3FF" : "#2F106D"
        }}
      >
        Horários Alternativos
      </Text>

      {windows.map((w, i) => {
        const selectedHere = (w.start === profile.sleepWindow.start && w.end === profile.sleepWindow.end);
        return (
          <Pressable
            key={`${w.start}-${w.end}-${i}`}
            onPress={() => selectWindow(w)}
            style={[
              styles.altRow,
              {
                backgroundColor: profile.darkMode ? (selectedHere ? "#241B49" : "#1B1731") : (selectedHere ? "#ECE4FF" : "#F6F0FF"),
                borderWidth: selectedHere ? 1 : 0,
                borderColor: profile.darkMode ? "#6C5DD3" : "#7B3AED"
              }
            ]}
          >
            <Ionicons name="moon" size={16} color={theme.colors.primary} />
            <Text
              style={[
                styles.altTxt,
                { color: profile.darkMode ? "#D9D1FF" : "#4B2CA3", flex: 1 }
              ]}
            >
              {w.start} — {w.end} · {w.cycles} ciclos
            </Text>
            {selectedHere && <Ionicons name="checkmark" size={16} color={theme.colors.primary} />}
          </Pressable>
        );
      })}
    </Card>

    {}
    <Text
      style={[
        styles.sectionTitle,
        {
          color: profile.darkMode ? "#E7E3FF" : "#2F106D",
          marginTop: 16,
          marginLeft: 16
        }
      ]}
    >
      Histórico de Sono
    </Text>
  </>
}
        data={history}
        keyExtractor={(item) => item.id}
        contentContainerStyle={{ paddingBottom: insets.bottom + 24, paddingHorizontal: 16 }}
          renderItem={({ item }) => (
            <View style={styles.cardItem}>
              {}
              <Pressable
                style={{ flex: 1 }}
                onLongPress={() => onLongDelete(item)}  
              >
                <Text style={styles.itemTitle}>
                  {fmtHM(item.start)}  →  {fmtHM(item.end)}
                </Text>
                <Text style={styles.itemSub}>{fmtDur(item.minutes)}</Text>
              </Pressable>

              {}
              <Pressable
                hitSlop={10}
                onPress={() => onLongDelete(item)}      
                style={{ paddingLeft: 8, paddingVertical: 6 }}
              >
                <Ionicons name="trash-outline" size={18} color="#bb2d3b" />
              </Pressable>
            </View>
          )}
        ListEmptyComponent={
          <Text style={{ textAlign: "center", marginTop: 8, color: profile.darkMode ? "#aaa" : "#6B5CA5" }}>
            Sem registros ainda
          </Text>
        }
      />
    </SafeAreaView>
  );
}


const styles = StyleSheet.create({
  
  h1: {  fontSize: 28, fontWeight: "900"  },
  sub: { marginTop: 2 },

  hero: {
    marginHorizontal: 16,
    marginBottom: 8,
    borderRadius: 20,
    padding: 16,
  },
  heroTitle: { color: "#fff", fontWeight: "900", fontSize: 18 },
  timer: { color: "#fff", fontWeight: "800" },

  timesRow: { flexDirection: "row", justifyContent: "space-between", marginTop: 12 },
  timeBox: { alignItems: "center", flex: 1 },
  timeLabel: { color: "#E9D5FF" },
  timeValue: { color: "#fff", fontSize: 28, fontWeight: "900" },

  actionsRow: { marginTop: 14, flexDirection: "row" },

  btn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 999,
    minWidth: 140,
    justifyContent: "center",
  },
  btnLight: { backgroundColor: "#fff" },
  btnOutline: { borderWidth: 1, borderColor: "#FFFFFF55" },
  btnDanger: { backgroundColor: "#EF4444" },
  btnTxt: { fontWeight: "800" },

  sectionTitle: { fontSize: 16, fontWeight: "900", marginBottom: 8 },

  
  altRow: {
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 8,
  },
  altTxt: { fontWeight: "700" },

  
  cardItem: {
    backgroundColor: "#fff",
    borderRadius: 12,
    padding: 12,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: "#EEE6FF",
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    
    elevation: 1,
    shadowColor: "#000",
    shadowOpacity: 0.05,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
  },
  itemTitle: { fontWeight: "800", color: "#2F106D" },
  itemSub: { color: "#777" },
});



