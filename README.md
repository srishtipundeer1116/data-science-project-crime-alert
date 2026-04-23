# 🚨 Geo-Spatial Crime Analysis & Predictive Alerting System

A full-stack mobile safety application that identifies crime hotspots using DBSCAN clustering, provides real-time location-based alerts, and visualises crime density on interactive maps.

**Authors:** Paridhi Thakur (590012799) · Srishti Pundeer (590012728)

---

## 🏗️ Architecture

```
React Native (Expo)          FastAPI Backend           MongoDB
┌────────────────────┐       ┌──────────────────┐      ┌──────────────────┐
│  MapScreen         │◄─────►│  /hotspots        │◄────►│  crimes          │
│  DashboardScreen   │       │  /risk-score      │      │  hotspots        │
│  AlertsScreen      │       │  /alert-check     │      │  push_tokens     │
│  GPS + Push Notifs │       │  /crimes          │      │  2dsphere index  │
└────────────────────┘       └──────────┬────────┘      └──────────────────┘
                                         │
                              ┌──────────▼────────┐
                              │   DBSCAN ML Layer  │
                              │  scikit-learn      │
                              │  Haversine metric  │
                              │  eps=0.5km         │
                              └────────────────────┘
```

---

## 📁 Project Structure

```
crime-alert/
├── backend/                  # FastAPI + DBSCAN
│   ├── app/
│   │   ├── main.py           # App entry, scheduler, CORS
│   │   ├── config.py         # Settings (env vars)
│   │   ├── db/
│   │   │   └── mongo.py      # Motor async connection + geo indexes
│   │   ├── ml/
│   │   │   └── hotspot_detector.py   # DBSCAN + risk scoring
│   │   ├── models/
│   │   │   └── schemas.py    # Pydantic models
│   │   └── routes/
│   │       ├── crimes.py     # CRUD + nearby query
│   │       ├── hotspots.py   # Cluster endpoints + recompute
│   │       └── safety.py     # Risk score, alert check, push
│   ├── Dockerfile
│   ├── requirements.txt
│   └── .env.example
│
├── mobile/                   # React Native (Expo)
│   ├── App.tsx               # Navigation + push token setup
│   ├── app.json              # Expo config
│   ├── package.json
│   └── src/
│       ├── screens/
│       │   ├── MapScreen.tsx       # Heatmap + cluster markers
│       │   ├── DashboardScreen.tsx # Stats + current risk card
│       │   └── AlertsScreen.tsx    # Alert history
│       ├── hooks/
│       │   └── useLocationAlert.ts # GPS polling + notifications
│       └── utils/
│           └── api.ts              # Axios client + TypeScript types
│
├── data/
│   └── preprocessing.py      # CSV → MongoDB pipeline
│
├── docker-compose.yml        # Mongo + API + Mongo-Express
└── README.md
```

---

## ⚡ Quick Start

### 1. Prerequisites

- Python 3.11+
- Node.js 18+
- Docker & Docker Compose
- Expo CLI: `npm install -g expo-cli`
- Android/iOS device or emulator with Expo Go app

---

### 2. Start the Backend (Docker — recommended)

```bash
# Clone and enter project
cd crime-alert

# Start MongoDB + FastAPI + Mongo-Express UI
docker-compose up --build
```

Services:
| Service | URL |
|---|---|
| FastAPI API | http://localhost:8000 |
| Swagger Docs | http://localhost:8000/docs |
| Mongo-Express UI | http://localhost:8081 (admin / admin123) |

---

### 3. Load Crime Data

Download the Delhi Crime dataset from Kaggle:
https://www.kaggle.com/datasets/nkosaraju/delhi-crime

Place the CSV in `data/` then run:

```bash
cd crime-alert
pip install motor pymongo pandas

python data/preprocessing.py \
  --csv data/delhi_crime.csv \
  --mongo mongodb://localhost:27017 \
  --db crime_alert
```

This will:
- Clean and standardise columns
- Validate lat/lng coordinates within Delhi bounding box
- Insert crime documents with 2dsphere GeoJSON format
- Ensure `2dsphere` index on `location` field

---

### 4. Run DBSCAN Clustering

After data is loaded, trigger the initial cluster computation:

```bash
curl -X POST http://localhost:8000/hotspots/recompute/sync
```

This runs DBSCAN with:
- `eps = 0.5 km` (configurable via `DBSCAN_EPS_KM` env var)
- `min_samples = 5` (configurable via `DBSCAN_MIN_SAMPLES`)
- Haversine distance metric for accurate geographic clustering
- Severity-weighted risk scoring per cluster

Results are stored in the `hotspots` MongoDB collection.

---

### 5. Set Up Mobile App

```bash
cd mobile
npm install
```

