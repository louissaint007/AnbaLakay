const zones=['Lalue','Delmas','Pétion-Ville','Port-au-Prince'];
const make=(tag,text)=>Object.assign(document.createElement(tag),text?{textContent:text}:{});
export function mountA4Routing(out,client){
 if(!out||out.dataset.ready)return;
 out.dataset.ready='true';
 const zoneLabel=make('label','Zone de retrait ');
 const zone=make('select');
 for(const z of zones)zone.add(new Option(z,z));
 zoneLabel.append(zone);
 const area=make('div');area.className='a4-routing-controls';
 const status=make('p');status.setAttribute('role','status');status.className='muted';
 out.append(zoneLabel,area,status);
 let busy=false, selected=[], shops=[];
 async function request(save=false){
  if(busy)return;
  busy=true; zone.disabled=true; area.inert=true;
  status.textContent=save?'Enregistrement…':'Chargement…';
  try{
   const args={p_zone:zone.value};if(save)args.p_shops=selected;
   const r=await client.rpc('anbalakay_a4_manage_routes',args);
   if(r.error||!Array.isArray(r.data?.shops)||!Array.isArray(r.data?.routes))throw Error();
   shops=r.data.shops;selected=r.data.routes;render();
   status.textContent=save?'Ordre des ateliers enregistré.':'';
  }catch{
   if(!save)area.replaceChildren(button('Réessayer',()=>request()));
   status.textContent='Impossible de '+(save?'modifier':'charger')+' les ateliers. Réessayez.';
  }finally{busy=false;area.inert=false;zone.disabled=false;}
 }
 function button(text,fn){const b=make('button',text);b.type='button';b.className='row-button';b.onclick=fn;return b;}
 function render(){
  area.replaceChildren();
  if(!shops.length){area.append(make('p','Aucun atelier actif avec un compte vendeur.'));return;}
  if(selected.length){
   const list=make('ol');
   selected.forEach((id,i)=>{
    const name=shops.find(s=>s.id===id)?.name||'Atelier';
    const li=make('li'), nameEl=make('strong',name), controls=make('div');
    const move=step=>{const j=i+step;if(j<0||j>=selected.length)return;[selected[i],selected[j]]=[selected[j],selected[i]];render();area.querySelectorAll('li')[j]?.querySelector(step<0?'button:first-child':'button:nth-child(2)')?.focus();};
    const up=button('Monter',()=>move(-1)),down=button('Descendre',()=>move(1)),remove=button('Retirer',()=>{selected.splice(i,1);render();area.querySelector('select,button')?.focus();});
    up.disabled=i===0;down.disabled=i===selected.length-1;
    for(const b of [up,down,remove])b.setAttribute('aria-label',b.textContent+' '+name);
    controls.className='platform-actions';controls.append(up,down,remove);li.append(nameEl,controls);list.append(li);
   });area.append(list);
  }else area.append(make('p','Aucun atelier configuré : les nouvelles commandes publiques A4 de cette zone seront indisponibles.'));
  const unused=shops.filter(s=>!selected.includes(s.id));
  if(unused.length){
   const label=make('label','Atelier à ajouter '),choice=make('select');
   for(const s of unused)choice.add(new Option(s.name,s.id));
   const add=button('Ajouter à la liste',()=>{if(!selected.includes(choice.value)){selected.push(choice.value);render();area.querySelector('ol li:last-child button:not(:disabled)')?.focus();}});
   label.append(choice);area.append(label,add);
  }
  area.append(button('Enregistrer l’ordre des ateliers',()=>request(true)));
 }
 zone.addEventListener('change',()=>{area.replaceChildren();void request();});
 void request();
}
