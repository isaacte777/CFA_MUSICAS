import test from 'node:test';
import assert from 'node:assert/strict';
import { once, EventEmitter } from 'node:events';
import { fromBuffer } from 'osc-min';
import { WebSocket } from 'ws';
import { createDM3, dm3Command, privateIPv4 } from '../dm3.js';
import { createBridge } from '../server.js';

const base={type:'dm3:set',id:'dm3-1',group:'InCh',channel:1,parameter:'level',value:-1200};
test('DM3 CH1 -12 dB encodes the official OSC address with integer -1200',()=>{
  const packet=fromBuffer(dm3Command(base).packet);
  assert.equal(packet.address,'/yosc:req/set/MIXER:Current/InCh/Fader/Level/1/1');
  assert.deepEqual(packet.args,[{type:'integer',value:-1200}]);
});
test('DM3 pan extremes are -63 and +63 on input 16',()=>{
  for(const value of [-63,63]){
    const p=fromBuffer(dm3Command({...base,channel:16,parameter:'pan',value}).packet);
    assert.equal(p.address,'/yosc:req/set/MIXER:Current/InCh/ToSt/Pan/16/1');assert.equal(p.args[0].value,value);
  }
  assert.throws(()=>dm3Command({...base,parameter:'pan',value:64}));
});
test('DM3 main ST1 uses output balance, not input ToSt pan',()=>{
  assert.equal(fromBuffer(dm3Command({...base,group:'St',parameter:'pan',value:0}).packet).address,'/yosc:req/set/MIXER:Current/St/Out/Balance/1/1');
});
test('DM3 accepts -infinity and +10dB; rejects +10.01dB and invalid channels',()=>{
  assert.equal(fromBuffer(dm3Command({...base,value:-32768}).packet).args[0].value,-32768);
  assert.equal(fromBuffer(dm3Command({...base,value:1000}).packet).args[0].value,1000);
  for(const patch of [{value:1001},{value:-13801},{value:0.5},{channel:17},{channel:0},{group:'St',channel:2},{parameter:'solo'},{group:'Mix'},{id:''}])assert.throws(()=>dm3Command({...base,...patch}));
});
test('DM3 mute sends Fader/On 0 and activate sends 1',()=>{
  for(const value of [0,1]){const p=fromBuffer(dm3Command({...base,parameter:'on',value}).packet);assert.equal(p.address,'/yosc:req/set/MIXER:Current/InCh/Fader/On/1/1');assert.equal(p.args[0].value,value);}
  assert.throws(()=>dm3Command({...base,parameter:'on',value:2}));
});
test('DM3 adapter uses UDP port 49900 and private configured destination only',async()=>{
  const socket=new EventEmitter();let sent;
  socket.send=(packet,port,host,callback)=>{sent={packet,port,host};callback();};socket.close=()=>{};
  const dm3=createDM3({enabled:true,host:'192.168.1.100'},{socketFactory:()=>socket});
  await dm3.send(dm3Command(base));assert.equal(sent.port,49900);assert.equal(sent.host,'192.168.1.100');assert.equal(sent.packet.equals(dm3Command(base).packet),true);dm3.close();
  for(const host of ['8.8.8.8','localhost','127.0.0.1','192.168.1.256','example.com'])assert.equal(privateIPv4(host),false);
  const disabled=createDM3({enabled:false,host:'192.168.1.100'});assert.equal(disabled.configured,false);await assert.rejects(disabled.send(dm3Command(base)));
});

function reply(ws,value){const result=new Promise(resolve=>{const handle=raw=>{const data=JSON.parse(String(raw));if(data.type==='dm3:sent')return;ws.off('message',handle);resolve(data);};ws.on('message',handle);});ws.send(JSON.stringify(value));return result;}
test('authenticated web clients share last sends; pairing and reconnect send no mixer commands',async t=>{
  const writes=[];let fail=false;
  const bridge=createBridge({config:{host:'127.0.0.1',httpPort:0,websocketPort:0,allowedOrigins:['http://localhost:8080'],midi:{outputPortName:'unused',virtualPort:true},assignments:{}},token:'test-dm3-pairing-token-123456',log:()=>{},dm3Factory:()=>({configured:true,host:'192.168.1.100',send:async p=>{if(fail)throw new Error('UDP failed');writes.push(p);},close(){}})});
  const ports=await bridge.start();t.after(()=>bridge.close());
  async function connect(){const ws=new WebSocket(`ws://127.0.0.1:${ports.websocketPort}`,{origin:'http://localhost:8080'});t.after(()=>ws.terminate());await once(ws,'open');const status=await reply(ws,{type:'auth',token:'test-dm3-pairing-token-123456'});return {ws,status};}
  const a=await connect(),b=await connect();assert.equal(a.status.dm3Configured,true);assert.equal(writes.length,0);
  const update=once(b.ws,'message').then(([raw])=>JSON.parse(String(raw)));
  assert.equal((await reply(a.ws,base)).type,'dm3:ack');const event=await update;assert.equal(event.type,'dm3:sent');assert.equal(event.command.value,-1200);assert.equal(writes.length,1);
  const c=await connect();assert.deepEqual(c.status.dm3LastCommands,[dm3Command(base).command]);assert.equal(writes.length,1);
  assert.equal((await reply(c.ws,{...base,channel:17})).type,'error');assert.equal(writes.length,1);
  assert.equal((await reply(c.ws,base)).type,'dm3:ack');
  assert.equal((await reply(c.ws,base)).type,'error');assert.equal(writes.length,2);
  fail=true;assert.equal((await reply(c.ws,{...base,id:'dm3-fail'})).type,'error');assert.equal(writes.length,2);
});