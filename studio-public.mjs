import {render} from './studio-layout.mjs';
const root=document.querySelector('#accueil');
const preview=window.parent!==window && new URLSearchParams(location.search).get('studio-preview')==='1';
if(root&&preview){
 addEventListener('message',event=>{if(event.origin===location.origin&&event.source===parent&&event.data?.kind==='anba-studio-layout')render(root,event.data.blocks)});
 document.addEventListener('click',e=>{if(e.target.closest('a,button,summary')){e.preventDefault();e.stopImmediatePropagation()}},true);
 parent.postMessage({kind:'anba-studio-ready'},location.origin);
}else if(root){
 try {
  const {createClient}=await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.89.0/+esm');
  const c=createClient(SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
  const {data,error}=await c.from('anbalakay_store_layout').select('blocks').eq('slot','published').maybeSingle();
  if(!error&&data?.blocks)render(root,data.blocks);
 } catch { /* Built-in storefront remains available. */ }
}
