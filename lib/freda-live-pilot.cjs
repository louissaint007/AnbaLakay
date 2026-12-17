const ID = /^pay_[A-Za-z0-9_-]{1,100}$/;
const UUID = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
const HOST = 'anbalakay.futurhaiti.com';
const PROJECT = 'https://pyehdtxtzsfapsgxurkn.supabase.co';
const API = 'https://api.fredapay.com';
function config(host, env) {
  if (host !== HOST || env.VERCEL_ENV !== 'production' || env.ANBA_FREDA_LIVE !== 'enabled' ||
      !/^sk_live_[A-Za-z0-9_-]{8,}$/.test(env.ANBA_FREDA_LIVE_KEY || '') ||
      !env.SUPABASE_PUBLISHABLE_KEY || !env.SUPABASE_SERVICE_ROLE_KEY ||
      !UUID.test(env.ANBA_FREDA_LIVE_ORDER || '') || !UUID.test(env.ANBA_FREDA_LIVE_BUYER || '')) return null;
  return {key:env.ANBA_FREDA_LIVE_KEY,anon:env.SUPABASE_PUBLISHABLE_KEY,service:env.SUPABASE_SERVICE_ROLE_KEY,
    order:env.ANBA_FREDA_LIVE_ORDER,buyer:env.ANBA_FREDA_LIVE_BUYER};
}
function walletUrl(value) {
  const u = new URL(value);
  if (u.protocol !== 'https:' || u.port || u.username || u.password ||
    !(u.hostname==='fredapay.com'||u.hostname.endsWith('.fredapay.com')||
      u.hostname==='moncashbutton.digicelgroup.com')) throw Error('redirect_host');
  return u.href;
}
function amountCents(n) {
  if (typeof n !== 'number' || !Number.isFinite(n) || n < 0) return -1;
  const cents=Math.round(n*100);
  return Math.abs(n*100-cents)<1e-7?cents:-1;
}
function evidence(p, reference, amount, id, method='moncash') {
  if (!ID.test(p?.id || '') || (id && p.id !== id) || p.reference !== reference ||
      p.method !== method || p.currency !== 'HTG' || p.amount !== amount ||
      p.mode === 'sandbox' || p.test_mode === true || !['pending','failed','succeeded'].includes(p.status)) throw Error('payment_mismatch');
  if (p.status==='succeeded' && (amountCents(p.fee)<0||amountCents(p.net_amount)<0||
        amountCents(p.fee)+amountCents(p.net_amount)!==amount*100)) throw Error('settlement');
  return p;
}
function api(f, transport=fetch) {
  const headers={Authorization:'Bearer '+f.key,'Content-Type':'application/json'};
  async function call(path, body) {
    const r=await transport(API+path,{headers,method:body?'POST':'GET',...(body?{body:JSON.stringify(body)}:{}),
      redirect:'error',signal:AbortSignal.timeout(9000)});
    if (!r.ok) throw Error('provider_http');
    return r.json();
  }
  const reference='ANBA-LIVE-FREDA-'+f.order;
  return {
    async create(amount,id) {
      const p=evidence(await call('/v1/payments',{amount,currency:'HTG',method:'moncash',reference}),reference,amount,id);
      return {...p,...(p.status==='pending'?{checkout_url:walletUrl(p.checkout_url)}:{})};
    },
    async status(amount,id) {
      if (!ID.test(id)) throw Error('payment_id');
      return evidence(await call('/v1/payments/'+id),reference,amount,id);
    }
  };
}

function ussdConfig(host, env) {
  if(env.ANBA_FREDA_USSD_LIVE!=='enabled'||env.ANBA_FREDA_USSD_ORDER===env.ANBA_FREDA_LIVE_ORDER)return null;
  return config(host,{...env,ANBA_FREDA_LIVE:'enabled',
     ANBA_FREDA_LIVE_ORDER:env.ANBA_FREDA_USSD_ORDER,ANBA_FREDA_LIVE_BUYER:env.ANBA_FREDA_USSD_BUYER});
}
function ussdApi(f, transport=fetch) {
  const reference='ANBA-USSD-FREDA-'+f.order;
  async function request(id,phone) {
    const body=phone?JSON.stringify({amount:50,currency:'HTG',method:'moncash_ussd',reference,phone}):undefined;
    const r=await transport(API+'/v1/payments'+(id?'/'+id:''),{
      method:body?'POST':'GET',headers:{Authorization:'Bearer '+f.key,'Content-Type':'application/json'},
      ...(body?{body}:{}),redirect:'error',signal:AbortSignal.timeout(9000)
    });
    if(!r.ok)throw Error('provider_http');
    return evidence(await r.json(),reference,50,id,'moncash_ussd');
  }
  return {
    create(phone){if(typeof phone!=='string'||!/^509[0-9]{8}$/.test(phone))throw Error('phone'); return request(null,phone);},
    status(id){if(typeof id!=='string'||!ID.test(id))throw Error('payment_id'); return request(id);}
  };
}
module.exports={ussdConfig,ussdApi,config,api,evidence,walletUrl,PROJECT,UUID};
