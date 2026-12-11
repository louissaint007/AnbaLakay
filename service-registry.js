(function(root){
 const defaults=[{slug:'impression',label:'Impression',active:true,sort_order:0}];
 let cache=null;
 async function load(refresh=false){
  if(refresh)cache=null;
  if(cache)return cache;
  cache=(async()=>{
   const res=await fetch(SUPABASE_URL+'/rest/v1/anbalakay_services?select=slug,label,active,sort_order&active=eq.true&order=sort_order.asc,slug.asc',{headers:{apikey:SUPABASE_PUBLISHABLE_KEY}});
   if(!res.ok)throw new Error('Catégories indisponibles');
   const rows=await res.json();
   if(!Array.isArray(rows))throw new Error('Catégories invalides');
   return rows.filter(row=>row.active===true&&/^[a-z][a-z0-9-]{1,39}$/.test(row.slug)&&typeof row.label==='string'&&!['nourriture','patisserie'].includes(row.slug));
  })().catch(()=>{cache=null;return defaults});
  return cache;
 }
 root.AnbaServices={load,defaults};
})(globalThis);
