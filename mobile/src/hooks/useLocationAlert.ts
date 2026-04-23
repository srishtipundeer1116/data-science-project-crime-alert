import { useEffect, useRef, useState } from "react";
import * as Location from "expo-location";
import * as Notifications from "expo-notifications";
import { checkAlert, AlertResponse } from "../utils/api";

const POLL_INTERVAL_MS = 30_000; // 30 seconds

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
  }),
});

export function useLocationAlert() {
  const [currentLocation, setCurrentLocation] =
    useState<Location.LocationObject | null>(null);
  const [lastAlert, setLastAlert] = useState<AlertResponse | null>(null);
  const [permissionGranted, setPermissionGranted] = useState(false);
  const intervalRef = useRef<ReturnType<typeof setInterval>>();

  useEffect(() => {
    (async () => {
      // Request location permission
      const { status: locStatus } =
        await Location.requestForegroundPermissionsAsync();
      if (locStatus !== "granted") {
        console.warn("Location permission denied");
        return;
      }
      setPermissionGranted(true);

      // Request notification permission
      const { status: notifStatus } =
        await Notifications.requestPermissionsAsync();
      if (notifStatus !== "granted") {
        console.warn("Notification permission denied");
      }

      // Initial check
      await poll();

      // Periodic polling
      intervalRef.current = setInterval(poll, POLL_INTERVAL_MS);
    })();

    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, []);

  const poll = async () => {
    try {
      const loc = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
      setCurrentLocation(loc);

      const { latitude, longitude } = loc.coords;
      const alertData = await checkAlert(latitude, longitude);
      setLastAlert(alertData);

      if (alertData.alert && alertData.message) {
        await Notifications.scheduleNotificationAsync({
          content: {
            title: `⚠️ Crime Alert — ${alertData.risk_level} Risk`,
            body: alertData.message,
            sound: "default",
            data: { cluster_id: alertData.cluster_id },
          },
          trigger: null, // immediate
        });
      }
    } catch (err) {
      console.error("Location poll error:", err);
    }
  };

  return { currentLocation, lastAlert, permissionGranted, poll };
}
