const mongoose = require('mongoose');
const config = require('./index');

// Cache connection state on global so Vercel serverless warm invocations reuse it
const globalCache = global.__aiConverterMongoose || {
  promise: null,
  lastError: null,
};
global.__aiConverterMongoose = globalCache;

/**
 * Ensures Mongoose is connected when MONGODB_URI is configured.
 * Caches the in-flight connection promise across serverless invocations
 * and safely resets on failure so future requests can retry.
 */
async function ensureDbConnection() {
  const uri = (config.mongodb && config.mongodb.uri ? config.mongodb.uri : process.env.MONGODB_URI || '').trim();
  if (!uri) {
    return { connected: false, reason: 'No MONGODB_URI configured' };
  }

  if (mongoose.connection.readyState === 1) {
    return { connected: true };
  }

  try {
    if (!globalCache.promise) {
      globalCache.promise = mongoose.connect(uri, {
        serverSelectionTimeoutMS: 5000,
        bufferCommands: false,
      });
    }

    await globalCache.promise;
    globalCache.lastError = null;
    return { connected: mongoose.connection.readyState === 1 };
  } catch (err) {
    // Reset cached promise on failure so subsequent invocations can retry
    globalCache.promise = null;
    globalCache.lastError = err.message;
    console.warn(`[Database] MongoDB connection failed (${err.message}). Using in-memory fallback.`);
    return { connected: false, error: err.message };
  }
}

function isDbConnected() {
  return mongoose.connection.readyState === 1;
}

module.exports = {
  ensureDbConnection,
  isDbConnected,
};
