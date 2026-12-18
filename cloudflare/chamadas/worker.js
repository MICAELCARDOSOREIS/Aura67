import { DurableObject } from "cloudflare:workers";
export default {
  async fetch(request, env) {
    if(request.headers.get("Upgrade")?.toLowerCase()!=="websocket") return new Response(null,{status:426});
    const token = request.headers.get("Sec-WebSocket-Protocol")?.split(",").map(s=>s.trim())[1];
    if (!env.CALL_SIGNING_KEY || !token || !/^[A-Za-z0-9_-]+\.[0-9a-f]{64}$/.test(token)) return new Response(null,{status:401});
    const [data,sig] = token.split(".");
    const enc=new TextEncoder();
    const key=await crypto.subtle.importKey("raw",enc.encode(env.CALL_SIGNING_KEY),{name:"HMAC",hash:"SHA-256"},false,["verify"]);
    if (!await crypto.subtle.verify("HMAC",key,Uint8Array.from(sig.match(/../g),s=>parseInt(s,16)),enc.encode(data))) return new Response(null,{status:403});
    const {room,expires,uid}=JSON.parse(atob(data.replaceAll("-","+").replaceAll("_","/")));
    if(expires<Date.now())return new Response(null,{status:403});
    return env.ROOMS.get(env.ROOMS.idFromName(room)).fetch("https://sala/"+uid,{headers:{Upgrade:"websocket"}});
  }
};
export class Sala extends DurableObject {
  async fetch(request) {
    const uid = new URL(request.url).pathname.slice(1);
    const others=this.ctx.getWebSockets().filter(s=>s.readyState===1);
    if(others.length>=4 || others.some(s=>s.deserializeAttachment().uid===uid)) return new Response(null,{status:409});
    const pair=new WebSocketPair();
    const id=crypto.randomUUID();
    this.ctx.acceptWebSocket(pair[1]);
    pair[1].serializeAttachment({id,uid});
    pair[1].send(JSON.stringify({type:"welcome",peers:others.map(s=>s.deserializeAttachment().id)}));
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
