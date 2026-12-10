import 'dotenv/config';
import express from 'express';
import http from 'http';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import { Server } from 'socket.io';
import { connectDatabase } from './config/db.js';
import apiRoutes from './routes/apiRoutes.js';
import authRoutes, { requireAuth } from './routes/authRoutes.js';
import { registerSocketHandlers, startExpiryCleanup } from './sockets/callSockets.js';
const app = express();
const server = http.createServer(app);
const allowedOrigin = process.env.CLIENT_URL || 'http://localhost:5173';

app.use(cors({ origin: allowedOrigin, credentials: true }));
app.use(express.json());
app.use(cookieParser());
app.use('/api/auth', authRoutes);
app.use('/api', requireAuth, apiRoutes);

const io = new Server(server, { cors: { origin: allowedOrigin, methods: ['GET', 'POST'], credentials: true } });
registerSocketHandlers(io);

connectDatabase(process.env.MONGODB_URI);
startExpiryCleanup();

const PORT = process.env.PORT || 5000;
server.listen(PORT, () => console.log(`Audio calling server running at http://localhost:${PORT}`));
