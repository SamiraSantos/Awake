import React, { useEffect } from "react";
import { Text, View, Platform } from "react-native";
import { Tabs } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { CaffeineProvider } from "../context/CaffeineContext";
import { ProfileProvider, useProfile } from "../context/ProfileContext";
import { SleepProvider } from "../context/SleepContext";
import * as Notifications from "expo-notifications";
import Constants from "expo-constants";
import { 
  useFonts,
  Inter_100Thin,
  Inter_200ExtraLight,
  Inter_600SemiBold,
  Inter_700Bold,
} from "@expo-google-fonts/inter";

import { Licorice_400Regular } from "@expo-google-fonts/licorice";

Notifications.setNotificationHandler({
  handleNotification: async (): Promise<Notifications.NotificationBehavior> => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});


async function maybeRegisterForPushAsync() {
  const isExpoGo = Constants.appOwnership === "expo";
  if (isExpoGo) {
    console.log("Rodando no Expo Go: push remoto indisponível (ok, ignorando).");
    return null;
  }
  const { status } = await Notifications.requestPermissionsAsync();
  if (status !== "granted") return null;

  try {
    const token = await Notifications.getExpoPushTokenAsync({
      projectId: Constants.expoConfig?.extra?.eas?.projectId,
    });
    console.log("Expo push token:", token.data);
    return token.data;
  } catch (e) {
    console.log("Falha ao obter push token (ok em Expo Go):", e);
    return null;
  }
}


function MyTabs() {
  const { profile } = useProfile(); 
  const dark = profile.darkMode;

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: dark ? "#C4B5FD" : "#7B3AED",
        tabBarInactiveTintColor: dark ? "#9CA3AF" : "#8E8E93",
        tabBarStyle: {
          backgroundColor: dark ? "#0B0B0B" : "#FFFFFF",
          borderTopColor: dark ? "#1F1F1F" : "#EDE7F6",
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: "Início",
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="home" size={size} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="sono"
        options={{
          title: "Sono",
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="moon" size={size} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="cafeina"
        options={{
          title: "Cafeína",
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="cafe" size={size} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="cochilos"
        options={{
          title: "Cochilos",
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="bed" size={size} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="metricas"
        options={{
          title: "Métricas",
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="stats-chart" size={size} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="perfil"
        options={{
          title: "Perfil",
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="person" size={size} color={color} />
          ),
        }}
      />
    </Tabs>
  );
}


export default function TabsLayout() {
  const [fontsLoaded] = useFonts({
    Inter_100Thin,
    Inter_200ExtraLight,
    Inter_600SemiBold,
    Inter_700Bold,
    Licorice_400Regular,
  });

  useEffect(() => {
    (async () => {
      await Notifications.requestPermissionsAsync();

      if (Platform.OS === "android") {
        await Notifications.setNotificationChannelAsync("default", {
          name: "Padrão",
          importance: Notifications.AndroidImportance.HIGH,
          sound: "default", 
          vibrationPattern: [0, 250, 250, 250],
          lightColor: "#FF231F7C",
        });
      }

      await maybeRegisterForPushAsync();
    })();
  }, []);


  useEffect(() => {
    if (!fontsLoaded) return;
    const TextAny = Text as any;
    const prev = TextAny.defaultProps?.style;
    TextAny.defaultProps = TextAny.defaultProps || {};
    TextAny.defaultProps.style = [prev, { fontFamily: "Inter_200ExtraLight" }];
  }, [fontsLoaded]);

  if (!fontsLoaded) {
    return (
      <View style={{ flex: 1, justifyContent: "center", alignItems: "center" }}>
        <Text>Carregando fontes...</Text>
      </View>
    );
  }

  return (
    <ProfileProvider>
      <CaffeineProvider>
        <SleepProvider>
          <MyTabs /> 
        </SleepProvider>
      </CaffeineProvider>
    </ProfileProvider>
  );
}
