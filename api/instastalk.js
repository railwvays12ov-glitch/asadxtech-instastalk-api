const { profile, stories, debugInfo } = require('../lib/instagram');
const { checkKey, send } = require('../lib/http');

// GET /api/instastalk?username=<username>  -> profile + story ek saath
module.exports = async (req, res) => {
  if (!checkKey(req, res)) return;
  const input = req.query.username || req.query.url || '';
  if (req.query.debug) return send(res, await debugInfo(input));
  const p = await profile(input);
  if (!p.ok) return send(res, p);
  const s = await stories(p.profile.username, p.profile.id);
  send(res, {
    ok: true,
    profile: p.profile,
    storyAvailable: s.ok ? s.storyAvailable : null,
    storyCount: s.ok ? s.count : 0,
    stories: s.ok ? s.stories : [],
    ...(s.ok ? {} : { storyError: s.error }),
  }, 120);
};
