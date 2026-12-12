// The fragment travels with the invitation link. It is never sent in the HTTP request.
const splash = document.querySelector('#splash');
const message = splash.querySelector('p');
const secret = new URLSearchParams(location.hash.slice(1)).get('key');
window.addEventListener('hashchange', () => {
  if (new URLSearchParams(location.hash.slice(1)).get('key') !== secret) location.reload();
});
const urlFor = (data, type) => URL.createObjectURL(new Blob([data], {type}));
async function openPreview() {
  if (!/^[a-zA-Z0-9_-]{43}$/.test(secret || '')) {
    message.textContent = 'Open the full preview link or scan the original QR code.';
    return;
  }
  const raw = Uint8Array.from(atob(secret.replace(/-/g,'+').replace(/_/g,'/')+'='), c => c.charCodeAt(0));
  const key = await crypto.subtle.importKey('raw',raw,'AES-GCM',false,['decrypt']);
  const response = await fetch('./preview.bin?v=7',{credentials:'omit'});
  if (!response.ok) throw Error();
  const data = new Uint8Array(await response.arrayBuffer());
  const clear = await crypto.subtle.decrypt({name:'AES-GCM',iv:data.slice(0,12)},key,data.subarray(12));
  const decode = bytes => new TextDecoder().decode(bytes);
  const headerSize = new DataView(clear).getUint32(0);
  const entries = JSON.parse(decode(clear.slice(4,4+headerSize)));
  let offset = 4+headerSize;
  const files = Object.create(null);
  for(const [name,type,length] of entries) {
    const bytes = new Uint8Array(clear,offset,length);
    files[name] = type ? urlFor(bytes,type) : decode(bytes);
    offset += length;
  }
  const icon = document.createElement('link');
  icon.rel = 'icon';
  icon.href = files['caya-favicon.png'];
  document.head.append(icon);
  const style = document.createElement('link');
  style.rel = 'stylesheet';
  style.href = urlFor(files.css.replace(/\/fonts\/([\w.-]+)/g,(_,file)=>files[file]),'text/css');
  const ready = new Promise((resolve,reject)=>{style.onload=resolve;style.onerror=reject;});
  document.head.append(style);
  const media = Object.fromEntries(Object.entries(files).filter(([k]) => /\.(jpg|png)$/.test(k)));
  const moduleURL = urlFor('const media = '+JSON.stringify(media)+';\n'+files.js,'text/javascript');
  await ready;
  await import(moduleURL);
  splash.remove();
}
openPreview().catch(() => {
  message.textContent = 'Couldn’t open the preview. Check your connection and reopen the original link.';
});
