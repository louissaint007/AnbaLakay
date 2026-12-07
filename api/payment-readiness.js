// Retourne uniquement la présence de la configuration, jamais les valeurs.
module.exports=async function(req,res){
 res.setHeader('Cache-Control','no-store');
 if(req.method!=='GET')return res.status(405).end();
 const token=(req.headers.authorization||'').replace(/^Bearer\s+/i,''),url=process.env.SUPABASE_URL,apiKey=process.env.SUPABASE_PUBLISHABLE_KEY;
 if(!token)return res.status(401).end();
 if(url!=='https://pyehdtxtzsfapsgxurkn.supabase.co'||!apiKey)return res.status(503).end();
 try{
  const auth=await fetch(url+'/auth/v1/user',{headers:{apikey:apiKey,Authorization:'Bearer '+token}});
  if(!auth.ok)return res.status(401).end();
  const user=await auth.json();
  const roles=await fetch(url+'/rest/v1/anbalakay_admins?select=user_id&user_id=eq.'+encodeURIComponent(user.id),{headers:{apikey:apiKey,Authorization:'Bearer '+token}});
  if(!roles.ok||!(await roles.json()).length)return res.status(403).end();
  return res.status(200).json({sandbox_key:!!process.env.TRANZAK_TEST_KEY?.startsWith('tk_test_'),database_server_key:!!process.env.SUPABASE_SERVICE_ROLE_KEY,webhook_secret:!!process.env.TRANZAK_WEBHOOK_SECRET});
 }catch{return res.status(502).end()}
};

