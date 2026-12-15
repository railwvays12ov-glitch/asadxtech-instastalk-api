const { profile } = require('../lib/instagram');
const { checkKey, send } = require('../lib/http');

// GET /api/profile?username=<username or instagram link>
module.exports = async (req, res) => {
  if (!checkKey(req, res)) return;
  send(res, await profile(req.query.username || req.query.url || ''), 600);
};
