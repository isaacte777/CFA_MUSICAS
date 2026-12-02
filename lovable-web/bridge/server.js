import http from 'node:http';
import https from 'node:https';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { WebSocketServer, WebSocket } from 'ws';
import { command, createMidiSender } from './protocol.js';
import { createDM3, dm3Command } from './dm3.js';

const directory = path.dirname(fileURLToPath(import.meta.url));
export function tokenMatches(input,expected) {
  if (typeof input !== 'string' || typeof expected !== 'string') return false;
  const a=Buffer.from(input), b=Buffer.from(expected);
  return a.length===b.length && timingSafeEqual(a,b);
}
export function portNames(output) {
  if (!output) return [];
  return Array.from({length:output.getPortCount()},(_,id)=>({id,name:output.getPortName(id)}));
}

export function createBridge({ config, output=null, token, tls, log=console.log, dm3Factory=createDM3 }) {
  let ready=false, sender=null, stopped=false;
  const dm3=dm3Factory(config.console), lastCommands=new Map();
  const clients=new Set(), pendingNotes=new Set();
  const send=(ws,value)=>{if(ws.readyState===WebSocket.OPEN) ws.send(JSON.stringify(value));};
  const status=()=>({type:'status',state:'connected',midiReady:ready,midiPortName:config.midi.outputPortName,dm3Configured:dm3.configured,dm3Host:dm3.host,dm3LastCommands:[...lastCommands.values()]});
  const broadcast=()=>{for(const ws of clients) if(ws.authenticated) send(ws,status());};
  function failed(error) {
    ready=false; sender=null;
    log(`[midi] Error: ${error.message}`);
    try {output?.closePort();} catch {}
    broadcast();
  }
  function openPort() {
    if (!output || ready || stopped) return;
    try {
      if (config.midi.virtualPort) output.openVirtualPort(config.midi.outputPortName);
      else {
        const ports=portNames(output);
        const found=ports.find(p=>p.name===config.midi.outputPortName);
        if(!found) throw new Error(`Puerto no encontrado: ${config.midi.outputPortName}. Disponibles: ${ports.map(p=>p.name).join(', ')}`);
        output.openPort(found.id);
      }
      sender=createMidiSender(output,(fn,ms)=>{const timer=setTimeout(()=>{pendingNotes.delete(timer);fn();},ms);pendingNotes.add(timer);},failed);
      ready=true;log(`[midi] Puerto listo: ${config.midi.outputPortName}`);broadcast();
    } catch(error) {failed(error);}
  }
  const allowed=origin=>Boolean(origin && config.allowedOrigins.includes(origin));
  const httpHandler=(req,res)=>{
    const origin=req.headers.origin;
    if(origin && !allowed(origin)){res.writeHead(403);res.end();return;}
    if(origin) {res.setHeader('Access-Control-Allow-Origin',origin);res.setHeader('Vary','Origin');}
    res.setHeader('Cache-Control','no-store');
    if(req.method==='OPTIONS'){res.setHeader('Access-Control-Allow-Headers','Authorization, Content-Type');res.setHeader('Access-Control-Allow-Methods','GET, OPTIONS');res.writeHead(204);res.end();return;}
    if(!tokenMatches(req.headers.authorization?.replace(/^Bearer /,''),token)){res.writeHead(401);res.end();return;}
    if(req.method!=='GET' || !['/','/health','/status'].includes(new URL(req.url,'http://localhost').pathname)){res.writeHead(404);res.end();return;}
    res.setHeader('Content-Type','application/json');
    let ports=[];try{ports=portNames(output);}catch{}
    res.end(JSON.stringify({ok:ready,midiReady:ready,midiPortName:config.midi.outputPortName,midiPorts:ports.map(p=>p.name),clients:[...clients].filter(ws=>ws.authenticated).length}));
  };
  const makeServer=handler=>tls?https.createServer(tls,handler):http.createServer(handler);
  const httpServer=makeServer(httpHandler),socketServer=makeServer((req,res)=>{res.writeHead(404);res.end();});
  const wss=new WebSocketServer({noServer:true,maxPayload:4096});
  socketServer.on('upgrade',(req,socket,head)=>{
    if(!allowed(req.headers.origin) || new URL(req.url,'http://localhost').pathname!=='/'){socket.write('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');socket.destroy();return;}
    wss.handleUpgrade(req,socket,head,ws=>wss.emit('connection',ws,req));
  });
  wss.on('connection',ws=>{
    clients.add(ws);ws.alive=true;ws.authenticated=false;
    const expiry=setTimeout(()=>{if(!ws.authenticated)ws.close(4001,'Emparejamiento requerido');},5000);
    ws.on('pong',()=>{ws.alive=true;});
    const seen=new Set();let windowStart=Date.now(),received=0;
    ws.on('message',async raw=>{
      try {
        const value=JSON.parse(String(raw));
        if(!ws.authenticated){
          if(value.type!=='auth' || !tokenMatches(value.token,token)){ws.close(4001,'Código incorrecto');return;}
          ws.authenticated=true;clearTimeout(expiry);send(ws,status());log('[ws] Cliente emparejado');return;
        }
        if(Date.now()-windowStart>1000){windowStart=Date.now();received=0;}
        if(++received>30)throw new Error('Demasiados comandos.');
        if(value.type==='dm3:set') {
          const parsed=dm3Command(value);
          if(seen.has(parsed.id))throw new Error('Comando duplicado.');
          seen.add(parsed.id);if(seen.size>256)seen.delete(seen.values().next().value);
          await dm3.send(parsed);
          if(stopped)return;
          const c=parsed.command;
          lastCommands.set(`${c.group}:${c.channel}:${c.parameter}`,c);
          send(ws,{type:'dm3:ack',id:parsed.id});
          for(const client of clients)if(client.authenticated)send(client,{type:'dm3:sent',command:c});
          return;
        }
        const parsed=command(value,config.assignments);
        if(seen.has(parsed.id))throw new Error('Comando duplicado.');
        seen.add(parsed.id);if(seen.size>256)seen.delete(seen.values().next().value);
        if(!ready || !sender)throw new Error('Puerto MIDI no disponible.');
        let bytes;try{bytes=sender(parsed.assignment);}catch(error){failed(error);throw error;}
        log(`[midi] ${parsed.control}: ${bytes.join(' ')} (canal ${parsed.assignment.channel+1})`);
        send(ws,{type:'echo',id:parsed.id,control:parsed.control,bytes});
      }catch(error){send(ws,{type:'error',message:error.message});}
    });
    ws.on('close',()=>{clearTimeout(expiry);clients.delete(ws);log('[ws] Cliente desconectado');});
    ws.on('error',error=>log(`[ws] ${error.message}`));
  });
  const health=setInterval(()=>{for(const ws of clients){if(!ws.alive){ws.terminate();continue;}ws.alive=false;ws.ping();}if(ready && !config.midi.virtualPort){try{if(!portNames(output).some(p=>p.name===config.midi.outputPortName))failed(new Error('El puerto MIDI se desconectó.'));}catch(error){failed(error);}}openPort();},5000);
  openPort();
  return {
    httpServer,socketServer,
    async start(){
      const listen=server=>new Promise((resolve,reject)=>{server.once('error',reject);server.listen(server===httpServer?config.httpPort:config.websocketPort,config.host,resolve);});
      await Promise.all([listen(httpServer),listen(socketServer)]);
      return {httpPort:httpServer.address().port,websocketPort:socketServer.address().port};
    },
    async close(){stopped=true;dm3.close();clearInterval(health);for(const timer of pendingNotes)clearTimeout(timer);for(const ws of clients)ws.terminate();try{output?.closePort();}catch{}await Promise.all([new Promise(r=>wss.close(r)),new Promise(r=>httpServer.close(r)),new Promise(r=>socketServer.close(r))]);}
  };
}

