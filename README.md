# Wave — Instagram-style Audio Calling Starter

Audio-only calling starter built with React, Vite, Node.js, Socket.IO and WebRTC.

## Requirements
- Node.js 20+ (Node.js 22 recommended)
- npm
- Two browser tabs/windows for local testing
- Microphone permission

## Run locally

### 1. Backend
```bash
cd backend
npm install
cp .env.example .env
npm run dev
```
Backend: http://localhost:5000

### 2. Frontend (open a second terminal)
```bash
cd frontend
npm install
npm run dev
```
Frontend: http://localhost:5173

Open the frontend in two tabs. Sign in as two different usernames, for example `priyank` and `alex`. Call the other user and accept the call. Both tabs need microphone permission.

## MongoDB call history (optional)
The backend attempts to connect using `MONGODB_URI`. If MongoDB is unavailable, calling still works but call history is not persisted. Set a valid local MongoDB or Atlas URI in `backend/.env` to enable persistence.

## Important notes
- Audio only. The app does not request camera/video access.
- Microphone access requires localhost or HTTPS.
- The included public STUN server is suitable for development tests only. For reliable real-world calls across restrictive NAT/firewalls, configure a TURN server and add its credentials to the `iceServers` list in `frontend/src/App.jsx`.
- This is a learning starter, not a production-ready secure calling service. Before public deployment, add authentication, authorization, rate limiting, validated signaling, robust call-state recovery, and TURN infrastructure.
- The starter uses in-memory online-user/call state, so active calls are not coordinated across multiple backend instances.
