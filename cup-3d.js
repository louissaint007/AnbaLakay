
/* Interactive, illustrative local-product mesh. Texture comes from the print layout. */
(function(){
 const TAU=2*Math.PI;
 const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
 function mesh(){
  const a=[];
  const point=(p,n,u,v,m)=>a.push(...p,...n,u,v,m);
  const quad=(v,w,x,y)=>{for(const q of [v,w,y,w,x,y])point(...q)};
  function ring(y,r,j,nY,m,v){
   const p=j*TAU/96,k=Math.hypot(1,nY);
   return [[r*Math.sin(p),y,r*Math.cos(p)],[Math.sin(p)/k,nY/k,Math.cos(p)/k],j/96,v,m];
  }
  const profile=[[-1.08,.31],[-1.045,.36],[-.99,.38],[-.48,.39],[-.39,.42],[-.25,.52],[-.11,.56],[.95,.57],[1.035,.56],[1.04,0]];
  for(let i=0;i<profile.length-1;i++){
   const [y,r]=profile[i],[y2,r2]=profile[i+1],s=Math.abs(y2-y)<.009?1:-(r2-r)/(y2-y),m=i===6?1:0;
   for(let j=0;j<96;j++)quad(ring(y,r,j,s,m,1),ring(y,r,j+1,s,m,1),ring(y2,r2,j+1,s,m,0),ring(y2,r2,j,s,m,0));
  }
  // Lid rim, lid surface, bottom closure and a low-profile sliding tab.
  function surface(ps,m){
   for(let i=0;i<ps.length-1;i++){
    const [y,r]=ps[i],[z,s]=ps[i+1],dy=z-y,ny=Math.abs(dy)<.001?(s>r?-20:20):-(s-r)/dy;
    for(let j=0;j<96;j++)quad(ring(y,r,j,ny,m,1),ring(y,r,j+1,ny,m,1),ring(z,s,j+1,ny,m,0),ring(z,s,j,ny,m,0));
   }
  }
  surface([[.985,.58],[1.005,.603],[1.085,.598],[1.12,.55],[1.126,.47],[1.13,0]],2);
  surface([[-1.08,0],[-1.08,.31]],0);
  function box(x,y,z,rx,ry,rz,m){
   const p=(i,j,k)=>[x+i*rx,y+j*ry,z+k*rz];
   for(const [n,i,j,k,l] of [
    [[0,1,0],p(-1,1,-1),p(1,1,-1),p(1,1,1),p(-1,1,1)],
    [[0,0,1],p(-1,-1,1),p(1,-1,1),p(1,1,1),p(-1,1,1)],
    [[-1,0,0],p(-1,-1,-1),p(-1,-1,1),p(-1,1,1),p(-1,1,-1)],
    [[1,0,0],p(1,-1,1),p(1,-1,-1),p(1,1,-1),p(1,1,1)],
    [[0,0,-1],p(1,-1,-1),p(-1,-1,-1),p(-1,1,-1),p(1,1,-1)]
   ])quad(...[i,j,k,l].map(v=>[v,n,0,0,m]));
  }
  box(-.10,1.15,0,.24,.028,.105,3);
  const h=[];
  function bez(p,q,r,s,n){
   for(let i=h.length?1:0;i<=n;i++){
    const t=i/n,o=1-t;h.push([o**3*p[0]+3*o*o*t*q[0]+3*o*t*t*r[0]+t**3*s[0],o**3*p[1]+3*o*o*t*q[1]+3*o*t*t*r[1]+t**3*s[1]]);
   }
  }
  bez([-.52,.69],[-.93,.70],[-1.05,.65],[-1.06,.49],10);
  bez([-1.06,.49],[-1.08,.38],[-1.06,.04],[-1.04,-.01],10);
  bez([-1.04,-.01],[-1.00,-.14],[-.80,-.17],[-.52,-.15],10);
  function tube(i,j){
   const [x,y]=h[i],u=h[Math.max(0,i-1)],v=h[Math.min(h.length-1,i+1)],d=Math.hypot(v[0]-u[0],v[1]-u[1]);
   const r=j*TAU/16,n=[-(v[1]-u[1])/d*Math.cos(r),(v[0]-u[0])/d*Math.cos(r),Math.sin(r)];
   return [[x+n[0]*.063,y+n[1]*.063,n[2]*.072],n,0,0,0];
  }
  for(let i=0;i<h.length-1;i++)for(let j=0;j<16;j++)quad(tube(i,j),tube(i,j+1),tube(i+1,j+1),tube(i+1,j));
  return new Float32Array(a);
 }
 function compile(gl,type,src){
  const s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);
  if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));
  return s;
 }
 function makeProgram(gl){
  const p=gl.createProgram();
  const vert='attribute vec3 aPos,aNormal;attribute vec2 aUV;attribute float aMaterial;uniform vec3 uView;varying vec3 vNormal;varying vec2 vUV;varying float vMaterial;'
    +'vec3 rot(vec3 p){float c=cos(uView.x),s=sin(uView.x),cy=cos(uView.y),sy=sin(uView.y);vec3 r=vec3(c*p.x+s*p.z,p.y,-s*p.x+c*p.z);return vec3(r.x,cy*r.y-sy*r.z,sy*r.y+cy*r.z);}'
    +'void main(){vec3 r=rot(aPos);float w=5.8-r.z;gl_Position=vec4((r.x+.075)*3.7*uView.z,r.y*3.7*uView.z,((w-4.)/3.7*2.-1.)*w,w);vNormal=rot(aNormal);vUV=aUV;vMaterial=aMaterial;}';
  const frag='precision mediump float;uniform sampler2D uDesign;varying vec3 vNormal;varying vec2 vUV;varying float vMaterial;'
    +'void main(){vec3 n=normalize(vNormal);float key=max(dot(n,normalize(vec3(-.60,.85,.95))),0.);float rim=max(dot(n,normalize(vec3(.78,.50,-.46))),0.);float fill=max(n.z,0.);vec3 white=vec3(.97,.975,.98);float shade=.66+.28*key+.07*rim+.06*fill;vec3 rgb=white;'
    +'if(vMaterial>.5&&vMaterial<1.5){vec4 ink=texture2D(uDesign,vec2(fract(vUV.x+.5),vUV.y));rgb=mix(white,ink.rgb,ink.a);}'
    +'if(vMaterial>1.5&&vMaterial<2.5){float gloss=pow(max(dot(reflect(normalize(vec3(.45,-.68,-.80)),n),vec3(0.,0.,1.)),0.),20.);rgb=vec3(.61,.69,.74)+gloss*.23;}'
    +'if(vMaterial>2.5)rgb=vec3(.30,.38,.43); gl_FragColor=vec4(rgb*shade,1.);}';
  for(const s of [compile(gl,gl.VERTEX_SHADER,vert),compile(gl,gl.FRAGMENT_SHADER,frag)])gl.attachShader(p,s);
  gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));
  gl.useProgram(p);return p;
 }
 window.createAnbaCup3D=function(canvas,readState,onUnavailable){
  const gl=canvas.getContext('webgl',{alpha:true,antialias:true,preserveDrawingBuffer:true});
  if(!gl)return null;
  let yaw=.12,pitch=.24,zoom=1,raf=0,dirty=true,available=true;
  const tex=document.createElement('canvas'),ctx=tex.getContext('2d');
  try{
   const pr=makeProgram(gl),vertices=mesh(),b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,vertices,gl.STATIC_DRAW);
   for(const [name,num,off] of [['aPos',3,0],['aNormal',3,12],['aUV',2,24],['aMaterial',1,32]]){
    const loc=gl.getAttribLocation(pr,name);gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,num,gl.FLOAT,false,36,off);
   }
   const texture=gl.createTexture(),camera=gl.getUniformLocation(pr,'uView');
   gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,texture);
   for(const key of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,key,gl.CLAMP_TO_EDGE);
   for(const key of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,key,gl.LINEAR);
   gl.uniform1i(gl.getUniformLocation(pr,'uDesign'),0);gl.enable(gl.DEPTH_TEST);gl.clearColor(0,0,0,0);
   const view=()=>{
    raf=0;
    if(!available||!canvas.isConnected||canvas.closest('[hidden]'))return;
    if(dirty){
     const {config,drawArtwork}=readState();
     tex.width=1024;tex.height=Math.round(1024*config.height/config.width);
     drawArtwork(ctx,tex.width,tex.height);
     gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,tex);dirty=false;
    }
    gl.viewport(0,0,canvas.width,canvas.height);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    gl.uniform3f(camera,yaw,pitch,zoom);gl.drawArrays(gl.TRIANGLES,0,vertices.length/9);
   };
   const schedule=()=>{if(!raf&&available)raf=requestAnimationFrame(view)};
   const rotate=(dx,dy)=>{yaw=(yaw+dx)%TAU; pitch=clamp(pitch+dy,-.85,.90);schedule()};
   const changeZoom=f=>{zoom=clamp(zoom*f,.65,1.38);schedule()};
   const pointers=new Map();
   let gesture=null;
   const measure=()=>{
    const [first,second]=pointers.values();
    if(!first)return null;
    if(!second)return {x:first.x,y:first.y,distance:0};
    return {x:(first.x+second.x)/2,y:(first.y+second.y)/2,
     distance:Math.max(1,Math.hypot(first.x-second.x,first.y-second.y))};
   };
   const resetGesture=()=>{
    gesture=measure();
    canvas.classList.toggle('orbit-dragging',pointers.size>0);
   };
   canvas.addEventListener('pointerdown',e=>{
    if(pointers.has(e.pointerId)||pointers.size>=2||(e.pointerType!=='touch'&&e.button!==0))return;
    if(pointers.size&&(e.pointerType!=='touch'||Array.from(pointers.values()).some(p=>p.kind!=='touch')))return;
    pointers.set(e.pointerId,{x:e.clientX,y:e.clientY,kind:e.pointerType});
    canvas.setPointerCapture(e.pointerId);
    if(pointers.size===1)canvas.focus({preventScroll:true});
    resetGesture();
   });
   canvas.addEventListener('pointermove',e=>{
    const p=pointers.get(e.pointerId);if(!p||!gesture)return;
    p.x=e.clientX;p.y=e.clientY;
    const next=measure(),dx=next.x-gesture.x,dy=next.y-gesture.y;
    if(dx||dy)rotate(dx*.012,dy*.010);
    if(gesture.distance&&next.distance!==gesture.distance)changeZoom(next.distance/gesture.distance);
    gesture=next;
   });
   for(const event of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(event,e=>{
    if(pointers.delete(e.pointerId))resetGesture();
   });
   canvas.addEventListener('keydown',e=>{
    if(e.key==='ArrowLeft')rotate(-.25,0);else if(e.key==='ArrowRight')rotate(.25,0);
    else if(e.key==='ArrowUp')rotate(0,.18);else if(e.key==='ArrowDown')rotate(0,-.18);
    else if(e.key==='+'||e.key==='=')changeZoom(1.1);else if(e.key==='-')changeZoom(1/1.1);
    else if(e.key==='Home'){yaw=.12;pitch=.24;zoom=1;schedule()}else return;
    e.preventDefault();
   });
   canvas.addEventListener('wheel',e=>{
    if(!available||(e.metaKey&&!e.ctrlKey))return;
    const unit=e.deltaMode===1?16:e.deltaMode===2?canvas.clientHeight:1;
    const delta=e.deltaY*unit;if(!Number.isFinite(delta)||!delta)return;
    // Chromium/Firefox emit trackpad pinch as a control-modified wheel event.
    e.preventDefault();
    changeZoom(Math.exp(-clamp(delta,-240,240)*(e.ctrlKey?.009:.0018)));
   },{passive:false});
   canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();available=false;onUnavailable()});
   return {schedule(){dirty=true;schedule()},rotate,reset(){yaw=.12;pitch=.24;zoom=1;schedule()},
    dispose(){available=false;cancelAnimationFrame(raf);gl.deleteTexture(texture);gl.deleteBuffer(b);gl.deleteProgram(pr)}};
  }catch{return null}
 };
})();

