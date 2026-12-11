// Vercel serverless entry point: every /api/* request is handled by the same
// Express app that runs locally with `npm run dev` in the server folder.
import { createApp } from '../server/src/app.js';

export default createApp();
