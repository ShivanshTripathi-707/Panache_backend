/**
 * app.js
 * Builds the Express application: security, parsing, rate limits, routes, error handler.
 * (server.js starts it; keeping them apart makes the app easy to test.)
 */
import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import compression from 'compression';
import cookieParser from 'cookie-parser';
import env from './config/env.js';
import routes from './routes/index.js';
import webhook from './routes/webhook/index.js';
import { apiLimiter } from './middleware/rateLimiter.js';
import errorHandler from './middleware/errorHandler.js';
import dns from 'dns'

const app = express();

dns.setServers([
    '1.1.1.1',
    '8.8.8.8'
])

// Behind a reverse proxy (Hostinger / nginx) this gives the real client IP to the rate limiters
app.set('trust proxy', 1);

app.use(helmet());
app.use(compression());
// the replacement upload has its own larger parser, applied after its login check
const json = express.json({ limit: '1mb' });
app.use((req, res, next) => (req.path === '/api/v1/faculty/replacements' ? next() : json(req, res, next)));
app.use(cookieParser());
app.use(cors({ origin: env.client, credentials: true }));

// Google's servers call the webhook: protected by a secret header, so no per-IP limit here
app.use('/api/v1/webhook', webhook);

app.use('/api/v1', apiLimiter, routes);

app.use(errorHandler);

export default app;
