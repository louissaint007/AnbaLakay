import {createClient} from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.89.0/+esm';
import {topicLabel,looksSensitive} from './support-faq.mjs';
const c=createClient(SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY);
const $=id=>document.getElementById(id);
const out=$('support-admin-list'),status=$('support-admin-status'),refresh=$('support-admin-refresh'),tools=$('support-admin-tools'),summary=$('support-admin-summary');
const date=new Intl.DateTimeFormat('fr-HT',{dateStyle:'medium',timeStyle:'short',timeZone:'America/Port-au-Prince'});
const el=(tag,cls,txt)=>{const a=document.createElement(tag);if(cls)a.className=cls;if(txt)a.textContent=txt;return a;};
const authError=e=>e?.code==='42501'||e?.message==='support_admin';
function accessDenied(){tools.hidden=true;out.replaceChildren();status.textContent='Accès réservé aux administrateurs.';const login=el('a','support-link','Se connecter');login.href='/connexion.html?retour=gestion';out.append(login);}
function ticket(row){
 const card=el('article','support-ticket'),meta=el('div','support-ticket-meta');
 meta.append(el('strong',null,topicLabel(row.topic)),el('span',row.response?'support-badge resolved':'support-badge',row.response?'Répondu':'En attente'));
 const when=date.format(new Date(row.created_at));
 card.append(meta,el('p','support-date',when),el('p','support-message',row.body));
 if(row.response){
  const box=el('div','support-reply');box.append(el('strong',null,'Réponse envoyée'),el('p','support-message',row.response));card.append(box);return card;
 }
 const form=el('form','support-form'),label=el('label',null,'Votre réponse');label.htmlFor='reply-'+row.id;
 const input=el('textarea');input.id=label.htmlFor;input.rows=3;input.minLength=5;input.maxLength=1600;input.required=true;
 const action=el('button','support-primary','Envoyer la réponse');action.type='submit';
 const feedback=el('p','support-live');feedback.setAttribute('role','status');
 form.append(label,input,action,feedback);card.append(form);
 input.addEventListener('input',()=>{input.setCustomValidity('');feedback.textContent='';});
 form.addEventListener('submit',async event=>{
  event.preventDefault();if(action.disabled)return;
  const response=input.value.trim();
  if(response.length<5||looksSensitive(response)){
   input.setCustomValidity(response.length<5?'Écrivez au moins 5 caractères.':'Retirez les codes de sécurité avant l’envoi.');
   input.reportValidity();return;
  }
  action.disabled=true;input.readOnly=true;feedback.textContent='Envoi…';
  try{
   const {data,error}=await c.rpc('anbalakay_support_reply',{p_id:row.id,p_body:response});
   if(error)throw error;if(data!==row.id)throw Error('unconfirmed');
   const box=el('div','support-reply');box.append(el('strong',null,'Réponse envoyée'),el('p','support-message',response));form.replaceWith(box);
   meta.lastElementChild.textContent='Répondu';meta.lastElementChild.classList.add('resolved');
   status.textContent='Réponse envoyée. Le client peut la consulter dans Mes demandes.';
   void count();
  }catch(error){
   feedback.textContent=authError(error)?'Votre accès a expiré. Reconnectez-vous.':
    error?.message==='support_already_answered'?'Une réponse a déjà été enregistrée. Actualisez la liste.':
    error?.message==='support_sensitive'?'Retirez toute donnée de sécurité avant l’envoi.':
    'Impossible de confirmer l’envoi. La réponse reste dans ce champ.';
   action.disabled=false;input.readOnly=false;
  }
 });
 return card;
}
async function count(){
 try{const {data,error}=await c.rpc('anbalakay_support_pending_count');if(!error&&Number.isInteger(data))summary.textContent=data+' en attente';}
 catch{}
}
async function load(){
 if(refresh.disabled)return;
 refresh.disabled=true;status.textContent='Chargement des demandes…';
 try{
  const {data,error}=await c.rpc('anbalakay_support_admin_list');if(error)throw error;if(!Array.isArray(data))throw Error('invalid result');
  tools.hidden=false;out.replaceChildren(...data.map(ticket));
  status.textContent=data.length?(data.length===100?'100 demandes affichées, les non traitées en premier.':''):'Aucune demande reçue pour le moment.';
  void count();
 }catch(e){if(authError(e)){accessDenied();return;}status.textContent='Impossible de charger l’assistance. Actualisez la page pour réessayer.';}
 finally{refresh.disabled=false;}
}
refresh.addEventListener('click',load);
try{const {data,error}=await c.auth.getUser();if(error||!data?.user)accessDenied();else await load();}catch{status.textContent='Impossible de vérifier l’accès. Actualisez la page.';}
