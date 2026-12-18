const encode = (data) => btoa(String.fromCharCode(...data)).replaceAll("+","-").replaceAll("/","_").replace(/=+$/,"");
const json = (obj) => encode(new TextEncoder().encode(JSON.stringify(obj)));

export async function deliver(endpoint, env, send = fetch) {
  const url = new URL(endpoint);
  if (url.protocol !== "https:" || url.port || url.username || url.password ||
    !/^(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|([a-z0-9-]+\.)*push\.apple\.com|([a-z0-9-]+\.)*notify\.windows\.com)$/.test(url.hostname)) return 400;
  const pub = env("VAPID_PUBLIC_KEY");
  const bytes = Uint8Array.from(atob(pub.replaceAll("-","+").replaceAll("_","/")), c=>c.charCodeAt(0));
  const key = await crypto.subtle.importKey("jwk",{kty:"EC",crv:"P-256",x:encode(bytes.slice(1,33)),y:encode(bytes.slice(33)),d:env("VAPID_PRIVATE_KEY")},{name:"ECDSA",namedCurve:"P-256"},false,["sign"]);
  const jwt = json({typ:"JWT",alg:"ES256"})+"."+json({aud:url.origin,exp:Math.floor(Date.now()/1000)+3600,sub:env("SUPABASE_URL")});
  const signature = await crypto.subtle.sign({name:"ECDSA",hash:"SHA-256"},key,new TextEncoder().encode(jwt));
  // Sem carga útil. O service worker exibe um aviso genérico.
  const r = await send(url,{method:"POST",redirect:"error",headers:{
    Authorization:"vapid t="+jwt+"."+encode(new Uint8Array(signature))+", k="+pub,
    TTL:"300", Topic:"aura67"
  },body:new Uint8Array(),signal:AbortSignal.timeout(8000)});
  return r.status;
}

export async function handle(req,env,send=fetch) {
  if (req.method!=="POST") return new Response(null,{status:405});
  const {ticket} = await req.json().catch(()=>({})) ?? {};
  if (!/^[a-f0-9-]{36}$/.test(ticket)) return new Response(null,{status:401});
  const base = env("SUPABASE_URL")+"/rest/v1/";
  const service = env("SUPABASE_SERVICE_ROLE_KEY");
  const headers = {apikey:service,Authorization:"Bearer "+service,"Content-Type":"application/json"};
  const result = await send(base+"rpc/claim_push",{method:"POST",headers,body:JSON.stringify({ticket})});
  if(!result.ok) return new Response(null,{status:503});
  const recipients = await result.json();
  if(!recipients.length) return new Response(null,{status:204});
  let sent=0;
  for(let i=0;i<recipients.length;i+=10) {
    await Promise.allSettled(recipients.slice(i,i+10).map(async ({id,endpoint})=>{
      const status=await deliver(endpoint,env,send);
      if(status===404||status===410) await send(base+"push_subscriptions?id=eq."+encodeURIComponent(id),{headers,method:"DELETE"});
      if(status>=200&&status<300) sent++;
    }));
  }
  return Response.json({sent},{status:sent===recipients.length?200:502});
}
if(import.meta.main) Deno.serve(req=>handle(req,k=>Deno.env.get(k)));
