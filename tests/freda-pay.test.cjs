const assert = require('node:assert/strict');
const test = require('node:test');
const {fredaSandbox} = require('../lib/freda-pay.cjs');
const handler = require('../api/freda-a4-sandbox.js');
const ref = 'ANBA-A4-TEST-fictif1';
const p = {id:'pay_test1',reference:ref,amount:25,currency:'HTG',method:'moncash',status:'pending',checkout_url:'https://issuing.fredapay.com/checkout/test'};
const key = 'sk_test_fixture_not_real';
const f = value => fredaSandbox(key, async () => Response.json(value));
test('aucune clé live acceptée',()=>assert.throws(()=>fredaSandbox('sk_live_fixture_not_real'),/sandbox_key/));
test('création : 25 HTG, méthode et référence fixe; aucune donnée client',async()=>{
  const s=fredaSandbox(key,async(url,opts)=>{
    assert.equal(url,'https://api.fredapay.com/v1/payments'); assert.equal(opts.redirect,'error');
    assert.deepEqual(JSON.parse(opts.body),{amount:25,currency:'HTG',method:'moncash',reference:ref});
    return Response.json(p);
  });
  assert.equal((await s.start(ref,'moncash')).checkout_url,p.checkout_url);
});
test('NatCash utilise un portefeuille distinct',async()=>assert.equal((await f({...p,method:'natcash'}).start(ref,'natcash')).method,'natcash'));
test('la confirmation vient du statut distant et rapproche frais/net',async()=>{
  const confirmed={...p,status:'succeeded',fee:1,net_amount:24};
  assert.equal((await f(confirmed).status(p.id,ref,'moncash')).status,'succeeded');
  await assert.rejects(f({...confirmed,net_amount:25}).status(p.id,ref,'moncash'),/settlement/);
});
test('une autre commande, méthode, devise ou somme ne confirme rien',async()=>{
  for (const delta of [{id:'pay_other'},{reference:ref+'2'},{method:'natcash'},{currency:'USD'},{amount:24}])
    await assert.rejects(f({...p,...delta}).status(p.id,ref,'moncash'),/mismatch/);
});
test('redirections hors domaine ou non-HTTPS refusées',async()=>{
  for (const url of ['http://fredapay.com/','https://fredapay.com.example.org/','https://example.org/'])
    await assert.rejects(f({...p,checkout_url:url}).start(ref,'moncash'),/checkout_host/);
});
test('un retrait en attente n’est pas un retrait reçu',async()=>{
  const data={id:'po_test42',reference:ref,method:'moncash',amount:20,status:'pending'};
  assert.equal((await f(data).requestPayout({reference:ref,method:'moncash',amount:20,recipient:'50900000000'})).status,'pending');
  assert.equal((await f({...data,status:'success',fee:1,total_debited:21}).payoutStatus(data.id,ref,'moncash',20)).status,'success');
  await assert.rejects(f(data).requestPayout({reference:ref,method:'moncash',amount:21,recipient:'50900000000'}),/invalid_test/);
});
test('endpoint absent en production et protégé en preview', async()=>{
  const names=['VERCEL_ENV','ANBA_FREDA_SANDBOX','ANBA_FREDA_SANDBOX_OWNER','ANBA_FREDA_SUPABASE_ANON','ANBA_FREDA_TEST_KEY'];
  const env=Object.fromEntries(names.map(k=>[k,process.env[k]]));
  const hit=async(req)=>{
    let result; const res={setHeader(){},status(code){result=code;return this},json(){return result}};
    return handler(req,res);
  };
  const fetchBefore=global.fetch;
  try {
    Object.assign(process.env,{VERCEL_ENV:'production',ANBA_FREDA_SANDBOX:'1',ANBA_FREDA_SANDBOX_OWNER:'test-owner',ANBA_FREDA_SUPABASE_ANON:'test-pub',ANBA_FREDA_TEST_KEY:key});
    assert.equal(await hit({method:'POST'}),404);
    process.env.VERCEL_ENV='preview';
    assert.equal(await hit({method:'POST',headers:{}}),401);
    const req={method:'POST',headers:{authorization:'Bearer fixture'},body:{operation:'start',method:'moncash',confirm:true}};
    global.fetch=async url=>{
      assert.match(url,/^https:\/\/yleljcpiebcwuxbwgoit\.supabase\.co\/auth\/v1\/user$/);
      return Response.json({id:'other-user',email_confirmed_at:'2026-12-16'});
    };
    assert.equal(await hit(req),403);
    assert.equal(await hit({...req,body:{...req.body,confirm:false}}),400);
  } finally {
    global.fetch=fetchBefore;
    for(const k of names) if(env[k]===undefined) delete process.env[k]; else process.env[k]=env[k];
  }
});
