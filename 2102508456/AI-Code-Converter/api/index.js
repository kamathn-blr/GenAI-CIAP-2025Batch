// Vercel Serverless Function Entry Point
// This file adapts our Express.js app as a Vercel serverless handler

// The Express `app` is exported as default for serverless compatibility
const app = require('../server/index');
module.exports = app;
