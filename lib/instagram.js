// Instagram direct reader for the instastalk API.
// Cookie sirf environment variable se aati hai (INSTAGRAM_COOKIE),
// code ya repo mein kabhi nahi rakhi jati.

function cookie() {
  return String(process.env.INSTAGRAM_COOKIE || '').trim();
}

function headers() {
  const c = cookie();
  const csrf = c ? (c.match(/(?:^|;\s*)csrftoken=([^;]+)/) || [])[1] : '';
  return {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36',
    'x-ig-app-id': '936619743392459',
    'x-requested-with': 'XMLHttpRequest',
    'Accept-Language': 'en-US,en;q=0.9',
    'Referer': 'https://www.instagram.com/',
    ...(csrf ? { 'x-csrftoken': csrf } : {}),
    ...(c ? { Cookie: c } : {}),
  };
}

function target(input) {
  const s = String(input || '').normalize('NFKC').trim();
  const m = s.match(/(?:https?:\/\/)?(?:www\.|m\.)?(?:instagram\.com|instagr\.am)\/([^\s?#]+)/i);
  if (m) {
    const parts = m[1].split('/').filter(Boolean);
    const first = (parts[0] || '').toLowerCase();
    if (first === 'stories' && parts[1]) return parts[1].toLowerCase();
    if (['p', 'reel', 'reels', 'tv', 'explore', 'accounts', 'direct', 's'].includes(first)) return null;
    return /^[a-z0-9._]{1,30}$/i.test(first) ? first : null;
  }
  const u = s.replace(/^@/, '').toLowerCase();
  return /^[a-z0-9._]{1,30}$/.test(u) ? u : null;
}

const num = (v) => {
  if (v && typeof v === 'object' && v.count != null) v = v.count;
  const n = Number(v);
  return isNaN(n) ? 0 : n;
};

let _dispatcher = null;
function dispatcher() {
  const proxy = String(process.env.PROXY_URL || '').trim();
  if (!proxy) return undefined;
  if (!_dispatcher) {
    try { _dispatcher = new (require('undici').ProxyAgent)(proxy); }
    catch (_) { _dispatcher = undefined; }
  }
  return _dispatcher;
}

async function igFetch(url) {
  const r = await fetch(url, { headers: headers(), dispatcher: dispatcher() });
  let data = null, text = '';
  try { text = await r.text(); } catch (_) {}
  try { data = JSON.parse(text); } catch (_) {}
  return { status: r.status, data, text };
}

function decodeHtml(s) {
  return String(s || '')
    .replace(/&quot;/g, '"').replace(/&#x27;|&#39;/g, "'")
    .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>');
}

// Profile page HTML se profile nikalna (API block ho to fallback)
function profileFromHtml(html, username) {
  if (!html) return null;
  const unesc = (x) => { try { return JSON.parse('"' + x.replace(/"/g, '\\"') + '"'); } catch (_) { return x; } };
  // Sirf target username wale hisse se fields lo. Poora page scan karne se
  // cookie wale logged-in account ka naam/bio uth jata hai, jo galat hai.
  const marker = '"username":"' + username + '"';
  const at = html.indexOf(marker);
  const scope = at >= 0 ? html.slice(Math.max(0, at - 2500), at + 2500) : '';
  const grab = (re) => { const m = scope.match(re); return m ? unesc(m[1]) : ''; };
  const id = grab(/"profilePage_(\d+)"/)
    || grab(new RegExp('"username":"' + username.replace(/\./g, '\\.') + '"[^}]{0,300}?"(?:id|pk)":"?(\d+)'))
    || grab(new RegExp('"(?:id|pk)":"?(\d+)"?[^}]{0,300}?"username":"' + username.replace(/\./g, '\\.') + '"'))
    || grab(/"pk_id":"(\d+)"/) || grab(/"user_id":"(\d+)"/);
  const fullName = grab(/"full_name":"([^"]*)"/);
  const avatar = grab(/"profile_pic_url_hd":"([^"]*)"/) || grab(/"profile_pic_url":"([^"]*)"/);
  const followers = Number(grab(/"edge_followed_by":\{"count":(\d+)\}/) || grab(/"follower_count":(\d+)/)
    || grab(/"followers":\{"count":(\d+)\}/) || 0);
  const following = Number(grab(/"edge_follow":\{"count":(\d+)\}/) || grab(/"following_count":(\d+)/) || 0);
  const posts = Number(grab(/"edge_owner_to_timeline_media":\{"count":(\d+)\}/) || grab(/"media_count":(\d+)/) || 0);
  if (id || fullName || avatar) {
    // Counts embedded JSON mein na hon to og:description se le lo
    let f = followers, g = following, n = posts;
    if (!f && !g && !n) {
      const ogDesc = decodeHtml((html.match(/<meta property="og:description" content="([^"]*)"/) || [])[1] || '');
      const counts = ogDesc.match(/([\d,.]+[KMB]?) Followers, ([\d,.]+[KMB]?) Following, ([\d,.]+[KMB]?) Posts/i);
      const parseCount = (x) => {
        if (!x) return 0;
        const mult = /K$/i.test(x) ? 1e3 : /M$/i.test(x) ? 1e6 : /B$/i.test(x) ? 1e9 : 1;
        return Math.round(parseFloat(x.replace(/,/g, '')) * mult) || 0;
      };
      f = parseCount(counts && counts[1]); g = parseCount(counts && counts[2]); n = parseCount(counts && counts[3]);
    }
    return {
      id, username, fullName, avatar, bio: grab(/"biography":"([^"]*)"/),
      verified: /"is_verified":true/.test(scope), private: /"is_private":true/.test(scope),
      followers: f, following: g, posts: n, link: '', category: '',
      profileUrl: 'https://www.instagram.com/' + username,
    };
  }
  // og meta fallback: "Name (@user) • Instagram photos and videos"
  const ogTitle = decodeHtml((html.match(/<meta property="og:title" content="([^"]*)"/) || [])[1] || '');
  const ogDesc = decodeHtml((html.match(/<meta property="og:description" content="([^"]*)"/) || [])[1] || '');
  const ogImage = decodeHtml((html.match(/<meta property="og:image" content="([^"]*)"/) || [])[1] || '');
  if (ogTitle.toLowerCase().includes('@' + username)) {
    const counts = ogDesc.match(/([\d,.]+[KMB]?) Followers, ([\d,.]+[KMB]?) Following, ([\d,.]+[KMB]?) Posts/i);
    const parseCount = (x) => {
      if (!x) return 0;
      const mult = /K$/i.test(x) ? 1e3 : /M$/i.test(x) ? 1e6 : /B$/i.test(x) ? 1e9 : 1;
      return Math.round(parseFloat(x.replace(/,/g, '')) * mult) || 0;
    };
    return {
      id: '', username,
      fullName: ogTitle.split('(@')[0].trim(),
      avatar: ogImage, bio: '', verified: false, private: false,
      followers: parseCount(counts && counts[1]),
      following: parseCount(counts && counts[2]),
      posts: parseCount(counts && counts[3]),
      link: '', category: '',
      profileUrl: 'https://www.instagram.com/' + username,
    };
  }
  return null;
}

function igError(status, data) {
  const msg = String((data && (data.message || data.error_type)) || '');
  if (/checkpoint|challenge/i.test(msg)) return { code: 'checkpoint', message: 'Instagram checkpoint on the dummy account, open Instagram and clear it first' };
  if (status === 429) return { code: 'rate_limited', message: 'Instagram rate limited this server, try again later' };
  if (/login_required/i.test(msg)) return { code: 'cookie_expired', message: 'Instagram cookie is expired, update INSTAGRAM_COOKIE' };
  if (status === 404) return { code: 'not_found', message: 'Profile not found' };
  if (status === 401 || status === 403) return { code: 'blocked', message: 'Instagram blocked the request (HTTP ' + status + ')' };
  return { code: 'instagram_error', message: 'Instagram request failed (HTTP ' + status + ')' };
}

function igapiKey() { return String(process.env.IGAPI_KEY || '').trim(); }

async function igapiFetch(path) {
  const r = await fetch('https://igapi.app' + path, {
    headers: { Authorization: 'Bearer ' + igapiKey(), Accept: 'application/json' },
  });
  let data = null;
  try { data = await r.json(); } catch (_) {}
  return { status: r.status, data };
}

async function igapiProfile(username) {
  const { status, data } = await igapiFetch('/api/v1/profile/' + encodeURIComponent(username));
  if (status === 200 && data && data.username) {
    return { ok: true, profile: {
      id: String(data.pk || ''), username: data.username,
      fullName: data.full_name || '', avatar: data.hd_profile_pic || data.profile_pic || '',
      bio: data.biography || '', verified: !!data.is_verified, private: !!data.is_private,
      followers: num(data.follower_count), following: num(data.following_count), posts: num(data.posts),
      link: data.external_url || '', category: data.category || '',
      profileUrl: 'https://www.instagram.com/' + data.username,
    } };
  }
  if (status === 404) return { ok: false, status: 404, error: { code: 'not_found', message: 'Profile not found' } };
  return null; // doosra rasta try karo
}

async function igapiStories(username) {
  const { status, data } = await igapiFetch('/api/v1/stories/' + encodeURIComponent(username));
  if (status === 200 && data && Array.isArray(data.items)) {
    const list = data.items.filter((it) => it && it.media_url).map((it) => ({
      type: it.type === 'video' ? 'video' : 'image', url: it.media_url, takenAt: it.timestamp || 0,
      ...(it.audio_url ? { audioUrl: it.audio_url } : {}),
      ...(it.thumbnail_url ? { thumbnailUrl: it.thumbnail_url } : {}),
      ...(it.duration ? { duration: it.duration } : {}),
    }));
    return { ok: true, username, storyAvailable: list.length > 0, count: list.length, stories: list };
  }
  if (status === 403) return { ok: true, username, storyAvailable: false, count: 0, stories: [] };
  return null;
}

async function profile(input) {
  const username = target(input);
  if (!username) return { ok: false, status: 400, error: { code: 'bad_username', message: 'Give a valid Instagram username or profile link' } };
  if (igapiKey()) {
    try { const via = await igapiProfile(username); if (via) return via; } catch (_) {}
  }
  let last = null;
  for (const host of ['i.instagram.com', 'www.instagram.com']) {
    try {
      const { status, data } = await igFetch(`https://${host}/api/v1/users/web_profile_info/?username=${encodeURIComponent(username)}`);
      const u = data && data.data && data.data.user;
      if (u && u.username) {
        return {
          ok: true,
          profile: {
            id: String(u.id || u.pk || ''),
            username: u.username,
            fullName: u.full_name || '',
            avatar: (u.hd_profile_pic_url_info && u.hd_profile_pic_url_info.url) || u.profile_pic_url_hd || u.profile_pic_url || '',
            bio: u.biography || '',
            verified: !!u.is_verified,
            private: !!u.is_private,
            followers: num(u.edge_followed_by ?? u.follower_count),
            following: num(u.edge_follow ?? u.following_count),
            posts: num(u.edge_owner_to_timeline_media ?? u.media_count),
            link: u.external_url || '',
            category: u.category_name || '',
            profileUrl: 'https://www.instagram.com/' + u.username,
          },
        };
      }
      last = igError(status, data);
      if (last.code === 'rate_limited' || last.code === 'checkpoint') break;
    } catch (e) {
      last = { code: 'network_error', message: 'Could not reach Instagram' };
    }
  }
  // usernameinfo endpoint bhi try karo
  if (!last || (last.code !== 'rate_limited' && last.code !== 'checkpoint')) {
    try {
      const r = await igFetch(`https://i.instagram.com/api/v1/users/${encodeURIComponent(username)}/usernameinfo/`);
      const u = r.data && r.data.user;
      if (u && u.username) {
        return { ok: true, profile: {
          id: String(u.pk || u.pk_id || u.id || ''), username: u.username,
          fullName: u.full_name || '', avatar: u.hd_profile_pic_url_info?.url || u.profile_pic_url || '',
          bio: u.biography || '', verified: !!u.is_verified, private: !!u.is_private,
          followers: num(u.follower_count), following: num(u.following_count), posts: num(u.media_count),
          link: u.external_url || '', category: u.category || '',
          profileUrl: 'https://www.instagram.com/' + u.username,
        } };
      }
    } catch (_) {}
  }
  // API ne mana kiya to profile page se try karo (cookie ke saath)
  if (!last || (last.code !== 'rate_limited' && last.code !== 'checkpoint')) {
    try {
      const page = await igFetch(`https://www.instagram.com/${encodeURIComponent(username)}/`);
      const fromPage = profileFromHtml(page.text, username);
      if (fromPage) return { ok: true, profile: fromPage };
      if (!fromPage) {
        try {
          const embed = await igFetch(`https://www.instagram.com/${encodeURIComponent(username)}/embed/`);
          const fromEmbed = profileFromHtml(embed.text, username);
          if (fromEmbed) return { ok: true, profile: fromEmbed };
        } catch (_) {}
      }
      if (page.status === 404) last = { code: 'not_found', message: 'Profile not found' };
      else if (page.status === 429) last = igError(429, null);
      else if (last && last.code === 'not_found' && page.status === 200) {
        last = { code: 'blocked', message: 'Instagram blocked the profile check, try again later' };
      }
    } catch (_) {}
  }
  return { ok: false, status: last && last.code === 'not_found' ? 404 : 502, error: last || { code: 'not_found', message: 'Profile not found' } };
}

async function stories(input, knownId = '') {
  const username = target(input);
  if (!username) return { ok: false, status: 400, error: { code: 'bad_username', message: 'Give a valid Instagram username or profile link' } };
  if (igapiKey()) {
    try { const via = await igapiStories(username); if (via) return via; } catch (_) {}
  }
  if (!cookie()) return { ok: false, status: 500, error: { code: 'no_cookie', message: 'INSTAGRAM_COOKIE is not set on the server' } };
  let userId = String(knownId || '').replace(/[^0-9]/g, '');
  if (!userId) {
    const p = await profile(username);
    if (!p.ok) return p;
    userId = p.profile.id;
  }
  if (!userId) {
    // Profile page se id na mile to search API se exact username ka id lo
    try {
      const { data } = await igFetch(`https://i.instagram.com/api/v1/users/search/?q=${encodeURIComponent(username)}`);
      const users = (data && data.users) || [];
      const exact = users.find((u) => String(u.username || '').toLowerCase() === username);
      if (exact) userId = String(exact.pk || exact.pk_id || exact.id || '');
    } catch (_) {}
  }
  if (!userId) {
    try {
      const { data } = await igFetch(`https://www.instagram.com/web/search/topsearch/?query=${encodeURIComponent(username)}`);
      const users = ((data && data.users) || []).map((x) => x.user || x);
      const exact = users.find((u) => String(u.username || '').toLowerCase() === username);
      if (exact) userId = String(exact.pk || exact.pk_id || exact.id || '');
    } catch (_) {}
  }
  if (!userId) return { ok: false, status: 502, error: { code: 'no_user_id', message: 'Could not resolve the Instagram user id' } };
  try {
    const { status, data } = await igFetch(`https://i.instagram.com/api/v1/feed/reels_media/?reel_ids=${encodeURIComponent(userId)}`);
    if (status !== 200) return { ok: false, status: 502, error: igError(status, data) };
    const reel = (data && data.reels && (data.reels[userId] || Object.values(data.reels)[0])) || null;
    const items = (reel && reel.items) || [];
    const list = items.map((it) => {
      const isVideo = it.media_type === 2 || (Array.isArray(it.video_versions) && it.video_versions.length);
      const url = isVideo
        ? (it.video_versions && it.video_versions[0] && it.video_versions[0].url)
        : (it.image_versions2 && it.image_versions2.candidates && it.image_versions2.candidates[0] && it.image_versions2.candidates[0].url);
      return url ? { type: isVideo ? 'video' : 'image', url, takenAt: it.taken_at || 0 } : null;
    }).filter(Boolean);
    return { ok: true, username, storyAvailable: list.length > 0, count: list.length, stories: list };
  } catch (e) {
    return { ok: false, status: 502, error: { code: 'network_error', message: 'Could not reach Instagram' } };
  }
}

async function cookieTest() {
  if (!cookie()) return { ok: false, error: { code: 'no_cookie', message: 'INSTAGRAM_COOKIE is not set on the server' } };
  let last = null;
  for (const url of [
    'https://i.instagram.com/api/v1/accounts/current_user/',
    'https://www.instagram.com/api/v1/accounts/current_user/?edit=true',
  ]) {
    try {
      const { status, data } = await igFetch(url);
      const u = data && data.user;
      if (u && u.username) return { ok: true, username: u.username };
      if (status === 200) {
        // Jawab aya lekin user nahi: cookie ke saath profile API chalti hai ya nahi dekho
        const check = await igFetch('https://www.instagram.com/api/v1/users/web_profile_info/?username=instagram');
        const cu = check.data && check.data.data && check.data.data.user;
        if (cu && cu.username) {
          const dsId = (cookie().match(/(?:^|;\s*)ds_user_id=([^;]+)/) || [])[1] || '';
          return { ok: true, username: dsId ? 'id ' + dsId : '' };
        }
        last = igError(check.status, check.data);
        if (last.code === 'instagram_error') {
          last = { code: 'cookie_expired', message: 'Instagram cookie is expired, update INSTAGRAM_COOKIE' };
        }
      } else {
        last = igError(status, data);
      }
      if (last.code === 'rate_limited' || last.code === 'checkpoint') break;
    } catch (e) {
      last = { code: 'network_error', message: 'Could not reach Instagram' };
    }
  }
  return { ok: false, error: last || { code: 'cookie_expired', message: 'Instagram cookie is expired, update INSTAGRAM_COOKIE' } };
}

// Debug: upstream jawabon ka haal (cookie kabhi shamil nahi hoti)
async function debugInfo(input) {
  const username = target(input);
  if (!username) return { ok: false, status: 400, error: { code: 'bad_username', message: 'Give a valid username' } };
  const c = cookie();
  const out = { ok: true, username, cookieSet: !!c, cookieLength: c.length, proxySet: !!String(process.env.PROXY_URL || '').trim(), igapiKeySet: !!igapiKey(),
    hasSessionId: /sessionid=/.test(c), hasDsUserId: /ds_user_id=/.test(c), hasCsrf: /csrftoken=/.test(c) };
  try {
    const r = await igFetch(`https://i.instagram.com/api/v1/users/web_profile_info/?username=${encodeURIComponent(username)}`);
    out.webProfile = { status: r.status, hasUser: !!(r.data && r.data.data && r.data.data.user), message: String((r.data && r.data.message) || '') };
  } catch (e) { out.webProfile = { error: 'network' }; }
  try {
    const r = await igFetch(`https://www.instagram.com/${encodeURIComponent(username)}/`);
    const ogDesc = decodeHtml((r.text.match(/<meta property="og:description" content="([^"]*)"/) || [])[1] || '');
    out.page = {
      status: r.status, length: r.text.length, ogDescription: ogDesc.slice(0, 160),
      hasProfilePageId: /profilePage_\d+/.test(r.text),
      hasFollowerCount: /follower_count/.test(r.text),
      hasEdgeFollowedBy: /edge_followed_by/.test(r.text),
      hasBiography: /biography/.test(r.text),
      hasUsernameJson: r.text.includes('"username":"' + username + '"'),
      followersText: (r.text.match(/[\d,.]+[KMB]?\s*[Ff]ollowers/) || [''])[0],
      loginWall: /accounts\/login/.test(r.text),
    };
  } catch (e) { out.page = { error: 'network' }; }
  try {
    const r = await igFetch(`https://i.instagram.com/api/v1/users/search/?q=${encodeURIComponent(username)}`);
    const users = (r.data && r.data.users) || [];
    out.search = { status: r.status, count: users.length, usernames: users.slice(0, 5).map((u) => u.username), message: String((r.data && r.data.message) || '') };
  } catch (e) { out.search = { error: 'network' }; }
  try {
    const r = await igFetch(`https://www.instagram.com/${encodeURIComponent(username)}/embed/`);
    out.embed = { status: r.status, length: r.text.length,
      hasUsernameJson: r.text.includes('"username":"' + username + '"'),
      followersText: (r.text.match(/[\d,.]+[KMB]?\s*[Ff]ollowers/) || [''])[0],
      ogTitle: decodeHtml((r.text.match(/<meta property="og:title" content="([^"]*)"/) || [])[1] || '').slice(0, 120) };
  } catch (e) { out.embed = { error: 'network' }; }
  try {
    const r = await igFetch(`https://www.instagram.com/${encodeURIComponent(username)}/?__a=1&__d=dis`);
    out.a1 = { status: r.status, hasGraphql: !!(r.data && r.data.graphql), keys: r.data ? Object.keys(r.data).slice(0, 8) : [] };
  } catch (e) { out.a1 = { error: 'network' }; }
  try {
    const r = await igFetch(`https://www.instagram.com/web/search/topsearch/?query=${encodeURIComponent(username)}`);
    const users = ((r.data && r.data.users) || []).map((x) => x.user || x);
    out.topsearch = { status: r.status, count: users.length, usernames: users.slice(0, 5).map((u) => u.username) };
  } catch (e) { out.topsearch = { error: 'network' }; }
  try {
    const r = await igFetch(`https://i.instagram.com/api/v1/users/${encodeURIComponent(username)}/usernameinfo/`);
    out.usernameinfo = { status: r.status, hasUser: !!(r.data && r.data.user), message: String((r.data && r.data.message) || '') };
  } catch (e) { out.usernameinfo = { error: 'network' }; }
  try {
    const r = await igFetch('https://i.instagram.com/api/v1/accounts/current_user/');
    out.currentUser = { status: r.status, keys: r.data ? Object.keys(r.data) : [], username: (r.data && r.data.user && r.data.user.username) || '' };
  } catch (e) { out.currentUser = { error: 'network' }; }
  return out;
}

module.exports = { profile, stories, cookieTest, target, debugInfo };
