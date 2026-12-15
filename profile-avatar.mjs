const files='anbalakay-profile-photos';
const key=user=>user.id+'/avatar.png';
const initials=user=>Array.from((user?.user_metadata?.full_name||user?.email||'A').trim())[0]?.toUpperCase()||'A';
const targets=()=>[...document.querySelectorAll('.account-avatar,[data-profile-avatar]')];
const entries=new WeakMap();
const limit=524288;
let generation=0;

function style(){
 if(document.querySelector('#av-profile-css'))return;
 const css=document.createElement('link');css.id='av-profile-css';css.rel='stylesheet';css.href=new URL('./profile-avatar.css',import.meta.url);document.head.append(css);
}
function paint(target,blob,value,stamp){
 const old=entries.get(target);if(old?.url)URL.revokeObjectURL(old.url);
 entries.set(target,{stamp});target.textContent=target.dataset.photoInitial||value;
 if(!blob)return;
 const url=URL.createObjectURL(blob),image=document.createElement('img');
 image.src=url;image.alt='';image.decoding='async';image.style.cssText='width:100%;height:100%;border-radius:50%;object-fit:cover';image.className='anba-avatar-image';
 entries.set(target,{stamp,url});
 image.addEventListener('error',()=>{if(entries.get(target)?.url!==url)return;URL.revokeObjectURL(url);entries.set(target,{stamp});target.textContent=target.dataset.photoInitial||value;},{once:true});
 target.replaceChildren(image);
}
export function setAvatarInitial(value){
 for(const target of targets()){
  target.dataset.photoInitial=String(value??'');
  if(!target.querySelector('img'))target.textContent=value;
 }
}
function show(user,blob){
 const stamp=++generation;
 for(const target of targets()){
  target.setAttribute('aria-hidden','true');paint(target,blob,initials(user),stamp);
 }
}
export function clearProfileAvatar(){++generation;for(const target of targets()){const current=entries.get(target);if(current?.url)URL.revokeObjectURL(current.url);entries.delete(target);target.replaceChildren();}}
export async function mountProfileAvatar(client,user){
 if(!user?.id)return false;
 style();const stamp=++generation;
 const nodes=targets();
 for(const node of nodes)node.setAttribute('aria-hidden','true');
 let blob=null;
 try{
  const result=await client.storage.from(files).download(key(user),{}, {cache:'no-store'});
  if(!result.error&&result.data instanceof Blob&&result.data.type==='image/png'&&result.data.size>0&&result.data.size<=limit)blob=result.data;
 }catch{}
 if(stamp!==generation)return false;
 for(const node of nodes)paint(node,blob,initials(user),stamp);
 return !!blob;
}
async function prepare(file){
 if(!['image/jpeg','image/png','image/webp'].includes(file.type)||!file.size||file.size>5*1024*1024)throw Error('invalid');
 const image=await createImageBitmap(file);
 try{
  const side=Math.min(image.width,image.height);
  if(!side||image.width>10000||image.height>10000||image.width*image.height>36000000)throw Error('invalid');
  const canvas=document.createElement('canvas');canvas.width=320;canvas.height=320;
  const ctx=canvas.getContext('2d');
  ctx.drawImage(image,(image.width-side)/2,(image.height-side)/2,side,side,0,0,320,320);
  const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
  if(!blob||blob.size>limit)throw Error('invalid');
  return blob;
 }finally{image.close();}
}
export async function installPhotoSettings(client,user){
 if(!client?.storage?.from)return;
 const form=document.querySelector('#profile-photo-form');if(!form){void mountProfileAvatar(client,user);return;}
 const status=document.querySelector('#profile-photo-status'),remove=form.querySelector('[data-remove-photo]'),save=form.querySelector('[type=submit]');
 const input=form.elements.profile_photo,bucket=client.storage.from(files);let busy=false;
 const lock=()=>{busy=true;save.disabled=input.disabled=remove.disabled=true;};
 const unlock=()=>{busy=false;save.disabled=input.disabled=remove.disabled=false;};
 form.onsubmit=async event=>{
  event.preventDefault();
  if(busy||!input.files[0])return;
  lock();status.textContent='Préparation de votre photo…';
  try{
   const blob=await prepare(input.files[0]);
   const result=await bucket.upload(key(user),blob,{upsert:true,contentType:'image/png',cacheControl:'0'});
   if(result.error)throw Error('upload');show(user,blob);form.reset();remove.hidden=false;status.textContent='Photo de profil enregistrée.';
  }catch(e){status.textContent=e.message==='upload'?'La photo n’a pas pu être enregistrée. Réessayez.':'Choisissez une image lisible au format JPG, PNG ou WebP, de 5 Mo maximum.';}
  finally{unlock();}
 };
 remove.onclick=async()=>{
  if(busy)return;lock();
  try{const result=await bucket.remove([key(user)]);if(result.error)throw result.error;show(user,null);remove.hidden=true;status.textContent='Photo de profil retirée.';}
  catch{status.textContent='Impossible de retirer la photo. Réessayez.';}finally{unlock();}
 };
 const hasPhoto=await mountProfileAvatar(client,user);if(!busy&&hasPhoto)remove.hidden=false;
}
