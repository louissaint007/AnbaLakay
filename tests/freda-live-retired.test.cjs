const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
test('old payment URLs cannot start or reopen a transaction',async(t)=>{
  t.mock.method(globalThis,'fetch',async()=>{throw Error('unexpected provider call');});
  for(const path of ['../api/freda-live-a4.js','../api/freda-live-ussd.js']){
    const handler=require(path);
    for(const operation of ['start','status']){
      const result=await handler({method:'POST',headers:{host:'anbalakay.futurhaiti.com'},body:{operation,confirm:true}},
      {setHeader(key,value){assert.equal(key,'Cache-Control');assert.equal(value,'no-store');},
        status(code){assert.equal(code,410);return this;},json(body){return body;}});
      assert.deepEqual(result,{error:'payment_method_removed'});
    }
  }
  for(const p of ['freda-pilote.html','freda-ussd.html']){
    const html=readFileSync(p,'utf8');
    assert.doesNotMatch(html,/<(?:script|form)\b/i);
    assert.match(html,/href="\/client\.html"/);
  }
});