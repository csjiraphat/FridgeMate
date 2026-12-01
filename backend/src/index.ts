import * as dotenv from 'dotenv';
// Load environment variables immediately before importing local modules
dotenv.config();

import express from 'express';
import cors from 'cors';
import ingredientsRouter from './routes/ingredients';
import recipesRouter from './routes/recipes';
import authRouter from './routes/auth';
import { trustedWebOrigin, verifyOrigin } from './middleware/session';

const app = express();
const port = process.env.PORT || 5000;
const serverStartTime = Date.now();

// Middleware
app.use(cors({
  origin: (origin, done) => done(null, Boolean(origin && trustedWebOrigin(origin))),
  credentials: true,
}));
app.use('/api', verifyOrigin);
app.use(express.json());

// Routes
app.use('/api/ingredients', ingredientsRouter);
app.use('/api/recipes', recipesRouter);
app.use('/api/auth', authRouter);

// Health Check & Server Status (For Live Reload / State Sync in frontend)
app.get('/api/status', (req, res) => {
  res.json({
    status: 'online',
    uptime: Math.round((Date.now() - serverStartTime) / 1000),
    startTime: serverStartTime,
    database: process.env.DATABASE_URL ? 'postgres' : 'mock-json'
  });
});

// Root path
app.get('/', (req, res) => {
  res.send('FridgeMate API Server is running');
});

// Start server
app.listen(port, () => {
  console.log(`[Server] FridgeMate Backend running on http://localhost:${port}`);
});
