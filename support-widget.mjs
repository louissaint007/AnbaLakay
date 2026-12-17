import {topics,topicLabel,looksSensitive} from './support-faq.mjs';

const node=(tag,cls,value)=>{const el=document.createElement(tag);if(cls)el.className=cls;if(value)el.textContent=value;return el};
const button=(label,onClick,cls='support-choice')=>{const el=node('button',cls,label);el.type='button';el.addEventListener('click',onClick);return el};
const link=(label,href)=>{const el=node('a','support-link',label);el.href=href;return el};
const glyph=()=>{const x=document.createElementNS('http://www.w3.org/2000/svg','svg');x.setAttribute('viewBox','0 0 24 24');x.setAttribute('fill','none');x.setAttribute('aria-hidden','true');const p=document.createElementNS(x.namespaceURI,'path');p.setAttribute('d','M20 11.5a7.5 7.5 0 0 1-7.5 7.5H8l-4 2 1-4a7.5 7.5 0 0 1 6.5-11H12.5A7.5 7.5 0 0 1 20 11.5Z M9 12h.01m3.5 0h.01M16 12h.01');p.setAttribute('stroke','currentColor');p.setAttribute('stroke-width','1.7');p.setAttribute('stroke-linecap','round');p.setAttribute('stroke-linejoin','round');x.append(p);return x};

let dbPromise;
const db=()=>dbPromise??=import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.89.0/+esm')
 .then(({createClient})=>createClient(SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY,{auth:{autoRefreshToken:false,detectSessionInUrl:false}}))
 .catch(error=>{dbPromise=null;throw error});
