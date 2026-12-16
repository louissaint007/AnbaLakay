import {mountProfileAvatar} from './profile-avatar.mjs?v=1';
import {createClient} from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.89.0/+esm';
const c=createClient(SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY);
const $=id=>document.getElementById(id),qs=new URLSearchParams(location.search),role=qs.get('role')==='seller'?'seller':'buyer';
const id=/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(qs.get('commande')||'')?qs.get('commande'):null;
const {data}=await c.auth.getUser();
if(!data?.user){location.replace('connexion.html?retour='+(role==='seller'?'vendeur':'commandes'));throw Error('auth');}
void mountProfileAvatar(c,data.user);
if(role==='seller')$('chat-back').href='partner.html#commandes-entreprise';
const say=s=>$('chat-status').textContent=s;
const call=async(p_action,extra={})=>{
 const r=await c.rpc('anbalakay_order_chat',{p_role:role,p_action,...(id?{p_order_id:id}:{}),...extra});
 if(r.error)throw Error('chat');
 return r.data;
};
const link=o=>'messages-commande.html?role='+role+'&commande='+encodeURIComponent(o);
const node=(tag,value)=>{const e=document.createElement(tag);e.textContent=value;return e;};
if(!id){
 try{
  const list=await call('inbox');say(list?.length?'Choisissez une commande.':'Aucune discussion disponible pour le moment.');
  $('chat-inbox').replaceChildren(...(list||[]).map(x=>{const a=node('a','');a.href=link(x.order_id);a.append(node('span',x.label));if(x.unread){const badge=node('span',x.unread+(x.unread===1?' non lu':' non lus'));badge.className='chat-inbox-unread';a.append(badge);}return a}));
 }catch{say('Impossible de charger les discussions.');}
}else{
 let busy=false,earliest=null,pending=null;
 const old=$('chat-older'),thread=$('chat-thread'),messages=$('chat-list'),form=$('chat-compose'),edit=$('chat-text');
 const history=messages.closest('.chat-history'),empty=$('chat-empty');
 const render=m=>{
  const li=node('li','');if(m.mine)li.className='chat-mine';
  const date=new Date(m.sent_at);li.append(node('small',(m.mine?'Vous':m.side==='seller'?'Entreprise':'Client')+' · '+date.toLocaleString('fr-HT')),node('p',m.body));
  if(m.reply_requested)li.append(node('strong','Le vendeur attend une réponse.'));
  return li;
 };
 async function load(before){
  if(busy)return;busy=true;old.disabled=true;
  try{
   const d=await call('thread',before?{p_cursor:before}:{});
   $('chat-order').textContent=d.label;thread.hidden=false;
   const rows=d.messages||[],els=rows.map(render);
   const previousHeight=history.scrollHeight;
   const nearEnd=history.scrollHeight-history.clientHeight-history.scrollTop<65;
   if(before)messages.prepend(...els);else messages.replaceChildren(...els);
   empty.hidden=messages.children.length!==0;
   if(before)history.scrollTop+=history.scrollHeight-previousHeight;
   else if(nearEnd)history.scrollTop=history.scrollHeight;
   if(rows.length)earliest=rows[0].id;old.hidden=rows.length<50;
   if(!before&&rows.length)try{await call('read',{p_cursor:rows.at(-1).id});}catch{}
   say(!rows.length&&before?'Aucun message plus ancien.':'');
  }catch{say('Discussion indisponible. Réessayez depuis vos commandes.');}
  finally{busy=false;old.disabled=false;}
 }
 if(role==='seller')$('chat-reply').hidden=false;
 form.onsubmit=async(e)=>{
  e.preventDefault();if(busy)return;const body=edit.value.trim();if(!body)return;
  const reply=$('chat-reply').querySelector('input').checked;
  if(!pending||pending.body!==body||pending.reply!==reply)pending={body,reply,key:crypto.randomUUID()};
  const submit=form.querySelector('button');submit.disabled=true;busy=true;
  try{await call('send',{p_text:body,p_reply:reply,p_request_id:pending.key});edit.value='';$('chat-reply').querySelector('input').checked=false;pending=null;busy=false;await load();}
  catch{say('Envoi non confirmé. Vous pouvez réessayer sans créer de doublon.');}
  finally{busy=false;submit.disabled=false;}
 };
 old.onclick=()=>load(earliest);
 $('chat-refresh').onclick=()=>load();
 await load();
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)void load();});
}
