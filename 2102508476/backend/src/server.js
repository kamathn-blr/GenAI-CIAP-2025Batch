import { createApp } from './app.js';
import { env, isGeminiConfigured } from './config/env.js';
import { getDb } from './db/database.js';

getDb();
const app = createApp();

app.listen(env.port, () => {
  console.log(`🚀 Engineering Estimator Backend running at http://localhost:${env.port}`);
  console.log(
    `   Gemini AI: ${isGeminiConfigured() ? `Configured (${env.geminiModel})` : 'NOT CONFIGURED (set GEMINI_API_KEY in backend/.env)'}`
  );
});
