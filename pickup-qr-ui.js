(function(){
 const pattern=/^[a-f0-9]{64}$/;
 function qrCanvas(raw){
  const qr=qrcode(0,'M');qr.addData(raw);qr.make();
  const size=qr.getModuleCount()+8,canvas=document.createElement('canvas'),scale=6;
  canvas.width=canvas.height=size*scale;canvas.style.maxWidth='100%';canvas.style.height='auto';
  canvas.setAttribute('role','img');canvas.setAttribute('aria-label','QR de retrait à montrer à l’imprimeur');
  const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);
  ctx.fillStyle='#000';for(let r=0;r<qr.getModuleCount();r++)for(let c=0;c<qr.getModuleCount();c++)if(qr.isDark(r,c))ctx.fillRect((c+4)*scale,(r+4)*scale,scale,scale);
  return canvas;
 }
 function mapLink(data){
  if(!data||typeof data.lat!=='number'||typeof data.lon!=='number'||!Number.isFinite(data.lat)||!Number.isFinite(data.lon)||Math.abs(data.lat)>90||Math.abs(data.lon)>180)return null;
  const a=document.createElement('a');a.href='https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(data.lat+','+data.lon);
  a.target='_blank';a.rel='noopener noreferrer';a.className='row-button';a.textContent='Ouvrir le point de retrait sur la carte';return a;
 }
 async function decodeFile(file){
  if(!file||!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>10_000_000)throw Error('image');
  const image=await createImageBitmap(file);
  try{
   const scale=Math.min(1,1300/Math.max(image.width,image.height)),c=document.createElement('canvas');
   c.width=Math.max(1,Math.floor(image.width*scale));c.height=Math.max(1,Math.floor(image.height*scale));
   const ctx=c.getContext('2d',{willReadFrequently:true});ctx.drawImage(image,0,0,c.width,c.height);
   const pixels=ctx.getImageData(0,0,c.width,c.height);
   return jsQR(pixels.data,c.width,c.height,{inversionAttempts:'attemptBoth'})?.data||'';
  }finally{image.close()}
 }
 globalThis.AnbaPickupUI={pattern,qrCanvas,mapLink,decodeFile};
})();
