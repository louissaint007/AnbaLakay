/* Aperçu local : zone et dimensions à confirmer avec le prestataire. */
(function(){
 const dialog=document.querySelector('#designer-dialog'),root=document.querySelector('#designer-content');
 const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const maxImages=5,maxSize=5*1024*1024;
 let layers=[],selected=0,product=null;
 function notify(message){root.querySelector('#designer-message').textContent=message}
 function place(img,layer){img.style.left=layer.x+'%';img.style.top=layer.y+'%';img.style.width=layer.size+'%'}
 function paintSelection(zone){
  Array.from(zone.children).forEach((img,index)=>img.classList.toggle('selected',index===selected));
  root.querySelectorAll('[data-layer]').forEach((button,index)=>{
   button.classList.toggle('active',index===selected);button.setAttribute('aria-pressed',String(index===selected));
  });
 }

 const clamp=(n,min,max)=>Math.min(max,Math.max(min,n));
 function bindArtworkControls(zone){
  const pointers=new Map();
  let baseline=null;
  const current=()=>layers[selected];
  const set=(x,y,size)=>{
   const layer=current();if(!layer)return;
   Object.assign(layer,{x:clamp(x,0,100),y:clamp(y,0,100),size:clamp(size,10,150)});
   const node=zone.children[selected];if(node)place(node,layer);
  };
  const zoom=scale=>{const l=current();if(l)set(l.x,l.y,l.size*scale)};
  const bounds=()=>{
   const rect=zone.getBoundingClientRect();
   return {left:rect.left+zone.clientLeft,top:rect.top+zone.clientTop,width:zone.clientWidth,height:zone.clientHeight};
  };
  const frame=()=>{
   const [p,q]=[...pointers.values()],l=current();
   if(!p||!l)return null;
   return {x:l.x,y:l.y,size:l.size,px:q?(p.x+q.x)/2:p.x,py:q?(p.y+q.y)/2:p.y,distance:q?Math.max(1,Math.hypot(p.x-q.x,p.y-q.y)):0};
  };
  zone.addEventListener('pointerdown',e=>{
   if(!current()||pointers.size>=2||(e.pointerType==='mouse'&&e.button!==0)||(!pointers.size&&!e.target.matches('img[data-artwork-layer]')))return;
   e.preventDefault();
   if(!pointers.size){
    selected=Number(e.target.dataset.artworkLayer);
    paintSelection(zone);
    zone.focus({preventScroll:true});
   }
   pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
   zone.setPointerCapture(e.pointerId);
   zone.classList.add('dragging');
   baseline=frame();
  });
  zone.addEventListener('pointermove',e=>{
   if(!pointers.has(e.pointerId)||!baseline)return;
   pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
   const next=frame(),rect=bounds();if(!next||!rect.width||!rect.height)return;
   if(!baseline.distance||!next.distance){
    set(baseline.x+(next.px-baseline.px)*100/rect.width,baseline.y+(next.py-baseline.py)*100/rect.height,baseline.size);
    return;
   }
   const size=clamp(baseline.size*next.distance/baseline.distance,10,150),scale=size/baseline.size;
   const anchorX=(baseline.px-rect.left)*100/rect.width,anchorY=(baseline.py-rect.top)*100/rect.height;
   set((next.px-rect.left)*100/rect.width+(baseline.x-anchorX)*scale,(next.py-rect.top)*100/rect.height+(baseline.y-anchorY)*scale,size);
  });
  const finish=e=>{
   if(!pointers.delete(e.pointerId))return;
   baseline=frame();zone.classList.toggle('dragging',pointers.size>0);
  };
  for(const type of ['pointerup','pointercancel','lostpointercapture'])zone.addEventListener(type,finish);
  zone.addEventListener('wheel',e=>{
   if(!current()||!e.deltaY||e.ctrlKey||e.metaKey)return;
   e.preventDefault();
   if(e.target.matches('img[data-artwork-layer]')){
    selected=Number(e.target.dataset.artworkLayer);paintSelection(zone);
   }
   const delta=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?zone.clientHeight:1);
   zoom(Math.exp(-clamp(delta,-300,300)*0.003));
  },{passive:false});
  zone.addEventListener('keydown',e=>{
   const l=current();if(!l)return;
   const step=e.shiftKey?5:1;
   switch(e.key){
    case 'ArrowLeft':set(l.x-step,l.y,l.size);break;
    case 'ArrowRight':set(l.x+step,l.y,l.size);break;
    case 'ArrowUp':set(l.x,l.y-step,l.size);break;
    case 'ArrowDown':set(l.x,l.y+step,l.size);break;
    case '+':case '=':zoom(1.12);break;
    case '-':zoom(1/1.12);break;
    default:return;
   }
   e.preventDefault();
  });
  root.querySelector('#designer-zoom-in').onclick=()=>zoom(1.12);
  root.querySelector('#designer-zoom-out').onclick=()=>zoom(1/1.12);
 }
 function render(){
  const zone=root.querySelector('.designer-print-zone');zone.innerHTML='';
  layers.forEach((layer,index)=>{const img=document.createElement('img');img.src=layer.src;img.alt='';img.draggable=false;img.dataset.artworkLayer=index;place(img,layer);zone.append(img)});
  zone.tabIndex=layers.length?0:-1;zone.classList.toggle('has-artwork',layers.length>0);
  const list=root.querySelector('#designer-layers');list.innerHTML=layers.length?layers.map((l,i)=>`<button type="button" class="designer-layer ${i===selected?'active':''}" data-layer="${i}" aria-pressed="${i===selected}"><span>${esc(l.name)}</span><small>Image ${i+1}</small></button>`).join(''):'<p class="designer-hint">Ajoutez jusqu’à 5 images pour commencer.</p>';
  const controls=root.querySelector('#designer-adjust');controls.hidden=!layers.length;
  paintSelection(zone);
 }
 function loadFile(file){return new Promise((resolve,reject)=>{const reader=new FileReader();reader.onerror=()=>reject(Error('lecture'));reader.onload=()=>{const img=new Image();img.onload=()=>{if(img.naturalWidth>10000||img.naturalHeight>10000||img.naturalWidth*img.naturalHeight>36000000){reject(Error('dimensions'));return}resolve({name:file.name,src:reader.result,img,x:50,y:50,size:70})};img.onerror=()=>reject(Error('image'));img.src=reader.result};reader.readAsDataURL(file)})}
 function artwork(){const canvas=document.createElement('canvas');canvas.width=1200;canvas.height=Math.round(1200*40/28);const ctx=canvas.getContext('2d');ctx.clearRect(0,0,canvas.width,canvas.height);for(const l of layers){const width=canvas.width*l.size/100,height=width*l.img.naturalHeight/l.img.naturalWidth;ctx.drawImage(l.img,canvas.width*l.x/100-width/2,canvas.height*l.y/100-height/2,width,height)}return canvas.toDataURL('image/png')}
 window.openCupDesigner=function(item){product=item;layers=[];selected=0;root.innerHTML=`<div class="designer-shell"><header class="designer-header"><div><span>STUDIO DE PERSONNALISATION</span><h2>Votre gobelet, à votre image.</h2><p>Composez votre visuel et découvrez un premier aperçu.</p></div><button type="button" class="designer-close" aria-label="Fermer">×</button></header><div class="designer-layout"><section class="designer-preview" aria-label="Aperçu du gobelet"><div class="designer-product"><img src="gobelet-reference.png" alt="Gobelet blanc avec poignée"><div class="designer-print-zone" role="group" aria-label="Zone d’impression provisoire" aria-describedby="designer-gesture-hint" tabindex="-1"></div></div><div class="designer-preview-caption"><strong>Vue de face</strong><span>Zone d’impression provisoire</span></div></section><section class="designer-controls"><div class="designer-step"><span>01</span><div><h3>Ajoutez vos images</h3><p>JPG, PNG ou WebP · 5 images maximum · 5 Mo chacune.</p></div></div><label class="designer-upload">Choisir des images<input id="designer-files" type="file" accept="image/jpeg,image/png,image/webp" multiple></label><div id="designer-layers" class="designer-layers"></div><div id="designer-adjust" hidden><div class="designer-step"><span>02</span><div><h3>Ajustez votre visuel</h3><p id="designer-gesture-hint">Glissez l’image pour la déplacer. Molette ou pincement pour zoomer. Au clavier : flèches pour déplacer, + ou − pour zoomer.</p></div></div><div class="designer-zoom" role="group" aria-label="Zoom de l’image"><button type="button" id="designer-zoom-out" aria-label="Réduire l’image">−</button><button type="button" id="designer-zoom-in" aria-label="Agrandir l’image">+</button></div><button type="button" class="designer-remove">Retirer l’image sélectionnée</button></div><div class="designer-step"><span>03</span><div><h3>Votre commande</h3><p>Le rendu est indicatif. Les dimensions seront confirmées avant impression.</p></div></div><div class="designer-fields"><label>Quantité<input type="number" id="designer-quantity" min="${Number(item.minQuantity)||1}" max="100000" value="${Number(item.minQuantity)||1}"></label><label>Votre zone<select id="designer-zone"><option value="">Choisir une zone</option><option>Pétion-Ville</option><option>Bourdon</option><option>Lalue</option><option>Turgeau</option><option>Canapé-Vert</option><option>Delmas — à vérifier</option><option>Autre zone — à vérifier</option></select></label></div><label>Remise<select id="designer-fulfilment"><option value="pickup">Retrait chez le partenaire</option><option value="delivery">Livraison, tarif à confirmer</option></select></label><label>Précisions<textarea id="designer-notes" rows="2" maxlength="2000" placeholder="Couleur, occasion, détails…"></textarea></label><p class="designer-price">Prix indicatif : ${esc(item.price)} HTG / unité</p><p id="designer-message" role="status" class="designer-message"></p><button type="button" class="button dark designer-add">Ajouter à ma sélection</button><p class="designer-disclaimer">Aperçu en préparation : la zone est provisoire et sera confirmée avant impression.</p></section></div></div>`;
  root.querySelector('.designer-close').onclick=()=>dialog.close();
  root.querySelector('#designer-files').onchange=async e=>{const files=[...e.target.files];e.target.value='';if(layers.length+files.length>maxImages){notify('Vous pouvez ajouter au maximum 5 images.');return}if(files.some(f=>!['image/jpeg','image/png','image/webp'].includes(f.type)||f.size>maxSize)){notify('Utilisez des images JPG, PNG ou WebP de 5 Mo maximum chacune.');return}try{const incoming=await Promise.all(files.map(loadFile));layers.push(...incoming);selected=layers.length-1;notify('Images ajoutées.');render()}catch{notify('Une image est illisible ou trop grande. Essayez une image de moins de 36 mégapixels.')}};
  root.querySelector('#designer-layers').onclick=e=>{const b=e.target.closest('[data-layer]');if(!b)return;selected=Number(b.dataset.layer);paintSelection(root.querySelector('.designer-print-zone'))};
  bindArtworkControls(root.querySelector('.designer-print-zone'));
  root.querySelector('.designer-remove').onclick=()=>{layers.splice(selected,1);selected=Math.max(0,Math.min(selected,layers.length-1));render()};
  root.querySelector('.designer-add').onclick=async e=>{const quantity=Number(root.querySelector('#designer-quantity').value),zone=root.querySelector('#designer-zone').value,notes=root.querySelector('#designer-notes').value.trim();if(!layers.length){notify('Ajoutez au moins une image.');return}if(!Number.isInteger(quantity)||quantity<(Number(product.minQuantity)||1)||quantity>100000||!zone){notify('Choisissez une quantité et une zone.');return}const b=e.currentTarget;b.disabled=true;try{const composed=artwork(),draftId=crypto.randomUUID();const response=await fetch(composed),blob=await response.blob();await window.anbaArtwork.put(draftId,blob);dialog.close();window.addCustomizedItem({id:product.id||null,name:product.name,quantity:String(quantity),zone,idea:notes,fulfilment:root.querySelector('#designer-fulfilment').value,example:product.example!==false,artworkId:draftId,unitPrice:product.price});}catch{notify('Impossible de conserver votre visuel sur cet appareil. Réessayez.')}finally{b.disabled=false}};
  render();dialog.showModal();
 };
})();
