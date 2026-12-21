import { app } from '../server/index.js';
import mongoose from 'mongoose';

let dbReady;

export default async function handler(req, res) {
  try {
    if (!dbReady) {
      dbReady = mongoose.connect(process.env.MONGODB_URI)
        .then(() => Promise.all(
          Object.values(mongoose.models).map(model => model.init())
        ));
    }

    await dbReady;
    return app(req, res);
  } catch (error) {
    dbReady = undefined;
    console.error('Database connection failed:', error.message);
    return res.status(503).json({
      error: 'Service temporarily unavailable'
    });
  }
}
