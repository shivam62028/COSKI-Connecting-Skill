import {randomUUID, createHash} from 'node:crypto';
import {database, readSession, originAllowed, profileStore} from './auth-core.js';
import {blockedMetadata} from './video-policy.js';
import {publicName} from './profile-data.js';
import {chatSummary, readChat, sendChat, markChatRead} from './chat.js';
import {getCalls, changeCall} from './calls.js';

const sql=database;
const result=(status,jsonBody)=>({status,jsonBody,headers:{'Cache-Control':'no-store'}});
const validVideo=id=>typeof id==='string'&&/^video:[a-f0-9-]{36}$/.test(id);
const key=(a,b)=>'connection:'+createHash('sha256').update([a,b].sort().join('|')).digest('hex');
async function available(id){
 if(!validVideo(id))return false;
 if(!id.startsWith('video:'))return true;
 const rows=await sql()("SELECT doc->>'status' AS status,doc->'review'->>'approved' AS approved FROM coski_documents WHERE kind='profiles' AND id=$1",[id]);
 return rows[0]?.status==='published'&&rows[0]?.approved==='true';
}
async function put(doc){await sql()('INSERT INTO coski_documents(kind,id,doc) VALUES($1,$2,$3::jsonb) ON CONFLICT(kind,id) DO UPDATE SET doc=EXCLUDED.doc',['social',doc.id,JSON.stringify(doc)])}
async function socialRows(query,args){return (await sql()(query,args)).map(x=>x.doc)}
export async function socialHandler(request,context){
 try{
 const url=new URL(request.url),identity=await readSession(request);
 if(request.method==='GET'){
  if (url.searchParams.has('call') || url.searchParams.has('calls')) {
   if (!identity) return result(401,{error:'Sign in required'});
   return await getCalls(url.searchParams,identity.id);
  }
  if (url.searchParams.has('chat')) {
   if (!identity) return result(401,{error:'Sign in required'});
   return await readChat(url.searchParams.get('chat'),identity.id,url.searchParams.get('before'));
  }
  const video=url.searchParams.get('video');
  if(video){
   if(!await available(video))return result(404,{error:'Video unavailable'});
   const rows=await socialRows("SELECT doc FROM coski_documents WHERE kind='social' AND doc->>'type'='comment' AND doc->>'video'=$1 ORDER BY (doc->>'createdAt')::bigint DESC LIMIT 50",[video]);
   const counts=await sql()("SELECT doc->>'type' AS type,count(*)::int AS count FROM coski_documents WHERE kind='social' AND doc->>'type' IN ('like','comment') AND doc->>'video'=$1 GROUP BY doc->>'type'",[video]);
   let liked=false;
   if(identity)liked=(await sql()("SELECT 1 FROM coski_documents WHERE kind='social' AND id=$1",['like:'+identity.id+':'+video])).length>0;
   return result(200,{likes:counts.find(x=>x.type==='like')?.count||0,commentCount:counts.find(x=>x.type==='comment')?.count||0,liked,comments:rows.map(x=>({id:x.id,author:publicName(x.author),text:x.text,createdAt:x.createdAt}))});
  }
  if(!identity)return result(401,{error:'Sign in required'});
  const connections=await socialRows("SELECT doc FROM coski_documents WHERE kind='social' AND doc->>'type'='connection' AND (doc->>'from'=$1 OR doc->>'to'=$1) ORDER BY (doc->>'createdAt')::bigint DESC LIMIT 200",[identity.id]);
  const shares=await socialRows("SELECT doc FROM coski_documents WHERE kind='social' AND doc->>'type'='share' AND doc->>'to'=$1 ORDER BY (doc->>'createdAt')::bigint DESC LIMIT 50",[identity.id]);
  return result(200,{connections:connections.map(x=>({id:x.id,from:x.from,to:x.to,fromName:x.fromName,toName:x.toName,status:x.status,chat:chatSummary(x,identity.id)})),shares:shares.map(x=>({id:x.id,video:x.video,title:x.title,fromName:x.fromName,createdAt:x.createdAt}))});
 }
 if(request.method!=='POST')return result(405,{error:'Method not allowed'});
 if(!originAllowed(request)||!identity)return result(401,{error:'Sign in required'});
 const input=await request.json();
 if(typeof input.action==='string' && input.action.startsWith('call-'))return await changeCall(input,identity.id);
 if(input.action==='send-chat')return await sendChat(input,identity.id);
 if(input.action==='read-chat')return await markChatRead(input,identity.id);
 if(input.action==='connect'){
  const email=String(input.email||'').trim().toLowerCase();
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||email.length>254||email===identity.email)return result(400,{error:'Enter another member’s email'});
  const to='email:'+email,link=key(identity.id,to);
  const rows=await sql()("SELECT 1 FROM coski_documents WHERE kind='profiles' AND id=$1",[to]);
  if(!rows.length)return result(404,{error:'No COSKI member has that email yet'});
  const existing=await sql()("SELECT doc FROM coski_documents WHERE kind='social' AND id=$1",[link]);
  if(existing.length)return result(409,{error:'Connection already requested'});
  const profile=(await profileStore().item(identity.id).read()).resource;
  const recipient=(await profileStore().item(to).read()).resource;
  await put({id:link,type:'connection',from:identity.id,to,fromName:profile.name,toName:recipient.name,status:'pending',createdAt:Date.now()});
  return result(200,{ok:true});
 }
 if(input.action==='accept'){
  if(typeof input.id!=='string'||!/^connection:[a-f0-9]{64}$/.test(input.id))return result(400,{error:'Invalid connection'});
  const rows=await sql()("UPDATE coski_documents SET doc=jsonb_set(doc,'{status}','\"accepted\"'::jsonb) WHERE kind='social' AND id=$1 AND doc->>'to'=$2 AND doc->>'status'='pending' RETURNING id",[input.id,identity.id]);
  return result(rows.length?200:409,{ok:rows.length>0});
 }
 if(input.action==='share'){
  if(!await available(input.video))return result(404,{error:'Video unavailable'});
  const link=await sql()("SELECT doc FROM coski_documents WHERE kind='social' AND id=$1 AND doc->>'type'='connection' AND doc->>'status'='accepted' AND (doc->>'from'=$2 OR doc->>'to'=$2)",[String(input.connection||''),identity.id]);
  if(!link.length)return result(403,{error:'Choose an accepted connection'});
  const recipient=link[0].doc.from===identity.id?link[0].doc.to:link[0].doc.from;
  const recent=await sql()("SELECT count(*)::int AS count FROM coski_documents WHERE kind='social' AND doc->>'type'='share' AND doc->>'from'=$1 AND (doc->>'createdAt')::bigint>$2",[identity.id,Date.now()-86400000]);
  if(recent[0].count>=50)return result(429,{error:'Daily share limit reached'});
  const title=String(input.title||'').trim().slice(0,100);
  const profile=(await profileStore().item(identity.id).read()).resource;
  await put({id:'share:'+randomUUID(),type:'share',from:identity.id,to:recipient,fromName:profile.name,video:input.video,title:blockedMetadata(title)?'Skill video':title,createdAt:Date.now()});
  return result(200,{ok:true});
 }
 if(!await available(input.video))return result(404,{error:'Video unavailable'});
 if(input.action==='like'){
  const id='like:'+identity.id+':'+input.video;
  const prior=await sql()("DELETE FROM coski_documents WHERE kind='social' AND id=$1 RETURNING id",[id]);
  if(!prior.length)await put({id,type:'like',video:input.video,from:identity.id,createdAt:Date.now()});
  return result(200,{liked:!prior.length});
 }
 if(input.action==='comment'){
  const text=String(input.text||'').trim();
  if(text.length<1||text.length>300||blockedMetadata(text))return result(400,{error:'Comment must be appropriate and under 300 characters'});
  const recent=await sql()("SELECT count(*)::int AS count FROM coski_documents WHERE kind='social' AND doc->>'type'='comment' AND doc->>'from'=$1 AND (doc->>'createdAt')::bigint>$2",[identity.id,Date.now()-3600000]);
  if(recent[0].count>=20)return result(429,{error:'Comment limit reached. Try again later'});
  const profile=(await profileStore().item(identity.id).read()).resource;
  await put({id:'comment:'+randomUUID(),type:'comment',video:input.video,from:identity.id,author:profile.name,text,createdAt:Date.now()});
  return result(200,{ok:true});
 }
 return result(400,{error:'Unknown action'});
 }catch(error){context.error('Social request failed',error);return result(503,{error:'Social features are temporarily unavailable'});}
}
