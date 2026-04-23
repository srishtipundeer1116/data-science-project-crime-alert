import axios from "axios";

const BASE_URL = "http://YOUR_SERVER_IP:8000"; // Replace with your FastAPI URL

export const api = axios.create({
  baseURL: BASE_URL,
  timeout: 10000,
});

export const getHotspots = async (riskLevel?: string) => {
  const params = riskLevel ? { risk_level: riskLevel } : {};
  const res = await api.get("/hotspots/", { params });
  return res.data as Hotspot[];
};

export const getRiskScore = async (
  lat: number,
  lon: number,
  radiusKm = 1.0
) => {
  const res = await api.get("/risk-score", {
    params: { lat, lon, radius_km: radiusKm },
  });
  return res.data as RiskResponse;
};

export const checkAlert = async (lat: number, lon: number) => {
  const res = await api.get("/alert-check", { params: { lat, lon } });
  return res.data as AlertResponse;
};

export const getCrimeStats = async () => {
  const res = await api.get("/crimes/stats");
  return res.data;
};

export const getNearbyCrimes = async (
  lat: number,
  lon: number,
  radiusKm = 1.0
) => {
  const res = await api.get("/crimes/nearby", {
    params: { lat, lon, radius_km: radiusKm },
  });
  return res.data as Crime[];
};

export const registerPushToken = async (token: string, deviceId: string) => {
  await api.post("/push-token", {
    expo_push_token: token,
    device_id: deviceId,
  });
};

// ── Types ────────────────────────────────────────────────────────────────────
export interface GeoPoint {
  type: "Point";
  coordinates: [number, number]; // [lon, lat]
}

export interface Hotspot {
  cluster_id: number;
  center: GeoPoint;
  crime_count: number;
  risk_score: number;
  risk_level: "LOW" | "MEDIUM" | "HIGH";
  dominant_type: string;
  radius_km: number;
}

export interface Crime {
  district: string;
  crime_type: string;
  location: GeoPoint;
  severity_weight: number;
}

export interface RiskResponse {
  risk_score: number;
  risk_level: "LOW" | "MEDIUM" | "HIGH";
  nearby_crimes: number;
  dominant_crime: string | null;
}

export interface AlertResponse {
  alert: boolean;
  risk_level?: string;
  message?: string;
  cluster_id?: number;
}
