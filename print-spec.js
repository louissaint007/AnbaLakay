(()=>{"use strict";
const formats={all:['image/jpeg','image/png','image/webp'],png:['image/png'],jpeg:['image/jpeg']};
const names={all:'JPG, PNG ou WebP',png:'PNG',jpeg:'JPG'};
function read(f){
 if(f.get('service_type')!=='impression'||f.get('customization_type')!=='image')return null;
 const s={v:1,mode:f.get('print_mode'),side:String(f.get('print_side')||'').trim(),width:Number(f.get('print_width')),height:Number(f.get('print_height')),format:f.get('print_format'),notes:String(f.get('print_notes')||'').trim()};
 if(!valid(s))throw Error('Indiquez une zone et des dimensions d’impression valides.');
 return s;
}
function valid(s){return !!s&&s.v===1&&['full','custom'].includes(s.mode)&&typeof s.side==='string'&&s.side.length<=60&&(s.mode==='full'||s.side.trim().length>0)&&[s.width,s.height].every(x=>typeof x==='number'&&Number.isFinite(x)&&x>=.1&&x<=500)&&Math.max(s.width,s.height)/Math.min(s.width,s.height)<=10&&Object.hasOwn(formats,s.format)&&typeof s.notes==='string'&&s.notes.length<=500}
function describe(s){return valid(s)?(s.mode==='full'?'Toute la surface':s.side)+' · '+s.width+' × '+s.height+' cm · '+names[s.format]+(s.notes?' · '+s.notes:''):''}
window.AnbaPrintSpec={read,valid,describe,mime:s=>valid(s)?formats[s.format]:formats.all};
for(const box of document.querySelectorAll('[data-print-spec]')){
 const f=box.closest('form'),t=f.elements.customization_type,m=f.elements.print_mode,side=f.elements.print_side;
 const update=()=>{box.hidden=f.elements.service_type.value!=='impression'||t.value!=='image';for(const c of box.querySelectorAll('input,textarea,select'))c.disabled=box.hidden;side.required=!box.hidden&&m.value==='custom'};
 f.addEventListener('change',update);f.addEventListener('reset',()=>setTimeout(update));new MutationObserver(update).observe(t,{childList:true});update();
}
})();