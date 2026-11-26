# PulseAI — AI Voice-Based Fitness Trainer

A complete full-stack AI personal fitness trainer combining real-time computer vision (OpenCV + MediaPipe Pose), offline speech recognition (Vosk), asynchronous AI voice coaching (`pyttsx3` + browser speech), workout analytics (Recharts), and MySQL persistence.

## Architecture

- **`frontend/`**: React 18 (Vite), React Router, Recharts, WebRTC `getUserMedia`, Web Audio API, `useSpeechPlayer`
- **`backend-node/`**: Node.js + Express REST API, JWT + `bcrypt` authentication, `mysql2/promise` persistence, Python AI service client, MET-based calorie estimation, achievement evaluator
- **`backend-ai/`**: Python 3.12 + FastAPI + WebSocket AI service (OpenCV, MediaPipe Pose, NumPy, offline Vosk STT, async priority `VoiceCoach` queue + `pyttsx3` WAV synthesis)
- **`database/`**: MySQL 8.x schema (`schema.sql`) with 6 relational tables (`users`, `user_profiles`, `workouts`, `workout_details`, `weight_history`, `achievements`)

## Default Local Ports

| Service | Port | URL |
| :--- | :--- | :--- |
| React Frontend (Vite) | `5173` | `http://localhost:5173` |
| Node.js + Express Backend | `5000` | `http://localhost:5000/api` |
| Python FastAPI AI Backend | `8000` | `http://localhost:8000` |
| MySQL Database | `3306` | `127.0.0.1:3306` |

## Prerequisites

- Node.js `v20+` (tested on `v24.13.1`)
- Python `3.12` (virtual environment in `backend-ai/.venv`)
- MySQL `8.0+` running locally on port `3306`

## Local Setup & Run Instructions

### 1. Configure Environment Files
- Copy `.env.example` to `.env` inside `frontend/`, `backend-node/`, and `backend-ai/`.
- Set your local MySQL credentials in `backend-node/.env` (`DB_USER`, `DB_PASSWORD`), and ensure `AI_INTERNAL_SECRET` matches between `backend-node/.env` and `backend-ai/.env`.

### 2. Initialize MySQL Schema
```powershell
cd "d:\AI-Voice-Based Fitness Trainer\backend-node"
npm install
npm run db:init
```

### 3. Start All Services (3 Terminals)

**Terminal 1 — Python FastAPI AI Backend (`8000`)**
```powershell
cd "d:\AI-Voice-Based Fitness Trainer\backend-ai"
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 0.0.0.0 --port 8000
```

**Terminal 2 — Node.js + Express Backend (`5000`)**
```powershell
cd "d:\AI-Voice-Based Fitness Trainer\backend-node"
npm start
```

**Terminal 3 — React Frontend (`5173`)**
```powershell
cd "d:\AI-Voice-Based Fitness Trainer\frontend"
npm run dev
```

Open **`http://localhost:5173`** in Chrome/Edge, register an account, and allow camera (and microphone for User Mode) permissions when starting a workout on the **Live Workout** page.
