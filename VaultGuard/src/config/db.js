const mongoose = require("mongoose");

let cached = global.__vaultGuardMongo;
if (!cached) cached = global.__vaultGuardMongo = { conn: null, promise: null };

async function connectDB() {
  if (!process.env.MONGODB_URI) {
    const error = new Error("MONGODB_URI is missing. Configure MongoDB Atlas in the deployment environment.");
    error.code = "MONGODB_URI_MISSING";
    throw error;
  }

  if (mongoose.connection.readyState === 1) {
    cached.conn = mongoose.connection;
    return cached.conn;
  }

  if (mongoose.connection.readyState !== 2) {
    cached.conn = null;
    cached.promise = null;
  }

  if (!cached.promise) {
    cached.promise = mongoose.connect(process.env.MONGODB_URI, {
      serverSelectionTimeoutMS: 10000,
      autoIndex: process.env.NODE_ENV !== "production"
    }).then(connection => {
      cached.conn = connection;
      return connection;
    }).catch(error => {
      cached.conn = null;
      cached.promise = null;
      throw error;
    });
  }
  return cached.promise;
}
module.exports = connectDB;