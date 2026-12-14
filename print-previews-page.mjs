import {createClient} from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.89.0/+esm';
import {makePrintPreviews} from './print-previews.mjs?v=1';

const list=document.getElementById('print-previews-list');
if(list){
 const api=makePrintPreviews(createClient(SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY));
 const status=document.createElement('p');status.className='print-preview-message';status.setAttribute('role','status');
 list.before(status);
 function node(tag,txt,cls){const e=document.createElement(tag);if(txt)e.textContent=txt;if(cls)e.className=cls;return e}
 function link(txt,url,cls){const a=node('a',txt,cls);a.href=url;return a}
 let busy=false;
 async function render(){
  if(busy)return;
  busy=true;status.textContent='Chargement des aperçus…';
  try{
   const rows=await api.list();status.textContent='';
   if(!rows.length){
    const empty=node('div',null,'account-empty');
    empty.append(node('p','Aucun aperçu enregistré.'),node('p','Dans un éditeur d’impression, ajoutez une image puis choisissez « Enregistrer mon aperçu ».'),link('Voir les modèles','index.html#collections'));
    list.replaceChildren(empty);return;
   }
   const grid=node('ul',null,'print-preview-grid');
   for(const row of rows){
    const li=node('li',null,'print-preview-card'), visual=node('div',null,'print-preview-image');
    if(row.ready&&row.url){const img=node('img');img.src=row.url;img.alt='';img.loading='lazy';img.onerror=()=>visual.replaceChildren(node('span','Image indisponible'));visual.append(img);}
    else visual.append(node('span',row.ready?'Image indisponible':'Enregistrement incomplet'));
    const body=node('div',null,'print-preview-body'), h=node('h3',row.name);
    const date=new Date(row.created_at);
    body.append(h,node('p',Number.isNaN(date.getTime())?'':new Intl.DateTimeFormat('fr-HT',{dateStyle:'medium'}).format(date)));
    const actions=node('div',null,'print-preview-actions');
    if(row.ready)actions.append(link('Reprendre l’aperçu','index.html?apercu='+encodeURIComponent(row.id)+'#collections','account-pill'));
    const remove=node('button','Supprimer','print-preview-remove');remove.type='button';remove.setAttribute('aria-label','Supprimer l’aperçu : '+row.name);actions.append(remove);
    const confirm=node('div',null,'print-preview-confirm');confirm.hidden=true;
    const yes=node('button','Oui, supprimer','print-preview-remove'), cancel=node('button','Annuler','print-preview-remove');yes.type=cancel.type='button';
    confirm.append(node('p','Supprimer cet aperçu et son image ?'),yes,cancel);
    remove.onclick=()=>{confirm.hidden=false;yes.focus();};
    cancel.onclick=()=>{confirm.hidden=true;remove.focus();};
    yes.onclick=async()=>{yes.disabled=true;try{await api.remove(row.id);await render();status.textContent='Aperçu supprimé.';document.querySelector('#print-previews-title')?.focus();}catch(e){status.textContent=e.message;yes.disabled=false;}};
    body.append(actions,confirm);li.append(visual,body);grid.append(li);
   }
   list.replaceChildren(grid);
  }catch(e){
   status.textContent=e.code==='auth_required'?'Connectez-vous pour retrouver vos aperçus.':'Impossible de charger les aperçus pour le moment.';
   const retry=node('button','Réessayer','print-preview-remove');retry.type='button';retry.onclick=render;
   list.replaceChildren(e.code==='auth_required'?link('Se connecter','connexion.html'):retry);
  }finally{busy=false;}
 }
 document.querySelector('#print-previews-title')?.setAttribute('tabindex','-1');
 void render();
}
