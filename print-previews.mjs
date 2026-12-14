const table='anbalakay_print_previews',bucket='anbalakay-print-previews';
const maxPNG=10*1024*1024;
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const variants={cup:['25','40'],mug:['mug'],frame:['frame']};
const fields='id,user_id,product_id,kind,name,settings,ready,created_at';
function failure(message,code){return Object.assign(new Error(message),{code});}
const hasId=id=>typeof id==='string'&&UUID.test(id);
const prefix=(owner,id)=>owner+'/'+id+'/';
export function makePrintPreviews(client){
 const files=()=>client.storage.from(bucket);
 async function user(){
  const {data,error}=await client.auth.getUser();
  if(!data?.user || error || data.user.is_anonymous || !hasId(data.user.id))throw failure('Connectez-vous pour enregistrer ou ouvrir un aperçu.','auth_required');
  return data.user;
 }
 async function removeFor(owner,id){
  const base=prefix(owner,id);
  const gone=await files().remove([base+'source.png',base+'preview.png']);
  if(gone.error)throw failure('Impossible de supprimer les images pour le moment.');
  const row=await client.from(table).delete().eq('id',id).eq('user_id',owner);
  if(row.error)throw failure('Impossible de retirer cet aperçu pour le moment.');
 }
 return {
  async save({productId,kind,name,source,preview,settings}){
   const {id:owner}=await user();
   const validBlob=b=>b instanceof Blob&&b.type==='image/png'&&b.size>0&&b.size<=maxPNG;
   if(!validBlob(source)||!validBlob(preview))throw failure('L’image ou l’aperçu dépasse 10 Mo. Essayez avec une image plus légère.');
   if(!Object.hasOwn(variants,kind)||!variants[kind].includes(String(settings?.variant)))throw failure('Ce support ne peut pas être enregistré pour le moment.');
   const cleanName=String(name??'').trim().slice(0,140);
   if(!cleanName)throw failure('Impossible d’identifier ce modèle.');
   const number=(v,fallback)=>Number.isFinite(Number(v))&&v!=null?Number(v):fallback;
   const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
   const quantity=Number(settings.quantity);
   const safe={
    variant:String(settings.variant),
    position:{x:clamp(number(settings.position?.x,50),-100,200),y:clamp(number(settings.position?.y,50),-100,200)},
    size:clamp(number(settings.size,100),1,1000),
    quantity:Number.isInteger(quantity)&&quantity>=1&&quantity<=100000?quantity:null
   };
   const begin=await client.rpc('anbalakay_begin_print_preview',{p_product_id:hasId(productId)?productId:null,p_kind:kind,p_name:cleanName,p_settings:safe});
   if(begin.error||!hasId(begin.data)){
    if(begin.error?.message?.includes('30 aperçus'))throw failure('Vous avez 30 aperçus. Supprimez-en un dans Mon espace avant d’en ajouter un autre.');
    throw failure('Impossible d’enregistrer cet aperçu pour le moment.');
   }
   const id=begin.data, base=prefix(owner,id), opts={contentType:'image/png',cacheControl:'0',upsert:false};
   try{
    const results=await Promise.allSettled([files().upload(base+'source.png',source,opts),files().upload(base+'preview.png',preview,opts)]);
    if(results.some(x=>x.status!=='fulfilled'||x.value.error))throw Error('upload');
   }catch{
    await removeFor(owner,id).catch(()=>{});
    throw failure('Les images n’ont pas été enregistrées. Réessayez lorsque votre connexion est stable.');
   }
   try{
    const finish=await client.rpc('anbalakay_finish_print_preview',{p_id:id});
    if(finish.error||finish.data!==true)throw Error('finish');
   }catch{
    // A lost response can mean the server has already committed. Do not remove the files.
    throw failure('L’enregistrement n’a pas pu être confirmé. Vérifiez Mon espace avant de réessayer.');
   }
   return {id};
  },
  async list(){
   const {id:owner}=await user();
   const {data,error}=await client.from(table).select(fields).eq('user_id',owner).order('created_at',{ascending:false}).limit(30);
   if(error||!Array.isArray(data))throw failure('Impossible de charger les aperçus. Réessayez dans un instant.');
   const safe=data.filter(x=>hasId(x.id)&&x.user_id===owner), ready=safe.filter(x=>x.ready);
   let urls=new Map();
   if(ready.length){
    const signed=await files().createSignedUrls(ready.map(x=>prefix(owner,x.id)+'preview.png'),300).catch(()=>null);
    urls=new Map((signed?.data||[]).filter(x=>x.path&&x.signedUrl).map(x=>[x.path,x.signedUrl]));
   }
   return safe.map(x=>({...x,url:urls.get(prefix(owner,x.id)+'preview.png')||null}));
  },
  async get(id){
   if(!hasId(id))throw failure('Cet aperçu est introuvable.');
   const {id:owner}=await user();
   const row=await client.from(table).select(fields).eq('id',id).eq('user_id',owner).eq('ready',true).maybeSingle();
   if(row.error||!row.data||row.data.user_id!==owner)throw failure('Cet aperçu est introuvable dans ce compte.');
   const src=await files().download(prefix(owner,id)+'source.png');
   if(src.error||!(src.data instanceof Blob)||src.data.size<1||src.data.size>maxPNG)throw failure('Impossible d’ouvrir le fichier. Réessayez dans un instant.');
   return {...row.data,source:src.data};
  },
  async remove(id){
   if(!hasId(id))throw failure('Cet aperçu est introuvable.');
   const {id:owner}=await user();
   await removeFor(owner,id);
  }
 };
}
