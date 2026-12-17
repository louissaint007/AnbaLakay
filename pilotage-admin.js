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
 const calendar = new Intl.DateTimeFormat('en-CA',{year:'numeric',month:'2-digit',day:'2-digit',timeZone:'America/Port-au-Prince'});
 const shortDay = new Intl.DateTimeFormat('fr-HT',{day:'numeric',month:'short',timeZone:'UTC'});
 const displayDay = iso => shortDay.format(new Date(iso+'T12:00:00Z'));
 const pages = ['boutique','impression-a4'];
 const count = n => Math.max(0, Number(n)||0);
 function dayKey(value) {
  const parts = Object.fromEntries(calendar.formatToParts(new Date(value)).map(p=>[p.type,p.value]));
  return parts.year+'-'+parts.month+'-'+parts.day;
 }
 function trafficWindow(data,range) {
  const today=Date.parse(dayKey(data.as_of)+'T12:00:00Z');
  return Array.from({length:range},(_,i)=>new Date(today-(range-1-i)*86400000).toISOString().slice(0,10));
 }
 function legend(entries) {
  const keys=make('div',''); keys.className='pilot-legend';
  for(const [label,color] of entries) {
   const key=make('span',''), dot=make('i',''); dot.className=color; dot.setAttribute('aria-hidden','true');
   key.append(dot,document.createTextNode(label)); keys.append(key);
  }
  return keys;
 }
 function svg(tag,attrs) {
  const node=document.createElementNS('http://www.w3.org/2000/svg',tag);
  for(const [attr,val] of Object.entries(attrs))node.setAttribute(attr,val);
  return node;
 }
 function renderTraffic(root,data,range) {
  const region=root.querySelector('[data-pilot-chart="traffic"]');
  const details=root.querySelector('[data-pilot-traffic-details]');
  const recent=new Map();
  for(const t of data.traffic??[]) {
   if(!pages.includes(t.page))continue;
   if(!recent.has(t.day))recent.set(t.day,[0,0]);
   recent.get(t.day)[pages.indexOf(t.page)]+=count(t.views);
  }
  const first=[...recent.keys()].sort()[0];
  const dates=trafficWindow(data,range);
  const values=dates.map(d=>first&&d>=first?(recent.get(d)??[0,0]):null);
  const total=values.reduce((n,v)=>n+(v?.[0]??0)+(v?.[1]??0),0);
  region.replaceChildren();
  details.hidden=!values.some(Boolean);
  rows(root,'traffic-days',dates.map((key,i)=>[displayDay(key),...(values[i]?.map(fmt)??['—','—'])]),'Aucune mesure.');
  if(details.hidden) {
   const note=make('p','Aucune page vue enregistrée sur cette période.'); note.className='pilot-chart-empty'; region.append(note); return;
  }
  const heading=make('p',fmt(total)+' page'+(total===1?' vue':'s vues')+' · '+range+' jours'); heading.className='pilot-chart-total';
  const keys=legend([['Boutique','graph-blue'],['Impression A4','graph-teal']]);
  const plot=make('div',''); plot.className='pilot-plot'; plot.setAttribute('aria-hidden','true');
  const y=make('div',''); y.className='pilot-axis-y';
  const peak=Math.max(2,...values.map(v=>v?v[0]+v[1]:0));
  const step=Math.max(1,Math.ceil(peak/2));
  const ceiling=step*2;
  y.append(...[ceiling,step,0].map(n=>make('span',fmt(n))));
  const width=600,height=155,dx=width/range;
  const drawing=svg('svg',{viewBox:'0 0 '+width+' '+height,preserveAspectRatio:'none'});
  const unmeasured=values.filter(v=>v===null).length;
  if(unmeasured)drawing.append(svg('rect',{x:0,y:0,width:unmeasured*dx,height,class:'graph-unmeasured'}));
  for(const level of [0,height/2,height])drawing.append(svg('line',{x1:0,x2:width,y1:level,y2:level}));
  values.forEach((v,i)=>{
   if(!v)return;
   let base=height;
   v.forEach((n,j)=>{
    if(!n)return;
    const h=height*n/ceiling;
    const bar=svg('rect',{x:i*dx+dx*.19,y:base-h,width:dx*.62,height:h,class:j?'graph-teal':'graph-blue'});
    const tip=svg('title',{}); tip.textContent=displayDay(dates[i])+' · '+(j?'Impression A4':'Boutique')+' : '+fmt(n); bar.append(tip);
    drawing.append(bar);
    base-=h;
   });
  });
  const x=make('div',''); x.className='pilot-axis-x';
  x.append(...[dates[0],dates[Math.floor(range/2)],dates[range-1]].map(d=>make('span',displayDay(d))));
  plot.append(y,drawing,x);
  region.append(heading,keys,plot);
  if(values.some(v=>v===null)) {
   const note=make('p','Première page vue enregistrée le '+displayDay(first)+' ; les jours précédents ne sont pas comptés.');
   note.className='pilot-chart-note'; region.append(note);
  }
 }
 function renderPartners(root,data) {
  const region=root.querySelector('[data-pilot-chart="partners"]');
  region.replaceChildren();
  if(!data.length) {
   const p=make('p','Aucune imprimerie n’a reçu de commande sur cette période.'); p.className='pilot-chart-empty'; region.append(p); return;
  }
  const top=data.slice(0,5);
  const metrics=[['Reçues','submitted','graph-blue'],['Acceptées','accepted','graph-teal'],['Refusées','refused','graph-rust']];
  const scale=Math.max(1,...top.flatMap(row=>metrics.map(([,key])=>count(row[key]))));
  const chart=make('ul',''); chart.className='pilot-shop-chart'; chart.setAttribute('aria-label','Comparaison des commandes par imprimerie');
  for(const p of top) {
   const li=make('li',''); li.className='pilot-shop-group'; li.append(make('strong',p.name));
   for(const [label,key,color] of metrics) {
    const line=make('div',''); line.className='pilot-shop-metric '+color;
    const meter=make('meter',''); meter.max=scale; meter.value=count(p[key]); meter.setAttribute('aria-hidden','true');
    line.append(make('span',label),meter,make('b',fmt(p[key]))); li.append(line);
   }
   chart.append(li);
  }
  region.append(chart);
  if(data.length>top.length) {
   const p=make('p','Les 5 imprimeries qui ont reçu le plus de commandes. La liste complète est ci-dessous.'); p.className='pilot-chart-note'; region.append(p);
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
  field(root,'unavailable',fmt(data.orders.unavailable)+' commande'+(data.orders.unavailable===1?'':'s')+' sans solution');
  const windowDays=new Set(trafficWindow(data,30));
  const totals=Object.fromEntries(pages.map(page=>[page,(data.traffic??[]).filter(t=>t.page===page&&windowDays.has(t.day)).reduce((sum,t)=>sum+count(t.views),0)]));
  field(root,'views',fmt(totals.boutique+totals['impression-a4']));
  field(root,'traffic-detail','Boutique : '+fmt(totals.boutique)+' · Impression A4 : '+fmt(totals['impression-a4']));
  rows(root,'partners',(data.orders.partners??[]).map(p=>[p.name,fmt(p.submitted),fmt(p.accepted),fmt(p.refused)]),'Aucune commande envoyée aux imprimeries sur cette période.');
  renderPartners(root,data.orders.partners??[]);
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
 function mountBehavior(root,db) {
  const section=root.querySelector('[data-pilot-behavior]');
  if(!section)return ()=>{};
  const status=section.querySelector('[data-behavior-status]'), chart=section.querySelector('[data-behavior-chart]');
  const buttons=[...section.querySelectorAll('[data-behavior-days]')];
  let days=30, request=0;
  const entries=[
   ['Boutique · Ce qui attire l’attention','boutique','graph-blue',[
     ['page_view','Pages vues avec accord'],['catalog_seen','Catalogue aperçu'],['zones_seen','Zones de service aperçues'],
     ['guide_seen','Guide de commande aperçu'],['offer_open','Clics sur une offre'],['idea_open','Clics sur un modèle'],
     ['cart_open','Ouvertures du panier'],['a4_click','Clics vers l’impression A4']]],
   ['Impression A4 · Étapes observées','impression-a4','graph-teal',[
     ['page_view','Pages vues avec accord'],['file_ready','Fichiers sélectionnés'],['order_saved','Commandes reçues par le site'],
     ['pay_moncash','Clics vers MonCash'],['pay_natcash','Clics vers NatCash'],
     ['portal_redirect','Redirections lancées'],['payment_paid_view','Confirmations affichées']]],
   ['Blocages détectés','errors','graph-rust',[
     ['impression-a4:file_rejected','Fichier non accepté'],['impression-a4:order_error','Commande non confirmée'],
     ['impression-a4:portal_error','Portail non disponible'],['impression-a4:payment_failed_view','Échec de paiement affiché'],
     ['boutique:app_error','Erreur de page · boutique'],['impression-a4:app_error','Erreur de page · A4']]]
  ];
  async function load() {
   const revision=++request;
   chart.replaceChildren();status.textContent='Chargement des compteurs…';
   try{
    const {data,error}=await db.rpc('anbalakay_behavior_snapshot',{p_days:days});
    if(revision!==request)return;
    if(error||data?.days!==days||!Array.isArray(data.counts))throw Error('unavailable');
    const totals=new Map(data.counts.map(x=>[x.page+':'+x.event,count(x.total)]));
    if(![...totals.values()].some(n=>n>0)){status.textContent='Aucune interaction détaillée enregistrée sur cette période.';return;}
    status.textContent=days+' derniers jours · Les redirections lancées ne prouvent pas que le portail s’est ouvert.';
    for(const [title,page,color,metrics] of entries){
     const group=make('section','');group.className='pilot-behavior-group';
     group.append(make('h4',title));const list=make('ul','');
     const values=metrics.map(([ev])=>totals.get(page==='errors'?ev:page+':'+ev)||0);
     const max=Math.max(1,...values);
     metrics.forEach(([,label],i)=>{
      const n=values[i], li=make('li',''), name=make('span',label), mark=make('span',fmt(n)), meter=make('meter','');
      li.className='pilot-shop-metric '+color;mark.className='pilot-behavior-count';
      meter.min=0;meter.max=max;meter.value=n;meter.setAttribute('aria-hidden','true');
      li.append(name,meter,mark);list.append(li);
     });
     group.append(list);chart.append(group);
    }
   }catch{
    if(revision===request)status.textContent='Statistiques détaillées indisponibles. Le reste du tableau de bord reste accessible.';
   }
  }
  buttons.forEach(b=>b.addEventListener('click',()=>{days=Number(b.dataset.behaviorDays);buttons.forEach(x=>x.setAttribute('aria-pressed',String(x===b)));void load();}));
  return load;
 }
 
 window.mountAnbaPilotage = (root,db) => {
  if (!root || !db || root.dataset.mounted === 'oui') return;
  root.dataset.mounted='oui';
  const result=root.querySelector('[data-pilot="result"]'), content=root.querySelector('[data-pilot-content]');
  const refreshBehavior=mountBehavior(root,db);
  let snapshot=null;
  let range=30;
  const periods=[...root.querySelectorAll('[data-days]')];
  for(const button of periods)button.addEventListener('click',()=>{
   range=Number(button.dataset.days);
   for(const item of periods)item.setAttribute('aria-pressed',String(item===button));
   if(snapshot)renderTraffic(root,snapshot,range);
  });
  async function refresh() {
   void refreshBehavior();
   const {data,error}=await db.rpc('anbalakay_pilotage_snapshot');
   if(error||!data) {content.hidden=true; result.textContent='Impossible de charger le tableau de bord. Réessayez dans un instant.';return false;}
   render(root,data); renderTraffic(root,data,range); snapshot=data; content.hidden=false; result.textContent=''; return true;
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
