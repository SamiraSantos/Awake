import { View, Text, StyleSheet, Pressable, ScrollView, Modal, Platform } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import Card from "../../components/card";
import { theme } from "../theme";
import { Progress } from "../../components/progress";
import { useCallback, useMemo, useState } from "react";
import { DRINKS, DrinkKey, useCaffeine } from "../context/CaffeineContext";
import { useProfile } from "../context/ProfileContext";
import Header from "../../components/Header";


function fmtTime(ts: number) { const d = new Date(ts); const hh = String(d.getHours()).padStart(2,"0"); const mm = String(d.getMinutes()).padStart(2,"0"); return `${hh}:${mm}`; }
function hhmm(date: Date) { const hh = String(date.getHours()).padStart(2,"0"); const mm = String(date.getMinutes()).padStart(2,"0"); return `${hh}:${mm}`; }
function last7DaysLabels(){ const now=new Date(); const labels:{d:Date;label:string}[]=[]; for(let i=6;i>=0;i--){ const d=new Date(now); d.setDate(now.getDate()-i); const dow=["Dom","Seg","Ter","Qua","Qui","Sex","Sáb"][d.getDay()]; labels.push({d,label:dow}); } return labels; }
function isSameLocalDay(a:Date,b:Date){ return a.getFullYear()===b.getFullYear() && a.getMonth()===b.getMonth() && a.getDate()===b.getDate(); }

