// components/Header.tsx
import React from "react";
import { SafeAreaView } from "react-native-safe-area-context";
import { View, Text, Pressable, StyleSheet, Image } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { theme } from "../app/theme";                       // ajuste se o caminho for outro
import { useProfile } from "../app/context/ProfileContext"; // ajuste se o caminho for outro

type HeaderProps = {
  title?: string;
  compact?: boolean;     // reduz altura do topo
  showBell?: boolean;    // mostra/oculta o ícone de notificações
};

export default function Header({
  title = "Awake",
  compact = true,
  showBell = true,
}: HeaderProps) {
  const router = useRouter();
  const { profile } = useProfile();
  const isDark = profile.darkMode;

  // cores adaptativas
  const bg = isDark ? "#0B0B0B" : "#FFFFFF";
  const border = isDark ? "#1F1F1F" : theme.colors.border;
  const titleColor = isDark ? "#EDEAFF" : theme.colors.primary;

  // avatar
  const avatarUri = profile.avatarUri || null;
  const initials = (profile.name || "Aw").slice(0, 2).toUpperCase();

  return (
    <SafeAreaView
      edges={["top"]}
      style={[
        s.wrap,
        {
          backgroundColor: bg,
          borderColor: border,
          paddingTop: compact ? 2 : 4,
          paddingBottom: compact ? 6 : 10,
        },
      ]}
    >
      <View style={s.row}>
        {/* Título à esquerda */}
        <Text style={[s.title, { color: titleColor }]} numberOfLines={1}>
          {title}
        </Text>

        <View style={s.actions}>
          {/* Sino (Notificações) – opcional */}
          {showBell && (
            <Pressable
              onPress={() => router.push("/Notificacoes")}
              hitSlop={10}
              style={{ marginRight: 10 }}
            >
              <Ionicons
                name="notifications-outline"
                size={22}
                color={theme.colors.primary}
              />
            </Pressable>
          )}

          {/* Avatar -> Perfil */}
          <Pressable
            onPress={() => router.push("/perfil")}
            hitSlop={10}
            style={s.avatarBtn}
          >
            {avatarUri ? (
              <Image source={{ uri: avatarUri }} style={s.avatarImg} />
            ) : (
              <View
                style={[
                  s.avatarFallback,
                  { backgroundColor: theme.colors.primary },
                ]}
              >
                <Text style={{ color: "#fff", fontWeight: "800" }}>
                  {initials}
                </Text>
              </View>
            )}
          </Pressable>
        </View>
      </View>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  wrap: {
    borderBottomWidth: 1,
    paddingHorizontal: 16,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  title: {
    fontSize: 18,            // 👈 menor que antes (20)
    fontWeight: "900",
  },
  actions: {
    flexDirection: "row",
    alignItems: "center",
  },
  avatarBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    overflow: "hidden",
  },
  avatarImg: { width: "100%", height: "100%" },
  avatarFallback: {
    width: "100%",
    height: "100%",
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
  },
});

