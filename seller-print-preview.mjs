const accepted = new Set(['image/png', 'image/jpeg', 'image/webp']);
const bucket = 'anbalakay-quote-artwork';

export async function downloadSellerPrint(client, doc, path) {
 const {data,error}=await client.storage.from(bucket).download(path,{}, {cache:'no-store'});
 const suffix={'image/png':'png','image/jpeg':'jpg','image/webp':'webp'}[data?.type];
 if(error||!data?.size||!suffix)throw Error('file');
 const link=doc.createElement('a');
 const url=URL.createObjectURL(data);
 link.href=url;
 link.download='impression-a4.'+suffix;
 doc.body.append(link);
 link.click();
 link.remove();
 setTimeout(()=>URL.revokeObjectURL(url),10000);
}

export function sellerPrintPreviews(client, doc) {
 const urls = new Set();
 let revision = 0;
 const observer = typeof IntersectionObserver === 'function'
  ? new IntersectionObserver(entries => {
   for (const entry of entries) if (entry.isIntersecting) {
    observer.unobserve(entry.target);
    pending.get(entry.target)?.();
   }
  }, {rootMargin:'80px'}) : null;
 const pending = new WeakMap();
 const tag = (name, text) => {
  const el = doc.createElement(name);
  if (text) el.textContent = text;
  return el;
 };

 function clear() {
  revision++;
  observer?.disconnect();
  for (const url of urls) URL.revokeObjectURL(url);
  urls.clear();
 }

 function create(path) {
  const area = tag('figure');
  area.className = 'seller-print';
  const frame = tag('div'); frame.className = 'seller-print-frame';
  const note = tag('p', path ? 'Chargement de l’aperçu…' : 'Aucun fichier joint');
  frame.append(note);
  area.append(frame, tag('figcaption','Fichier envoyé par le client'));
  if (!path) return area;
  const expected = revision;
  const missing = () => { note.textContent = 'Aperçu indisponible'; };
  async function load() {
   try {
    // Use the current session and existing Storage permissions. No URL token
    // needs to leave the browser to display or open this private image.
    const {data, error} = await client.storage.from(bucket).download(path,{}, {cache:'no-store'});
    if (expected !== revision || !area.isConnected) return;
    if (error || !data?.size || !accepted.has(data.type)) { missing(); return; }
    const url = URL.createObjectURL(data);
    urls.add(url);
    const image = tag('img');
    image.alt = 'Aperçu du fichier à imprimer';
    image.decoding = 'async';
    image.onerror = () => { URL.revokeObjectURL(url); urls.delete(url); frame.replaceChildren(note); missing(); };
    const open = tag('a');
    open.href = url; open.target = '_blank'; open.rel = 'noopener noreferrer';
    open.setAttribute('aria-label','Agrandir le fichier à imprimer (nouvel onglet)');
    open.append(image);
    image.src = url;
    frame.replaceChildren(open);
   } catch { if (expected === revision) missing(); }
  }
  if (observer) { pending.set(area, () => void load()); observer.observe(area); }
  else queueMicrotask(() => void load());
  return area;
 }
 return {create, clear};
}
