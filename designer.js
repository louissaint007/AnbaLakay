/* Un visuel par article. Les gabarits sont indicatifs pour les imprimeries locales. */
(function(){
 const dialog=document.querySelector('#designer-dialog'),root=document.querySelector('#designer-content');
 const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const formats={
  '25':{width:2700,height:1140,label:'25 oz'},
  '40':{width:3213,height:1571,label:'40 oz'},
  mug:{width:2400,height:1050,label:'Tasse'},
  frame:{width:3000,height:4000,label:'Tableau PVC'}
 };
 const zones=['Pétion-Ville','Bourdon','Lalue','Turgeau','Canapé-Vert','Delmas - à vérifier','Autre zone - à vérifier'];
 const mime=['image/jpeg','image/png','image/webp'];
 const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
 let cleanup=()=>{};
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

 function readPhoto(file){return new Promise((resolve,reject)=>{
  const reader=new FileReader();
  reader.onerror=reject;reader.onload=()=>{
   const img=new Image();
   img.onload=()=>img.naturalWidth*img.naturalHeight>36000000||Math.max(img.naturalWidth,img.naturalHeight)>10000?reject():resolve(img);
   img.onerror=reject;img.src=reader.result;
  };
  reader.readAsDataURL(file);
 })}
 function renderPhoto(ctx,w,h,art){
  ctx.clearRect(0,0,w,h);
  if(!art)return;
  const width=w*art.size/100,height=width*art.img.naturalHeight/art.img.naturalWidth;
  ctx.drawImage(art.img,w*art.x/100-width/2,h*art.y/100-height/2,width,height);
 }
 function asPng(config,art){
  const canvas=document.createElement('canvas');canvas.width=config.width;canvas.height=config.height;
  renderPhoto(canvas.getContext('2d'),canvas.width,canvas.height,art);
  return new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error('png')),'image/png'));
 }
 function sourcePng(art){
  if(art.source?.type==='image/png')return Promise.resolve(art.source);
  const canvas=document.createElement('canvas');canvas.width=art.img.naturalWidth;canvas.height=art.img.naturalHeight;
  canvas.getContext('2d').drawImage(art.img,0,0);
  return new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error('png')),'image/png'));
 }
 function mugPreview(canvas,draw,config){
  if(canvas.closest('[hidden]'))return;
  const ctx=canvas.getContext('2d'),texture=document.createElement('canvas');
  texture.width=600;texture.height=Math.round(600*config.height/config.width);
  draw(texture.getContext('2d'),texture.width,texture.height);
  ctx.clearRect(0,0,500,400);
  ctx.fillStyle='#e9e6e1';ctx.beginPath();ctx.ellipse(236,338,154,18,0,0,Math.PI*2);ctx.fill();
  ctx.lineWidth=24;ctx.strokeStyle='#e4dfd9';ctx.beginPath();ctx.ellipse(86,195,54,61,0,0,Math.PI*2);ctx.stroke();
  ctx.save();ctx.beginPath();ctx.moveTo(100,98);ctx.lineTo(345,98);ctx.lineTo(345,286);ctx.bezierCurveTo(345,336,100,336,100,286);ctx.closePath();ctx.clip();
  ctx.fillStyle='#fff';ctx.fillRect(100,90,245,248);
  for(let x=0;x<245;x++){
   const angle=Math.asin((x+.5-122.5)/122.5),u=.5+angle/(2*Math.PI);
   const arc=1-Math.cos(angle);
   ctx.drawImage(texture,Math.round(u*599),0,1,texture.height,100+x,99-17*arc,1,223-29*arc);
  }
  const shade=ctx.createLinearGradient(100,0,345,0);shade.addColorStop(0,'#56514b44');shade.addColorStop(.35,'#ffffff00');shade.addColorStop(.67,'#ffffff00');shade.addColorStop(1,'#56514b44');ctx.fillStyle=shade;ctx.fillRect(100,90,245,248);
  ctx.restore();
  ctx.fillStyle='#c8c0b7';ctx.beginPath();ctx.ellipse(222.5,98,122.5,31,0,0,Math.PI*2);ctx.fill();
  ctx.fillStyle='#f3efeb';ctx.beginPath();ctx.ellipse(222.5,95,112,22,0,0,Math.PI*2);ctx.fill();
 }
 function bindGestures(zone,read,apply){
  const points=new Map();
  const center=()=>{const [p,q]=[...points.values()];return !p?null:q?{x:(p.x+q.x)/2,y:(p.y+q.y)/2,d:Math.max(1,Math.hypot(p.x-q.x,p.y-q.y))}:{...p,d:0}};
  let start=null;
  const begin=()=>{start=points.size?{point:center(),art:{...read()}}:null;zone.classList.toggle('dragging',points.size>0)};
  const anchored=(art,from,to,r,scale)=>{const size=clamp(art.size*scale,1,art.max),ratio=size/art.size;
   const px=(from.x-r.left)*100/r.width,py=(from.y-r.top)*100/r.height;
   apply(px+(art.x-px)*ratio+(to.x-from.x)*100/r.width,py+(art.y-py)*ratio+(to.y-from.y)*100/r.height,size);
  };
  zone.onpointerdown=e=>{
   if(!read()||points.size>=2||(e.pointerType==='mouse'&&e.button!==0))return;
   e.preventDefault();points.set(e.pointerId,{x:e.clientX,y:e.clientY});zone.setPointerCapture(e.pointerId);zone.focus({preventScroll:true});begin();
  };
  zone.onpointermove=e=>{
   if(!points.has(e.pointerId)||!start||!read())return;
   points.set(e.pointerId,{x:e.clientX,y:e.clientY});
   const p=center(),r=zone.getBoundingClientRect();if(!r.width||!r.height)return;
   anchored(start.art,start.point,p,r,p.d&&start.point.d?p.d/start.point.d:1);
  };
  const end=e=>{if(points.delete(e.pointerId))begin()};
  zone.onpointerup=end;zone.onpointercancel=end;zone.onlostpointercapture=end;
  zone.addEventListener('wheel',e=>{
   const art=read();if(!art||!e.deltaY||e.metaKey)return;
   const r=zone.getBoundingClientRect();if(!r.width||!r.height)return;
   e.preventDefault();
   const p={x:e.clientX,y:e.clientY},delta=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?r.height:1);
   anchored(art,p,p,r,Math.exp(-clamp(delta,-300,300)*(e.ctrlKey?.016:.003)));
  },{passive:false});
  zone.onkeydown=e=>{
   const l=read();if(!l)return;const step=e.shiftKey?5:1;
   const position={ArrowLeft:[-step,0],ArrowRight:[step,0],ArrowUp:[0,-step],ArrowDown:[0,step]}[e.key];
   if(position)apply(l.x+position[0],l.y+position[1],l.size);
   else if(e.key==='+'||e.key==='='||e.key==='-')apply(l.x,l.y,l.size*(e.key==='-'?1/1.12:1.12));
   else return;e.preventDefault();
  };
 }
 dialog.addEventListener('close',()=>{if(!dialog.open)cleanup()});
 window.openPrintDesigner=function(item,draft){
  cleanup();let artwork=null,revision=0,orbit=null,photo=null,disposed=false,reading=false,saving=false;
  const spec=item.printSpec||null,allowed=window.AnbaPrintSpec?.mime(spec)||mime;const kind=item.type,isCup=!spec&&kind==='cup',isPVC=Boolean(spec)||kind==='frame';
  const previewOnly=item.example!==false&&!['localhost','127.0.0.1'].includes(location.hostname);
  const stored=draft?.settings||{};
  let variant=isCup?(stored.variant==='25'?'25':'40'):kind;
  const config=()=>spec?{width:Math.max(1,Math.round(1800*spec.width/Math.max(spec.width,spec.height))),height:Math.max(1,Math.round(1800*spec.height/Math.max(spec.width,spec.height)))}:formats[variant];
  root.innerHTML='<div class="designer-shell '+(isPVC?'designer-model-pvc':'')+'"><header class="designer-header"><div><span>STUDIO DE PERSONNALISATION</span><h2>'+esc(item.name)+'</h2><p>'+(previewOnly?'Modèle de démonstration. Essayez votre image, sans commande.':'Ajoutez un visuel et ajustez son placement.')+'</p></div><button type="button" class="designer-close" aria-label="Fermer">×</button></header><div class="designer-layout"><section class="designer-preview" aria-label="Personnalisation du produit">'+
  (!isPVC?'<div class="designer-views" role="group" aria-label="Vue du visuel"><button type="button" data-design-mode="flat" aria-pressed="true">Placement</button><button type="button" data-design-mode="product" aria-pressed="false">Aperçu sur '+(isCup?'le gobelet':'la tasse')+'</button></div>':'')+
  '<div id="designer-flat"><div class="designer-template-head"><div><strong>'+(spec?esc(window.AnbaPrintSpec.describe(spec)):isPVC?'Face du tableau PVC, sans cadre':"Surface d’impression indicative")+'</strong></div>'+
  (isCup?'<label>Format du gobelet<select id="designer-variant"><option value="40">40 oz</option><option value="25">25 oz</option></select></label>':'')+
  '</div><div class="designer-template-frame"><div class="designer-print-zone" role="group" aria-label="Zone d’impression" aria-describedby="designer-gesture-hint" tabindex="-1"><div class="designer-art-clip"></div></div></div><div class="designer-preview-caption"><span>'+(spec?'Le visuel est cadré à la zone indiquée par l’atelier.':isPVC?'Toute la face est personnalisable.':previewOnly?'Placement indicatif.':'Placement indicatif, à confirmer au devis.')+'</span></div></div>'+
  (isCup?"<div id=\"designer-preview-product\" class=\"designer-mockup\" hidden><div class=\"designer-preview-kind\" role=\"group\" aria-label=\"Type d’aperçu\"><button type=\"button\" data-cup-preview=\"orbit\" aria-pressed=\"true\">3D</button><button type=\"button\" data-cup-preview=\"photo\" aria-pressed=\"false\">Photo</button></div><p id=\"designer-3d-status\" class=\"designer-disclaimer\" role=\"status\" hidden></p><div id=\"designer-orbit\" class=\"designer-orbit\" aria-label=\"Aperçu interactif du gobelet\"><canvas id=\"designer-orbit-canvas\" width=\"560\" height=\"560\" tabindex=\"0\" aria-label=\"Tourner le gobelet en 3D\" aria-describedby=\"designer-orbit-hint\"></canvas><p id=\"designer-orbit-hint\">Glisse pour tourner. Pince à deux doigts ou utilise la molette pour zoomer.</p><div class=\"designer-orbit-buttons\" aria-label=\"Rotation du gobelet\" role=\"group\"><button type=\"button\" data-orbit-turn=\"-1\" aria-label=\"Tourner à gauche\">←</button><button type=\"button\" data-orbit-turn=\"1\" aria-label=\"Tourner à droite\">→</button><button type=\"button\" id=\"designer-orbit-reset\">Réinitialiser</button></div></div><div id=\"designer-photo\" hidden><div class=\"designer-mockup-frame\"><canvas id=\"designer-mockup-canvas\" width=\"600\" height=\"600\" role=\"img\" aria-label=\"Simulation de votre visuel sur le gobelet\">Aperçu de votre visuel sur le gobelet.</canvas><p class=\"designer-mockup-error\">L’aperçu du produit est indisponible. Vous pouvez continuer en vue à plat.</p></div><div class=\"designer-mockup-actions\"><div class=\"designer-sides\" aria-label=\"Côté montré\" role=\"group\"><button type=\"button\" data-mockup-side=\"front\" aria-pressed=\"true\">Face</button><button type=\"button\" data-mockup-side=\"back\" aria-pressed=\"false\">Dos</button></div></div></div><button type=\"button\" class=\"designer-back-to-flat\">Modifier le placement</button><p class=\"designer-disclaimer\">Simulation sur un gobelet de référence. L’imprimerie locale confirme le rendu et la zone imprimable.</p></div>":isPVC?'':'<div id="designer-preview-product" hidden><canvas class="designer-plain-preview" width="500" height="400" role="img" aria-label="Simulation de l’impression sur la tasse"></canvas><button type="button" class="designer-back-to-flat">Modifier le placement</button><p class="designer-disclaimer">'+(previewOnly?'Aperçu indicatif.':'Simulation indicative. Les dimensions seront confirmées au devis.')+'</p></div>')+
  '</section><section class="designer-controls">'+
  '<div class="designer-step"><span>01</span><div><h3>Votre image</h3><p>'+(previewOnly?'JPG, PNG ou WebP · 5 Mo maximum.':'Facultative pour le panier. JPG, PNG ou WebP · 5 Mo maximum.')+'</p></div></div><label class="designer-upload"><span id="designer-upload-label">Choisir une image</span><input id="designer-files" type="file" accept="'+allowed.join(',')+'"></label><p id="designer-filename" class="designer-hint designer-filename" aria-live="polite"></p><p id="designer-gesture-hint" class="designer-hint">Glissez pour déplacer l’image. Utilisez la molette ou pincez à deux doigts pour zoomer et dézoomer.</p><button type="button" class="designer-remove" hidden>Retirer l’image</button>'+
  '<div class="designer-order-fields"'+(previewOnly?' hidden':'')+'><div class="designer-step"><span>02</span><div><h3>Votre demande</h3><p>L’imprimeur local confirmera les dimensions réelles et la disponibilité dans le devis.</p></div></div><div class="designer-fields"><label>Quantité<input type="number" id="designer-quantity" min="'+(Number(item.minQuantity)||1)+'" max="100000" value="'+(Number(item.minQuantity)||1)+'"></label><label>Votre zone (facultative)<select id="designer-zone"><option value="">Choisir plus tard</option>'+zones.map(zone=>'<option>'+esc(zone)+'</option>').join('')+'</select></label></div><label>Remise<select id="designer-fulfilment"><option value="pickup">Retrait chez le partenaire</option><option value="delivery">Livraison, tarif à confirmer</option></select></label><label>Précisions<textarea id="designer-notes" rows="2" maxlength="2000" placeholder="Couleur, format, occasion…"></textarea></label><p class="designer-price">'+(item.price==='sur devis'?'Prix sur devis':'Prix indicatif : '+esc(item.price)+' HTG / unité')+'</p></div><p id="designer-message" role="status" class="designer-message"></p><a class="designer-save-login" href="connexion.html" target="_blank" rel="noopener" hidden>Se connecter dans un nouvel onglet</a><a class="designer-save-account" href="client.html" hidden>Voir mes aperçus dans Mon espace</a><button type="button" class="designer-save" hidden>Enregistrer mon aperçu</button><button type="button" class="button dark designer-add"'+(previewOnly?' hidden disabled':'')+'>Ajouter au panier</button><p class="designer-disclaimer">'+(previewOnly?'Aperçu seulement. Ce modèle ne peut pas être commandé pour le moment.':'Le visuel reste sur cet appareil jusqu’à l’envoi d’une demande de devis.')+'</p></section></div></div>';
  const get=s=>root.querySelector(s),all=s=>[...root.querySelectorAll(s)];
  const zone=get('.designer-print-zone'),clip=get('.designer-art-clip'),preview=get('#designer-preview-product'),flat=get('#designer-flat'),file=get('#designer-files'),remove=get('.designer-remove'),add=get('.designer-add'),save=get('.designer-save'),saveLogin=get('.designer-save-login'),saveAccount=get('.designer-save-account');
  cleanup=()=>{disposed=true;orbit?.dispose();orbit=null};
  const say=text=>{get('#designer-message').textContent=text};
  const draw=(ctx,w,h)=>renderPhoto(ctx,w,h,artwork);
  const readDesign=()=>({layers:artwork?[artwork]:[],config:config(),variant,drawArtwork:draw});
  const schedule=()=>{orbit?.schedule();photo?.schedule();if(!spec&&kind==='mug')mugPreview(get('.designer-plain-preview'),draw,config())};
  const format=()=>{get('.designer-template-frame').style.aspectRatio=config().width+' / '+config().height};
  const place=()=>{if(artwork)Object.assign(artwork.img.style,{left:artwork.x+'%',top:artwork.y+'%',width:artwork.size+'%'});schedule()};
  function refresh(){
   clip.replaceChildren(...(artwork?[artwork.img]:[]));zone.classList.toggle('has-artwork',!!artwork);zone.tabIndex=artwork?0:-1;
   get('#designer-filename').textContent=artwork?.filename||'';
   get('#designer-upload-label').textContent=artwork?'Remplacer l’image':'Choisir une image';remove.hidden=!artwork;
   save.hidden=!artwork;save.disabled=saving||reading;
   place();
  }
  function maxSize(img){return Math.max(220,155*config().height/config().width*img.naturalWidth/img.naturalHeight)}
  function defaultSize(img){const cover=Math.max(100,100*config().height/config().width*img.naturalWidth/img.naturalHeight);return isPVC?cover:clamp(85*config().height/config().width*img.naturalWidth/img.naturalHeight,1,100)}
  bindGestures(zone,()=>artwork,(x,y,size)=>{
   artwork.x=clamp(x,0,100);artwork.y=clamp(y,0,100);artwork.size=clamp(size,1,artwork.max);place();
  });
  function mode(value){
   if(!preview)return;flat.hidden=value!=='flat';preview.hidden=value!=='product';
   all('[data-design-mode]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.designMode===value)));
   schedule();
  }
  all('[data-design-mode]').forEach(b=>b.onclick=()=>mode(b.dataset.designMode));
  const back=get('.designer-back-to-flat');
  if(back)back.onclick=()=>{mode('flat');(artwork?zone:file).focus()};
  if(isCup){
   const pane=get('#designer-orbit'),pic=get('#designer-photo'),orbitButton=get('[data-cup-preview="orbit"]');
   function view(value){
    value=orbit&&value==='orbit'?'orbit':'photo';pane.hidden=value!=='orbit';pic.hidden=value!=='photo';
    all('[data-cup-preview]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.cupPreview===value)));schedule();
   }
   function fallback(){orbitButton.disabled=true;view('photo');}
   photo=window.createAnbaCupMockup?.(get('#designer-mockup-canvas'),readDesign);
   orbit=window.createAnbaCup3D?.(get('#designer-orbit-canvas'),readDesign,()=>{orbit=null;fallback()});
   if(orbit)view('orbit');else fallback();
   all('[data-cup-preview]').forEach(b=>b.onclick=()=>view(b.dataset.cupPreview));
   all('[data-orbit-turn]').forEach(b=>b.onclick=()=>orbit?.rotate(Number(b.dataset.orbitTurn)*.48,0));
   get('#designer-orbit-reset').onclick=()=>orbit?.reset();
   all('[data-mockup-side]').forEach(b=>b.onclick=()=>{all('[data-mockup-side]').forEach(c=>c.setAttribute('aria-pressed',String(b===c)));photo?.setSide(b.dataset.mockupSide)});
   get('#designer-variant').onchange=e=>{variant=e.target.value;if(artwork){artwork.max=maxSize(artwork.img);artwork.size=clamp(artwork.size,1,artwork.max)}format();place()};
  }
  get('.designer-close').onclick=()=>dialog.close();
  file.onchange=async()=>{
   const chosen=file.files[0];file.value='';if(!chosen)return;
   const id=++revision;reading=false;
   if(!allowed.includes(chosen.type)||chosen.size>5*1024*1024){if(spec){artwork=null;refresh()}say('Respectez le format indiqué par l’atelier et la limite de 5 Mo.');return}
   reading=true;say('Chargement du visuel…');
   try{
    const img=await readPhoto(chosen);if(disposed||!dialog.open||id!==revision)return;
    img.alt='';img.draggable=false;artwork={img,x:50,y:50,size:defaultSize(img),max:maxSize(img),filename:chosen.name,source:chosen};
    say('Image ajoutée.');refresh();mode('flat');
    zone.scrollIntoView({block:'nearest'});zone.focus({preventScroll:true});
   }catch{if(!disposed&&id===revision)say('Cette image est illisible ou trop grande.')}finally{if(id===revision){reading=false;save.disabled=saving}}
  };
  remove.onclick=()=>{revision++;reading=false;artwork=null;saveLogin.hidden=saveAccount.hidden=true;say('Image retirée.');refresh();file.focus()};
  save.onclick=async()=>{
   if(!artwork||reading||saving||!dialog.open)return;
   saveLogin.hidden=saveAccount.hidden=true;
   if(!window.anbaPrintPreviews?.save){say('L’enregistrement est momentanément indisponible.');return}
   const pose={...artwork},rev=revision,quantity=get('#designer-quantity').valueAsNumber;
   const min=Number(item.minQuantity)||1;
   if(!previewOnly&&(!Number.isInteger(quantity)||quantity<min||quantity>100000)){
    say('Indiquez une quantité entre '+min+' et 100 000.');get('#designer-quantity').focus();return;
   }
   const dimensions=config(),settings={position:{x:pose.x,y:pose.y},size:pose.size,variant,printSpec:spec,quantity:previewOnly?null:quantity};
   const current=()=>!disposed&&dialog.open&&revision===rev;
   saving=true;save.disabled=true;say('Enregistrement de votre aperçu…');
   try{
    const [source,preview]=await Promise.all([sourcePng(pose),asPng(dimensions,pose).then(pngAt300dpi)]);
    if(!current())return;
    if(source.size>10485760||preview.size>10485760){say('L’image ou son aperçu dépasse 10 Mo. Essayez une image plus légère.');return}
    await window.anbaPrintPreviews.save({productId:item.id||null,kind,name:item.name,source,preview,settings});
    if(current()){say('Aperçu enregistré dans Mon espace.');saveAccount.hidden=false;}
   }catch(error){
    if(!current())return;
    if(error?.code==='auth_required'){say('Connectez-vous dans un nouvel onglet, puis revenez ici pour enregistrer votre aperçu.');saveLogin.hidden=false;}
    else say('Impossible d’enregistrer l’aperçu. Votre image est toujours ici. Réessayez.');
   }finally{saving=false;if(!disposed)save.disabled=reading;}
  };
  add.onclick=async()=>{if(spec&&!artwork){say('Ajoutez le fichier d’impression avant de poursuivre.');file.focus();return;}
   if(previewOnly)return;
   const quantity=Number(get('#designer-quantity').value),area=get('#designer-zone').value;
   if(reading){say('Votre image est en cours de chargement. Réessayez dans un instant.');return}
   if(!Number.isInteger(quantity)||quantity<(Number(item.minQuantity)||1)||quantity>100000){say('Indiquez une quantité entre '+(Number(item.minQuantity)||1)+' et 100 000.');get('#designer-quantity').focus();return}
   const pose=artwork?{...artwork}:null,chosenVariant=variant,dimensions=config(),rev=revision;
   const fulfilment=get('#designer-fulfilment').value,notes=get('#designer-notes').value.trim();
   add.disabled=true;
   if(pose)say('Préparation de votre visuel…');
   let id=null;
   try{if(pose){
    id=crypto.randomUUID();
    const png=await pngAt300dpi(await asPng(dimensions,pose));
    if(png.size>10485760){say('Le fichier final dépasse 10 Mo. Essayez une image plus légère.');return}
    await window.anbaArtwork.put(id,png);
    if(disposed||!dialog.open||rev!==revision||chosenVariant!==variant){await window.anbaArtwork.remove(id).catch(()=>{});return}}
    dialog.close();
    window.addCustomizedItem({id:item.id||null,thumbType:item.type,name:item.name+(isCup?' · '+dimensions.label:''),quantity:String(quantity),zone:area,idea:[(isCup?dimensions.label:'')+(pose?(isCup?' · ':'')+'Gabarit de prévisualisation '+dimensions.width+' × '+dimensions.height+' px, à confirmer par l’imprimeur.':''),spec?window.AnbaPrintSpec.describe(spec):'',notes].filter(Boolean).join(' ').slice(0,2000),fulfilment,example:item.example!==false,artworkId:id,unitPrice:item.price});
   }catch{if(!disposed)say('Impossible de conserver le visuel sur cet appareil. Réessayez.')}finally{add.disabled=false}
  };
  if(isCup)get('#designer-variant').value=variant;
  const restoredQty=stored.quantity,min=Number(item.minQuantity)||1;
  if(!previewOnly&&Number.isInteger(restoredQty)&&restoredQty>=min&&restoredQty<=100000)get('#designer-quantity').value=String(restoredQty);
  format();refresh();if(!dialog.open)dialog.showModal();
  if(draft?.source instanceof Blob&&draft.source.type==='image/png'&&draft.source.size<=10485760){
   const id=++revision;
   reading=true;save.disabled=true;say('Ouverture de votre aperçu…');
   readPhoto(draft.source).then(img=>{
    if(disposed||!dialog.open||id!==revision)return;
    const bounded=(v,min,max,fallback)=>Number.isFinite(v)?clamp(v,min,max):fallback;
    const max=maxSize(img);img.alt='';img.draggable=false;
    artwork={img,x:bounded(stored.position?.x,0,100,50),y:bounded(stored.position?.y,0,100,50),size:bounded(stored.size,1,max,defaultSize(img)),max,filename:'Image enregistrée',source:draft.source};
    say('Aperçu ouvert. Vous pouvez modifier votre image.');refresh();
   }).catch(()=>{if(!disposed&&id===revision)say('Impossible de rouvrir le visuel. Vous pouvez choisir une nouvelle image.');})
   .finally(()=>{if(id===revision){reading=false;save.disabled=saving}});
  }else if(draft){say('Impossible de rouvrir le visuel. Vous pouvez choisir une nouvelle image.');}
 };
})();
