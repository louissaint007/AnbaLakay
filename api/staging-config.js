const {getSandboxConfig}=require('../sandbox-config.cjs');
const testBrowserDefaults={
 url:'https://yleljcpiebcwuxbwgoit.supabase.co',
 anon:'sb_publishable_CZvZ6Rood8oq_pNNtzf77w_nzjwPlLR',
};
module.exports=(req,res)=>{
 res.setHeader('Cache-Control','no-store');
 res.setHeader('Content-Type','application/javascript; charset=utf-8');
 res.setHeader('X-Content-Type-Options','nosniff');
 if(req.method!=='GET')return res.status(405).end();
 let {url,anon,google}=getSandboxConfig();
 // The only built-in values are the public browser credentials of the dedicated sandbox.
 // Production never falls back. Partial or invalid operator configuration also fails closed.
 if(process.env.VERCEL_ENV==='preview'&&!process.env.ANBALAKAY_SANDBOX_DB_URL&&!process.env.ANBALAKAY_SANDBOX_DB_PUBLISHABLE_KEY){
  ({url,anon}=testBrowserDefaults);
  google=false;
 }
 return res.status(200).end('const SUPABASE_URL='+JSON.stringify(url||'https://unconfigured.invalid')+';const SUPABASE_PUBLISHABLE_KEY='+JSON.stringify(anon||'unconfigured')+';globalThis.ANBALAKAY_STAGING_GOOGLE='+JSON.stringify(google)+';');
};
