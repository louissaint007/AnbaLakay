import {createClient} from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.89.0/+esm';
import {normalize,fixed,links} from './studio-layout.mjs';
const get=id=>document.getElementById(id), status=get('status'), frame=get('preview');
const db=createClient(SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY);
let state=[],rev={}, busy=false, dirty=false;
const say=t=>{status.textContent=t};
const normalizeState=()=>normalize(state);
function preview(){frame.contentWindow?.postMessage({kind:'anba-studio-layout',blocks:normalizeState()},location.origin)}
addEventListener('message',e=>{if(e.origin===location.origin&&e.source===frame.contentWindow&&e.data?.kind==='anba-studio-ready')preview()});
frame.addEventListener('load',preview);
function change(){dirty=true;preview()}
function el(tag,text){const n=document.createElement(tag);if(text!=null)n.textContent=text;return n}
function action(text,handler,disabled=false){const n=el('button',text);n.type='button';n.disabled=disabled;n.addEventListener('click',handler);return n}
function field(parent,text,node){const label=el('label',text);label.append(node);parent.append(label)}
function input(parent,label,value,max,save,tag='input'){const n=el(tag);n.maxLength=max;n.value=value;n.oninput=()=>{save(n.value);change()};field(parent,label,n)}
function edit(f,focus){f();change();draw(focus)}
function move(i,to){const id=state[i].id;edit(()=>{const [b]=state.splice(i,1);state.splice(to,0,b)},id)}
function draw(focus){
 const list=get('blocks');list.replaceChildren();
 state.forEach((b,i)=>{
  const li=el('li');li.dataset.id=b.id;
  const head=el('h3',fixed[b.type]||b.title||'Section de texte');head.tabIndex=-1;li.append(head);
  const toolbar=el('div');toolbar.className='studio-actions';toolbar.append(action('Monter',()=>move(i,i-1),i===0),action('Descendre',()=>move(i,i+1),i===state.length-1));
  if(b.type!=='catalog')toolbar.append(action(b.visible?'Masquer':'Afficher',()=>edit(()=>{b.visible=!b.visible},b.id)));
  if(b.type==='text')toolbar.append(action('Supprimer',()=>edit(()=>state.splice(i,1),state[Math.max(0,i-1)]?.id)));
  li.append(toolbar);
  if(b.type==='text'){
   input(li,'Titre',b.title,90,v=>{b.title=v;head.textContent=v||'Section de texte'});
   input(li,'Texte',b.body,450,v=>{b.body=v},'textarea');
   b.buttons.forEach((a,j)=>{
    const row=el('fieldset');row.append(el('legend','Bouton '+(j+1)));
    input(row,'Libellé',a.label,50,v=>{a.label=v});
    const dest=el('select');for(const [id,[label]] of Object.entries(links)){const o=el('option',label);o.value=id;dest.append(o)}
    dest.value=a.target;dest.onchange=()=>{a.target=dest.value;change()};field(row,'Destination',dest);
    row.append(action('Supprimer le bouton',()=>edit(()=>b.buttons.splice(j,1),b.id)));li.append(row);
   });
   li.append(action('+ Ajouter un bouton',()=>edit(()=>b.buttons.push({label:'Voir le catalogue',target:'catalog'}),b.id),b.buttons.length>=4));
  }
  list.append(li);if(b.id===focus)head.focus({preventScroll:true});
 });
 get('add').disabled=state.length>=24;
}
async function write(slot, blocks){
 const current=rev[slot];
 const {data,error}=await db.from('anbalakay_store_layout').update({blocks,revision:current+1,updated_at:new Date().toISOString()}).eq('slot',slot).eq('revision',current).select('revision').maybeSingle();
 if(error)throw error;
 if(!data)throw new Error('Version modifiée ailleurs');
 rev[slot]=data.revision;
}
async function persist(publish){
 if(busy)return;busy=true;get('save').disabled=get('publish').disabled=true;
 const snapshot=normalizeState();
 try {
  await write('draft',snapshot);
  if(publish)await write('published',snapshot);
  dirty=JSON.stringify(snapshot)!==JSON.stringify(normalizeState());
  say(publish?'Accueil publié.':'Brouillon enregistré. La boutique publique n’a pas changé.');
 }catch{say('Impossible de terminer. Une autre session a peut-être modifié cette version. Vérifiez vos changements avant de recharger.')}
 finally{busy=false;get('save').disabled=get('publish').disabled=false}
}
get('save').onclick=()=>persist(false);
get('publish').onclick=()=>{if(confirm('Publier ce brouillon sur l’accueil public ?'))void persist(true)};
get('add').onclick=()=>{if(state.length>=24)return;const id='block-'+crypto.randomUUID();edit(()=>state.push({id,type:'text',title:'',body:'',buttons:[],visible:true}),id)};
const viewport=get('viewport');
function scale(){const w=Number(frame.dataset.width||390);const s=Math.min(1,viewport.clientWidth/w);frame.style.width=w+'px';frame.style.height=Math.ceil(560/s)+'px';frame.style.transform='scale('+s+')'}
new ResizeObserver(scale).observe(viewport);
get('sizes').onclick=e=>{const button=e.target.closest('[data-width]');if(!button)return;get('sizes').querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b===button)));frame.dataset.width=button.dataset.width;scale()};
addEventListener('beforeunload',e=>{if(dirty)e.preventDefault()});
try{
 const {data:{user}}=await db.auth.getUser();
 if(!user){say('Connectez-vous avec votre compte administrateur.');}else{
  const admin=await db.from('anbalakay_admins').select('user_id').eq('user_id',user.id).maybeSingle();
  if(admin.error||!admin.data){say('Accès réservé aux administrateurs.');}else{
   const {data,error}=await db.from('anbalakay_store_layout').select('slot,blocks,revision');
   if(error||data.length!==2)throw new Error('Studio indisponible');
   for(const row of data)rev[row.slot]=row.revision;
   state=normalize(data.find(x=>x.slot==='draft').blocks);
   say('Les changements sont privés jusqu’à leur publication.');
   get('workspace').hidden=false;draw();frame.src='index.html?studio-preview=1';scale();
  }
 }
}catch{say('Le studio est indisponible pour le moment. Aucun changement n’a été publié.')}