const date=new Intl.DateTimeFormat('fr-HT',{dateStyle:'medium',timeZone:'America/Port-au-Prince'});
const launcher=button('',open,'support-launcher');launcher.append(glyph(),node('span',null,'Aide'));launcher.setAttribute('aria-haspopup','dialog');launcher.setAttribute('aria-controls','anba-support-dialog');
const panel=node('dialog','support-dialog');panel.id='anba-support-dialog';panel.setAttribute('aria-labelledby','support-title');
const header=node('header','support-header');
const brand=node('div','support-brand');brand.append(node('span','support-mark','a.'),node('span',null,'AnbaLakay'));
const close=button('×',()=>panel.close(),'support-close');close.setAttribute('aria-label','Fermer l’assistance');
header.append(brand,close);
const content=node('div','support-panel-body');panel.append(header,content);
document.body.append(launcher,panel);
panel.addEventListener('close',()=>{screen++;launcher.focus();});
let screen=0;
let draft={owner:null,topic:'autre',text:'',id:null};
function open(){if(!panel.open){panel.showModal();home();}}
function view(title,description,back){
 screen++;content.replaceChildren();content.scrollTop=0;
 if(back)content.append(button('‹ Retour',back,'support-back'));
 const heading=node('h2',null,title);heading.id='support-title';heading.tabIndex=-1;content.append(heading);
 if(description)content.append(node('p','support-intro',description));
 heading.focus({preventScroll:true});return screen;
}
function actions(...children){const list=node('div','support-choices');list.append(...children);content.append(list);return list;}
function home(){
 view('Comment peut-on vous aider ?','Choisissez un sujet. Si la réponse ne suffit pas, l’équipe AnbaLakay peut prendre le relais.');
 actions(...Object.entries(topics).filter(([id])=>id!=='autre').map(([id,t])=>button(t.label+' ›',()=>questions(id))),button('Écrire à l’équipe',()=>contact('autre'),'support-primary'),button('Mes demandes',history,'support-secondary'));
}
function questions(id){
 const topic=topics[id];view(topic.label,'Choisissez la question qui correspond à votre situation.',home);
 actions(...topic.questions.map((q,i)=>button(q[0]+' ›',()=>answer(id,i))),button('Autre question sur ce sujet',()=>contact(id),'support-primary'));
}
function answer(id,i){
 const [q,a,href,label]=topics[id].questions[i];view(q,a,()=>questions(id));
 actions(...(href?[link(label,href)]:[]),button('Cette réponse ne suffit pas',()=>contact(id),'support-primary'),button('Voir les autres questions',()=>questions(id),'support-secondary'));
}
async function session(){
 const c=await db();const {data,error}=await c.auth.getSession();
 if(error)throw error;return {c,session:data?.session};
}
function accountNotice(){
 const box=node('div','support-callout');box.append(node('p',null,'Connectez-vous pour envoyer une demande ou lire les réponses de l’équipe.'),link('Se connecter','/connexion.html?retour=assistance'));content.append(box);
}
async function contact(id){
 const token=view('Écrire à l’équipe','Votre message sera transmis à une personne de l’équipe. Vous retrouverez sa réponse dans « Mes demandes ».',()=>id==='autre'?home():questions(id));
 let owner;
 const wait=node('p','support-live','Vérification de la connexion…');wait.setAttribute('role','status');content.append(wait);
 try{
  const {session:active}=await session();if(screen!==token)return;wait.remove();
  if(!active){accountNotice();return;}
  owner=active.user?.id;if(!owner){accountNotice();return;}
 }catch{if(screen!==token)return;wait.textContent='Connexion au service impossible.';actions(button('Réessayer',()=>contact(id),'support-secondary'));return;}
 if(draft.topic!==id||draft.owner!==owner)draft={owner,topic:id,text:'',id:null};
 const form=node('form','support-form');const label=node('label',null,'Votre question');label.htmlFor='support-message';
 const input=node('textarea');input.id='support-message';input.maxLength=1200;input.minLength=5;input.rows=4;input.required=true;input.autocomplete='off';input.value=draft.text;
 const privacy=node('p','support-privacy','Ne partagez pas de PIN, de code reçu par SMS, de mot de passe, de coordonnées bancaires ou d’informations personnelles inutiles.');privacy.id='support-privacy-hint';input.setAttribute('aria-describedby',privacy.id);
 const send=node('button','support-primary','Envoyer la demande');send.type='submit';
 const status=node('p','support-live');status.setAttribute('role','status');
 input.addEventListener('input',()=>{input.setCustomValidity('');if(draft.text!==input.value){draft={owner,topic:id,text:input.value,id:null};}status.textContent='';});
 form.append(label,input,privacy,send,status);content.append(form);
 form.addEventListener('submit',async event=>{
  event.preventDefault();if(send.disabled)return;
  const message=input.value.trim();
  if(message.length<5||looksSensitive(message)){
   input.setCustomValidity(message.length<5?'Décrivez votre question en au moins 5 caractères.':'Retirez les codes ou coordonnées bancaires avant l’envoi.');
   input.reportValidity();
   status.textContent=message.length<5?'Votre message est trop court.':'Retirez toute donnée de sécurité avant l’envoi.';
   return;
  }
  const requestId=draft.id??crypto.randomUUID();draft.id=requestId;
  send.disabled=true;input.readOnly=true;status.textContent='Envoi…';
  try{
   const {c,session:active}=await session();
   if(active?.user?.id!==owner)throw Error('support_auth');
   const {data,error}=await c.rpc('anbalakay_support_submit',{p_topic:id,p_body:message,p_request_id:requestId});
   if(error)throw error;
   if(typeof data!=='string'||!/^[a-f0-9-]{36}$/i.test(data))throw Error('support_unconfirmed');
   if(draft.id===requestId)draft={owner,topic:id,text:'',id:null};
   if(screen!==token)return;
   view('Message envoyé','Votre message a été envoyé à l’équipe AnbaLakay. Retrouvez la réponse ici, dans « Mes demandes ».',home);
   actions(button('Ouvrir Mes demandes',history,'support-primary'));
  }catch(error){
   if(screen!==token)return;
   const m=error?.message||'';
   status.textContent=m==='support_limit'?'Vous avez déjà plusieurs demandes ouvertes ou récentes. Consultez « Mes demandes » avant de réessayer.':
    m==='support_sensitive'?'Retirez toute donnée de sécurité avant l’envoi.':
    m==='support_auth'||error?.code==='42501'?'Votre session a expiré. Reconnectez-vous avant de réessayer.':
    'Impossible de confirmer l’envoi. Votre message n’a pas été effacé ; réessayez.';
   if(m==='support_auth'||error?.code==='42501')status.append(' ',link('Se connecter','/connexion.html?retour=assistance'));
   send.disabled=false;input.readOnly=false;
  }
 });
}
async function history(){
 const token=view('Mes demandes','Seuls votre compte et l’équipe d’assistance peuvent consulter vos demandes.',home);
 const body=node('div','support-history');const status=node('p','support-live','Chargement…');status.setAttribute('role','status');body.append(status);content.append(body);
 try{
  const {c,session:active}=await session();if(screen!==token)return;
  if(!active){body.remove();accountNotice();return;}
  const {data,error}=await c.rpc('anbalakay_support_mine');if(error)throw error;if(screen!==token)return;
  if(!Array.isArray(data))throw Error('bad response');
  body.replaceChildren();
  if(!data.length)body.append(node('p','support-empty','Vous n’avez pas encore de demande.'));
  for(const row of data){
   const card=node('article','support-ticket');const meta=node('div','support-ticket-meta');
   meta.append(node('strong',null,topicLabel(row.topic)),node('span',row.response?'support-badge resolved':'support-badge',row.response?'Répondu':'En attente'));
   card.append(meta,node('p','support-date',date.format(new Date(row.created_at))),node('p','support-message',row.body));
   if(row.response){const box=node('div','support-reply');box.append(node('strong',null,'Équipe AnbaLakay'),node('p','support-message',row.response));card.append(box);}
   body.append(card);
  }
  actions(button('Actualiser',history,'support-secondary'),button('Écrire à l’équipe',()=>contact('autre'),'support-primary'));
 }catch{if(screen!==token)return;status.textContent='Impossible de charger vos demandes.';actions(button('Réessayer',history,'support-secondary'));}
}
if(new URLSearchParams(location.search).get('assistance')==='1')open();
