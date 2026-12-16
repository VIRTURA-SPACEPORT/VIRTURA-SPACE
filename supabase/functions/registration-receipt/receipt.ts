// A new account may request its own one-time transactional confirmation.
// Recipient is read only from the verified Supabase identity, never request input.
type Env = (name:string) => string | undefined;
export async function handleReceipt(request: Request, env:Env, upstream:typeof fetch, now=Date.now()){
 const reply=(status:number)=>new Response(null,{status,headers:{'Cache-Control':'no-store'}});
 if(request.method!=='POST') return reply(405);
 const auth=request.headers.get('Authorization');
 if(!auth?.startsWith('Bearer ')) return reply(401);
 const url=env('SUPABASE_URL'),key=env('SUPABASE_ANON_KEY'),mail=env('EMAIL_API_KEY'),from=env('EMAIL_FROM');
 if(!url||!key||!mail||!from||env('VIRTURA_CONFIRMATION_ENABLED')!=='true')return reply(503);
 try{
  const verified=await upstream(url+'/auth/v1/user',{headers:{authorization:auth,apikey:key},redirect:'error',signal:AbortSignal.timeout(6000)});
  if(!verified.ok)return reply(401);
  const user=await verified.json();
  if(!user.id||!user.email||!user.email_confirmed_at||user.is_anonymous)return reply(403);
  const elapsed=now-Date.parse(user.created_at);
  if(!Number.isFinite(elapsed)||elapsed<0||elapsed>3600000)return reply(204);
  const sent=await upstream('https://api.resend.com/emails',{
   method:'POST',redirect:'error',signal:AbortSignal.timeout(6500),
   headers:{authorization:'Bearer '+mail,'Content-Type':'application/json','Idempotency-Key':'virtura-id-created/'+user.id},
   body:JSON.stringify({from,to:[user.email],subject:'VIRTURA ID 注册成功',text:'你的 VIRTURA ID 已创建。下次使用同一邮箱即可登录。VJ Driver License 内测需要单独报名。\n\n若你没有注册，请联系 studio@virtura.space。'})
  });
  return reply(sent.ok?204:502);
 }catch{return reply(503)}
}
