document.querySelectorAll('form').forEach(form=>{
 const service=form.elements.service_type,custom=form.elements.customization_type,media=form.elements.media;
 if(!service||!custom)return;
 function sync(){
  const type=service.value;
  const options=type==='nourriture'?[['none','Aucune']]:type==='patisserie'?[['none','Aucune'],['text','Texte sur le gâteau']]:(type==='impression'?[['text','Texte ou précisions'],['image','Visuel sur gobelet'],['none','Aucune']]:[['none','Aucune'],['text','Texte ou précisions']]);
  const previous=custom.value;custom.replaceChildren(...options.map(([value,label])=>new Option(label,value)));if(options.some(([value])=>value===previous))custom.value=previous;
  if(media)media.required=type!=='impression';
  const category=form.elements.category,artwork=form.elements.artwork;
  if(category){category.closest('label').hidden=type!=='impression';if(type!=='impression')category.value='À offrir'}
  if(artwork){artwork.closest('label').hidden=type!=='impression';if(type!=='impression')artwork.value='mug'}
 }
 service.addEventListener('change',sync);form.addEventListener('reset',()=>setTimeout(sync,0));sync();
});

import('./vitrine.mjs').then(async m=>m.fillServiceForms(await m.loadServices())).catch(()=>{});