Edit `src/utils/api.ts` — replace the base URL:
```typescript
const BASE_URL = "http://YOUR_MACHINE_IP:8000";
// Use your machine's local IP (not localhost) for physical device
# Find it: ifconfig | grep "inet " (Mac/Linux) or ipconfig (Windows)
```

Add your Google Maps API key in `app.json`:
```json
"config": { "googleMaps": { "apiKey": "YOUR_GOOGLE_MAPS_API_KEY" } }
```

Start the Expo development server:
```bash
npx expo start
```

Scan the QR code with **Expo Go** (Android) or the Camera app (iOS).

---

## 🔌 API Reference

### Crimes
| Method | Endpoint | Description |
|---|---|---|
| GET | `/crimes/` | List crimes (filter by district, type) |
| GET | `/crimes/stats` | Total count, by-type breakdown, districts |
| GET | `/crimes/nearby?lat=&lon=&radius_km=` | Crimes within radius |
| POST | `/crimes/` | Insert new crime record |

### Hotspots (DBSCAN clusters)
| Method | Endpoint | Description |
|---|---|---|
| GET | `/hotspots/` | All clusters (optional `?risk_level=HIGH`) |
| POST | `/hotspots/recompute` | Async background recomputation |
| POST | `/hotspots/recompute/sync` | Blocking recomputation |

### Safety
| Method | Endpoint | Description |
|---|---|---|
| GET | `/risk-score?lat=&lon=` | Risk score for a location |
| GET | `/alert-check?lat=&lon=` | Check if inside a hotspot geofence |
| POST | `/push-token` | Register Expo push token |
| POST | `/send-alert/{cluster_id}` | Broadcast push to all users |

---

## 🤖 DBSCAN Details

### How it works

```
Crime points (lat, lon)
       │
       ▼
  Convert to radians
       │
       ▼
  DBSCAN (ball_tree, haversine)
  eps = 0.5 km / 6371 km
       │
       ▼
  Labels: -1 = noise, 0,1,2... = clusters
       │
       ▼
  For each cluster:
    - Centroid (mean lat/lon)
    - Risk score = Σ severity_weights
    - Dominant crime type
    - Approximate radius
    - Risk level: HIGH/MEDIUM/LOW
```

### Severity Weights (IPC-based)

| Crime | Weight |
|---|---|
| theft | 1 |
| robbery | 3 |
| sexual_harassement | 5 |
| assualt_murders | 7 |
| rape | 8 |
| murder | 10 |
| gangrape | 10 |

Risk Score = Σ (severity_weight for each crime in cluster)
- HIGH: score > 50
- MEDIUM: score 20–50
- LOW: score < 20

---

## 🔧 Configuration

All backend settings via environment variables (`.env` file):

| Variable | Default | Description |
|---|---|---|
| `MONGODB_URL` | `mongodb://localhost:27017` | MongoDB connection string |
| `DB_NAME` | `crime_alert` | Database name |
| `DBSCAN_EPS_KM` | `0.5` | Cluster neighbourhood radius in km |
| `DBSCAN_MIN_SAMPLES` | `5` | Min points to form a dense region |
| `GEOFENCE_RADIUS_M` | `800` | Alert trigger distance in metres |

---

## 📱 Mobile Features

| Feature | Implementation |
|---|---|
| Real-time GPS | `expo-location` polling every 30s |
| Crime heatmap | `react-native-maps` Heatmap layer |
| Cluster circles | `react-native-maps` Circle + Marker |
| Push alerts | `expo-notifications` with Android channel |
| Alert history | `@react-native-async-storage` (last 50) |
| Risk dashboard | Fetches `/risk-score` for current location |
| Crime stats | Bar chart from `/crimes/stats` |

---

## 🚀 Production Deployment Notes

1. **MongoDB Atlas**: Replace `MONGODB_URL` with your Atlas connection string
2. **API Server**: Deploy FastAPI on Railway, Render, or a VPS behind Nginx
3. **HTTPS**: Required for production push notifications
4. **Google Maps**: Enable Billing and restrict API key by bundle ID
5. **Nightly recompute**: Already scheduled via APScheduler at 2 AM (configurable in `main.py`)
6. **Rate limiting**: Add `slowapi` middleware before going public

---

## 📚 Dataset

**Delhi Crime Dataset** from Kaggle  
Source: https://www.kaggle.com/datasets/nkosaraju/delhi-crime  
Contains: 166 police station districts × 7 crime types × latitude/longitude

---

## 🔭 Future Work

- Expand to multiple cities (Mumbai, Bangalore, Chennai)
- Integrate with Smart City dashboards
- Add temporal prediction (time-of-day risk patterns)
- Route safety scoring (safest path from A → B)
- Crowd-sourced incident reporting
