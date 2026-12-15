(() => {
 const fr = new Intl.NumberFormat('fr-HT');
 const gourdes = new Intl.NumberFormat('fr-HT', {style:'currency',currency:'HTG'});
 const date = new Intl.DateTimeFormat('fr-HT',{dateStyle:'medium',timeZone:'America/Port-au-Prince'});
 const caps = {
  database:['Base de données du projet',500,'Mo'],
  storage:['Stockage de fichiers (organisation)',1000,'Mo'],
  egress:['Trafic non mis en cache (organisation)',5,'Go'],
  cached:['Trafic mis en cache (organisation)',5,'Go'],
  mau:['Utilisateurs actifs mensuels (organisation)',50000,'']
 };
 const fmt = x => fr.format(x ?? 0);
 const money = x => x == null ? 'Non calculé' : gourdes.format(x/100);
 const day = x => date.format(new Date(x));
 const field = (root, name, value) => {root.querySelector('[data-pilot="'+name+'"]').textContent=value;};
 const make = (tag,text) => Object.assign(document.createElement(tag),{textContent:text});
 function rows(root, name, data, empty) {
  const body=root.querySelector('[data-pilot="'+name+'"]');
  body.replaceChildren();
  if(!data.length) {
   const row = make('tr',''); const cell = make('td',empty);
   cell.colSpan = body.closest('table').querySelectorAll('th').length;
   row.append(cell); body.append(row); return;
  }
  for(const cells of data) {
   const row = make('tr','');
   row.append(...cells.map(x=>make('td',x))); body.append(row);
  }
 }
 function render(root,data) {
  const profit=data.profit, calc=profit.earned_minor!=null;
  const available=calc?Math.max(0,profit.earned_minor-profit.withdrawn_minor):null;
  field(root,'profit',money(profit.earned_minor));
  field(root,'available',money(available));
  field(root,'withdrawn',money(profit.withdrawn_minor));
  field(root,'due',money(profit.supplier_due_known_minor));
  field(root,'unreconciled',fmt(profit.unreconciled));
  field(root,'paidgross',money(data.cash?.gross_minor));
  field(root,'paid-note',fmt(data.cash?.paid_orders)+' payée'+(data.cash?.paid_orders>1?'s':'')+' · 30 derniers jours');
  field(root,'submitted',fmt(data.orders.submitted));
  field(root,'accepted',fmt(data.orders.accepted));
  field(root,'accepted-detail',data.orders.submitted ? fmt(Math.round(100*data.orders.accepted/data.orders.submitted))+' % des commandes' : 'Pas encore de commandes');
  field(root,'awaiting',fmt(data.orders.awaiting));
  field(root,'refusals',fmt(data.orders.refusals));
  field(root,'unavailable',fmt(data.orders.unavailable));
  const totals = Object.fromEntries(['boutique','impression-a4'].map(page=>[page,data.traffic.filter(t=>t.page===page).reduce((sum,t)=>sum+Number(t.views),0)]));
  field(root,'views',fmt(totals.boutique+totals['impression-a4']));
  field(root,'traffic-detail','Boutique : '+fmt(totals.boutique)+' · Impression A4 : '+fmt(totals['impression-a4']));
  rows(root,'partners',(data.orders.partners??[]).map(p=>[p.name,fmt(p.submitted),fmt(p.accepted),fmt(p.refused)]),'Aucune commande envoyée aux imprimeries sur cette période.');
  rows(root,'withdrawals',data.withdrawals.map(w=>[day(w.created_at),w.reference,money(w.amount_minor)]),'Aucun retrait enregistré ici.');
  const action=root.querySelector('#pilot-withdraw button');
  action.disabled=!(available>0);
  const list=root.querySelector('[data-pilot="quotas"]'); list.replaceChildren();
  for(const [id,[label,cap,unit]] of Object.entries(caps)) {
   const metric=id==='database'?{ value:data.database_bytes/1000000,captured:data.as_of}:data.usage[id];
   const article=make('li',''), name=make('strong',label), val=metric?.value;
   const title=make('div',''); title.append(name);
   const old=metric&&Date.now()-new Date(metric.captured).getTime()>7*86400000;
   if(metric) {
    const percent=Math.round(100*val/cap);
    const badge=make('span',old?'Relevé ancien':val>=cap?'Quota atteint':val>=.8*cap?'À surveiller':percent+' %');
    badge.className=val>=.8*cap||old?'pilot-warning':'pilot-badge'; title.append(badge);
    const bar=make('progress',''); bar.max=cap; bar.value=Math.min(val,cap); bar.setAttribute('aria-label',label);
    article.append(title,bar,make('small',fmt(Math.round(val*100)/100)+' / '+fmt(cap)+' '+unit+' · '+day(metric.captured)));
   } else article.append(title,make('small','Consommation non relevée · Quota : '+fmt(cap)+' '+unit));
   list.append(article);
  }
 }
 function parseCentimes(raw) {
  if(!/^\d{1,10}([.,]\d{1,2})?$/.test(raw))return null;
  const [whole, decimals='']=raw.replace(',','.').split('.');
  return Number(whole)*100+Number(decimals.padEnd(2,'0'));
 }
 window.mountAnbaPilotage = (root,db) => {
  if (!root || !db || root.dataset.mounted === 'oui') return;
  root.dataset.mounted='oui';
  const result=root.querySelector('[data-pilot="result"]'), content=root.querySelector('[data-pilot-content]');
  async function refresh() {
   const {data,error}=await db.rpc('anbalakay_pilotage_snapshot');
   if(error||!data) {content.hidden=true; result.textContent='Impossible de charger le tableau de bord. Réessayez dans un instant.';return false;}
   render(root,data); content.hidden=false; result.textContent=''; return true;
  }
  const retry=root.querySelector('#pilot-refresh');retry.onclick=async()=>{retry.disabled=true;try{await refresh();}catch{result.textContent='Le tableau de bord ne répond pas.';}finally{retry.disabled=false;}};
  retry.click();
  function bind(formName, call) {
   const form=root.querySelector(formName), button=form.querySelector('button'), status=form.querySelector('[role="status"]');
   form.addEventListener('submit',async e=>{
    e.preventDefault(); button.disabled=true; status.textContent='Enregistrement…';
    try {
     const message=await call(Object.fromEntries(new FormData(form)));
     form.reset();
     await refresh();
     status.textContent=message;
    }catch(error){status.textContent=error.message;} finally{ if(formName!=='#pilot-withdraw') button.disabled=false; else await refresh().catch(()=>{});}
   });
  }
  bind('#pilot-withdraw',async f=>{
   const minor=parseCentimes(f.amount.trim());
   if(!minor)throw Error('Saisissez le montant débité, en gourdes.');
   const {data,error}=await db.rpc('anbalakay_log_profit_withdrawal',{p_amount_minor:minor,p_reference:f.reference});
   if(error)throw Error(error.message||'Le retrait n’a pas été enregistré.');
   return data?'Retrait inscrit. Aucun argent n’a été envoyé.':'Ce retrait était déjà inscrit.';
  });
  bind('#pilot-usage',async f=>{
   const value=Number(f.usage);
   if(f.usage.trim()===''||!Number.isFinite(value)||value<0)throw Error('Vérifiez la valeur du relevé.');
   const {error}=await db.rpc('anbalakay_set_usage',{p_metric:f.metric,p_usage:value});
   if(error)throw Error(error.message||'Le relevé n’a pas été enregistré.');
   return 'Relevé enregistré.';
  });
 };
})();
