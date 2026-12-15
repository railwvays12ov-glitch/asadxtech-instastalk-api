const { stories } = require('../lib/instagram');
const { checkKey, send } = require('../lib/http');

// GET /api/stories?username=<username or instagram link>
module.exports = async (req, res) => {
  if (!checkKey(req, res)) return;
  send(res, await stories(req.query.username || req.query.url || '', req.query.id || ''), 120);
};
