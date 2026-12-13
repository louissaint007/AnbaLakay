(function(){
 function open(){return new Promise((resolve,reject)=>{const req=indexedDB.open('anbalakay-artwork',1);req.onupgradeneeded=()=>req.result.createObjectStore('drafts');req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);req.onblocked=()=>reject(Error('artwork_storage_blocked'))})}
 async function action(mode,key,value){const db=await open();return new Promise((resolve,reject)=>{const tx=db.transaction('drafts',mode),store=tx.objectStore('drafts');let request;if(mode==='readonly')request=store.get(key);else if(value===undefined)request=store.delete(key);else request=store.put(value,key);tx.oncomplete=()=>{db.close();resolve(request.result)};tx.onerror=tx.onabort=()=>{db.close();reject(tx.error||Error('artwork_storage_aborted'))}})}
 window.anbaArtwork={put:(key,value)=>action('readwrite',key,value),get:key=>action('readonly',key),remove:key=>action('readwrite',key)};
})();
