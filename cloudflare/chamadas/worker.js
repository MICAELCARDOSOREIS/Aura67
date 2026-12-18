import { DurableObject } from "cloudflare:workers";
// Live sem custo no caminho direto (mesh): quem publica mídia (anfitrião +
// convidados) tem teto baixo porque cada fluxo multiplica no upload de quem
// envia. A audiência entra somente-recepção e tem teto próprio, maior —
// o anfitrião reduz a qualidade em degraus conforme ela cresce
// (src/domain/live.ts). Com RealtimeKit (SFU) configurado este Worker nem
// é usado e a audiência escala muito além destes números.
const PUBLISHER_LIMIT = 4;
const AUDIENCE_LIMIT = 12;
export default {
  async fetch(request, env) {
    if(request.headers.get("Upgrade")?.toLowerCase()!=="websocket") return new Response(null,{status:426});
    const token = request.headers.get("Sec-WebSocket-Protocol")?.split(",").map(s=>s.trim())[1];
    if (!env.CALL_SIGNING_KEY || !token || !/^[A-Za-z0-9_-]+\.[0-9a-f]{64}$/.test(token)) return new Response(null,{status:401});
    const [data,sig] = token.split(".");
    const enc=new TextEncoder();
    const key=await crypto.subtle.importKey("raw",enc.encode(env.CALL_SIGNING_KEY),{name:"HMAC",hash:"SHA-256"},false,["verify"]);
    if (!await crypto.subtle.verify("HMAC",key,Uint8Array.from(sig.match(/../g),s=>parseInt(s,16)),enc.encode(data))) return new Response(null,{status:403});
    const {room,expires,uid,role}=JSON.parse(atob(data.replaceAll("-","+").replaceAll("_","/")));
    if(expires<Date.now())return new Response(null,{status:403});
    const safeRole=["host","audience"].includes(role)?role:"participant";
    return env.ROOMS.get(env.ROOMS.idFromName(room)).fetch("https://sala/"+uid+"?role="+safeRole,{headers:{Upgrade:"websocket"}});
  }
};
export class Sala extends DurableObject {
  async fetch(request) {
    const url = new URL(request.url);
    const uid = url.pathname.slice(1);
    const role = ["host","audience"].includes(url.searchParams.get("role")) ? url.searchParams.get("role") : "participant";
    const others=this.ctx.getWebSockets().filter(s=>s.readyState===1);
    const publishers=others.filter(s=>s.deserializeAttachment().role!=="audience").length;
    const audience=others.length-publishers;
    const full = role==="audience" ? audience>=AUDIENCE_LIMIT : publishers>=PUBLISHER_LIMIT;
    if(full || others.some(s=>s.deserializeAttachment().uid===uid))
      return new Response(JSON.stringify({error:"room_full",role}),{status:409,headers:{"Content-Type":"application/json"}});
    const pair=new WebSocketPair();
    const id=crypto.randomUUID();
    this.ctx.acceptWebSocket(pair[1]);
    pair[1].serializeAttachment({id,uid,role});
    pair[1].send(JSON.stringify({
      type:"welcome",
      peers:others.map(s=>s.deserializeAttachment().id),
      peerRoles:Object.fromEntries(others.map(s=>{const a=s.deserializeAttachment();return [a.id,a.role??"participant"]})),
      limits:{publishers:PUBLISHER_LIMIT,audience:AUDIENCE_LIMIT},
    }));
    // Avisa quem já está na sala do papel de quem chegou (contagem de
    // audiência e qualidade adaptativa do anfitrião dependem disso mesmo
    // antes de a conexão de mídia abrir).
    for(const other of others) other.send(JSON.stringify({from:id,type:"joined",role}));
    return new Response(null,{status:101,webSocket:pair[0],headers:{"Sec-WebSocket-Protocol":"aura67"}});
  }
  webSocketMessage(socket,raw) {
    if(typeof raw!=="string"||raw.length>65536)return socket.close(1008);
    let msg;
    try{msg=JSON.parse(raw)}catch{return socket.close(1008)}
    if(!["offer","answer","candidate"].includes(msg?.type))return;
    const target=this.ctx.getWebSockets().find(s=>s!==socket&&s.deserializeAttachment().id===msg.to);
    if(target?.readyState===1)target.send(JSON.stringify({from:socket.deserializeAttachment().id,type:msg.type,value:msg.value}));
  }
  webSocketClose(socket) {
    const {id}=socket.deserializeAttachment();
    for(const other of this.ctx.getWebSockets())if(other!==socket&&other.readyState===1)other.send(JSON.stringify({from:id,type:"leave"}));
  }
}
