const {getSandboxConfig}=require('../sandbox-config.cjs');
module.exports=(req,res)=>{
 res.setHeader('Cache-Control','no-store');
 res.setHeader('Content-Type','application/javascript; charset=utf-8');
 res.setHeader('X-Content-Type-Options','nosniff');
 if(req.method!=='GET')return res.status(405).end();
 const {url,anon,google}=getSandboxConfig();
 return res.status(200).end('const SUPABASE_URL='+JSON.stringify(url||'https://unconfigured.invalid')+';const SUPABASE_PUBLISHABLE_KEY='+JSON.stringify(anon||'unconfigured')+';globalThis.ANBALAKAY_STAGING_GOOGLE='+JSON.stringify(google)+';');
};
