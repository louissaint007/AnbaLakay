(() => {
 const $=id=>document.getElementById(id), cartKey='anbalakay-simulation-cart', sampleUnit=500;
 const format=new Intl.NumberFormat('fr-HT',{minimumFractionDigits:0,maximumFractionDigits:2});
 const htg=cents=>format.format(cents/100)+' HTG';
 const money=price=>typeof price==='number'&&Number.isFinite(price)&&price>=0&&price<=1e6?Math.round(price*100):null;
 function fromSnapshot(){
  try{
   const data=JSON.parse(sessionStorage.getItem(cartKey)||'[]');if(!Array.isArray(data))return [];
   return data.slice(0,100).flatMap(entry=>{
    if(!entry||typeof entry.name!=='string'||!entry.name.trim()||!['number','string'].includes(typeof entry.quantity))return [];
    const quantity=Number(entry.quantity);
    if(!Number.isInteger(quantity)||quantity<1||quantity>1e5)return [];
    const cents=money(entry.unitPrice);
    return [{name:entry.name.trim().slice(0,160),quantity,cents:cents??sampleUnit*100,sample:cents===null}];
   });
  }catch{return []}
 }
 function show(section){for(const id of ['review','wallet','confirmation'])$(id).hidden=id!==section}
 const cart=fromSnapshot();
 if(!cart.length){$('empty').hidden=false;return}
 const total=cart.reduce((sum,item)=>sum+item.quantity*item.cents,0), displayed=htg(total);
 for(const item of cart){
  const row=document.createElement('li'),text=document.createElement('div'),name=document.createElement('strong'),unit=document.createElement('span'),amount=document.createElement('b');
  name.textContent=item.name;
  unit.textContent=item.quantity+' × '+htg(item.cents)+(item.sample?' · prix fictif':'');
  amount.textContent=htg(item.quantity*item.cents);
  text.append(name,unit);row.append(text,amount);$('lines').append(row);
 }
 $('amount').textContent=$('wallet-amount').textContent=$('confirmed-amount').textContent=displayed;
 $('estimate-note').hidden=!cart.some(item=>item.sample);$('summary').hidden=false;
 $('to-wallet').onclick=()=>{$('wallet-message').textContent='';show('wallet');$('wallet-title').focus()};
 $('decline').onclick=()=>{$('wallet-message').textContent='Paiement fictif refusé. Tu peux réessayer ou annuler. Aucun argent n’a été débité.'};
 $('cancel').onclick=()=>{show('review');$('to-wallet').focus()};
 $('approve').onclick=()=>{
  const bytes=crypto.getRandomValues(new Uint8Array(4));
  $('reference').textContent='SIM-'+Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('').toUpperCase();
  show('confirmation');$('confirmation-title').focus();
 };
})();
