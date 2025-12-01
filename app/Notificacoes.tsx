
import React from "react";
import { ScrollView, Text, StyleSheet, View, Pressable } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import Card from "../components/card";
import { theme } from "./theme";
import * as Notifications from "expo-notifications";
import Constants from "expo-constants";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useProfile } from "./context/ProfileContext";
import { useCaffeine } from "./context/CaffeineContext";
import { Ionicons } from "@expo/vector-icons";


function parseHM(hm: string, base = new Date()) {
  const [rawH, rawM] = (hm || "00:00").split(":").map(Number);
  const h = Number.isFinite(rawH) ? rawH : 0; 
  const m = Number.isFinite(rawM) ? rawM : 0;
  const d = new Date(base);
  d.setHours(h, m, 0, 0);
  return d;
}
function addMinutes(d: Date, min: number) { const x = new Date(d); x.setMinutes(x.getMinutes() + min); return x; }
function clampFuture(d: Date, minAheadMin = 5) {
  const now = new Date(); const minAhead = addMinutes(now, minAheadMin);
  return d.getTime() <= minAhead.getTime() ? minAhead : d;
}
function hm(d: Date) { const p = (n:number)=>String(n).padStart(2,"0"); return `${p(d.getHours())}:${p(d.getMinutes())}`; }

async function maybeRegisterForPushAsync() {
  const isExpoGo = Constants.appOwnership === "expo";
  if (isExpoGo) { console.log("Expo Go: push remoto não suportado (ok)"); return null; }
  const { status } = await Notifications.requestPermissionsAsync();
  if (status !== "granted") return null;
  const token = await Notifications.getExpoPushTokenAsync({
    projectId: Constants.expoConfig?.extra?.eas?.projectId,
  });
  console.log("Expo push token:", token.data);
  return token.data;
}

type NapFeaturedStored = {
  type: "Quick" | "Power" | "Recovery";
  at: number; durationMin: number;
  status: "recomendado" | "ok" | "evitar";
  reason: string;
};

