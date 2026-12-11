const serviceForms=[...document.querySelectorAll('form')].filter(form=>form.elements.service_type&&form.elements.customization_type);
function syncServiceForm(form){
 const service=form.elements.service_type,custom=form.elements.customization_type,media=form.elements.media;
 const type=service.value;
 const options=type==='impression'?[['text','Texte ou précisions'],['image','Visuel sur gobelet'],['none','Aucune']]:[['none','Aucune'],['text','Texte ou précisions']];
 const previous=custom.value;
 custom.replaceChildren(...options.map(([value,label])=>new Option(label,value)));
 if(options.some(([value])=>value===previous))custom.value=previous;
 if(media)media.required=type!=='impression';
 for(const [name,fallback] of [['category','À offrir'],['artwork','mug']]){
  const element=form.elements[name];
  if(element){element.closest('label').hidden=type!=='impression';if(type!=='impression')element.value=fallback}
 }
}
window.refreshServiceForms=async function(refresh=false){
 const services=await AnbaServices.load(refresh);
 for(const form of serviceForms){
  const service=form.elements.service_type,previous=service.value;
  const rows=services.length?services:AnbaServices.defaults;
  service.replaceChildren(...rows.map(row=>new Option(row.label,row.slug)));
  if(rows.some(row=>row.slug===previous))service.value=previous;
  syncServiceForm(form);
 }
};
for(const form of serviceForms){
 form.elements.service_type.addEventListener('change',()=>syncServiceForm(form));
 form.addEventListener('reset',()=>setTimeout(()=>syncServiceForm(form),0));
 syncServiceForm(form);
}
void refreshServiceForms();
