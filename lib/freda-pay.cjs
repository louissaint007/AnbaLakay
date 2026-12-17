const API = 'https://api.fredapay.com';
const METHODS = new Set(['moncash', 'natcash']);
const AMOUNT = 25;
const PAYMENT_ID = /^pay_[a-zA-Z0-9_-]{1,100}$/;
const PAYOUT_ID = /^[a-zA-Z0-9_-]{1,100}$/;
const REFERENCE = /^ANBA-A4-TEST-[a-zA-Z0-9_-]{4,45}$/;
function checkoutUrl(value) {
  const u = new URL(value);
  if (u.protocol !== 'https:' || u.port || u.username || u.password ||
      !(u.hostname === 'fredapay.com' || u.hostname.endsWith('.fredapay.com'))) throw Error('checkout_host');
  return u.href;
}
function fredaSandbox(secret, transport = fetch) {
  if (!/^sk_test_[A-Za-z0-9_-]{8,}$/.test(secret || '')) throw Error('sandbox_key_required');
  async function call(path, payload) {
    const response = await transport(API + path, {
      method: payload ? 'POST' : 'GET', redirect: 'error', signal: AbortSignal.timeout(10000),
      headers: { Authorization: 'Bearer ' + secret, ...(payload ? {'Content-Type': 'application/json'} : {}) },
      ...(payload ? {body: JSON.stringify(payload)} : {})
    });
    if (!response.ok) throw Error('provider_http_' + response.status);
    return response.json();
  }
  function payment(p, reference, method, id) {
    if (!PAYMENT_ID.test(p?.id) || (id && p.id !== id) || p.reference !== reference ||
      p.amount !== AMOUNT || p.currency !== 'HTG' || p.method !== method ||
      !['pending', 'succeeded', 'failed'].includes(p.status)) throw Error('payment_mismatch');
    const out = {id: p.id, status: p.status, method, amount: AMOUNT};
    if (p.status === 'pending' && p.checkout_url) out.checkout_url = checkoutUrl(p.checkout_url);
    if (p.status === 'succeeded') {
      const cents = n => typeof n === 'number' && Number.isFinite(n) && n >= 0 ? Math.round(n * 100) : -1;
      if (cents(p.fee) < 0 || cents(p.net_amount) < 0 || cents(p.fee) + cents(p.net_amount) !== AMOUNT * 100) throw Error('settlement_mismatch');
      out.fee = p.fee; out.net_amount = p.net_amount;
    }
    return out;
  }
  function checkArgs(ref, method) {
    if (!REFERENCE.test(ref) || !METHODS.has(method)) throw Error('invalid_payment_parameters');
  }
  return {
    async start(ref, method) {
      checkArgs(ref, method);
      const p = await call('/v1/payments', {amount: AMOUNT, currency:'HTG', reference: ref, method});
      return payment(p, ref, method);
    },
    async status(id, ref, method) {
      checkArgs(ref, method);
      if (!PAYMENT_ID.test(id)) throw Error('invalid_payment');
      return payment(await call('/v1/payments/' + id), ref, method, id);
    },
    async requestPayout({recipient, method, amount, reference}) {
      if (!/^509\d{8}$/.test(recipient) || !METHODS.has(method) || !Number.isInteger(amount) ||
          amount < 1 || amount > 20 || !REFERENCE.test(reference)) throw Error('invalid_test_payout');
      const p = await call('/v1/payouts',{recipient,method,amount,reference});
      if (!PAYOUT_ID.test(p?.id) || p.reference !== reference || p.amount !== amount ||
          p.method !== method || p.status !== 'pending') throw Error('payout_mismatch');
      return {id:p.id, status:p.status};
    },
    async payoutStatus(id, reference, method, amount) {
      if (!PAYOUT_ID.test(id) || !REFERENCE.test(reference) || !METHODS.has(method) ||
          !Number.isInteger(amount) || amount < 1 || amount > 20) throw Error('invalid_payout');
      const p = await call('/v1/payouts/' + id);
      if (p?.id !== id || p.reference !== reference || p.method !== method || p.amount !== amount ||
          !['pending','success','failed'].includes(p.status)) throw Error('payout_mismatch');
      return {id, status:p.status, fee:p.fee, total_debited:p.total_debited};
    }
  };
}
module.exports = {fredaSandbox, AMOUNT, METHODS, PAYMENT_ID};
