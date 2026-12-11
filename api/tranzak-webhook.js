const {getSandboxConfig}=require('../sandbox-config.cjs');
const crypto=require('node:crypto');
module.exports=async function(req,res){
 res.setHeader('Cache-Control','no-store');
 if(req.method!=='POST')return res.status(405).end();
 const secret=getSandboxConfig().ready?process.env.ANBALAKAY_TRANZAK_TEST_WEBHOOK_SECRET||'':'';
 if(!secret)return res.status(503).end();
 let chunks=[],size=0;
 try{for await(const chunk of req){size+=chunk.length;if(size>65536)return res.status(413).end();chunks.push(chunk)}}catch{return res.status(400).end()}
 const raw=Buffer.concat(chunks),signature=req.headers['x-tranzak-signature']||'';
 const expected=crypto.createHmac('sha256',secret).update(raw).digest('hex');
 if(!/^[0-9a-f]{64}$/i.test(signature)||!crypto.timingSafeEqual(Buffer.from(expected),Buffer.from(signature.toLowerCase())))return res.status(403).end();
 // Prototype: validates receipt only; no real order is fulfilled.
 return res.status(200).json({received:true});
};
module.exports.config={api:{bodyParser:false}};
