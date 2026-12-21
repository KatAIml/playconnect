// Vercel serverless function: every /api/* request is rewritten here (see vercel.json).
// It runs the same Express app as the Node server, built to apps/api/dist by `npm run vercel-build`.
import "../scripts/neon-url.js";
import app from "../apps/api/dist/serverless.js";

export default app;
