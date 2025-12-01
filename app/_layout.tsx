
import { DarkTheme, DefaultTheme, ThemeProvider } from "@react-navigation/native";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import React from "react";

import { ProfileProvider } from "./context/ProfileContext";
import { CaffeineProvider } from "./context/CaffeineContext";
import { SleepProvider } from "./context/SleepContext";
import { useColorScheme } from "@/hooks/use-color-scheme";

export const unstable_settings = {
  anchor: "(tabs)", 
};

export default function RootLayout() {
  const colorScheme = useColorScheme();

  return (
    <ThemeProvider value={colorScheme === "dark" ? DarkTheme : DefaultTheme}>
      {}
      <ProfileProvider>
        <CaffeineProvider>
          <SleepProvider>
            <Stack screenOptions={{ headerShown: false }}>
              {}
              <Stack.Screen name="(tabs)" />
              {}
              <Stack.Screen name="Notificacoes" />
              {}
              <Stack.Screen name="modal" options={{ presentation: "modal", title: "Modal" }} />
            </Stack>
          </SleepProvider>
        </CaffeineProvider>
      </ProfileProvider>

      <StatusBar style={colorScheme === "dark" ? "light" : "dark"} />
    </ThemeProvider>
  );
}
