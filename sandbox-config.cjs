const PROD='pyehdtxtzsfapsgxurkn';
function publishable(key){
 if(/^sb_publishable_[A-Za-z0-9_-]+$/.test(key))return true;
 try{return key.split('.').length===3&&JSON.parse(Buffer.from(key.split('.')[1],'base64url').toString()).role==='anon'}catch{return false}
}
function getSandboxConfig(env=process.env){
 const allowed=env.VERCEL_ENV==='preview'||(!env.VERCEL_ENV&&env.ANBALAKAY_LOCAL_SANDBOX==='1');
 const raw=env.ANBALAKAY_SANDBOX_DB_URL||'';
 const ref=raw.match(/^https:\/\/([a-z0-9]{20})\.supabase\.co$/)?.[1];
 const url=allowed&&ref&&ref!==PROD?raw:'';
 const candidate=env.ANBALAKAY_SANDBOX_DB_PUBLISHABLE_KEY||'';
 const anon=url&&publishable(candidate)?candidate:'';
 const service=anon?env.ANBALAKAY_SANDBOX_DB_SERVICE_ROLE_KEY||'':'';
 const proposed=env.ANBALAKAY_TRANZAK_TEST_KEY||'';
 const key=anon&&/^tk_test_[A-Za-z0-9_-]+$/.test(proposed)?proposed:'';
 return {url,anon,service,key,ready:Boolean(url&&anon&&service&&key),google:!!anon&&env.ANBALAKAY_SANDBOX_GOOGLE==='1'};
}
module.exports={getSandboxConfig};
