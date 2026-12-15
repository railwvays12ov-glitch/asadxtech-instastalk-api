const { cookieTest } = require('../lib/instagram');
const { checkKey, send } = require('../lib/http');

// GET /api/cookie-test -> server par lagi cookie sahi hai ya nahi
module.exports = async (req, res) => {
  if (!checkKey(req, res)) return;
  const r = await cookieTest();
  send(res, r.ok ? r : { ...r, status: 502 });
};
