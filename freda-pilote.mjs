import {createClient} from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.89.0/+esm';
const client=createClient(SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY);
const formatter=new Intl.NumberFormat('fr-HT',{maximumFractionDigits:2});
const htg=n=>formatter.format(n)+' G';
const get=id=>document.getElementById('pilot-'+id);
const order=new URLSearchParams(location.search).get('commande');
let working=false;
async function run(operation){
 if(working)return;
 if(!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(order||'')){
   get('status').textContent='Ouvrez le lien correspondant à votre commande pilote.';return;
 }
 working=true;
 get('start').disabled=get('check').disabled=true;
 get('provider').hidden=true;get('provider').removeAttribute('href');
 get('status').textContent='Vérification en cours…';
 try {
   const {data}=await client.auth.getSession();
   if(!data?.session){
     get('login').hidden=false;
     get('status').textContent='Connectez-vous avec votre compte acheteur, puis rouvrez ce lien.';
     return;
   }
   get('login').hidden=true;
   const r=await fetch('/api/freda-live-a4',{method:'POST',
     headers:{'Content-Type':'application/json',Authorization:'Bearer '+data.session.access_token},
     body:JSON.stringify({operation,order,confirm:operation==='start'})});
   if(!r.ok){
     get('start').hidden=true;
     get('check').hidden=false;
     get('status').textContent=r.status===404?'Le pilote Freda Pay n’est pas encore ouvert.':
        r.status===409?'La commande n’est pas prête pour ce pilote.':
        'Le statut n’a pas pu être vérifié. Ne lancez pas d’autre paiement.';
     return;
   }
   const p=await r.json();
   if(![25,75].includes(p.amount)||!['reserved','pending','succeeded','failed'].includes(p.state))throw Error('invalid_response');
   get('total').textContent='Total de la commande : '+htg(p.amount);
   get('status').textContent=p.state==='succeeded'?'Paiement confirmé. Frais d’encaissement : '+htg(p.fee)+' · crédit Gateway : '+htg(p.net)+'. Ce crédit n’est pas encore un retrait.':
      p.state==='failed'?'Paiement refusé par Freda Pay. Ne payez pas de nouveau avec ce lien.':
      p.state==='pending'?'En attente. Reprenez la même tentative ou vérifiez son statut après avoir payé.':
      'Vérifiez le montant avant d’ouvrir le paiement.';
   get('start').textContent=p.state==='pending'?'Rouvrir le même paiement':'Ouvrir le paiement réel';
   get('start').hidden=!['reserved','pending'].includes(p.state);
   get('check').hidden=p.state==='succeeded';
   if(p.state==='pending'&&p.checkout_url){
     const u=new URL(p.checkout_url);
     if(u.protocol!=='https:'||u.username||u.password||u.port||
       !(u.hostname==='fredapay.com'||u.hostname.endsWith('.fredapay.com')||u.hostname==='moncashbutton.digicelgroup.com'))throw Error('redirect');
     get('provider').href=u.href;get('provider').hidden=false;get('start').hidden=true;get('provider').focus();
   }
 } catch {
   get('start').hidden=true;get('check').hidden=false;
   get('status').textContent='Aucune confirmation reçue. Vérifiez le statut avant de réessayer.';
 } finally {working=false;get('start').disabled=get('check').disabled=false;}
}
get('start').onclick=()=>void run('start');
get('check').onclick=()=>void run('status');
void run('status');
