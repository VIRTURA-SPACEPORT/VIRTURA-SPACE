import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {emailOptions,providers,notice} from '../src/access.ts';
import {onRequest} from '../functions/supabase/[[path]].ts';
const src = readFileSync(new URL('../src/App.tsx',import.meta.url),'utf8');
test('new and returning users share verified email flow',()=>{
  assert.deepEqual(emailOptions('https://virtura.space'),{shouldCreateUser:true,emailRedirectTo:'https://virtura.space/auth/callback'});
  assert.ok(src.includes('options: emailOptions(window.location.origin)'));
  assert.ok(src.includes("state:'registered',user"));
  assert.ok(!src.includes(".from('registration_waitlist')"));
});
test('notice is based on verified user creation, never an application or credential',()=>{
  assert.match(notice('2026-12-01T02:00:00Z'),/注册成功/);
  assert.doesNotMatch(notice('2026-12-01T02:00:00Z'),/已报名|已获|证书/);
});
test('social providers are separately gated',()=>{
  assert.deepEqual(providers(),[]);assert.deepEqual(providers('true'),['google']);
  assert.deepEqual(providers('false','true'),['github']);
});
test('applicants cannot update decisions in the client proxy',async()=>{
  for(const method of ['DELETE','PUT','PATCH']){
    assert.equal((await onRequest({request:new Request('https://example.test/supabase/rest/v1/vj_applications',{method})})).status,404);
  }
});
test('OAuth requires an unambiguous local callback and matching upstream',async ctx=>{
  ctx.mock.method(console,'error',()=>{});
  const m=ctx.mock.method(globalThis,'fetch',async()=>new Response(null,{status:302,headers:{location:'https://github.com/login/oauth/authorize'}}));
  const request=q=>onRequest({request:new Request('https://example.test/supabase/auth/v1/authorize?'+q)});
  const q='provider=google&redirect_to=https%3A%2F%2Fexample.test%2Fauth%2Fcallback';
  for(const bad of ['provider=google',q+'&provider=github',q+'&redirect_to=https://example.test/auth/callback']){
    assert.equal((await request(bad)).status,400);
  }
  assert.equal(m.mock.callCount(),0);assert.equal((await request(q)).status,503);
});
