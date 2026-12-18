// No wall-clock comparisons. The database revision and the ETag are authoritative.
export function decide(local, remote, base, empty) {
  if (!remote) return base ? "conflict" : empty ? "idle" : "push";
  if (local === remote.hash) return "equal";
  if (!base) return empty ? "pull" : "conflict";
  if (remote.rev < base.rev || (remote.rev === base.rev && remote.hash !== base.hash)) return "conflict";
  if (local === base.hash) return "pull";
  return remote.rev === base.rev && !empty ? "push" : "conflict";
}

export async function digest(text) {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(bytes), n=>n.toString(16).padStart(2,"0")).join("");
}
export async function encode(text) {
  const bytes = new Uint8Array(await new Response(new Blob([text]).stream()
    .pipeThrough(new CompressionStream("gzip"))).arrayBuffer());
  const chunks = [];
  for (let i=0;i<bytes.length;i+=16384) chunks.push(String.fromCharCode(...bytes.subarray(i,i+16384)));
  return btoa(chunks.join(""));
}
export async function decode(row, validate) {
  if (!row || !Number.isSafeInteger(row.rev) || row.rev < 1 || !Number.isFinite(row.time) ||
      typeof row.body !== "string" || row.body.length > 10*1024*1024) throw Error("damaged");
  const bytes = Uint8Array.from(atob(row.body), c=>c.charCodeAt(0));
  const reader = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip")).getReader();
  let length=0;
  const parts=[];
  for (;;) {
    const {value,done}=await reader.read();
    if (done) break;
    if ((length+=value.length)>17*1024*1024) { await reader.cancel(); throw Error("oversize"); }
    parts.push(value);
  }
  const text=await new Blob(parts).text();
  if (await digest(text)!==row.hash) throw Error("damaged");
  return validate(JSON.parse(text));
}
export function nextVersion(remote, hash, body) {
  const rev=(remote?.rev??0)+1;
  const row={rev,hash,body,time:{".sv":"timestamp"}};
  return {rev,items:[row,...(remote?.items??[]).slice(0,5)]};
}

// Conditional PUT atomically rotates the five previous saves and advances the head.
export function database(url,user) {
  async function request(path,etag,body) {
    const token=await user.getIdToken();
    const target=new URL(url+"/solo/"+encodeURIComponent(user.uid)+path+".json");
    target.searchParams.set("auth",token);
    const headers=body ? {"if-match":etag,"Content-Type":"application/json"} :
      path ? {} : {"X-Firebase-ETag":"true"};
    const abort=new AbortController(), timer=setTimeout(()=>abort.abort(),20000);
    try {
      const res=await fetch(target,{method:body?"PUT":"GET",cache:"no-store",referrerPolicy:"no-referrer",
        headers,body:body?JSON.stringify(body):undefined,signal:abort.signal});
      if (res.status===412) throw Error("race");
      if ([401,403].includes(res.status)) throw Error("denied");
      if (!res.ok) throw Error("offline");
      const data=await res.json();
      return {data,etag:res.headers.get("ETag")};
    } finally { clearTimeout(timer); }
  }
  return {
    revision:async()=> (await request("/rev")).data,
    read:()=>request(""),
    write:(etag,data)=>{
      if(!etag)throw Error("missing-etag");
      return request("",etag,data);
    }
  };
}
