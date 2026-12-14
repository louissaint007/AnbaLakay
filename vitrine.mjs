export const baseline=[{slug:'impression',label:'Impression',active:true,sort_order:0}];
const validSlug=/^[a-z][a-z0-9-]{1,39}$/;
const blocked=new Set(['nourriture','patisserie']);
const pathRE=/^[0-9a-f-]{36}\/[0-9a-f-]{36}\.(jpg|png|webp)$/;
const types={'image/jpeg':'jpg','image/png':'png','image/webp':'webp'};
const bucket='anbalakay-banner';
const node=(tag,txt)=>{const el=document.createElement(tag);if(txt)el.textContent=txt;return el};
export const toSlug=label=>String(label||'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,40).replace(/-+$/,'');
const headers=()=>({apikey:SUPABASE_PUBLISHABLE_KEY});
const sort=(a,b)=>a.sort_order-b.sort_order||a.slug.localeCompare(b.slug);
export const servicesFrom=rows=>Array.isArray(rows)?rows.filter(x=>x.active===true&&validSlug.test(x.slug)&&!blocked.has(x.slug)&&typeof x.label==='string'&&x.label.length<=80).sort(sort):baseline;
export const featuredFirst=rows=>[...rows].sort((a,b)=>Number(!!b.featured&&!b.example)-Number(!!a.featured&&!a.example));
export async function loadServices(){
 try{
  const res=await fetch(SUPABASE_URL+'/rest/v1/anbalakay_services?select=slug,label,active,sort_order&active=eq.true&order=sort_order.asc,slug.asc',{headers:headers()});
  if(!res.ok)throw Error();
  const services=servicesFrom(await res.json());return services.length?services:baseline;
 }catch{return baseline;}
}
export function fillServiceForms(rows){
 for(const f of document.querySelectorAll('form')){
  const control=f.elements.service_type;if(!control||!f.elements.customization_type)continue;
  const old=control.value;
  control.replaceChildren(...rows.map(x=>new Option(x.label,x.slug)));
  if(rows.some(x=>x.slug===old))control.value=old;
  control.dispatchEvent(new Event('change'));
 }
}
export async function showPublicBanner(){
 try{
  const res=await fetch(SUPABASE_URL+'/rest/v1/anbalakay_vitrine?select=banner_path,banner_alt&id=eq.1',{headers:headers()});
  if(!res.ok)return;
  const data=await res.json();
  const row=data[0],host=document.querySelector('.hero-art');
  if(!host||!row||!pathRE.test(row.banner_path||'')||!row.banner_alt)return;
  const signed=await fetch(SUPABASE_URL+'/storage/v1/object/sign/'+bucket+'/'+row.banner_path,{method:'POST',
    headers:{...headers(),'Content-Type':'application/json'},body:JSON.stringify({expiresIn:300})});
  if(!signed.ok)return;
  const {signedURL}=await signed.json();
  if(typeof signedURL!=='string'||!signedURL.startsWith('/object/sign/'+bucket+'/'+row.banner_path+'?'))return;
  const img=node('img');img.alt=row.banner_alt;
  img.style.cssText='position:absolute;inset:0;width:100%;height:100%;object-fit:cover;pointer-events:none';
  img.addEventListener('load',()=>{
   if(!host.querySelector('[data-vitrine-banner]')){img.dataset.vitrineBanner='true';host.prepend(img);}
  },{once:true});img.src=SUPABASE_URL+'/storage/v1'+signedURL;
 }catch{/* Keep built-in banner when the setting is unavailable. */}
}
function formField(f,n,title,type='text',attrs={}){
 const label=node('label',title);const control=type==='select'?node('select'):node('input');control.name=n;
 if(type!=='select')control.type=type;
 for(const [key,value] of Object.entries(attrs))control[key]=value;
 label.append(control);f.append(label);return control;
}
const button=(caption,type='button')=>{const b=node('button',caption);b.type=type;b.className='row-button';return b};
const message=(result)=>{if(result.error)throw Error('Écriture refusée.');return result.data};
export function installVitrineAdmin({client,user,notice}){
 const productForm=document.querySelector('#product-form'),host=productForm?.closest('section')||productForm?.parentElement;
 if(!host||document.querySelector('#gestion-vitrine'))return;
 const panel=node('section');panel.id='gestion-vitrine';panel.className=host.className;
 panel.append(node('h2','Vitrine publique'),node('p','Configurez la bannière, les services et les produits mis en avant.'));
 const state=node('p');state.setAttribute('role','status');panel.append(state);
 const report=text=>{state.textContent=text;notice?.(text);};
 const banner=node('form');banner.className='form-grid';banner.hidden=true;banner.style.display='none';banner.append(node('h3','Bannière'));
 const file=formField(banner,'file','Image JPG, PNG ou WebP (5 Mo maximum)','file',{accept:'image/jpeg,image/png,image/webp',required:true});
 const alt=formField(banner,'alt','Description accessible de la bannière','text',{required:true,minLength:2,maxLength:160});
 banner.append(button('Enregistrer la bannière','submit'));
 const remove=button('Revenir à la bannière par défaut');banner.append(remove);panel.append(banner);
 const service=node('form');service.className='form-grid';service.hidden=true;service.style.display='none';service.append(node('h3','Ouvrir un service'));
 const name=formField(service,'label','Nom du service','text',{required:true,minLength:2,maxLength:80});
 const rank=formField(service,'sort','Ordre d’affichage','number',{min:0,max:999,value:'100',required:true});
 const toggle=formField(service,'active','Activer dans la vitrine','checkbox');
 service.append(button('Ajouter le service','submit'));panel.append(service);
 const list=node('div');panel.append(list,node('h3','Produits en vedette'));
 const products=node('div');panel.append(products);const slot=document.querySelector("[data-vitrine-host]");if(slot)slot.append(panel);else host.before(panel);
 let configured=false;
 const guarded=async(b,fn)=>{if(!configured)return;b.disabled=true;try{await fn();}catch{report('Impossible d’enregistrer. Vérifiez votre rôle et la migration de la vitrine.');}finally{b.disabled=false}};
 async function refresh(){
  try{
    const [ss,pp,vv]=await Promise.all([
      client.from('anbalakay_services').select('slug,label,active,sort_order').order('sort_order'),
      client.from('anbalakay_products').select('id,name,is_published,is_example,featured,service_type,display_order').eq('is_example',false).order('display_order').limit(200),
      client.from('anbalakay_vitrine').select('id').eq('id',1).maybeSingle()
    ]);
    if(!message(vv)?.id)throw Error('Migration manquante');
    const services=message(ss);message(pp);configured=true;banner.hidden=false;service.hidden=false;banner.style.removeProperty('display');service.style.removeProperty('display');const ready=new Set(servicesFrom(services).map(x=>x.slug));
    fillServiceForms(servicesFrom(services));
    list.replaceChildren(...services.map(x=>{
     const row=node('div');row.className='row';
     const label=node('span',x.label+' · '+(x.active?'Actif':'Masqué'));row.append(label);
     if(x.slug!=='impression'&&!blocked.has(x.slug)){
      const b=button(x.active?'Masquer le service':'Activer le service');row.append(b);
      b.onclick=()=>void guarded(b,async()=>{message(await client.from('anbalakay_services').update({active:!x.active}).eq('slug',x.slug).select('slug').single());await refresh();report('Service mis à jour.');});
     }
     return row;
    }));
    const visible=message(pp);
    products.replaceChildren(...(visible.length?visible.map(x=>{
     const row=node('div');row.className='row';row.append(node('span',x.name));
     const form=node('form'),order=formField(form,'displayOrder','Ordre : '+x.name,'number',{min:0,max:9999,value:String(x.display_order||0),required:true});
     const save=button('Enregistrer l’ordre','submit');form.append(save);row.append(form);
     form.onsubmit=e=>{e.preventDefault();void guarded(save,async()=>{
       const value=Number(order.value);if(!Number.isInteger(value)||value<0||value>9999)throw Error();
       message(await client.from('anbalakay_products').update({display_order:value}).eq('id',x.id).select('id').single());
       await refresh();report('Ordre enregistré.');
     });};
     if(x.is_published&&ready.has(x.service_type)){
       const b=button(x.featured?'Retirer de la vedette':'Mettre en vedette');row.append(b);
       b.onclick=()=>void guarded(b,async()=>{message(await client.from('anbalakay_products').update({featured:!x.featured}).eq('id',x.id).select('id').single());await refresh();report('Mise en avant enregistrée.');});
     }
     return row;
    }):[node('p','Publiez un produit réel dans un service actif avant de le mettre en avant.')]));
  }catch{configured=false;banner.hidden=true;service.hidden=true;banner.style.display='none';service.style.display='none';list.replaceChildren();products.replaceChildren();report('Les réglages de la vitrine sont indisponibles. Le catalogue existant reste utilisable.');}
 }
 banner.onsubmit=e=>{e.preventDefault();const b=e.submitter;void guarded(b,async()=>{
  const selected=file.files[0];const description=alt.value.trim();
  if(!selected||!types[selected.type]||selected.size<1||selected.size>5242880||description.length<2)throw Error();
  const path=user.id+'/'+crypto.randomUUID()+'.'+types[selected.type];
  message(await client.storage.from(bucket).upload(path,selected,{contentType:selected.type,upsert:false}));
  message(await client.from('anbalakay_vitrine').update({banner_path:path,banner_alt:description}).eq('id',1).select('id').single());
  banner.reset();report('Bannière enregistrée.');
 });};
 remove.onclick=()=>void guarded(remove,async()=>{
  message(await client.from('anbalakay_vitrine').update({banner_path:null,banner_alt:null}).eq('id',1).select('id').single());
  report('Bannière par défaut rétablie.');
 });
 service.onsubmit=e=>{e.preventDefault();const b=e.submitter;void guarded(b,async()=>{
  const label=name.value.trim(),slug=toSlug(label);
  if(!validSlug.test(slug)||blocked.has(slug)||label.length<2)throw Error();
  message(await client.from('anbalakay_services').insert({slug,label,active:toggle.checked,sort_order:Number(rank.value)}).select('slug').single());
  service.reset();await refresh();report('Service ajouté.');
 });};
 void refresh();
 return refresh;
}