export default function Cafeina(){
  const { entries, todayEntries, todayTotal, cupsToday, DAILY_LIMIT, addDrink, addCustom, removeLastToday } = useCaffeine();
  const [quickOpen, setQuickOpen] = useState(false);
  const [customOpen, setCustomOpen] = useState(false);
  const [sel, setSel] = useState<DrinkKey[]>([]);
  const [tab, setTab] = useState<'semana'|'hoje'>('semana');
  const { profile} = useProfile();

  const dark = profile.darkMode;


  const colors = useMemo(() => ({
    bg:            dark ? "#000"      : "#fff",
    text:          dark ? "#EDEAFF"   : "#2F056C",
    textSub:       dark ? "#BFB6E8"   : "#6B5CA5",
    muted:         dark ? "#AAA6C8"   : "#666",
    subMuted:      dark ? "#9AA0B1"   : "#777",
    border:        dark ? "#26223F"   : "#EEE6FF",
    card:          dark ? "#16122A"   : "#fff",
    cardAlt:       dark ? "#1B1731"   : "#F6F0FF",
    chipBg:        dark ? "#231B45"   : "#F7EFE6",
    chipActive:    dark ? "#2C2550"   : "#fff",
    chipActiveBor: dark ? "#4C3BB9"   : "#E6D4C0",
    barBox:        dark ? "#2A2350"   : "#F0E6D9",
    label:         dark ? "#CFC9F2"   : "#666",
    modalSheet:    dark ? "#171429"   : "#fff",
    modalRowBor:   dark ? "#312B55"   : "#eee",
    backdrop:      dark ? "rgba(0,0,0,0.45)" : "rgba(0,0,0,0.15)",
    primary:       theme.colors.primary, 
  }), [dark]);

  const progress = useMemo(() => Math.min(100, Math.round((todayTotal / DAILY_LIMIT) * 100)), [todayTotal, DAILY_LIMIT]);

  const customMg = useMemo(() => {
    if (sel.length !== 2) return 0;
    const mg = 0.5 * (DRINKS[sel[0]].mg + DRINKS[sel[1]].mg);
    return Math.round(mg);
  }, [sel]);

  const sleepTime = useMemo(() => {
    const d = new Date();
    const [rawH, rawM] = (profile?.sleepWindow?.start ?? "22:30").split(":").map(Number);


    const sh = Number.isFinite(rawH) ? rawH : 22;
    const sm = Number.isFinite(rawM) ? rawM : 30;

    d.setHours(sh, sm, 0, 0);
    return d;
  }, [profile?.sleepWindow?.start]);

  const cutTimeStr = useMemo(() => {
  const cut = new Date(sleepTime);
  cut.setMinutes(cut.getMinutes() - 5 * 60);
  return hhmm(cut);
}, [sleepTime]);


  const weekData = useMemo(() => {
    const days = last7DaysLabels();
    return days.map(({ d, label }) => {
      const total = entries.filter(e => isSameLocalDay(new Date(e.ts), d)).reduce((s, e) => s + e.mg, 0);
      return { label, value: total };
    });
  }, [entries]);
  const maxWeek = useMemo(() => Math.max(400, ...weekData.map(x => x.value)), [weekData]);

  const sumLastDays = useCallback((startOffset:number, len:number) => {
    const now = new Date();
    const start = new Date(now); start.setDate(now.getDate() - startOffset);
    const end   = new Date(now); end.setDate(now.getDate() - (startOffset + len - 1));
    return entries
      .filter(e => {
        const d = new Date(e.ts);
        return d >= new Date(end.getFullYear(), end.getMonth(), end.getDate()) &&
               d <= new Date(start.getFullYear(), start.getMonth(), start.getDate(), 23,59,59,999);
      })
      .reduce((s, e) => s + e.mg, 0);
  }, [entries]);
  const totalWeekCurr = useMemo(() => sumLastDays(0, 7), [sumLastDays]);
  const totalWeekPrev = useMemo(() => sumLastDays(7, 7), [sumLastDays]);
  const weekDeltaPct  = useMemo(() => totalWeekPrev <= 0 ? (totalWeekCurr > 0 ? 100 : 0) : Math.round(((totalWeekCurr-totalWeekPrev)/totalWeekPrev)*100), [totalWeekCurr, totalWeekPrev]);
  const BAR_MAX = 120;
  const weekDeltaStr = useMemo(() => (weekDeltaPct >= 0 ? `+${weekDeltaPct}%` : `${weekDeltaPct}%`), [weekDeltaPct]);
  const weekDeltaIsUp = weekDeltaPct >= 0;

  return (
    <SafeAreaView edges={["top"]} style={{ flex: 1, backgroundColor: colors.bg }}>
      <Header title="Awake" compact showBell />

      <ScrollView style={[s.container, { backgroundColor: colors.bg }]} contentContainerStyle={{ paddingBottom: 40 }}>
        <Text style={[s.h1, { color: colors.text, textAlign: 'center' }]}>Gestão de Cafeína</Text>
        <Text style={[s.sub, { color: colors.textSub, textAlign: 'center' }]}>Monitore e controle seu consumo</Text>

        <Card style={[s.mb, { backgroundColor: colors.card }]}>

          <LinearGradient
            colors={dark ? ['#1A152C', '#221B3F'] : ['#FFF7ED', '#FFFDF9']}
            start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
            style={hero.box}
          >

            <View style={[hero.iconWrap, { backgroundColor: colors.primary }]}>
              <Ionicons name="cafe" size={22} color="#fff" />
            </View>

            <Text style={[s.kicker, { color: colors.muted }]}>Hoje</Text>


            <View style={{ flexDirection: "row", alignItems: "center" }}>
              <Pressable style={press.roundBtn} onPress={removeLastToday}>
                {({ pressed, hovered }) => (
                  <View style={[
                    press.roundBtnBase,
                    { borderColor: colors.border, backgroundColor: colors.card },
                    (pressed || hovered) && [press.roundBtnActive, { backgroundColor: colors.primary, borderColor: colors.primary }]
                  ]}>
                    <Text style={[
                      press.roundBtnTxt,
                      { color: colors.text },
                      (pressed || hovered) && press.roundBtnTxtActive
                    ]}>–</Text>
                  </View>
                )}
              </Pressable>

              <Text style={[s.big, { marginHorizontal: 14, color: colors.primary }]}>{cupsToday} xícaras</Text>

              <Pressable
                style={press.roundBtn}
                 onPress={() => addDrink((profile.preferredDrink as DrinkKey) ?? "coado")}
                  >
                {({ pressed, hovered }) => (
                  <View style={[
                    press.roundBtnBase,
                    { borderColor: colors.border, backgroundColor: colors.card },
                    (pressed || hovered) && [press.roundBtnActive, { backgroundColor: colors.primary, borderColor: colors.primary }]
                  ]}>
                    <Text style={[
                      press.roundBtnTxt,
                      { color: colors.text },
                      (pressed || hovered) && press.roundBtnTxtActive
                    ]}>+</Text>
                  </View>
                )}
              </Pressable>
            </View>

            <Text style={[s.sub, { color: colors.textSub }]}>≈ {todayTotal}mg de cafeína</Text>


            <View style={{ marginTop: 10, alignSelf: "stretch" }}>
              <Progress value={progress} />
            </View>
          </LinearGradient>
        </Card>


        <View style={[cut.shadowWrap, { shadowOpacity: dark ? 0.25 : 0.15 }]}>
          <LinearGradient
            colors={["#4C1D95", "#9D4EDD"]}
            start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
            style={cut.box}
          >
            <View style={{ flexDirection: "row", alignItems: "center" }}>
              <View style={cut.alertIcon}>
                <Ionicons name="warning-outline" size={18} color="#fff" />
              </View>

              <View style={{ marginLeft: 10, flex: 1 }}>
                <Text style={cut.title}>Corte de Cafeína</Text>
                <Text style={cut.time}>{cutTimeStr}</Text>
                <Text style={cut.sub}>Para não afetar o sono das {hhmm(sleepTime)}</Text>
              </View>
            </View>
          </LinearGradient>
        </View>

        <View style={[s.mb, actions.row]}>
          <Pressable
            onPress={() => setQuickOpen(true)}
            style={({ hovered, pressed }) => [
              actions.primary,
              (hovered || pressed) && actions.primaryActive
            ]}
          >
            <Ionicons name="add" size={16} color="#fff" style={{ marginRight: 8 }} />
            <Text style={actions.primaryTxt}>Café Rápido</Text>
          </Pressable>

          <Pressable
            onPress={() => { setSel([]); setCustomOpen(true); }}
            style={({ hovered, pressed }) => [
              actions.outline,
              { backgroundColor: colors.card, borderColor: colors.primary },
              (hovered || pressed) && [{ backgroundColor: dark ? "#241E48" : "#F7F2FF" }]
            ]}
          >
            <Ionicons name="cafe-outline" size={16} color={colors.primary} style={{ marginRight: 8 }} />
            <Text style={[actions.outlineTxt, { color: colors.primary }]}>Personalizar</Text>
          </Pressable>
        </View>


        <View style={[seg.container, { backgroundColor: colors.chipBg }]}>
          <Pressable
            style={[seg.pill, tab==='semana' && [seg.active, { backgroundColor: colors.chipActive, borderColor: colors.chipActiveBor }]]}
            onPress={()=>setTab('semana')}
          >
            <Text style={[seg.txt, { color: colors.muted }, tab==='semana' && [seg.txtActive, { color: colors.primary }]]}>Semana</Text>
          </Pressable>
          <Pressable
            style={[seg.pill, tab==='hoje' && [seg.active, { backgroundColor: colors.chipActive, borderColor: colors.chipActiveBor }]]}
            onPress={()=>setTab('hoje')}
          >
            <Text style={[seg.txt, { color: colors.muted }, tab==='hoje' && [seg.txtActive, { color: colors.primary }]]}>Hoje</Text>
          </Pressable>
        </View>

        {tab==='semana' ? (
          <Card style={[s.mb, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <View style={{ flexDirection:'row', justifyContent:'space-between', alignItems:'center', marginBottom:8 }}>
              <Text style={[s.title, { color: colors.text }]}>Consumo Semanal</Text>
              <View style={{
                paddingHorizontal:10, paddingVertical:4, borderRadius:12,
                backgroundColor: (weekDeltaIsUp ? colors.primary : '#D9534F') + '22'
              }}>
                <Text style={{ color: weekDeltaIsUp ? colors.primary : '#D9534F', fontWeight:'700' }}>
                  {weekDeltaStr}
                </Text>
              </View>
            </View>


            <View style={[chart.wrap]}>
              {weekData.map((d, i) => {
                const hPx = maxWeek === 0 ? 0 : Math.round((d.value / maxWeek) * BAR_MAX);
                const minPx = d.value > 0 ? 6 : 0;
                const height = Math.max(minPx, hPx);
                return (
                  <View key={i} style={chart.col}>
                    <View style={[chart.barBox, { backgroundColor: colors.barBox }]}>
                      <View style={[chart.bar, { height, backgroundColor: colors.primary }]} />
                    </View>
                    <Text style={[chart.label, { color: colors.label }]}>{d.label}</Text>
                  </View>
                );
              })}
            </View>

            <View style={{ marginTop: 8 }}>
              <Text style={{ color: colors.textSub }}>Consumo máximo diário recomendado: {maxWeek} mg</Text>
            </View>
          </Card>
        ) : (
          <>
            <Text style={[s.title,{ marginBottom: 6, color: colors.text }]}>Horários de Consumo (Hoje)</Text>
            {todayEntries.length === 0 && (
              <Card style={[s.mb, {alignItems:'center', backgroundColor: colors.card }]}>
                <Text style={{ color: colors.textSub }}>Sem registros hoje</Text>
              </Card>
            )}
            {todayEntries.map((e) => {
              const name = e.label ?? (e.drink ? DRINKS[e.drink].name : 'Entrada');
              return (
                <Card key={e.id} style={[s.mb, { flexDirection:"row", justifyContent:"space-between", backgroundColor: colors.card, borderColor: colors.border }]}>
                  <Text style={[s.item, { color: colors.text }]}>{name} · {fmtTime(e.ts)}</Text>
                  <Text style={{ color: colors.textSub }}>{e.mg}mg</Text>
                </Card>
              );
            })}
          </>
        )}
      </ScrollView>


      <Modal visible={quickOpen} transparent animationType="fade" onRequestClose={()=>setQuickOpen(false)}>
        <View style={[modalStyles.backdrop, { backgroundColor: colors.backdrop }]}>
          <View style={[modalStyles.sheet, { backgroundColor: colors.modalSheet }]}>
            <Text style={[modalStyles.title, { color: colors.text }]}>Escolha o tipo</Text>
            {Object.entries(DRINKS).map(([k, d]) => (
              <Pressable key={k} style={[modalStyles.row, { borderColor: colors.modalRowBor }]}
                onPress={async ()=>{ await addDrink(k as DrinkKey); setQuickOpen(false); }}>
                <Text style={[modalStyles.rowText, { color: colors.text }]}>{d.name}</Text>
                <Text style={[modalStyles.badge, { color: colors.textSub }]}>{d.mg}mg</Text>
              </Pressable>
            ))}
            <Pressable style={modalStyles.cancel} onPress={()=>setQuickOpen(false)}>
              <Text style={{ color: colors.textSub }}>Cancelar</Text>
            </Pressable>
          </View>
        </View>
      </Modal>


      <Modal visible={customOpen} transparent animationType="fade" onRequestClose={()=>setCustomOpen(false)}>
        <View style={[modalStyles.backdrop, { backgroundColor: colors.backdrop }]}>
          <View style={[modalStyles.sheet, { backgroundColor: colors.modalSheet }]}>
            <Text style={[modalStyles.title, { color: colors.text }]}>Combinar 50% + 50%</Text>
            <Text style={{opacity:0.7, marginBottom:8, color: colors.textSub}}>Escolha duas opções</Text>

            {Object.entries(DRINKS).map(([k, d]) => {
              const checked = sel.includes(k as DrinkKey);
              return (
                <Pressable
                  key={k}
                  style={[modalStyles.row, { borderColor: checked ? colors.primary : colors.modalRowBor }]}
                  onPress={()=>{
                    setSel(prev=>{
                      if (prev.includes(k as DrinkKey)) return prev.filter(x=>x!==k);
                      if (prev.length === 2) return prev;
                      return [...prev, k as DrinkKey];
                    });
                  }}
                >
                  <Text style={[modalStyles.rowText, { color: colors.text }]}>{d.name}</Text>
                  <Text style={[modalStyles.badge, { color: colors.textSub }]}>{d.mg}mg {checked ? '✓' : ''}</Text>
                </Pressable>
              );
            })}

            <View style={{height:8}}/>
            <Text style={{fontWeight:'700', color: colors.text}}>Total: {customMg}mg</Text>

            <View style={{height:12}}/>
            <Pressable
              disabled={sel.length!==2}
              style={[modalStyles.confirm, { backgroundColor: colors.primary }, sel.length!==2 && {opacity:0.5}]}
              onPress={async ()=>{
                if (sel.length!==2) return;
                const a = DRINKS[sel[0]].name;
                const b = DRINKS[sel[1]].name;
                await addCustom(`Personalizado (50% ${a} + 50% ${b})`, customMg);
                setCustomOpen(false);
              }}
            >
              <Text style={{color:'#fff', fontWeight:'800'}}>Adicionar</Text>
            </Pressable>

            <Pressable style={modalStyles.cancel} onPress={()=>setCustomOpen(false)}>
              <Text style={{ color: colors.textSub }}>Cancelar</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}


const s = StyleSheet.create({
  header: {
    paddingHorizontal: 16, paddingBottom: 8, borderBottomWidth: 1, borderColor: theme.colors.border,
    flexDirection: "row", alignItems: "center", justifyContent: "space-between", backgroundColor: "#fff",
  },
  headerTitle: { fontSize: 20, fontWeight: "800", color: theme.colors.primary },
  container:{ flex:1, padding:16 },
  h1: {  fontSize: 28, fontWeight: "900", textAlign: 'center' },
  sub: { marginTop: 2, textAlign: 'center', marginBottom:8  },
  title:{ fontFamily: "Inter_700Bold", fontSize:16, fontWeight:"700" },
  big:{ fontSize:22, fontWeight:"800", color:"#9D4EDD" },
  p:{ },
  item:{ fontSize:16, fontWeight:"700" },
  kicker:{ },
  mb:{ marginBottom:12 },
  btnPrimary:{ backgroundColor:theme.colors.primary, padding:14, borderRadius:16, alignItems:"center" },
  btnOutline:{ borderWidth:1, borderColor: theme.colors.border, padding:14, borderRadius:16, alignItems:"center" },
  btnTxt:{ color:"#fff", fontWeight:"800" },
});

const seg = StyleSheet.create({
  container: { flexDirection:'row', padding:4, borderRadius:999, marginBottom:12 }, 
  pill: { flex:1, paddingVertical:8, borderRadius:999, alignItems:'center' },
  active: { borderWidth:1, ...Platform.select({ ios:{ shadowColor:'#000', shadowOpacity:0.05, shadowRadius:4, shadowOffset:{width:0,height:2} }, android:{ elevation:1 }, web:{} }) },
  txt: { fontWeight:'700' },
  txtActive: { }
});

const chart = StyleSheet.create({
  wrap: { flexDirection:'row', alignItems:'flex-end', justifyContent:'space-between', height:160 },
  col: { width:28, alignItems:'center' },
  barBox: { width:22, height:120, borderRadius:12, justifyContent:'flex-end', overflow:'hidden' }, 
  bar: { width:'100%', borderTopLeftRadius:12, borderTopRightRadius:12 },
  label: { marginTop:6, fontSize:12 },
});

const modalStyles = StyleSheet.create({
  backdrop: { flex:1, justifyContent:'center', padding:16 }, 
  sheet: { borderRadius:16, padding:16 },                   
  title: { fontSize:18, fontWeight:'800', marginBottom:8 },
  row: { paddingVertical:12, paddingHorizontal:10, borderRadius:12, borderWidth:1, marginBottom:8, flexDirection:'row', justifyContent:'space-between', alignItems:'center' },
  rowText: { fontSize:16, fontWeight:'700' },
  badge: { opacity:0.8 },
  confirm: { marginTop:4, padding:14, borderRadius:12, alignItems:'center' }, 
  cancel: { marginTop:8, alignItems:'center', padding:10 }
});

const hero = StyleSheet.create({
  box: { padding: 18, borderRadius: 20, alignItems: "center" },
  iconWrap: {
    width: 40, height: 40, borderRadius: 20,
    alignItems: "center", justifyContent: "center",
    marginBottom: 8,
    shadowColor: "#000", shadowOpacity: 0.08, shadowRadius: 6, shadowOffset: { width: 0, height: 3 }, elevation: 2,
  },
});

const press = StyleSheet.create({
  roundBtn: { borderRadius: 16, overflow: "hidden" },
  roundBtnBase: {
    width: 32, height: 32, borderRadius: 16,
    alignItems: "center", justifyContent: "center",
    borderWidth: 1,
    transitionDuration: Platform.OS === "web" ? "120ms" as any : undefined,
  },
  roundBtnActive: {},
  roundBtnTxt: { fontSize: 18, fontWeight: "800", lineHeight: 18 },
  roundBtnTxtActive: { color: "#fff" },
});

const cut = StyleSheet.create({
  shadowWrap: {
    borderRadius: 18,
    shadowColor: "#000",
    shadowOpacity: 0.15,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 6 },
    elevation: 4,
    marginBottom: 12,
  },
  box: { borderRadius: 18, padding: 16 },
  alertIcon: {
    width: 28, height: 28, borderRadius: 14,
    backgroundColor: "rgba(255,255,255,0.22)",
    alignItems: "center", justifyContent: "center",
  },
  title: { color: "#E9D7FF", fontSize: 12, marginBottom: 2 },
  time:  { color: "#fff", fontSize: 22, fontWeight: "800", marginBottom: 2 },
  sub:   { color: "#E9D7FF", fontSize: 12 },
});

const actions = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 12 },
  primary: {
    flex: 1, height: 44, borderRadius: 14,
    backgroundColor: theme.colors.primary,
    alignItems: "center", justifyContent: "center", flexDirection: "row",
  },
  primaryActive: { opacity: 0.9 },
  primaryTxt: { color: "#fff", fontWeight: "800" },
  outline: {
    flex: 1, height: 44, borderRadius: 14,
    borderWidth: 1, alignItems: "center", justifyContent: "center", flexDirection: "row",
  },
  outlineActive: {},
  outlineTxt: { fontWeight: "800" },
});
