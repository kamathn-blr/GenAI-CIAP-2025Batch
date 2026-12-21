const mongoose = require('mongoose');
const { ensureDbConnection, isDbConnected } = require('../config/database');

// Mongoose schema for conversions
const conversionSchema = new mongoose.Schema(
  {
    conversionId: { type: String, required: true, index: true },
    sourceCode: { type: String, required: true },
    convertedCode: { type: String, required: true },
    sourceLang: { type: String, required: true },
    targetLang: { type: String, required: true },
    modelUsed: { type: String, default: 'gemini' },
    createdAt: { type: Date, default: Date.now, index: true },
  },
  { timestamps: true }
);

function getConversionModel() {
  return mongoose.models.Conversion || mongoose.model('Conversion', conversionSchema);
}

class HistoryService {
  constructor() {
    this.inMemoryHistory = [];
    this.maxInMemoryItems = 50;
  }

  async initDatabase() {
    return ensureDbConnection();
  }

  async saveConversion(record) {
    const item = {
      conversionId: record.conversionId || `conv_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      sourceCode: record.sourceCode,
      convertedCode: record.convertedCode,
      sourceLang: record.sourceLang,
      targetLang: record.targetLang,
      modelUsed: record.modelUsed || 'gemini',
      createdAt: new Date(),
    };

    const { connected } = await ensureDbConnection();
    if (connected) {
      try {
        const ConversionModel = getConversionModel();
        const doc = await ConversionModel.create(item);
        return {
          id: doc.conversionId,
          sourceCode: doc.sourceCode,
          convertedCode: doc.convertedCode,
          sourceLang: doc.sourceLang,
          targetLang: doc.targetLang,
          createdAt: doc.createdAt,
        };
      } catch (err) {
        console.warn('[HistoryService] Failed to save to MongoDB, saving in-memory:', err.message);
      }
    }

    // In-memory fallback
    this.inMemoryHistory.unshift(item);
    if (this.inMemoryHistory.length > this.maxInMemoryItems) {
      this.inMemoryHistory.pop();
    }

    return {
      id: item.conversionId,
      sourceCode: item.sourceCode,
      convertedCode: item.convertedCode,
      sourceLang: item.sourceLang,
      targetLang: item.targetLang,
      createdAt: item.createdAt,
    };
  }

  async getHistory({ limit = 20 } = {}) {
    const { connected } = await ensureDbConnection();
    if (connected) {
      try {
        const ConversionModel = getConversionModel();
        const records = await ConversionModel.find({})
          .sort({ createdAt: -1 })
          .limit(parseInt(limit, 10) || 20)
          .lean();

        return records.map((r) => ({
          id: r.conversionId || r._id.toString(),
          sourceCode: r.sourceCode,
          convertedCode: r.convertedCode,
          sourceLang: r.sourceLang,
          targetLang: r.targetLang,
          modelUsed: r.modelUsed,
          createdAt: r.createdAt,
        }));
      } catch (err) {
        console.warn('[HistoryService] Failed reading from MongoDB, returning in-memory:', err.message);
      }
    }

    return this.inMemoryHistory.slice(0, parseInt(limit, 10) || 20);
  }

  async clearHistory() {
    const { connected } = await ensureDbConnection();
    if (connected) {
      try {
        const ConversionModel = getConversionModel();
        await ConversionModel.deleteMany({});
      } catch (err) {
        console.warn('[HistoryService] Failed to clear MongoDB history:', err.message);
      }
    }
    this.inMemoryHistory = [];
    return { success: true, message: 'History cleared.' };
  }

  getStatus() {
    const connected = isDbConnected();
    return {
      connected,
      storageType: connected ? 'mongodb' : 'in-memory',
      itemCount: this.inMemoryHistory.length,
    };
  }

  async getAsyncStatus() {
    const { connected } = await ensureDbConnection();
    return {
      connected,
      storageType: connected ? 'mongodb' : 'in-memory',
      itemCount: this.inMemoryHistory.length,
    };
  }
}

module.exports = new HistoryService();
