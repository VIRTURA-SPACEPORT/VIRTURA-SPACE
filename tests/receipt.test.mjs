import test from 'node:test';
import assert from 'node:assert/strict';
import {handleReceipt} from '../supabase/functions/registration-receipt/receipt.ts';
const now=Date.parse('2026-12-16T13:02Z');
const user={id:'abc',email:'self@example.org',email_confirmed_at:'2026-12-16T13:01Z',created_at:'2026-12-16T13:00Z'};
const env=k=>k==='VIRTURA_CONFIRMATION_ENABLED'?'true':k==='SUPABASE_URL'?'https://example.test':'test';
const request=()=>new Request('https://example.test',{method:'POST',headers:{Authorization:'Bearer not-a-real-session'},body:'{"email":"other@example.org"}'});
test('unverified users, disabled mail and prior users generate no external confirmation',async()=>{
 let mails=0;
 for(const row of [{...user,email_confirmed_at:null},{...user,created_at:'2022-01-02T00:00Z'}, {...user,is_anonymous:true}]){
  await handleReceipt(request(),env,async url=>{if(url.includes('resend.com'))mails++;return Response.json(row)},now)
 }
 assert.equal(mails,0);assert.equal((await handleReceipt(request(),()=>undefined,()=>{throw Error('no call')},now)).status,503);
});
test('verified identity controls recipient and stable retry key',async()=>{
 const deliveries=[];
 for(let i=0;i<2;i++){
  const res=await handleReceipt(request(),env,async(url,init)=>{
   if(url.endsWith('/auth/v1/user'))return Response.json(user);
   deliveries.push([init.headers['Idempotency-Key'],JSON.parse(init.body).to]);return Response.json({id:'test'});
  },now);
  assert.equal(res.status,204)
 }
 assert.deepEqual(deliveries[0],['virtura-id-created/abc',['self@example.org']]);assert.deepEqual(deliveries[0],deliveries[1])
});
