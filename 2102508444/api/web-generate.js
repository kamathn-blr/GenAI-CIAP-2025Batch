const generateHandler = require('./generate');

module.exports = async function handler(req, res) {
  return generateHandler(req, res);
};
