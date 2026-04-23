import React, { useEffect } from "react";
import { StatusBar, Platform } from "react-native";
import { NavigationContainer } from "@react-navigation/native";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { SafeAreaProvider } from "react-native-safe-area-context";
import * as Notifications from "expo-notifications";
import * as Device from "expo-device";
import AsyncStorage from "@react-native-async-storage/async-storage";

import MapScreen from "./src/screens/MapScreen";
import DashboardScreen from "./src/screens/DashboardScreen";
import AlertsScreen from "./src/screens/AlertsScreen";
import { registerPushToken } from "./src/utils/api";

const Tab = createBottomTabNavigator();

// Configure notification handler globally
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
  }),
});

export default function App() {
  useEffect(() => {
    registerForPushNotifications();
    setupNotificationListener();
  }, []);

  const registerForPushNotifications = async () => {
    if (!Device.isDevice) return;

    const { status: existingStatus } = await Notifications.getPermissionsAsync();
    let finalStatus = existingStatus;

    if (existingStatus !== "granted") {
      const { status } = await Notifications.requestPermissionsAsync();
      finalStatus = status;
    }

    if (finalStatus !== "granted") return;

    const tokenData = await Notifications.getExpoPushTokenAsync();
    const token = tokenData.data;

    // Store locally
    await AsyncStorage.setItem("expo_push_token", token);

    // Generate a stable device ID
    let deviceId = await AsyncStorage.getItem("device_id");
    if (!deviceId) {
      deviceId = `device_${Date.now()}_${Math.random().toString(36).slice(2)}`;
      await AsyncStorage.setItem("device_id", deviceId);
    }

    // Register with backend
    try {
      await registerPushToken(token, deviceId);
    } catch (e) {
      console.warn("Failed to register push token:", e);
    }

    if (Platform.OS === "android") {
      await Notifications.setNotificationChannelAsync("crime-alerts", {
        name: "Crime Alerts",
        importance: Notifications.AndroidImportance.MAX,
        vibrationPattern: [0, 250, 250, 250],
        lightColor: "#E24B4A",
      });
    }
  };

  const setupNotificationListener = () => {
    // Save incoming alerts to history
    const subscription = Notifications.addNotificationReceivedListener(
      async (notification) => {
        const body = notification.request.content.body ?? "";
        const data = notification.request.content.data as any;

        const record = {
          id: notification.request.identifier,
          message: body,
          risk_level: data?.risk_level ?? "UNKNOWN",
          timestamp: new Date().toISOString(),
        };

        try {
          const existing = await AsyncStorage.getItem("alert_history");
          const history = existing ? JSON.parse(existing) : [];
          history.unshift(record);
          // Keep last 50
          await AsyncStorage.setItem(
            "alert_history",
            JSON.stringify(history.slice(0, 50))
          );
        } catch (e) {
          console.error("Failed to save alert:", e);
        }
      }
    );
    return () => subscription.remove();
  };

  const tabBarIcon = (route: string, focused: boolean) => {
    const icons: Record<string, string> = {
      Map: focused ? "🗺️" : "🗺",
      Dashboard: focused ? "📊" : "📊",
      Alerts: focused ? "🔔" : "🔕",
    };
    return icons[route] ?? "●";
  };

  return (
    <SafeAreaProvider>
      <StatusBar barStyle="light-content" backgroundColor="#0f0f14" />
      <NavigationContainer>
        <Tab.Navigator
          screenOptions={({ route }) => ({
            tabBarIcon: ({ focused }) => {
              const icon = tabBarIcon(route.name, focused);
              return null; // Using tabBarLabel emoji approach
            },
            tabBarLabel: route.name,
            tabBarActiveTintColor: "#E24B4A",
            tabBarInactiveTintColor: "#555",
            tabBarStyle: {
              backgroundColor: "#1a1a22",
              borderTopColor: "#222",
              height: 60,
              paddingBottom: 8,
            },
            headerStyle: { backgroundColor: "#1a1a22" },
            headerTitleStyle: { color: "#fff", fontWeight: "700" },
            headerTintColor: "#fff",
          })}
        >
          <Tab.Screen
            name="Map"
            component={MapScreen}
            options={{ title: "🗺️  Crime Map" }}
          />
          <Tab.Screen
            name="Dashboard"
            component={DashboardScreen}
            options={{ title: "📊  Dashboard" }}
          />
          <Tab.Screen
            name="Alerts"
            component={AlertsScreen}
            options={{ title: "🔔  Alerts" }}
          />
        </Tab.Navigator>
      </NavigationContainer>
    </SafeAreaProvider>
  );
}
