(() => {
 if (navigator.globalPrivacyControl === true || navigator.doNotTrack === '1') return;
 const page = document.body.dataset.trafficPage;
 if (!['boutique','impression-a4'].includes(page)) return;
 const send = () => {
  if (document.visibilityState !== 'visible' || document.prerendering) return;
  document.removeEventListener('visibilitychange',send);
  fetch(SUPABASE_URL+'/rest/v1/rpc/anbalakay_track_page',{
   method:'POST', headers:{apikey:SUPABASE_PUBLISHABLE_KEY,'Content-Type':'application/json'},
   body:JSON.stringify({p_page:page}),credentials:'omit',referrerPolicy:'no-referrer',keepalive:true
  }).catch(()=>{});
 };
 if(document.visibilityState==='visible') send(); else document.addEventListener('visibilitychange',send);
})();
