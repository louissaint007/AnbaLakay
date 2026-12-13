/* Normalized, centered-cover collage shared by the studio and print renderer. */
(function(){
 const layouts=Object.freeze({
  free:{label:'Libre',slots:[]},
  duo:{label:'Duo',slots:[[2,4,47.25,92],[50.75,4,47.25,92]]},
  triptych:{label:'Triptyque',slots:[[2,4,31,92],[34.5,4,31,92],[67,4,31,92]]},
  grid:{label:'Mosaïque',slots:[[2,4,47.25,44.5],[50.75,4,47.25,44.5],[2,51.5,47.25,44.5],[50.75,51.5,47.25,44.5]]}
 });
 function layout(id){return Object.hasOwn(layouts,id)?layouts[id]:layouts.free}
 function draw(ctx,width,height,layers,id='free'){
  const {slots}=layout(id);
  if(!slots.length){
   for(const {img,x,y,size,angle,flipped} of layers){
    const w=width*size/100,h=w*img.naturalHeight/img.naturalWidth;
    ctx.save();ctx.translate(width*x/100,height*y/100);
    if(angle)ctx.rotate(angle*Math.PI/180);
    if(flipped)ctx.scale(-1,1);
    ctx.drawImage(img,-w/2,-h/2,w,h);ctx.restore();
   }
   return;
  }
  slots.forEach(([xp,yp,wp,hp],i)=>{
   const img=layers[i]?.img;if(!img)return;
   const x=xp*width/100,y=yp*height/100,w=wp*width/100,h=hp*height/100;
   const scale=Math.max(w/img.naturalWidth,h/img.naturalHeight);
   const sw=w/scale,sh=h/scale;
   ctx.drawImage(img,(img.naturalWidth-sw)/2,(img.naturalHeight-sh)/2,sw,sh,x,y,w,h);
  });
 }
 window.anbaCupCollage={layouts,layout,draw};
})();
