
/* Live visualization only. Printing continues to use the independent flat PNG. */
(function(){
 const image=new Image();
 const photoReady=new Promise(resolve=>{
  image.onload=()=>resolve(true);image.onerror=()=>resolve(false);
  image.src='gobelet-reference.png';
 });
 function clamp(n,a,b){return Math.min(b,Math.max(a,n))}
 function paintLayers(ctx,layers,w,h){
  ctx.clearRect(0,0,w,h);
  for(const l of layers){
   const lw=w*l.size/100,lh=lw*l.img.naturalHeight/l.img.naturalWidth;
   ctx.drawImage(l.img,w*l.x/100-lw/2,h*l.y/100-lh/2,lw,lh);
  }
 }
 window.createAnbaCupMockup=function(canvas,readState){
  const out=canvas.getContext('2d',{willReadFrequently:true});
  const texture=document.createElement('canvas'),t=texture.getContext('2d',{willReadFrequently:true});
  let queued=0,base=null,side='front',ready=false;
  const W=canvas.width,H=canvas.height;
  function resetPhoto(){
   out.save();
   if(side==='back'){out.translate(W,0);out.scale(-1,1)}
   out.drawImage(image,0,0,W,H);
   out.restore();
   base=out.getImageData(0,0,W,H);
  }
  function draw(){
   queued=0;
   if(!ready||!canvas.isConnected||canvas.closest('[hidden]'))return;
   if(!base)resetPhoto();
   const {layers,config,variant,drawArtwork}=readState();
   if(!layers.length){out.putImageData(base,0,0);return}
   texture.width=800;texture.height=Math.round(800*config.height/config.width);
   const tw=texture.width,th=texture.height;
   if(drawArtwork)drawArtwork(t,tw,th);else paintLayers(t,layers,tw,th);
   const tex=t.getImageData(0,0,tw,th).data;
   const output=new ImageData(new Uint8ClampedArray(base.data),W,H);
   const data=output.data;
   // Bound to the straight upper wall of the pictured vessel, not the lid, handle or base.
   const left=204,right=397;
   const top=variant==='25'?116:94,bottom=variant==='25'?292:317;
   const center=(left+right)/2,half=(right-left)/2;
   for(let x=left;x<=right;x++){
    const cylinder=clamp((x-center)/half,-1,1);
    const sweep=Math.asin(cylinder)/Math.PI*.50;
    const uv=(1+(side==='back'?0:.5)+sweep)%1;
    const sx=clamp(Math.floor(uv*tw),0,tw-1);
    const arc=7*(1-Math.sqrt(1-cylinder*cylinder));
    const upper=top-arc,lower=bottom-arc*.70;
    const edge=clamp(Math.min(x-left+0.25,right-x+0.25)/2,0,1);
    for(let y=Math.floor(upper);y<=Math.ceil(lower);y++){
     const v=(y+0.5-upper)/(lower-upper);
     if(v<0||v>=1)continue;
     const ty=clamp(Math.floor(v*th),0,th-1);
     const i=(y*W+x)*4,j=(ty*tw+sx)*4;
     const alpha=tex[j+3]/255*edge*clamp(Math.min(y+.5-upper,lower-y+.5),0,1);
     if(alpha===0)continue;
     for(let c=0;c<3;c++)data[i+c]*=1-alpha*(1-tex[j+c]/255);
    }
   }
   out.putImageData(output,0,0);
  }
  function schedule(){if(!queued)queued=requestAnimationFrame(draw)}
  photoReady.then(ok=>{
   if(!canvas.isConnected)return;
   if(!ok){canvas.closest('.designer-mockup').classList.add('is-unavailable');return}
   ready=true;resetPhoto();schedule();
  });
  return {schedule,setSide(next){if(side!==next){side=next;base=null;schedule()}}};
 };
})();

