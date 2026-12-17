const edge='https://pyehdtxtzsfapsgxurkn.supabase.co/functions/v1/anba-a4-prepay';
module.exports=async (req,res)=>{
 res.setHeader('Cache-Control','no-store');
 if(process.env.VERCEL_ENV!=='production'||!['anbalakay.futurhaiti.com','anbalakay.vercel.app'].includes(req.headers.host))
  return res.status(404).json({error:'unavailable'});
 if(req.method!=='POST')return res.status(405).json({error:'method_not_allowed'});
 const authorization=req.headers.authorization;
 if(typeof authorization!=='string'||!/^Bearer \S{1,8192}$/i.test(authorization))return res.status(401).json({error:'sign_in'});
 const {operation,order_id,confirm,method}=req.body||{};
 if(!['start','status'].includes(operation)||typeof order_id!=='string'||order_id.length!==36||
    (operation==='start'&&confirm!==true)||(method!==undefined&&(operation!=='start'||!['moncash','natcash'].includes(method))))return res.status(400).json({error:'invalid_request'});
 try{
  const r=await fetch(edge,{method:'POST',headers:{Authorization:authorization,'Content-Type':'application/json'},
   body:JSON.stringify({operation,order_id,confirm:operation==='start',...(method?{method}:{})}),redirect:'error',signal:AbortSignal.timeout(35000)});
  return res.status(r.status).json(await r.json());
 }catch{return res.status(502).json({error:'verification_unavailable'});}
};
