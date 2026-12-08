/* Quote and selection drafts are tab-scoped. Never store name, phone or email here. */
(function(root){
 const CART='anbalakay-cart-v1',QUOTE='anbalakay-quote';
 const TTL=24*60*60*1000;
 const uuid=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
 const bounded=(value,length)=>typeof value==='string'?value.slice(0,length):'';
 const minQuantity=value=>Math.max(1,Math.min(100000,Math.trunc(Number(value)||1)));
 function get(key){
  try{
   const value=JSON.parse(root.sessionStorage.getItem(key)||'null');
   if(value&&Number.isFinite(value.savedAt)&&Date.now()-value.savedAt<=TTL)return value.data;
   root.sessionStorage.removeItem(key);
  }catch{}
  return null;
 }
 function put(key,data){
  try{root.sessionStorage.setItem(key,JSON.stringify({savedAt:Date.now(),data}));return true}catch{return false}
 }
 function clearQuote(){try{root.sessionStorage.removeItem(QUOTE)}catch{}}
 function clean(item){
  return {key:bounded(item.key,64),id:uuid.test(item.id)?item.id:null,name:bounded(item.name,120),
   quantity:minQuantity(item.quantity),zone:bounded(item.zone,160),idea:bounded(item.idea,2000),example:item.example!==false};
 }
 function readCart(){
  const list=get(CART);
  return Array.isArray(list)?list.filter(x=>x&&typeof x==='object'&&x.key).slice(0,40).map(clean):[];
 }
 function writeCart(items){return put(CART,items.slice(0,40).map(clean))}
 function readQuote(){
  const item=get(QUOTE);
  if(!item||!uuid.test(item.id)||item.example!==false)return null;
  return clean(item);
 }
 function writeQuote(item){return put(QUOTE,clean(item))}
 function completeQuote(key){
  clearQuote();
  if(key)writeCart(readCart().filter(item=>item.key!==key));
 }
 root.AnbaQuoteDraft={readCart,writeCart,readQuote,writeQuote,clearQuote,completeQuote,minQuantity,
  validProduct:value=>typeof value==='string'&&uuid.test(value),
  newKey:()=>globalThis.crypto?.randomUUID?.()||Date.now().toString(36)+'-'+Math.random().toString(36).slice(2)};
})(globalThis);
