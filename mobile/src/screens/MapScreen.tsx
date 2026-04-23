import React, { useEffect, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  ActivityIndicator,
  TouchableOpacity,
} from "react-native";
import MapView, { Heatmap, Marker, Circle, PROVIDER_GOOGLE } from "react-native-maps";
import { useLocationAlert } from "../hooks/useLocationAlert";
import { getHotspots, Hotspot } from "../utils/api";

const DELHI_REGION = {
  latitude: 28.65,
  longitude: 77.2,
  latitudeDelta: 0.5,
  longitudeDelta: 0.5,
};

const RISK_COLORS = {
  HIGH: "#E24B4A",
  MEDIUM: "#EF9F27",
  LOW: "#639922",
};

export default function MapScreen() {
  const { currentLocation, lastAlert } = useLocationAlert();
  const [hotspots, setHotspots] = useState<Hotspot[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedFilter, setSelectedFilter] = useState<string>("ALL");

  useEffect(() => {
    loadHotspots();
  }, []);

  const loadHotspots = async () => {
    try {
      const data = await getHotspots();
      setHotspots(data);
    } catch (e) {
      console.error("Failed to load hotspots:", e);
    } finally {
      setLoading(false);
    }
  };

  const filteredHotspots =
    selectedFilter === "ALL"
      ? hotspots
      : hotspots.filter((h) => h.risk_level === selectedFilter);

  const heatmapPoints = hotspots.map((h) => ({
    latitude: h.center.coordinates[1],
    longitude: h.center.coordinates[0],
    weight: h.risk_score / 100,
  }));

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color="#E24B4A" />
        <Text style={styles.loadingText}>Loading crime data…</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {/* Alert banner */}
      {lastAlert?.alert && (
        <View
          style={[
            styles.alertBanner,
            {
              backgroundColor:
                lastAlert.risk_level === "HIGH" ? "#E24B4A" : "#EF9F27",
            },
          ]}
        >
          <Text style={styles.alertText}>{lastAlert.message}</Text>
        </View>
      )}

      {/* Filter pills */}
      <View style={styles.filterRow}>
        {["ALL", "HIGH", "MEDIUM", "LOW"].map((f) => (
          <TouchableOpacity
            key={f}
            style={[
              styles.filterPill,
              selectedFilter === f && styles.filterPillActive,
            ]}
            onPress={() => setSelectedFilter(f)}
          >
            <Text
              style={[
                styles.filterLabel,
                selectedFilter === f && styles.filterLabelActive,
              ]}
            >
              {f}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      <MapView
        style={styles.map}
        provider={PROVIDER_GOOGLE}
        initialRegion={DELHI_REGION}
        showsUserLocation
        showsMyLocationButton
      >
        {/* Heatmap layer */}
        <Heatmap
          points={heatmapPoints}
          radius={40}
          opacity={0.7}
          gradient={{
            colors: ["#639922", "#EF9F27", "#E24B4A"],
            startPoints: [0.1, 0.5, 1.0],
            colorMapSize: 256,
          }}
        />

        {/* Cluster markers */}
        {filteredHotspots.map((h) => (
          <React.Fragment key={h.cluster_id}>
            <Circle
              center={{
                latitude: h.center.coordinates[1],
                longitude: h.center.coordinates[0],
              }}
              radius={h.radius_km * 1000}
              fillColor={
                (RISK_COLORS[h.risk_level as keyof typeof RISK_COLORS] || "#888") + "33"
              }
              strokeColor={RISK_COLORS[h.risk_level as keyof typeof RISK_COLORS] || "#888"}
              strokeWidth={1}
            />
            <Marker
              coordinate={{
                latitude: h.center.coordinates[1],
                longitude: h.center.coordinates[0],
              }}
              title={`${h.risk_level} Risk Zone`}
              description={`${h.crime_count} crimes | Top: ${h.dominant_type} | Score: ${h.risk_score.toFixed(0)}`}
              pinColor={RISK_COLORS[h.risk_level as keyof typeof RISK_COLORS]}
            />
          </React.Fragment>
        ))}

        {/* User location pulse marker */}
        {currentLocation && (
          <Circle
            center={{
              latitude: currentLocation.coords.latitude,
              longitude: currentLocation.coords.longitude,
            }}
            radius={50}
            fillColor="rgba(55,138,221,0.3)"
            strokeColor="#185FA5"
            strokeWidth={2}
          />
        )}
      </MapView>

      {/* Stats footer */}
      <View style={styles.footer}>
        <Text style={styles.footerText}>
          🔴 HIGH: {hotspots.filter((h) => h.risk_level === "HIGH").length}
        </Text>
        <Text style={styles.footerText}>
          🟡 MEDIUM: {hotspots.filter((h) => h.risk_level === "MEDIUM").length}
        </Text>
        <Text style={styles.footerText}>
          🟢 LOW: {hotspots.filter((h) => h.risk_level === "LOW").length}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#0f0f14" },
  center: { flex: 1, justifyContent: "center", alignItems: "center" },
  loadingText: { marginTop: 12, color: "#888", fontSize: 14 },
  map: { flex: 1 },
  alertBanner: {
    padding: 12,
    alignItems: "center",
    zIndex: 10,
  },
  alertText: { color: "#fff", fontWeight: "600", fontSize: 14 },
  filterRow: {
    flexDirection: "row",
    padding: 8,
    backgroundColor: "#1a1a22",
    gap: 8,
  },
  filterPill: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "#333",
  },
  filterPillActive: { backgroundColor: "#E24B4A", borderColor: "#E24B4A" },
  filterLabel: { color: "#aaa", fontSize: 12, fontWeight: "500" },
  filterLabelActive: { color: "#fff" },
  footer: {
    flexDirection: "row",
    justifyContent: "space-around",
    padding: 12,
    backgroundColor: "#1a1a22",
  },
  footerText: { color: "#ccc", fontSize: 13 },
});
