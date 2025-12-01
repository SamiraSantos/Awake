
import React, {useEffect, useCallback} from "react";
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  Switch,
  Image,
  Modal,
  TextInput,
  Alert,
  ScrollView,
  Platform, DeviceEventEmitter
} from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import { useProfile } from "../context/ProfileContext";
import { theme } from "../theme";
import { DrinkKey } from "../context/CaffeineContext";
import type { Weekday } from "../context/ProfileContext";
import Header from "../../components/Header";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useFocusEffect } from "@react-navigation/native";


const GOALS = [4, 5, 6, 7, 8, 9, 10, 11, 12] as const;
const REMINDERS = [120, 90, 60, 30, 10] as const;
type SleepEntry = { id: string; start: number; end: number; minutes: number };
const SLEEP_STORAGE = "@awake:sleep_history_v1";
const WEEK: { key: Weekday; label: string }[] = [
  { key: "Dom", label: "Dom" },
  { key: "Seg", label: "Seg" },
  { key: "Ter", label: "Ter" },
  { key: "Qua", label: "Qua" },
  { key: "Qui", label: "Qui" },
  { key: "Sex", label: "Sex" },
  { key: "Sáb", label: "Sáb" },
];


function labelDrink(k: DrinkKey) {
  return k === "coado"
    ? "Café coado"
    : k === "espresso"
    ? "Espresso"
    : k === "cappuccino"
    ? "Cappuccino"
    : "Café com leite";
}
function clampTime(s: string) {
  const m = /^(\d{1,2}):?(\d{2})$/.exec(s.trim());
  if (!m) return null;
  let h = Math.min(23, Math.max(0, parseInt(m[1], 10)));
  let mm = Math.min(59, Math.max(0, parseInt(m[2], 10)));
  return `${String(h).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
}


export default function Perfil() {
  const { profile, update, getBestSleepWindows, cutoffTime } = useProfile();
  const insets = useSafeAreaInsets();

  
  const colors = React.useMemo(
    () => ({
      bg: profile.darkMode ? "#000" : "#fff",
      text: profile.darkMode ? "#EDEAFF" : "#2F056C",
      sub: profile.darkMode ? "#BFB6E8" : "#6B5CA5",
      card: profile.darkMode ? "#16122A" : "#fff",
      border: profile.darkMode ? "#26223F" : "#EFE7FB",
      chip: profile.darkMode ? "#211A3A" : "#EDE2FF",
      mutedLine: profile.darkMode ? "#1F1B34" : "#EEDFD0",
      primary: theme.colors.primary,
      danger: "#EF4444",
      switchTrack: profile.darkMode ? "#3B2D67" : "#DDD6FE",
      inputBg: profile.darkMode ? "#0F0D19" : "#fff",
      inputBorder: profile.darkMode ? "#2B2442" : "#eee",
    }),
    [profile.darkMode]
  );
  const recomputeTotalSleep = useCallback(async () => {
    try {
      const raw = await AsyncStorage.getItem(SLEEP_STORAGE);
      const arr: SleepEntry[] = raw ? JSON.parse(raw) : [];
      const totalMin = arr.reduce(
        (s, e) => s + (e.minutes ?? Math.round((e.end - e.start) / 60000)),
        0
      );
      await update({ totalSleepMin: totalMin });
    } catch {}
  }, [update]);
  
  useEffect(() => {
    const sub = DeviceEventEmitter.addListener("sleep:changed", recomputeTotalSleep);
    return () => sub.remove();
  }, [recomputeTotalSleep]);

  
  useFocusEffect(
    React.useCallback(() => {
      recomputeTotalSleep();
    }, [recomputeTotalSleep])
  );

  
  useEffect(() => { recomputeTotalSleep(); }, [recomputeTotalSleep]);
  
  const [editOpen, setEditOpen] = React.useState(false);
  const [goalOpen, setGoalOpen] = React.useState(false);
  const [windowOpen, setWindowOpen] = React.useState(false);
  const [drinkOpen, setDrinkOpen] = React.useState(false);
  const [workOpen, setWorkOpen] = React.useState(false);
  const [daysOpen, setDaysOpen] = React.useState(false);
  const [lunchOpen, setLunchOpen] = React.useState(false);

  
  const [editName, setEditName] = React.useState(profile.name);
  const [editEmail, setEditEmail] = React.useState(profile.email ?? "");
  React.useEffect(() => {
    setEditName(profile.name);
    setEditEmail(profile.email ?? "");
  }, [profile.name, profile.email]);

  
  const [workStart, setWorkStart] = React.useState(profile.workHours.start);
  const [workEnd, setWorkEnd] = React.useState(profile.workHours.end);
  const [lunchStart, setLunchStart] = React.useState(profile.lunch.start);
  const [lunchEnd, setLunchEnd] = React.useState(profile.lunch.end);
  const [daysSel, setDaysSel] = React.useState<Weekday[]>(profile.workDays);
  React.useEffect(() => {
    setWorkStart(profile.workHours.start);
    setWorkEnd(profile.workHours.end);
    setLunchStart(profile.lunch.start);
    setLunchEnd(profile.lunch.end);
    setDaysSel(profile.workDays);
  }, [
    profile.workHours.start,
    profile.workHours.end,
    profile.lunch.start,
    profile.lunch.end,
    profile.workDays,
  ]);

  
  async function pickAvatar() {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== "granted") {
      Alert.alert("Permissão negada", "Precisamos de acesso às fotos para escolher um avatar.");
      return;
    }
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.8,
    });
    if (!res.canceled && res.assets?.[0]?.uri) {
      await update({ avatarUri: res.assets[0].uri });
    }
  }

  const cycles = getBestSleepWindows(); 

  return (
    <SafeAreaView edges={["top"]} style={{ flex: 1, backgroundColor: colors.bg }}>
      <Header title="Awake" compact showBell />

      <ScrollView
        contentContainerStyle={{ paddingBottom: insets.bottom + 24, paddingHorizontal: 16 }}
      >
        <Text style={[styles.h1, { color: colors.text, textAlign: "center" }]}>Perfil</Text>
        <Text style={[styles.sub, { color: colors.sub, textAlign: "center" }]}>
          Suas configurações e preferências
        </Text>

        {}
        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <View style={{ flexDirection: "row", alignItems: "center" }}>
            <Pressable onPress={pickAvatar} style={[styles.avatar, { backgroundColor: colors.primary }]}>
              {profile.avatarUri ? (
                <Image source={{ uri: profile.avatarUri }} style={styles.avatarImg} />
              ) : (
                <Text style={{ color: "#fff", fontWeight: "800" }}>
                  {(profile.name || "AS").slice(0, 2).toUpperCase()}
                </Text>
              )}
            </Pressable>

            <View style={{ marginLeft: 12, flex: 1 }}>
              <View style={{ flexDirection: "row", alignItems: "center" }}>
                <Text style={[styles.name, { color: colors.text }]}>{profile.name || "Seu nome"}</Text>
                <Pressable
                  onPress={() => {
                    setEditName(profile.name);
                    setEditEmail(profile.email ?? "");
                    setEditOpen(true);
                  }}
                >
                  <Ionicons name="pencil" size={16} color={colors.primary} style={{ marginLeft: 6 }} />
                </Pressable>
              </View>
              <Text style={{ color: colors.sub }}>{profile.email || "seu@email.com"}</Text>
              <View style={[styles.badge, { backgroundColor: colors.chip }]}>
                <Text style={[styles.badgeTxt, { color: colors.primary }]}>
                  {profile.consecutiveDays} dias consecutivos
                </Text>
              </View>
            </View>
          </View>

          <View style={{ height: 12 }} />
          <View style={{ height: 1, backgroundColor: colors.mutedLine }} />

          {}
          <View style={{ flexDirection: "row", justifyContent: "space-between", marginTop: 12 }}>
            <View>
              <Text style={[styles.metaNum, { color: colors.primary }]}>
                {Math.round((profile.totalSleepMin || 0) / 60)}h
              </Text>
              <Text style={[styles.metaLbl, { color: colors.sub }]}>Sono total</Text>
            </View>
            <View>
              <Text style={[styles.metaNum, { color: colors.primary }]}>
                {Math.max(0, Math.min(100, profile.energyPercent || 0))}%
              </Text>
              <Text style={[styles.metaLbl, { color: colors.sub }]}>Energia média</Text>
            </View>
            <View>
              <Text style={[styles.metaNum, { color: colors.primary }]}>{profile.memberSince}</Text>
              <Text style={[styles.metaLbl, { color: colors.sub }]}>Membro desde</Text>
            </View>
          </View>
        </View>

        {}
        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Text style={[styles.cardTitle, { color: colors.primary }]}>
            <Ionicons name="settings-outline" size={16} color={colors.primary} /> Configurações do App
          </Text>

          <Row colors={colors} label="Modo escuro">
            <Switch
              value={profile.darkMode}
              onValueChange={(v) => update({ darkMode: v })}
              trackColor={{ false: colors.switchTrack, true: colors.switchTrack }}
              thumbColor={profile.darkMode ? colors.primary : "#f4f3f4"}
            />
          </Row>

          <Row colors={colors} label="Notificações">
            <Switch
              value={profile.notificationsEnabled}
              onValueChange={(v) => update({ notificationsEnabled: v })}
              trackColor={{ false: colors.switchTrack, true: colors.switchTrack }}
              thumbColor={profile.notificationsEnabled ? colors.primary : "#f4f3f4"}
            />
          </Row>

          <Row colors={colors} label="Compartilhar dados para pesquisa">
            <Switch
              value={profile.shareData}
              onValueChange={(v) => update({ shareData: v })}
              trackColor={{ false: colors.switchTrack, true: colors.switchTrack }}
              thumbColor={profile.shareData ? colors.primary : "#f4f3f4"}
            />
          </Row>
        </View>

        {}
        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Text style={[styles.cardTitle, { color: colors.primary }]}>
            <Ionicons name="moon-outline" size={16} color={colors.primary} /> Sono
          </Text>

          <Row colors={colors} label="Meta de sono diária" right={`${profile.sleepGoalHours} horas`} onPress={() => setGoalOpen(true)} />
          {profile.sleepGoalHours < 7 && (
            <View style={{ marginTop: 6, flexDirection: "row", alignItems: "center" }}>
              <Ionicons name="warning-outline" size={16} color={colors.danger} />
              <Text style={{ marginLeft: 6, color: colors.danger }}>
                Dormir essa quantidade de horas faz mal à saúde
              </Text>
            </View>
          )}
          <Row
            colors={colors}
            label="Janela de sono"
            right={`${profile.sleepWindow.start} - ${profile.sleepWindow.end}`}
            onPress={() => setWindowOpen(true)}
          />

          <Row colors={colors} label="Alarmes inteligentes">
            <Switch
              value={profile.smartAlarms}
              onValueChange={(v) => update({ smartAlarms: v })}
              trackColor={{ false: colors.switchTrack, true: colors.switchTrack }}
              thumbColor={profile.smartAlarms ? colors.primary : "#f4f3f4"}
            />
          </Row>

          <Row
            colors={colors}
            label="Lembrete para dormir"
            right={`${
              profile.sleepReminderBeforeMin === 120
                ? "2h"
                : profile.sleepReminderBeforeMin === 90
                ? "1h30"
                : profile.sleepReminderBeforeMin === 60
                ? "1h"
                : profile.sleepReminderBeforeMin === 30
                ? "30 min"
                : "10 min"
            } antes`}
            onPress={() => {
              const arr = [...REMINDERS];
              const idx = arr.indexOf(profile.sleepReminderBeforeMin as any);
              const next = arr[(idx + 1) % arr.length];
              update({ sleepReminderBeforeMin: next });
            }}
          />
        </View>

        {}
        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Text style={[styles.cardTitle, { color: colors.primary }]}>
            <Ionicons name="cafe-outline" size={16} color={colors.primary} /> Cafeína
          </Text>

          <Row colors={colors} label="Limite diário" right={`${profile.caffeineDailyLimitMg}mg (5 xícaras)`} />
          <Row colors={colors} label="Horário de corte" right={cutoffTime} />
          <Row colors={colors} label="Alertas de cafeína">
            <Switch
              value={true}
              onValueChange={() => {}}
              trackColor={{ false: colors.switchTrack, true: colors.switchTrack }}
              thumbColor={colors.primary}
            />
          </Row>
          {}
          <Row
            colors={colors}
            label="Tipo preferido"
            right={labelDrink(profile.preferredDrink)}
            onPress={() => setDrinkOpen(true)}
          />
        </View>

        {}
        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Text style={[styles.cardTitle, { color: colors.primary }]}>
            <Ionicons name="briefcase-outline" size={16} color={colors.primary} /> Trabalho
          </Text>

          <Row
            colors={colors}
            label="Horário de trabalho"
            right={`${profile.workHours.start} - ${profile.workHours.end}`}
            onPress={() => setWorkOpen(true)}
          />

          <Row
            colors={colors}
            label="Dias de trabalho"
            right={profile.workDays.join(" · ")}
            onPress={() => setDaysOpen(true)}
          />

          <Row
            colors={colors}
            label="Pausa para almoço"
            right={`${profile.lunch.start} - ${profile.lunch.end}`}
            onPress={() => setLunchOpen(true)}
          />

          <Row colors={colors} label="Cochilos no trabalho">
            <Switch
              value={profile.napsAllowed}
              onValueChange={(v) => update({ napsAllowed: v })}
              trackColor={{ false: colors.switchTrack, true: colors.switchTrack }}
              thumbColor={profile.napsAllowed ? colors.primary : "#f4f3f4"}
            />
          </Row>
        </View>

        {}
        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Text style={[styles.cardTitle, { color: colors.primary }]}>
            <Ionicons name="heart-outline" size={16} color={colors.primary} /> Integração com Saúde
          </Text>
          <Row
            colors={colors}
            label="Apple Health"
            right={<Badge text="Conectado" color="#34D399" />}
          />
          <Row colors={colors} label="Google Fit" right={<OutlineBtn text="Conectar" />} />
          <Row colors={colors} label="Smartwatch" right={<OutlineBtn text="Configurar" />} />
        </View>

        <OutlineWide text="Privacidade e Segurança" onPress={() => {}} />
        <OutlineWide text="Exportar Dados" onPress={() => {}} />
        <DangerWide text="Sair da Conta" onPress={() => {}} />

        <View style={{ height: 24 }} />
        <Text style={{ textAlign: "center", color: colors.sub }}>
          Awake v2.1.0 — Desenvolvido com ❤ para seu bem-estar
        </Text>
      </ScrollView>

      {}

      {}
      <Modal visible={editOpen} transparent animationType="fade" onRequestClose={() => setEditOpen(false)}>
        <View style={m.backdrop}>
          <View style={[m.sheet, { backgroundColor: colors.card }]}>
            <Text style={[m.title, { color: colors.primary }]}>Editar perfil</Text>

            <Text style={[m.label, { color: colors.sub }]}>Nome</Text>
            <TextInput
              style={[m.input, { backgroundColor: colors.inputBg, borderColor: colors.inputBorder, color: colors.text }]}
              value={editName}
              onChangeText={setEditName}
              placeholder="Seu nome"
              placeholderTextColor={colors.sub}
            />

            <Text style={[m.label, { color: colors.sub }]}>Email</Text>
            <TextInput
              style={[m.input, { backgroundColor: colors.inputBg, borderColor: colors.inputBorder, color: colors.text }]}
              value={editEmail}
              onChangeText={setEditEmail}
              placeholder="voce@email.com"
              keyboardType="email-address"
              autoCapitalize="none"
              placeholderTextColor={colors.sub}
            />

            <Pressable style={[m.primary, { backgroundColor: colors.primary }]} onPress={async () => {
              await update({ name: editName.trim(), email: editEmail.trim() });
              setEditOpen(false);
            }}>
              <Text style={m.primaryTxt}>Salvar</Text>
            </Pressable>
            <Pressable style={m.cancel} onPress={() => setEditOpen(false)}>
              <Text style={{ color: colors.sub }}>Cancelar</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      {}
      <Modal visible={goalOpen} transparent animationType="fade" onRequestClose={() => setGoalOpen(false)}>
        <View style={m.backdrop}>
          <View style={[m.sheet, { backgroundColor: colors.card }]}>
            <Text style={[m.title, { color: colors.primary }]}>Meta de sono diária</Text>
            {GOALS.map((h) => {
              const low = h < 7;
              const selected = profile.sleepGoalHours === h;
              return (
                <Pressable
                  key={h}
                  style={m.row}
                  onPress={async () => {
                    await update({ sleepGoalHours: h });
                    const best = getBestSleepWindows()[0];
                    if (best) await update({ sleepWindow: { start: best.start, end: best.end } });
                    setGoalOpen(false);
                  }}
                >
                  <View style={{ flex: 1, flexDirection: "row", alignItems: "center" }}>
                    <Text style={[m.rowTxt, { color: colors.text }]}>{h} horas</Text>
                    {low && <Ionicons name="warning-outline" size={16} color={colors.danger} style={{ marginLeft: 6 }} />}
                  </View>
                  {selected && <Ionicons name="checkmark" size={18} color={colors.primary} />}
                </Pressable>
              );
            })}

            <Pressable style={m.cancel} onPress={() => setGoalOpen(false)}>
              <Text style={{ color: colors.sub }}>Cancelar</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      {}
      <Modal visible={windowOpen} transparent animationType="fade" onRequestClose={() => setWindowOpen(false)}>
        <View style={m.backdrop}>
          <View style={[m.sheet, { backgroundColor: colors.card }]}>
            <Text style={[m.title, { color: colors.primary }]}>Escolha a janela de sono</Text>
            {cycles.map((opt, i) => {
              const selected =
                profile.sleepWindow.start === opt.start && profile.sleepWindow.end === opt.end;
              return (
                <Pressable
                  key={i}
                  style={m.row}
                  onPress={async () => {
                    await update({ sleepWindow: { start: opt.start, end: opt.end } });
                    setWindowOpen(false);
                  }}
                >
                  <Text style={[m.rowTxt, { color: colors.text }]}>
                    {opt.start} — {opt.end} · {opt.cycles} ciclos
                  </Text>
                  {selected && <Ionicons name="checkmark" size={18} color={colors.primary} />}
                </Pressable>
              );
            })}
            <Pressable style={m.cancel} onPress={() => setWindowOpen(false)}>
              <Text style={{ color: colors.sub }}>Cancelar</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      {}
      <Modal visible={drinkOpen} transparent animationType="fade" onRequestClose={() => setDrinkOpen(false)}>
        <View style={m.backdrop}>
          <View style={[m.sheet, { backgroundColor: colors.card }]}>
            <Text style={[m.title, { color: colors.primary }]}>Tipo preferido</Text>
            {(["coado", "espresso", "cappuccino", "leite"] as DrinkKey[]).map((k) => {
              const selected = profile.preferredDrink === k;
              return (
                <Pressable
                  key={k}
                  style={m.row}
                  onPress={async () => {
                    await update({ preferredDrink: k });
                    setDrinkOpen(false);
                  }}
                >
                  <Text style={[m.rowTxt, { color: colors.text }]}>{labelDrink(k)}</Text>
                  {selected && <Ionicons name="checkmark" size={18} color={colors.primary} />}
                </Pressable>
              );
            })}
            <Pressable style={m.cancel} onPress={() => setDrinkOpen(false)}>
              <Text style={{ color: colors.sub }}>Cancelar</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      {}
      <Modal visible={workOpen} transparent animationType="fade" onRequestClose={() => setWorkOpen(false)}>
        <View style={m.backdrop}>
          <View style={[m.sheet, { backgroundColor: colors.card }]}>
            <Text style={[m.title, { color: colors.primary }]}>Horário de trabalho</Text>

            <Text style={[m.label, { color: colors.sub }]}>Entrada (HH:MM)</Text>
            <TextInput
              style={[m.input, { backgroundColor: colors.inputBg, borderColor: colors.inputBorder, color: colors.text }]}
              value={workStart}
              onChangeText={setWorkStart}
              placeholder="09:00"
              placeholderTextColor={colors.sub}
              keyboardType="numeric"
            />

            <Text style={[m.label, { color: colors.sub }]}>Saída (HH:MM)</Text>
            <TextInput
              style={[m.input, { backgroundColor: colors.inputBg, borderColor: colors.inputBorder, color: colors.text }]}
              value={workEnd}
              onChangeText={setWorkEnd}
              placeholder="18:00"
              placeholderTextColor={colors.sub}
              keyboardType="numeric"
            />

            <Pressable
              style={[m.primary, { backgroundColor: colors.primary }]}
              onPress={async () => {
                const s = clampTime(workStart);
                const e = clampTime(workEnd);
                if (!s || !e) return Alert.alert("Formato inválido", "Use HH:MM (24h).");
                await update({ workHours: { start: s, end: e } });
                setWorkOpen(false);
              }}
            >
              <Text style={m.primaryTxt}>Salvar</Text>
            </Pressable>
            <Pressable style={m.cancel} onPress={() => setWorkOpen(false)}>
              <Text style={{ color: colors.sub }}>Cancelar</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      {}
      <Modal visible={daysOpen} transparent animationType="fade" onRequestClose={() => setDaysOpen(false)}>
        <View style={m.backdrop}>
          <View style={[m.sheet, { backgroundColor: colors.card }]}>
            <Text style={[m.title, { color: colors.primary }]}>Dias de trabalho</Text>

            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 6 }}>
              {WEEK.map((d) => {
                const on = daysSel.includes(d.key);
                return (
                  <Pressable
                    key={d.key}
                    onPress={() => {
                      setDaysSel((prev) =>
                        prev.includes(d.key) ? prev.filter((x) => x !== d.key) : [...prev, d.key]
                      );
                    }}
                    style={{
                      paddingHorizontal: 12,
                      paddingVertical: 8,
                      borderRadius: 999,
                      backgroundColor: on ? colors.primary : colors.inputBg,
                      borderWidth: 1,
                      borderColor: on ? colors.primary : colors.inputBorder,
                    }}
                  >
                    <Text style={{ color: on ? "#fff" : colors.text, fontWeight: "700" }}>
                      {d.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <Pressable
              style={[m.primary, { backgroundColor: colors.primary, marginTop: 12 }]}
              onPress={async () => {
                await update({
                  workDays: daysSel.sort(
                    (a, b) => WEEK.findIndex((x) => x.key === a) - WEEK.findIndex((x) => x.key === b)
                  ),
                });
                setDaysOpen(false);
              }}
            >
              <Text style={m.primaryTxt}>Salvar</Text>
            </Pressable>
            <Pressable style={m.cancel} onPress={() => setDaysOpen(false)}>
              <Text style={{ color: colors.sub }}>Cancelar</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      {}
      <Modal visible={lunchOpen} transparent animationType="fade" onRequestClose={() => setLunchOpen(false)}>
        <View style={m.backdrop}>
          <View style={[m.sheet, { backgroundColor: colors.card }]}>
            <Text style={[m.title, { color: colors.primary }]}>Pausa para almoço</Text>

            <Text style={[m.label, { color: colors.sub }]}>Início (HH:MM)</Text>
            <TextInput
              style={[m.input, { backgroundColor: colors.inputBg, borderColor: colors.inputBorder, color: colors.text }]}
              value={lunchStart}
              onChangeText={setLunchStart}
              placeholder="12:00"
              placeholderTextColor={colors.sub}
              keyboardType="numeric"
            />

            <Text style={[m.label, { color: colors.sub }]}>Fim (HH:MM)</Text>
            <TextInput
              style={[m.input, { backgroundColor: colors.inputBg, borderColor: colors.inputBorder, color: colors.text }]}
              value={lunchEnd}
              onChangeText={setLunchEnd}
              placeholder="13:00"
              placeholderTextColor={colors.sub}
              keyboardType="numeric"
            />

            <Pressable
              style={[m.primary, { backgroundColor: colors.primary }]}
              onPress={async () => {
                const s = clampTime(lunchStart);
                const e = clampTime(lunchEnd);
                if (!s || !e) return Alert.alert("Formato inválido", "Use HH:MM (24h).");
                await update({ lunch: { start: s, end: e } });
                setLunchOpen(false);
              }}
            >
              <Text style={m.primaryTxt}>Salvar</Text>
            </Pressable>
            <Pressable style={m.cancel} onPress={() => setLunchOpen(false)}>
              <Text style={{ color: colors.sub }}>Cancelar</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}


function Row({
  label,
  right,
  children,
  onPress,
  colors,
}: {
  label: string;
  right?: React.ReactNode;
  children?: React.ReactNode;
  onPress?: () => void;
  colors: { text: string; sub: string; border: string };
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      style={{ paddingVertical: 12, flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}
    >
      <Text style={{ fontSize: 14, color: colors.text }}>{label}</Text>
      <View style={{ flexDirection: "row", alignItems: "center" }}>
        {typeof right === "string" ? <Text style={{ color: colors.sub, marginRight: 6 }}>{right}</Text> : right}
        {onPress && <Ionicons name="chevron-forward" size={16} color={colors.sub} />}
        {children}
      </View>
    </Pressable>
  );
}

function Badge({ text, color }: { text: string; color: string }) {
  return (
    <View style={{ backgroundColor: color + "22", borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 }}>
      <Text style={{ color, fontWeight: "700" }}>{text}</Text>
    </View>
  );
}
function OutlineBtn({ text }: { text: string }) {
  return (
    <View style={{ borderWidth: 1, borderColor: theme.colors.primary, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 4 }}>
      <Text style={{ color: theme.colors.primary, fontWeight: "700" }}>{text}</Text>
    </View>
  );
}
function OutlineWide({ text, onPress }: { text: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={{ borderWidth: 1, borderColor: theme.colors.primary, paddingVertical: 12, borderRadius: 14, alignItems: "center", marginTop: 10 }}>
      <Text style={{ color: theme.colors.primary, fontWeight: "700" }}>{text}</Text>
    </Pressable>
  );
}
function DangerWide({ text, onPress }: { text: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={{ borderWidth: 1, borderColor: "#EF4444", paddingVertical: 12, borderRadius: 14, alignItems: "center", marginTop: 10 }}>
      <Text style={{ color: "#EF4444", fontWeight: "700" }}>{text}</Text>
    </Pressable>
  );
}


const styles = StyleSheet.create({
  h1: { fontSize: 22, fontWeight: "800" },
  sub: { marginBottom: 12 },
  card: {
    borderRadius: 16,
    padding: 16,
    marginTop: 10,
    marginBottom: 12,
    borderWidth: 1,
    ...Platform.select({
      ios: { shadowColor: "#000", shadowOpacity: 0.05, shadowRadius: 8, shadowOffset: { width: 0, height: 4 } },
      android: { elevation: 2 },
      default: {},
    }),
  },
  cardTitle: { fontWeight: "800", marginBottom: 8 },
  avatar: {
    width: 56, height: 56, borderRadius: 28,
    alignItems: "center", justifyContent: "center",
  },
  avatarImg: { width: 56, height: 56, borderRadius: 28 },
  name: { fontSize: 16, fontWeight: "800" },
  badge: { alignSelf: "flex-start", marginTop: 6, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  badgeTxt: { fontWeight: "700" },
  metaNum: { fontWeight: "800", textAlign: "center" },
  metaLbl: { fontSize: 12, textAlign: "center" },
});


const m = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.25)", justifyContent: "center", padding: 16 },
  sheet: { borderRadius: 16, padding: 16 },
  title: { fontSize: 18, fontWeight: "800", marginBottom: 10 },
  label: { marginTop: 8, marginBottom: 4 },
  input: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10 },
  row: { paddingVertical: 12, flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  rowTxt: { fontSize: 16 },
  primary: { marginTop: 10, paddingVertical: 12, borderRadius: 12, alignItems: "center" },
  primaryTxt: { color: "#fff", fontWeight: "800" },
  cancel: { marginTop: 8, alignItems: "center", padding: 8 },
});

