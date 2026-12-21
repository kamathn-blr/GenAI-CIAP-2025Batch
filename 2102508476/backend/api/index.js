import { createApp } from '../src/app.js';
import { getDb } from '../src/db/database.js';

getDb();
const app = createApp();

export default app;
