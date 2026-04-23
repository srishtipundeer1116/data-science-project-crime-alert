import React, { useEffect, useState } from "react";
import {
  View,
  Text,
  FlatList,
  StyleSheet,
  TouchableOpacity,
} from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";

interface AlertRecord {
  id: string;
  message: string;
  risk_level: string;
  timestamp: string;
}

const RISK_BORDER: Record<string, string> = {
  HIGH: "#E24B4A",
  MEDIUM: "#EF9F27",
  LOW: "#639922",
};

export default function AlertsScreen() {
  const [alerts, setAlerts] = useState<AlertRecord[]>([]);

  useEffect(() => {
    loadAlerts();
  }, []);

  const loadAlerts = async () => {
    try {
      const stored = await AsyncStorage.getItem("alert_history");
      if (stored) setAlerts(JSON.parse(stored));
    } catch (e) {
      console.error(e);
    }
  };

  const clearAlerts = async () => {
    await AsyncStorage.removeItem("alert_history");
    setAlerts([]);
  };

  const renderItem = ({ item }: { item: AlertRecord }) => (
    <View
      style={[
        styles.alertCard,
        { borderLeftColor: RISK_BORDER[item.risk_level] || "#555" },
      ]}
    >
      <View style={styles.alertHeader}>
        <Text style={[styles.riskBadge, { color: RISK_BORDER[item.risk_level] }]}>
          {item.risk_level}
        </Text>
        <Text style={styles.timestamp}>{new Date(item.timestamp).toLocaleString()}</Text>
      </View>
      <Text style={styles.alertMessage}>{item.message}</Text>
    </View>
  );

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>Alert History</Text>
        {alerts.length > 0 && (
          <TouchableOpacity onPress={clearAlerts}>
            <Text style={styles.clearBtn}>Clear all</Text>
          </TouchableOpacity>
        )}
      </View>

      {alerts.length === 0 ? (
        <View style={styles.empty}>
          <Text style={styles.emptyIcon}>✅</Text>
          <Text style={styles.emptyText}>No alerts recorded yet.</Text>
          <Text style={styles.emptySubtext}>
            You will be notified when you enter a high-risk zone.
          </Text>
        </View>
      ) : (
        <FlatList
          data={alerts.sort(
            (a, b) =>
              new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
          )}
          keyExtractor={(item) => item.id}
          renderItem={renderItem}
          contentContainerStyle={{ padding: 16 }}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#0f0f14" },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: "#222",
  },
  title: { color: "#fff", fontSize: 20, fontWeight: "700" },
  clearBtn: { color: "#E24B4A", fontSize: 14 },
  alertCard: {
    backgroundColor: "#1a1a22",
    borderRadius: 12,
    padding: 14,
    marginBottom: 12,
    borderLeftWidth: 4,
  },
  alertHeader: { flexDirection: "row", justifyContent: "space-between", marginBottom: 6 },
  riskBadge: { fontWeight: "700", fontSize: 13 },
  timestamp: { color: "#555", fontSize: 12 },
  alertMessage: { color: "#ccc", fontSize: 14, lineHeight: 20 },
  empty: { flex: 1, justifyContent: "center", alignItems: "center", padding: 32 },
  emptyIcon: { fontSize: 48, marginBottom: 16 },
  emptyText: { color: "#fff", fontSize: 18, fontWeight: "600" },
  emptySubtext: { color: "#666", fontSize: 14, textAlign: "center", marginTop: 8 },
});
