(() => {
 const groups=[
  ['Boutique',[['Impressions','index.html#collections'],['Comment ça marche','index.html#comment'],['Zones de service','index.html#zones']]],
  ['Compte',[['Mes commandes','client.html'],['Mon profil','profil.html'],['Devenir partenaire','devenir-partenaire.html']]],
  ['Aide et informations',[['Aide et réclamations','legal.html#contact'],['Conditions d’utilisation','legal.html#conditions'],['Confidentialité','legal.html#confidentialite']]],
 ];
 const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text)n.textContent=text;return n;};
 const link=(name,href,cls)=>{const a=el('a',cls,name);a.href=href;return a;};
 for(const footer of document.querySelectorAll('footer.account-footer:not(.account-footer-ready)')){
  const wrap=el('div','af-wrap'), grid=el('div','af-grid'), brand=el('div','af-brand');
  brand.append(link('AnbaLakay','index.html','af-brand-link'),el('p',null,'Vos impressions, réalisées par des partenaires en Haïti.'));
  grid.append(brand);
  for(const [heading,items] of groups){
   const nav=el('nav','af-nav');nav.setAttribute('aria-label',heading);
   nav.append(el('h2','af-heading',heading));
   const list=el('ul');
   for(const [name,href] of items){const li=el('li');li.append(link(name,href));list.append(li);}
   nav.append(list);grid.append(nav);
  }
  wrap.append(grid,el('p','af-bottom','© '+new Date().getFullYear()+' AnbaLakay'));
  footer.replaceChildren(wrap);footer.classList.add('account-footer-ready');
 }
})();
