import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {randomUUID} from 'node:crypto';
const {createLiveClient}=createRequire(import.meta.url)('../../js/connect-live.js');

test('VPS chat retains only the table-visit selector and relies on same-origin cookies',async()=>{
  const visit=randomUUID(),nextVisit=randomUUID(),writes=new Map(),calls=[];
  let mode='public';
  const root={sessionStorage:{getItem:k=>writes.get(k),setItem:(k,v)=>writes.set(k,v),removeItem:k=>writes.delete(k)},
    AbortSignal,fetch:async(path,options)=>{calls.push({path,options});return {ok:true,json:async()=>({data:{conversation:null,messages:[]}})};}};
  let client=createLiveClient(root,()=>mode);
  assert.equal(client.setVpsBinding(visit),true);
  assert.deepEqual([...writes.values()],['vps:'+visit]);
  // New script instance on reload can recover only the selector, not the table cookie.
  client=createLiveClient(root,()=>mode);
  const marker=client.sessionForCurrent(),clientId=randomUUID();
  await client.send(marker,clientId,'سلام','fa');
  assert.equal(calls[0].path,'/api/v1/orders/connect');
  assert.equal(calls[0].options.credentials,'same-origin');
  assert.equal(calls[0].options.headers['X-Romano-Vps-Visit'],visit);
  assert.equal(calls[0].options.headers['X-Romano-Connect-Binding'],undefined);
  assert.deepEqual(JSON.parse(calls[0].options.body),{clientId,text:'سلام',language:'fa'});
  assert.equal(client.setVpsBinding(nextVisit),true);
  await assert.rejects(client.get(marker),/CONNECT_EXPIRED/);
  mode='demo';
  await assert.rejects(client.get('vps:'+nextVisit),/CONNECT_EXPIRED/);
  client.clearBinding();
  assert.equal(client.binding(),null);
  assert.equal(writes.size,0);
  assert.equal(calls.length,1);
});
