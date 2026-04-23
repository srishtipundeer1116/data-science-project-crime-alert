import React, { useEffect, useState } from "react";
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  ActivityIndicator,
  RefreshControl,
} from "react-native";
import { getCrimeStats, getRiskScore } from "../utils/api";
import * as Location from "expo-location";

interface CrimeStat {
  crime_type: string;
  count: number;
}

const CRIME_EMOJIS: Record<string, string> = {
  theft: "👜",
  robbery: "🔪",
  murder: "💀",
  rape: "⚠️",
  gangrape: "⚠️",
  sexual_harassement: "🚨",
  assualt_murders: "🩸",
};

const RISK_BG: Record<string, string> = {
  HIGH: "#7A1F1F",
  MEDIUM: "#633806",
  LOW: "#173404",
};

export default function DashboardScreen() {
  const [stats, setStats] = useState<{ total: number; by_type: CrimeStat[]; districts_count: number } | null>(null);
  const [risk, setRisk] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    try {
      const s = await getCrimeStats();
      setStats(s);

      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status === "granted") {
        const loc = await Location.getCurrentPositionAsync({});
        const r = await getRiskScore(loc.coords.latitude, loc.coords.longitude);
        setRisk(r);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color="#E24B4A" />
      </View>
    );
  }

  const maxCount = stats?.by_type[0]?.count || 1;

  return (
    <ScrollView
      style={styles.container}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); loadData(); }} tintColor="#E24B4A" />
      }
    >
      {/* Risk card for current location */}
      {risk && (
        <View style={[styles.riskCard, { backgroundColor: RISK_BG[risk.risk_level] || "#1a1a22" }]}>
          <Text style={styles.riskTitle}>Your Current Area</Text>
          <Text style={styles.riskLevel}>{risk.risk_level} RISK</Text>
          <Text style={styles.riskSub}>
            Score: {risk.risk_score.toFixed(0)} · {risk.nearby_crimes} crimes nearby
          </Text>
          {risk.dominant_crime && (
            <Text style={styles.riskSub}>
              Most common: {CRIME_EMOJIS[risk.dominant_crime] ?? "📍"} {risk.dominant_crime}
            </Text>
          )}
        </View>
      )}

      {/* Summary */}
      <View style={styles.row}>
        <View style={styles.summaryCard}>
          <Text style={styles.summaryNum}>{stats?.total.toLocaleString()}</Text>
          <Text style={styles.summaryLabel}>Total Crimes</Text>
        </View>
        <View style={styles.summaryCard}>
          <Text style={styles.summaryNum}>{stats?.districts_count}</Text>
          <Text style={styles.summaryLabel}>Districts</Text>
        </View>
        <View style={styles.summaryCard}>
          <Text style={styles.summaryNum}>{stats?.by_type.length}</Text>
          <Text style={styles.summaryLabel}>Crime Types</Text>
        </View>
      </View>

      {/* Bar chart */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Crime Type Distribution</Text>
        {stats?.by_type.map((item) => (
          <View key={item.crime_type} style={styles.barRow}>
            <Text style={styles.barLabel}>
              {CRIME_EMOJIS[item.crime_type] ?? "📍"} {item.crime_type}
            </Text>
            <View style={styles.barTrack}>
              <View
                style={[
                  styles.barFill,
                  { width: `${(item.count / maxCount) * 100}%` },
                ]}
              />
            </View>
            <Text style={styles.barCount}>{item.count.toLocaleString()}</Text>
          </View>
        ))}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#0f0f14" },
  center: { flex: 1, justifyContent: "center", alignItems: "center" },
  riskCard: {
    margin: 16,
    padding: 20,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#333",
  },
  riskTitle: { color: "#aaa", fontSize: 13, marginBottom: 4 },
  riskLevel: { color: "#fff", fontSize: 28, fontWeight: "700", marginBottom: 4 },
  riskSub: { color: "#ccc", fontSize: 13, marginTop: 2 },
  row: { flexDirection: "row", paddingHorizontal: 16, gap: 10, marginBottom: 8 },
  summaryCard: {
    flex: 1,
    backgroundColor: "#1a1a22",
    borderRadius: 12,
    padding: 14,
    alignItems: "center",
  },
  summaryNum: { color: "#E24B4A", fontSize: 22, fontWeight: "700" },
  summaryLabel: { color: "#888", fontSize: 12, marginTop: 2 },
  section: {
    backgroundColor: "#1a1a22",
    margin: 16,
    borderRadius: 16,
    padding: 16,
  },
  sectionTitle: { color: "#fff", fontSize: 16, fontWeight: "600", marginBottom: 16 },
  barRow: { marginBottom: 14 },
  barLabel: { color: "#ccc", fontSize: 13, marginBottom: 4, textTransform: "capitalize" },
  barTrack: {
    height: 8,
    backgroundColor: "#2a2a34",
    borderRadius: 4,
    overflow: "hidden",
    marginBottom: 2,
  },
  barFill: { height: "100%", backgroundColor: "#E24B4A", borderRadius: 4 },
  barCount: { color: "#666", fontSize: 11 },
});
