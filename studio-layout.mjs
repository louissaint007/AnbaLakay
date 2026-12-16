export const fixed = {hero:'Bannière',utility:'Accès rapides',catalog:'Catalogue des impressions',how:'Comment ça marche',zones:'Zones de service',last:'Invitation à commander'};
export const links = {catalog:['Catalogue','#collections'],area:['Zones','#zones'],help:['Aide','legal.html#contact'],orders:['Mes commandes','client.html'],partner:['Devenir partenaire','devenir-partenaire.html']};
export const defaults = () => Object.keys(fixed).map(id=>({id,type:id,visible:true}));
const clean=(s,n)=>typeof s==='string'?s.trim().slice(0,n):'';
export function normalize(input){
 if(!Array.isArray(input)||input.length>24)return defaults();
 const seen=new Set(), out=[];
 for(const b of input){
  if(!b||typeof b!=='object'||typeof b.id!=='string'||seen.has(b.id))continue;
  if(Object.hasOwn(fixed,b.type)&&b.id===b.type){
   out.push({id:b.id,type:b.type,visible:b.type==='catalog'||b.visible!==false});
  }else if(b.type==='text'&&/^block-[a-z0-9-]{1,48}$/.test(b.id)){
   const buttons=(Array.isArray(b.buttons)?b.buttons:[]).slice(0,4).filter(x=>x&&Object.hasOwn(links,x.target)).map(x=>({target:x.target,label:clean(x.label,50)||links[x.target][0]}));
   out.push({id:b.id,type:'text',visible:b.visible!==false,title:clean(b.title,90),body:clean(b.body,450),buttons});
  }else continue;
  seen.add(b.id);
 }
 for(const next of defaults()) if(!seen.has(next.id))out.push(next);
 return out;
}
export function render(root,input){
 const sections=normalize(input);
 root.querySelectorAll('[data-studio-generated]').forEach(n=>n.remove());
 const document=root.ownerDocument;
 for(const b of sections){
  let node;
  if(b.type!=='text'){
   node=root.querySelector('[data-studio-section="'+b.type+'"]');
  }else{
   node=document.createElement('section');
   node.className='studio-public-block wrap';
   node.dataset.studioGenerated='';
   const title=document.createElement('h2'),body=document.createElement('p'),actions=document.createElement('div');
   title.textContent=b.title;body.textContent=b.body;
   if(b.title)node.append(title);if(b.body)node.append(body);
   for(const btn of b.buttons){const a=document.createElement('a');a.className='button dark';a.textContent=btn.label;a.href=links[btn.target][1];actions.append(a)}
   if(actions.children.length)node.append(actions);
  }
  if(node){node.classList.toggle('studio-hidden',!b.visible);root.append(node)}
 }
 root.querySelectorAll('a[href="#comment"],a[href="#zones"]').forEach(a=>{
  const target=root.querySelector(a.getAttribute('href'));
  a.classList.toggle('studio-hidden',!!target?.classList.contains('studio-hidden'));
 });
 root.ownerDocument.querySelectorAll('header a[href="#zones"]').forEach(a=>a.classList.toggle('studio-hidden',root.querySelector('#zones')?.classList.contains('studio-hidden')||false));
}
