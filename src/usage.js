// Counts which pilot features get used, for deciding which pilots continue. Only the event name is sent; the server
// stores a daily count with no person, amount or label. Failures are ignored so nothing the person does waits on it.
let space=null;

export function setUsageSpace(value) {
  space=value??null;
}

export function track(event) {
  if(!space||typeof fetch!=='function')return;
  try {
    void fetch('/api/usage',{method:'POST',credentials:'same-origin',keepalive:true,
      headers:{'Content-Type':'application/json','X-Ruang-Space':space},body:JSON.stringify({event})}).catch(()=>{});
  } catch {}
}
