/* Exact pixel dimensions from Printful’s Travel Mug with a Handle templates (product 663). */
(function(){
 const dialog=document.querySelector('#designer-dialog'),root=document.querySelector('#designer-content');
 const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const maxImages=5,maxSize=5*1024*1024;
 const templates={
  '25':{width:2700,height:1140,guides:[586,1350,2120]},
  '40':{width:3213,height:1571,guides:[674,1606,2537]}
 };
 let layers=[],selected=0,product=null,variant='40',mockup=null,collageLayout='free';
 const collage=window.anbaCupCollage;
 function drawArtwork(ctx,width,height,design=layers,layout=collageLayout){collage.draw(ctx,width,height,design,layout)}
 function slotStyle([x,y,w,h]){return 'left:'+x+'%;top:'+y+'%;width:'+w+'%;height:'+h+'%'}
 function collageButtons(){return Object.entries(collage.layouts).map(([id,model])=>`<button type="button" data-collage-layout="${id}" aria-pressed="${id==='free'}"><span class="designer-collage-icon" aria-hidden="true">${model.slots.length?model.slots.map(slot=>`<i style="${slotStyle(slot)}"></i>`).join(''):'<i class="free"></i>'}</span><span>${model.label}</span></button>`).join('')}
 function setTemplate(value){
  if(!Object.hasOwn(templates,value))return;
  variant=value;
  const config=templates[value];
  const frame=root.querySelector('.designer-template-frame');
  frame.style.aspectRatio=config.width+' / '+config.height;
  const guide=root.querySelector('.designer-guides');
  guide.replaceChildren(...config.guides.map(x=>{
   const line=document.createElement('span');line.style.left=(100*x/config.width)+'%';return line;
  }));
  root.querySelector('#designer-template-dimensions').textContent=config.width+' × '+config.height+' px';
  mockup?.schedule();
 }
 function notify(message){root.querySelector('#designer-message').textContent=message}

 function place(img,layer){
  img.style.left=layer.x+'%';img.style.top=layer.y+'%';img.style.width=layer.size+'%';
  img.style.transform='translate(-50%,-50%) rotate('+(layer.angle||0)+'deg) scaleX('+(layer.flipped?-1:1)+')';
 }
 function paintSelection(zone){
  zone.querySelectorAll('[data-artwork-layer]').forEach(img=>img.classList.toggle('selected',Number(img.dataset.artworkLayer)===selected));
  root.querySelectorAll('[data-layer]').forEach((button,index)=>{
   button.classList.toggle('active',index===selected);button.setAttribute('aria-pressed',String(index===selected));
  });
  zone.querySelector('.designer-transform-box')?.remove();
  const l=layers[selected];if(!l||collageLayout!=='free')return;
  const box=document.createElement('div');
  box.className='designer-transform-box';box.setAttribute('aria-hidden','true');
  place(box,{...l,flipped:false});
  box.style.aspectRatio=l.img.naturalWidth+'/'+l.img.naturalHeight;
  for(const part of ['tl','tr','bl','br','rotate']){
   const h=document.createElement('span');h.dataset.transform=part;
   box.append(h);
  }
  zone.append(box);
 }
 const clamp=(n,min,max)=>Math.min(max,Math.max(min,n));
 function bindArtworkControls(zone){
  const pointers=new Map();
  let baseline=null,gesture=null,lastTap=null;
  const current=()=>collageLayout==='free'?layers[selected]:null;
  const minSize=l=>Math.min(8,55*templates[variant].height/templates[variant].width*l.img.naturalWidth/l.img.naturalHeight);
  const set=(x,y,size,angle)=>{
   const l=current();if(!l)return;
   Object.assign(l,{x:clamp(x,-25,125),y:clamp(y,-25,125),size:clamp(size,minSize(l),190),angle:((angle+540)%360+360)%360-180});
   const img=zone.querySelector('[data-artwork-layer="'+selected+'"]');if(img)place(img,l);
   const box=zone.querySelector('.designer-transform-box');if(box)place(box,{...l,flipped:false});
   mockup?.schedule();
  };
  const bounds=()=>{const r=zone.getBoundingClientRect();return {left:r.left+zone.clientLeft,top:r.top+zone.clientTop,width:zone.clientWidth,height:zone.clientHeight}};
  const frame=()=>{
   const [p,q]=[...pointers.values()],l=current();if(!p||!l)return null;
   return {x:l.x,y:l.y,size:l.size,angle:l.angle||0,px:q?(p.x+q.x)/2:p.x,py:q?(p.y+q.y)/2:p.y,d:q?Math.max(1,Math.hypot(p.x-q.x,p.y-q.y)):0};
  };
  const selectionAt=(x,y)=>Array.from(new Set(document.elementsFromPoint(x,y).filter(el=>el.hasAttribute('data-artwork-layer')&&zone.contains(el)).map(el=>Number(el.dataset.artworkLayer))));
  const select=index=>{
   if(index===selected)return;selected=index;paintSelection(zone);
   const status=root.querySelector('#designer-layer-status');
   if(status)status.textContent='Photo '+(index+1)+' sélectionnée.';
  };
  zone.addEventListener('pointerdown',e=>{
   if(!current()||pointers.size>=2||(e.pointerType==='mouse'&&e.button!==0))return;
   const handle=e.target.dataset.transform||null;
   if(!pointers.size){
    const hits=selectionAt(e.clientX,e.clientY);
    if(!hits.length&&!handle)return;
    if(!handle&&!hits.includes(selected))select(hits[0]);
    gesture={kind:handle==='rotate'?'rotate':handle?'size':'move',hits,moved:false,x:e.clientX,y:e.clientY,multi:false};
    zone.focus({preventScroll:true});
   }else if(gesture){gesture.multi=true;gesture.kind='move'}
   e.preventDefault();pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
   zone.setPointerCapture(e.pointerId);zone.classList.add('dragging');
   baseline=frame();
  });
  zone.addEventListener('pointermove',e=>{
   if(!pointers.has(e.pointerId)||!baseline||!gesture)return;
   pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
   const n=frame(),b=bounds();if(!n||!b.width||!b.height)return;
   const dx=n.px-baseline.px,dy=n.py-baseline.py;
   if(!gesture.moved&&!gesture.multi&&Math.hypot(dx,dy)<3)return;
   gesture.moved=true;
   if(gesture.kind!=='move'&&!n.d){
    const cx=b.left+b.width*baseline.x/100,cy=b.top+b.height*baseline.y/100;
    if(gesture.kind==='rotate'){
     const a=Math.atan2(n.py-cy,n.px-cx)-Math.atan2(baseline.py-cy,baseline.px-cx);
     const v=baseline.angle+a*180/Math.PI;set(baseline.x,baseline.y,baseline.size,e.shiftKey?Math.round(v/15)*15:v);
    }else{
     const fraction=Math.hypot(n.px-cx,n.py-cy)/Math.max(1,Math.hypot(baseline.px-cx,baseline.py-cy));
     set(baseline.x,baseline.y,baseline.size*fraction,baseline.angle);
    }
    return;
   }
   if(!baseline.d||!n.d){
    set(baseline.x+dx*100/b.width,baseline.y+dy*100/b.height,baseline.size,baseline.angle);
    return;
   }
   const size=clamp(baseline.size*n.d/baseline.d,minSize(current()),190),ratio=size/baseline.size;
   set((n.px-b.left)*100/b.width+(baseline.x-(baseline.px-b.left)*100/b.width)*ratio,
       (n.py-b.top)*100/b.height+(baseline.y-(baseline.py-b.top)*100/b.height)*ratio,size,baseline.angle);
  });
  const finish=e=>{
   if(!pointers.delete(e.pointerId))return;
   baseline=frame();zone.classList.toggle('dragging',pointers.size>0);
   if(pointers.size||!gesture)return;
   if(e.type==='pointerup'&&!gesture.moved&&!gesture.multi&&gesture.kind==='move'){
    const tap=performance.now(),{x,y,hits}=gesture;
    if(hits.length>1&&lastTap&&tap-lastTap.at<1100&&Math.hypot(x-lastTap.x,y-lastTap.y)<12){
     const idx=hits.indexOf(selected);select(hits[(idx+1)%hits.length]);
    }
    lastTap={x,y,at:tap};
   }else lastTap=null;
   gesture=null;
  };
  for(const type of ['pointerup','pointercancel','lostpointercapture'])zone.addEventListener(type,finish);
  zone.addEventListener('wheel',e=>{
   const l=current();if(!l||!e.deltaY||e.metaKey)return;
   const hits=selectionAt(e.clientX,e.clientY);
   if(hits.length&&!hits.includes(selected))select(hits[0]);
   if(!hits.length&&!e.ctrlKey)return;
   e.preventDefault();
   const target=current(),b=bounds();if(!b.width||!b.height)return;
   const delta=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?zone.clientHeight:1);
   const size=clamp(target.size*Math.exp(-clamp(delta,-300,300)*(e.ctrlKey?.016:.003)),minSize(target),190);
   const ax=(e.clientX-b.left)*100/b.width,ay=(e.clientY-b.top)*100/b.height,ratio=size/target.size;
   set(ax+(target.x-ax)*ratio,ay+(target.y-ay)*ratio,size,target.angle||0);
  },{passive:false});
  zone.addEventListener('keydown',e=>{
   const l=current();if(!l)return;
   const step=e.shiftKey?5:1,angle=l.angle||0;
   switch(e.key){
    case 'ArrowLeft':set(l.x-step,l.y,l.size,angle);break;
    case 'ArrowRight':set(l.x+step,l.y,l.size,angle);break;
    case 'ArrowUp':set(l.x,l.y-step,l.size,angle);break;
    case 'ArrowDown':set(l.x,l.y+step,l.size,angle);break;
    case '+':case '=':set(l.x,l.y,l.size*1.12,angle);break;
    case '-':set(l.x,l.y,l.size/1.12,angle);break;
    case 'r':case 'R':set(l.x,l.y,l.size,angle+(e.shiftKey?-15:15));break;
    default:return;
   }
   e.preventDefault();
  });
  root.querySelector('#designer-center').onclick=()=>{const l=current();if(l)set(50,50,l.size,l.angle||0)};
  root.querySelector('#designer-flip').onclick=()=>{const l=current();if(l){l.flipped=!l.flipped;render()}};
 }
 function render(){
  const zone=root.querySelector('.designer-print-zone');zone.innerHTML='';
  const {slots}=collage.layout(collageLayout);
  zone.classList.toggle('is-collage',!!slots.length);
  if(slots.length){
   slots.forEach((slot,index)=>{
    const cell=document.createElement('div');cell.className='designer-collage-slot';cell.setAttribute('style',slotStyle(slot));
    if(layers[index]){
     const img=document.createElement('img');img.src=layers[index].src;img.alt='';img.draggable=false;cell.append(img);
    }else{cell.classList.add('is-empty');cell.textContent=index+1;cell.setAttribute('aria-hidden','true')}
    zone.append(cell);
   });
  }else if(layers.length){const clip=document.createElement('div');clip.className='designer-art-clip';layers.forEach((layer,index)=>{const img=document.createElement('img');img.src=layer.src;img.alt='';img.draggable=false;img.dataset.artworkLayer=index;place(img,layer);clip.append(img)});zone.append(clip);}
  zone.tabIndex=layers.length&&!slots.length?0:-1;zone.classList.toggle('has-artwork',layers.length>0&&!slots.length);
  const list=root.querySelector('#designer-layers');list.innerHTML=layers.length?layers.map((l,i)=>`<button type="button" class="designer-layer ${i===selected?'active':''}" data-layer="${i}" aria-pressed="${i===selected}"><span>${esc(l.name)}</span><small>Image ${i+1}</small></button>`).join(''):'<p class="designer-hint">Ajoutez jusqu’à 5 images pour commencer.</p>';
  const controls=root.querySelector('#designer-adjust');controls.hidden=!layers.length;
  root.querySelector('#designer-free-tools').hidden=!!slots.length;
  root.querySelectorAll('[data-collage-layout]').forEach(btn=>btn.setAttribute('aria-pressed',String(btn.dataset.collageLayout===collageLayout)));
  const status=root.querySelector('#designer-collage-status');
  status.textContent=slots.length?(Math.min(layers.length,slots.length)+' sur '+slots.length+' cases remplies. '+(layers.length>slots.length?'Les photos en plus restent disponibles en mode Libre.':'Les cases vides ne sont pas imprimées.')):'';
  paintSelection(zone);
  mockup?.schedule();
 }
 function loadFile(file){return new Promise((resolve,reject)=>{const reader=new FileReader();reader.onerror=()=>reject(Error('lecture'));reader.onload=()=>{const img=new Image();img.onload=()=>{if(img.naturalWidth>10000||img.naturalHeight>10000||img.naturalWidth*img.naturalHeight>36000000){reject(Error('dimensions'));return}resolve({name:file.name,src:reader.result,img,x:50,y:50,size:Math.min(70,75*templates[variant].height/ templates[variant].width*img.naturalWidth/img.naturalHeight)})};img.onerror=()=>reject(Error('image'));img.src=reader.result};reader.readAsDataURL(file)})}
 function canvasArtwork(config,design,layout){
  const canvas=document.createElement('canvas');
  canvas.width=config.width;canvas.height=config.height;
  const ctx=canvas.getContext('2d',{colorSpace:'srgb'});
  drawArtwork(ctx,canvas.width,canvas.height,design,layout);
  return new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(Error('png')),'image/png'));
 }
 async function pngAt300dpi(blob){
  const bytes=new Uint8Array(await blob.arrayBuffer());
  const view=new DataView(bytes.buffer);
  // The canvas encoder may add a 96 dpi pHYs chunk. Replace it with 300 dpi.
  const density=new Uint8Array(21),dv=new DataView(density.buffer);
  dv.setUint32(0,9);density.set([112,72,89,115],4);
  dv.setUint32(8,11811);dv.setUint32(12,11811);density[16]=1;
  let crc=0xffffffff;
  for(const byte of density.subarray(4,17)){
   crc^=byte;for(let i=0;i<8;i++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);
  }
  dv.setUint32(17,(crc^0xffffffff)>>>0);
  const parts=[bytes.subarray(0,8)];
  for(let pos=8;pos+12<=bytes.length;){
   const length=view.getUint32(pos),end=pos+length+12,kind=view.getUint32(pos+4);
   if(end>bytes.length)throw Error('png');
   if(kind!==0x70485973)parts.push(bytes.subarray(pos,end));
   if(kind===0x49484452)parts.push(density);
   pos=end;
  }
  return new Blob(parts,{type:'image/png'});
 }
 dialog.addEventListener('close',()=>{if(!dialog.open)mockup?.dispose?.()});
 window.openCupDesigner=function(item){mockup?.dispose?.();product=item;layers=[];selected=0;mockup=null;collageLayout='free';root.innerHTML=`<div class="designer-shell"><header class="designer-header"><div><span>STUDIO DE PERSONNALISATION</span><h2>Votre gobelet, à votre image.</h2><p>Composez votre visuel et découvrez un premier aperçu.</p></div><button type="button" class="designer-close" aria-label="Fermer">×</button></header><div class="designer-layout"><section class="designer-preview" aria-label="Visuel du gobelet"><div class="designer-views" role="group" aria-label="Vue du visuel"><button type="button" data-design-mode="flat" aria-controls="designer-flat" aria-pressed="true">Vue à plat</button><button type="button" data-design-mode="product" aria-controls="designer-preview-product" aria-pressed="false">Aperçu du gobelet</button></div><div id="designer-flat"><div class="designer-template-head"><div><strong>Visuel d’impression à plat</strong><p id="designer-template-dimensions" aria-live="polite"></p></div><label>Gabarit du visuel<select id="designer-variant"><option value="40">40 oz</option><option value="25">25 oz</option></select></label></div><div class="designer-template-frame"><div class="designer-print-zone" role="group" aria-label="Zone d’impression" aria-describedby="designer-gesture-hint" tabindex="-1"></div><div class="designer-guides" aria-hidden="true"></div></div><div class="designer-preview-caption"><span>Les repères ne sont pas imprimés.</span><span>Gabarit indicatif</span></div></div><div id="designer-preview-product" class="designer-mockup" hidden><div class="designer-preview-kind" role="group" aria-label="Type d’aperçu"><button type="button" data-cup-preview="orbit" aria-pressed="true">3D</button><button type="button" data-cup-preview="photo" aria-pressed="false">Photo</button></div><p id="designer-3d-status" class="designer-disclaimer" role="status" hidden></p><div id="designer-orbit" class="designer-orbit" aria-label="Aperçu interactif du gobelet"><canvas id="designer-orbit-canvas" width="560" height="560" tabindex="0" aria-label="Tourner le gobelet en 3D" aria-describedby="designer-orbit-hint"></canvas><p id="designer-orbit-hint">Glisse pour tourner. Pince à deux doigts ou utilise la molette pour zoomer.</p><div class="designer-orbit-buttons" aria-label="Rotation du gobelet" role="group"><button type="button" data-orbit-turn="-1" aria-label="Tourner à gauche">←</button><button type="button" data-orbit-turn="1" aria-label="Tourner à droite">→</button><button type="button" id="designer-orbit-reset">Réinitialiser</button></div></div><div id="designer-photo" hidden><div class="designer-mockup-frame"><canvas id="designer-mockup-canvas" width="600" height="600" role="img" aria-label="Simulation de votre visuel sur le gobelet">Aperçu de votre visuel sur le gobelet.</canvas><p class="designer-mockup-error">L’aperçu du produit est indisponible. Vous pouvez continuer en vue à plat.</p></div><div class="designer-mockup-actions"><div class="designer-sides" aria-label="Côté montré" role="group"><button type="button" data-mockup-side="front" aria-pressed="true">Face</button><button type="button" data-mockup-side="back" aria-pressed="false">Dos</button></div></div></div><button type="button" class="designer-back-to-flat">Modifier le placement</button><p class="designer-disclaimer">Simulation sur un gobelet de référence. L’imprimerie locale confirme le rendu et la zone imprimable.</p></div></section><section class="designer-controls"><div class="designer-step"><span>01</span><div><h3>Ajoutez vos images</h3><p>JPG, PNG ou WebP · 5 images maximum · 5 Mo chacune.</p></div></div><label class="designer-upload">Choisir des images<input id="designer-files" type="file" accept="image/jpeg,image/png,image/webp" multiple></label><div id="designer-layers" class="designer-layers"></div><div id="designer-adjust" hidden><div class="designer-step"><span>02</span><div><h3>Composez votre visuel</h3><p>Choisissez un montage ou placez librement vos photos. Les montages utilisent les photos dans l’ordre d’ajout.</p></div></div><div class="designer-collage-choices" role="group" aria-label="Modèles de collage">${collageButtons()}</div><p id="designer-collage-status" class="designer-hint" aria-live="polite"></p><div id="designer-free-tools"><p id="designer-gesture-hint" class="designer-hint">Clique sur une photo pour la déplacer. Si elles se chevauchent, reclique au même endroit ou choisis-la dans la liste. Pince ou utilise la molette pour agrandir ; tire un coin ou la poignée ronde pour redimensionner ou tourner.</p><div class="designer-layer-tools"><button type="button" id="designer-center">Centrer</button><button type="button" id="designer-flip">Miroir</button><button type="button" id="designer-forward">Avancer</button><button type="button" id="designer-backward">Reculer</button></div><p class="designer-hint" id="designer-layer-status" aria-live="polite"></p></div><button type="button" class="designer-remove">Retirer l’image sélectionnée</button></div><div class="designer-step"><span>03</span><div><h3>Votre commande</h3><p>Vérifiez le format et le placement de votre visuel. Une imprimerie locale confirmera les dimensions imprimables et la disponibilité dans votre devis.</p></div></div><div class="designer-fields"><label>Quantité<input type="number" id="designer-quantity" min="${Number(item.minQuantity)||1}" max="100000" value="${Number(item.minQuantity)||1}"></label><label>Votre zone<select id="designer-zone"><option value="">Choisir une zone</option><option>Pétion-Ville</option><option>Bourdon</option><option>Lalue</option><option>Turgeau</option><option>Canapé-Vert</option><option>Delmas — à vérifier</option><option>Autre zone — à vérifier</option></select></label></div><label>Remise<select id="designer-fulfilment"><option value="pickup">Retrait chez le partenaire</option><option value="delivery">Livraison, tarif à confirmer</option></select></label><label>Précisions<textarea id="designer-notes" rows="2" maxlength="2000" placeholder="Couleur, occasion, détails…"></textarea></label><p class="designer-price">Prix indicatif : ${esc(item.price)} HTG / unité</p><p id="designer-message" role="status" class="designer-message"></p><button type="button" class="button dark designer-add">Ajouter au panier</button><p class="designer-disclaimer">Le fichier d’impression reste à plat et ne contient pas l’aperçu du gobelet.</p></section></div></div>`;
  const viewButtons=[...root.querySelectorAll('[data-design-mode]')];
  const sideButtons=[...root.querySelectorAll('[data-mockup-side]')];
  const preview=root.querySelector('#designer-preview-product'),flat=root.querySelector('#designer-flat');
  const kindButtons=[...root.querySelectorAll('[data-cup-preview]')],photoPane=root.querySelector('#designer-photo'),orbitPane=root.querySelector('#designer-orbit');
  const hint=root.querySelector('#designer-3d-status');
  function readDesign(){
   return {layers,config:templates[variant],variant,drawArtwork:typeof drawArtwork==='function'?drawArtwork:(ctx,w,h)=>{
    ctx.clearRect(0,0,w,h);
    for(const l of layers){const width=w*l.size/100,height=width*l.img.naturalHeight/l.img.naturalWidth;ctx.drawImage(l.img,w*l.x/100-width/2,h*l.y/100-height/2,width,height)}
   }};
  }
  const photo=window.createAnbaCupMockup?.(root.querySelector('#designer-mockup-canvas'),readDesign);
  let orbit;
  function choosePreview(kind){
   kind=orbit&&kind==='orbit'?'orbit':'photo';
   orbitPane.hidden=kind!=='orbit';photoPane.hidden=kind!=='photo';
   for(const button of kindButtons)button.setAttribute('aria-pressed',String(button.dataset.cupPreview===kind));
   if(kind==='orbit')orbit.schedule();else photo?.schedule();
  }
  function showUnavailable(){
   const button=kindButtons.find(b=>b.dataset.cupPreview==='orbit');
   button.disabled=true;hint.hidden=false;hint.textContent='La 3D n’est pas disponible dans ce navigateur. L’aperçu photo reste utilisable.';
   choosePreview('photo');
  }
  orbit=window.createAnbaCup3D?.(root.querySelector('#designer-orbit-canvas'),readDesign,()=>{orbit=null;showUnavailable()});
  mockup={schedule(){orbit?.schedule();photo?.schedule()},setSide(side){photo?.setSide(side)},dispose(){orbit?.dispose();orbit=null}};
  if(!photo)preview.classList.add('is-unavailable');
  if(orbit)choosePreview('orbit');else showUnavailable();
  for(const button of kindButtons)button.onclick=()=>choosePreview(button.dataset.cupPreview);
  for(const button of root.querySelectorAll('[data-orbit-turn]'))button.onclick=()=>orbit?.rotate(Number(button.dataset.orbitTurn)*.48,0);
  root.querySelector('#designer-orbit-reset').onclick=()=>orbit?.reset();
  function showMode(mode){
   flat.hidden=mode!=='flat';preview.hidden=mode!=='product';
   for(const control of viewButtons)control.setAttribute('aria-pressed',String(control.dataset.designMode===mode));
   if(mode==='product')mockup?.schedule();
  }
  for(const button of viewButtons)button.onclick=()=>showMode(button.dataset.designMode);
  for(const button of sideButtons)button.onclick=()=>{
   for(const control of sideButtons)control.setAttribute('aria-pressed',String(control===button));
   mockup?.setSide(button.dataset.mockupSide);
  };
  root.querySelector('.designer-back-to-flat').onclick=()=>{
   showMode('flat');(layers.length?flat.querySelector('.designer-print-zone'):viewButtons[0]).focus();
  };
  setTemplate('40');
  root.querySelector('#designer-variant').onchange=e=>setTemplate(e.target.value);
  root.querySelector('.designer-close').onclick=()=>dialog.close();
  root.querySelector('#designer-files').onchange=async e=>{const files=[...e.target.files];e.target.value='';if(layers.length+files.length>maxImages){notify('Vous pouvez ajouter au maximum 5 images.');return}if(files.some(f=>!['image/jpeg','image/png','image/webp'].includes(f.type)||f.size>maxSize)){notify('Utilisez des images JPG, PNG ou WebP de 5 Mo maximum chacune.');return}try{const first=!layers.length;const incoming=await Promise.all(files.map(loadFile));if(!dialog.open||!e.target.isConnected)return;if(layers.length+incoming.length>maxImages){notify('Vous pouvez ajouter au maximum 5 images.');return}layers.push(...incoming);selected=layers.length-1;notify('Images ajoutées.');render();if(first&&mockup){showMode('product');preview.scrollIntoView({block:'nearest'})}}catch{notify('Une image est illisible ou trop grande. Essayez une image de moins de 36 mégapixels.')}};
  root.querySelector('#designer-layers').onclick=e=>{const b=e.target.closest('[data-layer]');if(!b)return;selected=Number(b.dataset.layer);paintSelection(root.querySelector('.designer-print-zone'))};
  bindArtworkControls(root.querySelector('.designer-print-zone'));
  const reorder=delta=>{
   if(collageLayout!=='free'||!layers[selected]||selected+delta<0||selected+delta>=layers.length)return;
   const next=selected+delta;
   [layers[selected],layers[next]]=[layers[next],layers[selected]];selected=next;render();
   root.querySelector('#designer-layer-status').textContent=delta>0?'Photo avancée d’un plan.':'Photo reculée d’un plan.';
  };
  root.querySelector('#designer-forward').onclick=()=>reorder(1);
  root.querySelector('#designer-backward').onclick=()=>reorder(-1);
  root.querySelector('.designer-collage-choices').onclick=e=>{const b=e.target.closest('[data-collage-layout]');if(!b)return;collageLayout=b.dataset.collageLayout;render()};
  root.querySelector('.designer-remove').onclick=()=>{layers.splice(selected,1);selected=Math.max(0,Math.min(selected,layers.length-1));render()};
  root.querySelector('.designer-add').onclick=async e=>{const quantity=Number(root.querySelector('#designer-quantity').value),zone=root.querySelector('#designer-zone').value,notes=root.querySelector('#designer-notes').value.trim();if(!layers.length){notify('Ajoutez au moins une image.');return}if(!Number.isInteger(quantity)||quantity<(Number(product.minQuantity)||1)||quantity>100000||!zone){notify('Choisissez une quantité et une zone.');return}const b=e.currentTarget;b.disabled=true;try{const size=variant,item=product,format=templates[size],draftId=crypto.randomUUID();const blob=await pngAt300dpi(await canvasArtwork(format,layers.slice(),collageLayout));if(blob.size>10485760){notify('Le fichier final dépasse 10 Mo. Essayez un visuel plus léger.');return}await window.anbaArtwork.put(draftId,blob);if(!dialog.open||product!==item||!b.isConnected){await window.anbaArtwork.remove(draftId).catch(()=>{});return}dialog.close();window.addCustomizedItem({id:item.id||null,name:item.name+' · '+size+' oz',quantity:String(quantity),zone,idea:('Gabarit du visuel : '+size+' oz ('+format.width+' × '+format.height+' px).'+(notes?' '+notes:'')).slice(0,2000),fulfilment:root.querySelector('#designer-fulfilment').value,example:item.example!==false,artworkId:draftId,unitPrice:item.price});}catch{notify('Impossible de conserver votre visuel sur cet appareil. Réessayez.')}finally{b.disabled=false}};
  render();dialog.showModal();
 };
})();
