const { handler, validateProfile, calcTargets } = require('../lib/core');
module.exports = handler(['POST'], (req, res) => {
  const p = req.body?.profile;
  const err = validateProfile(p);
  if (err) return res.status(400).json({ error: 'validation_error', message: err });
  res.status(200).json({ targets: calcTargets(p) });
});
