import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { WebSocket } from 'ws';
import { assignment, command, midiBytes, createMidiSender } from '../protocol.js';
import { createBridge, portNames, tokenMatches } from '../server.js';
const a={channel:15,kind:'note',number:72,velocity:100};
test('MIDI canal 16, nota y velocidad producen Note On y Note Off a los 100 ms',()=>{
 const bytes=[],timers=[];const send=createMidiSender({sendMessage:b=>bytes.push(b)},(fn,ms)=>timers.push({fn,ms}));
 assert.deepEqual(send(a),[159,72,100]);assert.equal(timers[0].ms,100);timers[0].fn();assert.deepEqual(bytes,[[159,72,100],[143,72,0]]);
});
test('CC usa el valor configurado; CC Toggle alterna valor y cero',()=>{
 const bytes=[];const send=createMidiSender({sendMessage:b=>bytes.push(b)});
 send({...a,channel:0,kind:'cc',number:7,velocity:45});send({...a,channel:0,kind:'cc-toggle',number:7,velocity:80});send({...a,channel:0,kind:'cc-toggle',number:7,velocity:80});assert.deepEqual(bytes,[[176,7,45],[176,7,80],[176,7,0]]);
});
test('Program Change tiene dos bytes',()=>assert.deepEqual(midiBytes({...a,kind:'program',number:12}),[207,12]));
test('rechaza canal fuera de 0–15, nota/CC y velocidad fuera de 0–127, fracciones y tipos desconocidos',()=>{
 for(const v of [{...a,channel:16},{...a,channel:-1},{...a,number:128},{...a,velocity:-1},{...a,velocity:128},{...a,number:60.5},{...a,kind:'sysex'}])assert.throws(()=>assignment(v));
});
test('el trigger usa el mapeo del panel en lugar del valor por defecto',()=>assert.deepEqual(command({id:'a',type:'trigger',control:'play',assignment:a},{play:{...a,number:60}}).assignment,a));
test('rechaza controles desconocidos e IDs ausentes',()=>{assert.throws(()=>command({id:'a',type:'trigger',control:'destroy',assignment:a},{}));assert.throws(()=>command({type:'midi',...a},{}));});
test('enumera puertos con la API real de node-midi y compara el código sin aceptar coincidencias parciales',()=>{assert.deepEqual(portNames({getPortCount:()=>2,getPortName:i=>['Session 1','IAC'][i]}),[{id:0,name:'Session 1'},{id:1,name:'IAC'}]);assert.equal(tokenMatches('abc','abc'),true);assert.equal(tokenMatches('a','abc'),false);});
async function fixture(t,output){
 const config={host:'127.0.0.1',httpPort:0,websocketPort:0,allowedOrigins:['http://localhost:8080'],midi:{virtualPort:false,outputPortName:'Session 1'},assignments:{play:a}};
 const bridge=createBridge({config,output,token:'test-only-pairing-token-123456',log:()=>{}});const ports=await bridge.start();t.after(()=>bridge.close());return {...ports,token:'test-only-pairing-token-123456'};
}
async function client(ports,t){const ws=new WebSocket(`ws://127.0.0.1:${ports.websocketPort}`,{origin:'http://localhost:8080'});t.after(()=>ws.terminate());await once(ws,'open');return ws;}
function message(ws,value){const result=once(ws,'message').then(([raw])=>JSON.parse(String(raw)));ws.send(JSON.stringify(value));return result;}
test('HTTP exige emparejamiento y WS entrega la asignación editada a la salida MIDI; error nunca produce echo',async t=>{
 const sent=[];let broken=false;
 const output={getPortCount:()=>1,getPortName:()=> 'Session 1',openPort:id=>assert.equal(id,0),closePort:()=>{},sendMessage:bytes=>{if(broken)throw new Error('desconectado');sent.push(bytes);}};
 const ports=await fixture(t,output);const base=`http://127.0.0.1:${ports.httpPort}`;
 assert.equal((await fetch(`${base}/status`)).status,401);
 const healthy=await fetch(`${base}/status`,{headers:{Authorization:`Bearer ${ports.token}`}});assert.equal((await healthy.json()).midiReady,true);
 const ws=await client(ports,t);assert.equal((await message(ws,{type:'auth',token:ports.token})).midiReady,true);
 const result=await message(ws,{id:'custom',type:'trigger',control:'play',assignment:{...a,channel:3,number:65,velocity:91}});
 assert.equal(result.type,'echo');assert.deepEqual(result.bytes,[147,65,91]);assert.deepEqual(sent[0],[147,65,91]);
 assert.equal((await message(ws,{id:'custom',type:'trigger',control:'play',assignment:a})).type,'error');
 assert.equal((await message(ws,{id:'invalid',type:'trigger',control:'play',assignment:{...a,channel:99}})).type,'error');
 broken=true;
 const replies=[];ws.on('message',raw=>replies.push(JSON.parse(String(raw))));
 const error=new Promise(resolve=>ws.on('message',raw=>{const v=JSON.parse(String(raw));if(v.type==='error')resolve(v);}));
 ws.send(JSON.stringify({id:'fail',type:'trigger',control:'play',assignment:a}));await error;
 assert.equal(replies.some(v=>v.type==='echo'),false);assert.equal(replies.some(v=>v.type==='status'&&v.midiReady===false),true);
});
test('WS con código incorrecto se cierra sin permitir comandos',async t=>{const ports=await fixture(t,null);const ws=await client(ports,t);const closed=once(ws,'close');ws.send(JSON.stringify({type:'auth',token:'incorrecto'}));assert.equal((await closed)[0],4001);});
test('sin salida MIDI el puente no habilita controles ni confirma envíos',async t=>{const ports=await fixture(t,null);const ws=await client(ports,t);assert.equal((await message(ws,{type:'auth',token:ports.token})).midiReady,false);assert.equal((await message(ws,{id:'no-output',type:'trigger',control:'play',assignment:a})).type,'error');});
