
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

   // Inverse cylindrical projection over the pictured upper wall. The lid and handle stay photographic.
   const top=variant==='25'?119:97,bottom=variant==='25'?288:311;
   const center=W/2;
   const half=98;
   const view=side==='back'?0:.5;
   for(let y=top-8;y<=bottom+1;y++){
    const taper=clamp((y-top)/(bottom-top),0,1)*3;
    const radius=half-taper;
    for(let x=Math.ceil(center-radius-1);x<=Math.floor(center+radius+1);x++){
     const X=(x+.5-center)/radius;
     const cutoff=clamp(radius-Math.abs(x+.5-center)+.25,0,1);
     if(!cutoff)continue;
     const edge=clamp(X,-1,1),depth=Math.sqrt(1-edge*edge);
     const arc=9*(1-depth),upper=top-arc,lower=bottom-arc*.83;
     const yy=y+.5,v=(yy-upper)/(lower-upper);
     const boundary=clamp(Math.min(yy-upper,lower-yy)+.45,0,1)*cutoff;
     if(!boundary)continue;
     const u=(1+view+Math.asin(edge)/(2*Math.PI))%1;
     const srcX=u*tw-.5,srcY=clamp(v*th-.5,0,th-1);
     const x0=Math.floor(srcX),y0=Math.floor(srcY),dx=srcX-x0,dy=srcY-y0;
     const x1=(x0+1+tw)%tw,xa=(x0+tw)%tw,y1=Math.min(th-1,y0+1);
     const indices=[(y0*tw+xa)*4,(y0*tw+x1)*4,(y1*tw+xa)*4,(y1*tw+x1)*4];
     const weights=[(1-dx)*(1-dy),dx*(1-dy),(1-dx)*dy,dx*dy];
     let coverage=0,rr=0,gg=0,bb=0;
     for(let j=0;j<4;j++){
      const k=indices[j],w=weights[j]*tex[k+3]/255;
      coverage+=w;rr+=w*tex[k];gg+=w*tex[k+1];bb+=w*tex[k+2];
     }
     if(!coverage)continue;
     const alpha=coverage*boundary,i=(y*W+x)*4;
     const specular=.075*Math.exp(-Math.pow((edge+.34)/.19,2));
     for(let c=0;c<3;c++){
      const ink=[rr,gg,bb][c]/(coverage*255),lit=data[i+c]*(ink+(1-ink)*specular);
      data[i+c]=data[i+c]*(1-alpha)+lit*alpha;
     }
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

