const {fredaSandbox, METHODS, PAYMENT_ID} = require('../lib/freda-pay.cjs');
const SANDBOX_AUTH = 'https://yleljcpiebcwuxbwgoit.supabase.co/auth/v1/user';
module.exports = async function handler(req, res) {
  const env = process.env;
  res.setHeader('Cache-Control','no-store');
  if (env.VERCEL_ENV !== 'preview' || env.ANBA_FREDA_SANDBOX !== '1' ||
      !env.ANBA_FREDA_SANDBOX_OWNER || !env.ANBA_FREDA_SUPABASE_ANON) return res.status(404).json({error:'unavailable'});
  if (req.method !== 'POST') return res.status(405).json({error:'method_not_allowed'});
  const authorization = req.headers.authorization;
  if (typeof authorization !== 'string' || !/^Bearer \S{1,8192}$/.test(authorization)) return res.status(401).json({error:'sign_in'});
  const {operation, method, id} = req.body || {};
  if (!METHODS.has(method) || !['start','status'].includes(operation) ||
      (operation === 'start' && req.body.confirm !== true) ||
      (operation === 'status' && !PAYMENT_ID.test(id))) return res.status(400).json({error:'invalid_request'});
  try {
    const sdk = fredaSandbox(env.ANBA_FREDA_TEST_KEY);
    const auth = await fetch(SANDBOX_AUTH,{headers:{authorization,apikey:env.ANBA_FREDA_SUPABASE_ANON},redirect:'error',signal:AbortSignal.timeout(5000)});
    if (!auth.ok) return res.status(401).json({error:'sign_in'});
    const user = await auth.json();
    if (user.id !== env.ANBA_FREDA_SANDBOX_OWNER || !user.email_confirmed_at) return res.status(403).json({error:'not_allowed'});
    const suffix = env.ANBA_FREDA_TEST_RUN || 'pilot1';
    if (!/^[a-z0-9]{4,10}$/.test(suffix)) throw Error('invalid_run');
    const reference = 'ANBA-A4-TEST-' + user.id.replace(/-/g,'').slice(0,22) + '-' + method + '-' + suffix;
    const p = operation === 'start' ? await sdk.start(reference,method) : await sdk.status(id,reference,method);
    return res.status(200).json(p);
  } catch { return res.status(502).json({error:'verification_unavailable'}); }
};