export default function Notificacoes() {
  const router = useRouter();
  const { profile, update } = useProfile();
  const { todayEntries } = useCaffeine();

  React.useEffect(() => { maybeRegisterForPushAsync().catch(()=>{}); }, []);

  const dark = profile.darkMode;
  const colors = React.useMemo(() => ({
    bg: dark ? "#000" : "#fff",
    text: dark ? "#EDEAFF" : "#2F056C",
    sub: dark ? "#BFB6E8" : "#6B5CA5",
    card: dark ? "#16122A" : "#fff",
    border: dark ? "#26223F" : "#EEE6FF",
    chipBg: dark ? "#211A3A" : "#F3E8FF",
    primary: theme.colors.primary,
    good: "#22c55e", warn: "#eab308", bad: "#ef4444",
  }), [dark]);

  
  const notifySleepReminder  = profile.notifySleepReminder  ?? true;
  const notifyCaffeineCutoff = profile.notifyCaffeineCutoff ?? true;
  const notifyNapSuggestion  = profile.notifyNapSuggestion  ?? true;
  const notifyAchievements   = profile.notifyAchievements   ?? true;

  
  const sleepStartHM = profile.sleepWindow?.start ?? "22:30";

  
  const targetSleepBase = React.useMemo(() => {
    const now = new Date();
    const t = parseHM(sleepStartHM, now);
    
    if (t.getTime() <= now.getTime()) t.setDate(t.getDate() + 1);
    return t;
  }, [sleepStartHM]);

  
  const sleepReminderAtBase = React.useMemo(
    () => addMinutes(new Date(targetSleepBase), -(profile.sleepReminderBeforeMin ?? 60)),
    [targetSleepBase, profile.sleepReminderBeforeMin]
  );

  
  const cutoffLeadMin = Number.isFinite(profile.cutoffLeadMinutes) ? (profile.cutoffLeadMinutes as number) : 300;
  const caffeineCutoffAtBase = React.useMemo(
    () => addMinutes(new Date(targetSleepBase), -cutoffLeadMin),
    [targetSleepBase, cutoffLeadMin]
  );

  
  
  

  
  const [featuredNap, setFeaturedNap] = React.useState<NapFeaturedStored | null>(null);
  React.useEffect(() => {
    (async () => {
      try {
        const raw = await AsyncStorage.getItem("@awake:nap_featured_v1");
        setFeaturedNap(raw ? (JSON.parse(raw) as NapFeaturedStored) : null);
      } catch { setFeaturedNap(null); }
    })();
  }, []);

  
  const achievements = React.useMemo(() => {
    const ok = (!!featuredNap && featuredNap.status === "recomendado") || todayEntries.length >= 3;
    return ok ? [{ title: "Progresso!", desc: "Bom ritmo hoje — continue assim." }] : [];
  }, [featuredNap, todayEntries.length]);

  const items = React.useMemo(() => {
    const list: { kind: "sleep"|"cutoff"|"nap"|"achievement"; title:string; desc:string; time?:Date; tone:"good"|"warn"|"bad"|"info"; }[] = [];

    if (notifySleepReminder) {
      list.push({
        kind:"sleep",
        title:"Lembrete para dormir",
        desc:`Você costuma dormir às ${hm(targetSleepBase)}. Vamos começar a desligar?`,
        time: sleepReminderAtBase, 
        tone:"info"
      });
    }
    if (notifyCaffeineCutoff) {
      list.push({
        kind:"cutoff",
        title:"Corte de cafeína",
        desc:`Evite café após ${hm(caffeineCutoffAtBase)} para não atrapalhar seu sono.`,
        time: caffeineCutoffAtBase, 
        tone:"warn"
      });
    }
    if (notifyNapSuggestion && featuredNap) {
      const label = featuredNap.type === "Power" ? "Power Nap" : featuredNap.type === "Recovery" ? "Recovery Nap" : "Quick Boost";
      list.push({
        kind:"nap",
        title:"Cochilo recomendado",
        desc:`${label} às ${hm(new Date(featuredNap.at))} • ${featuredNap.durationMin} min — ${featuredNap.reason}`,
        time:new Date(featuredNap.at),
        tone: featuredNap.status === "recomendado" ? "good" : featuredNap.status === "ok" ? "info" : "bad"
      });
    }
    if (notifyAchievements && achievements.length) {
      achievements.forEach(a => list.push({ kind:"achievement", title:a.title, desc:a.desc, tone:"good" }));
    }

    
    return list.sort((a,b)=>{
      if(!a.time && !b.time) return 0;
      if(!a.time) return 1;
      if(!b.time) return -1;
      return a.time.getTime() - b.time.getTime();
    });
  }, [
    notifySleepReminder, notifyCaffeineCutoff, notifyNapSuggestion, notifyAchievements,
    sleepReminderAtBase, caffeineCutoffAtBase, targetSleepBase, featuredNap, achievements
  ]);

  const toneColor = (t:"good"|"warn"|"bad"|"info") =>
    t==="good"?colors.good:t==="warn"?colors.warn:t==="bad"?colors.bad:colors.primary;

  return (
    <SafeAreaView edges={["top"]} style={{ flex:1, backgroundColor: colors.bg }}>
      {}
      <View style={[styles.header, { borderColor: colors.border }]}>
        <Pressable onPress={() => router.back()} hitSlop={10} style={{ padding: 6 }}>
          <Ionicons name="chevron-back" size={22} color={colors.text} />
        </Pressable>
        <Text style={[styles.headerTitle, { color: colors.text }]}>Notificações</Text>
        <View style={{ width: 22 }} />{/* spacer */}
      </View>

      <ScrollView style={{ flex:1 }} contentContainerStyle={{ padding:16, paddingBottom:40 }}>
        {}
        <Text style={[styles.sub, { color: colors.sub, marginTop: 6 }]}>
          Alertas e recomendações úteis
        </Text>

        {}
        {items.map((n, i) => (
          <Card key={i} style={{
            borderLeftWidth:4, borderLeftColor: toneColor(n.tone),
            marginBottom:10, backgroundColor: colors.card, borderColor: colors.border
          }}>
            <View style={{ flexDirection:"row", alignItems:"center", marginBottom:2 }}>
              <Ionicons
                name={n.kind==="sleep" ? "moon" : n.kind==="cutoff" ? "cafe" : n.kind==="nap" ? "bed" : "trophy"}
                size={16} color={toneColor(n.tone)}
              />
              <Text style={[styles.title, { color: colors.text, marginLeft:6 }]}>{n.title}</Text>
            </View>
            <Text style={[styles.desc, { color: colors.text }]}>{n.desc}</Text>
            {!!n.time && <Text style={[styles.hora, { color: colors.sub }]}>{hm(n.time)}</Text>}
          </Card>
        ))}

        {}
        <Card style={{ backgroundColor: colors.card, borderColor: colors.border }}>
          <Text style={[styles.title, { color: colors.text, marginBottom: 6 }]}>Configurações de Notificação</Text>

          <RowSwitch label="Lembrete para dormir" value={notifySleepReminder}
            onChange={(v)=>update({ notifySleepReminder:v })} colors={colors} />
          <RowSwitch label="Corte de cafeína" value={notifyCaffeineCutoff}
            onChange={(v)=>update({ notifyCaffeineCutoff:v })} colors={colors} />
          <RowSwitch label="Cochilo recomendado" value={notifyNapSuggestion}
            onChange={(v)=>update({ notifyNapSuggestion:v })} colors={colors} />
          <RowSwitch label="Conquistas" value={notifyAchievements}
            onChange={(v)=>update({ notifyAchievements:v })} colors={colors} />
        </Card>
      </ScrollView>
    </SafeAreaView>
  );
}


function RowSwitch({
  label, value, onChange, colors,
}: { label:string; value:boolean; onChange:(v:boolean)=>void; colors:{ sub:string } }) {
  return (
    <View style={{ paddingVertical:10, flexDirection:"row", alignItems:"center", justifyContent:"space-between" }}>
      <Text style={{ color: colors.sub }}>{label}</Text>
      <Pressable
        onPress={()=>onChange(!value)}
        style={{
          width:48, height:28, borderRadius:999,
          backgroundColor: value ? theme.colors.primary : "#8884",
          alignItems: value ? "flex-end" : "flex-start", padding:3,
        }}>
        <View style={{ width:22, height:22, borderRadius:11, backgroundColor:"#fff" }} />
      </Pressable>
    </View>
  );
}


const styles = StyleSheet.create({
  header: {
    borderBottomWidth: 1,
    paddingHorizontal: 8,
    paddingTop: 4,
    paddingBottom: 6,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  headerTitle: { fontSize: 18, fontWeight: "800" },
  sub: { marginBottom: 12 },
  title: { fontSize: 16, fontWeight: "700" },
  desc: { marginTop: 4 },
  hora: { marginTop: 6, fontSize: 12, alignSelf: "flex-end" },
});
