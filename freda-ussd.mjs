import {createClient} from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.89.0/+esm';
const c=createClient(SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY);
const el=id=>document.getElementById(id);
const order=new URLSearchParams(location.search).get('commande');
const htg=n=>new Intl.NumberFormat('fr-HT',{maximumFractionDigits:2}).format(n)+' G';
let working=false;
async function run(operation,phone) {
 if(working)return;
 if(!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(order||'')){
   el('status').textContent='Ouvrez le lien correspondant à votre commande.';
   return;
 }
 working=true;el('send').hidden=true;el('check').disabled=true;el('status').textContent='Vérification…';
 try {
  const {data}=await c.auth.getSession();
  if(!data?.session){el('login').hidden=false;el('status').textContent='Connectez-vous avec votre compte acheteur, puis rouvrez ce lien.';return;}
  el('login').hidden=true;
  const body={operation,order};
  if(operation==='start')Object.assign(body,{confirm:true,phone});
  const r=await fetch('/api/freda-live-ussd',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+data.session.access_token},body:JSON.stringify(body)});
  if(r.status===404||r.status===409){el('status').textContent='Le paiement par téléphone n’est pas disponible pour cette commande.';return;}
  if(!r.ok)throw Error('unavailable');
  const p=await r.json();
  if(p.amount!==50||!['reserved','dispatching','pending','failed','succeeded'].includes(p.state))throw Error('invalid');
  el('total').textContent='Total : '+htg(p.amount);
  el('status').textContent={
    reserved:'Vérifiez le montant et le numéro avant d’envoyer l’invite.',
    dispatching:'Envoi non confirmé. N’effectuez pas de second paiement.',
    pending:'Paiement en attente. Regardez votre téléphone, puis vérifiez le statut ici.',
    failed:'Paiement non abouti. Aucun nouvel envoi depuis ce lien.',
    succeeded:'Paiement confirmé. Frais : '+htg(p.fee)+' · montant crédité : '+htg(p.net)+'.'
  }[p.state];
  if(p.state!=='reserved')el('phone').value='';
  el('send').hidden=p.state!=='reserved';el('check').hidden=p.state==='succeeded'||p.state==='failed';
 }catch{el('check').hidden=false;el('status').textContent='Statut indisponible. Vérifiez le statut avant tout nouvel essai.';}
 finally{working=false;el('check').disabled=false;}
}
el('send').onsubmit=e=>{
 e.preventDefault();
 let phone=el('phone').value.replace(/[ +()\-]/g,'');
 if(/^[0-9]{8}$/.test(phone))phone='509'+phone;
 if(!/^509[0-9]{8}$/.test(phone)){el('status').textContent='Entrez un numéro haïtien de 8 chiffres.';return;}
 void run('start',phone);
};
el('check').onclick=()=>void run('status');
void run('status');