async function main(){
  const config=JSON.parse(fs.readFileSync(path.join(directory,'config.json'),'utf8'));
  config.host=process.env.BRIDGE_HOST || config.host || '127.0.0.1';
  config.websocketPort=Number(process.env.BRIDGE_WS_PORT || config.websocketPort);
  config.httpPort=Number(process.env.BRIDGE_HTTP_PORT || config.httpPort);
  if(process.env.BRIDGE_ALLOWED_ORIGINS)config.allowedOrigins=process.env.BRIDGE_ALLOWED_ORIGINS.split(',').map(s=>s.trim());
  if(!Array.isArray(config.allowedOrigins) || config.allowedOrigins.includes('*'))throw new Error('Configura allowedOrigins con los orígenes exactos del sitio.');
  for(const port of [config.httpPort,config.websocketPort])if(!Number.isInteger(port)||port<1||port>65535)throw new Error('Puerto TCP inválido.');
  const pairFile=path.join(directory,'pairing.txt');
  const token=process.env.BRIDGE_TOKEN || (fs.existsSync(pairFile)?fs.readFileSync(pairFile,'utf8').trim():randomBytes(24).toString('hex'));
  if(token.length<24)throw new Error('El código de emparejamiento debe tener al menos 24 caracteres.');
  if(!process.env.BRIDGE_TOKEN)fs.writeFileSync(pairFile,token,{mode:0o600});
  const tls=process.env.BRIDGE_TLS_CERT&&process.env.BRIDGE_TLS_KEY?{cert:fs.readFileSync(process.env.BRIDGE_TLS_CERT),key:fs.readFileSync(process.env.BRIDGE_TLS_KEY)}:undefined;
  if(!tls && config.host!=='127.0.0.1' && config.host!=='localhost')throw new Error('Para escuchar en la red local configura BRIDGE_TLS_CERT y BRIDGE_TLS_KEY.');
  let output=null;
  try{const midi=(await import('midi')).default;output=new midi.Output();console.log('[midi] Puertos disponibles:',portNames(output).map(p=>p.name).join(', '));}catch(error){console.error('[midi] No disponible. Reinstala midi y sus herramientas nativas:',error.message);}
  const bridge=createBridge({config,output,token,tls});
  const ports=await bridge.start();
  console.log(`[bridge] ${tls?'wss':'ws'}://${config.host}:${ports.websocketPort}; estado ${tls?'https':'http'}://${config.host}:${ports.httpPort}/status`);
  console.log(`[bridge] Código de emparejamiento en ${pairFile}. No lo publiques. Ctrl+C para cerrar.`);
  for(const signal of ['SIGINT','SIGTERM'])process.once(signal,()=>{void bridge.close().then(()=>process.exit(0));});
}
if(process.argv[1] && path.resolve(process.argv[1])===fileURLToPath(import.meta.url))main().catch(error=>{console.error('[bridge]',error.message);process.exitCode=1;});
