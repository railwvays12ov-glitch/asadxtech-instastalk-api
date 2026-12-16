// GET /api/health -> API zinda hai ya nahi (key nahi chahiye)
module.exports = async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.status(200).json({
    ok: true,
    developer: 'Asad Rajar',
    service: 'instastalk-api',
    endpoints: ['/api/profile?username=', '/api/stories?username=', '/api/instastalk?username=', '/api/cookie-test'],
    cookieSet: !!String(process.env.INSTAGRAM_COOKIE || '').trim(),
    apiKeySet: !!String(process.env.API_KEY || '').trim(),
  });
};
