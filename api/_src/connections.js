import {database} from './auth-core.js';
import {connectionKey,resolveMember,memberRelation} from './member-overview.js';

const result=(status,jsonBody)=>({status,jsonBody,headers:{'Cache-Control':'private, no-store'}});

export async function requestConnection(input,identity,sql=database()) {
 let owner;
 if(input.profile) {
  const {kind,id}=input.profile;
  if(!['video','tutor','connection'].includes(kind)||typeof id!=='string')return result(400,{error:'Invalid profile'});
  const resolved=await resolveMember(new URLSearchParams({[kind]:id}),identity,sql);
  if(!resolved.owner)return resolved;
  owner=resolved.owner;
 } else {
  const email=typeof input.email==='string'?input.email.trim().toLowerCase():'';
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||email.length>254)return result(400,{error:'Enter another member’s email'});
  owner='email:'+email;
 }
 if(owner===identity.id)return result(400,{error:'This is your own profile'});
 const profiles=await sql("SELECT id,doc FROM coski_documents WHERE kind='profiles' AND id IN ($1,$2) AND doc ? 'role'",[identity.id,owner]);
 const from=profiles.find(row=>row.id===identity.id)?.doc;
 const to=profiles.find(row=>row.id===owner)?.doc;
 if(!from||!to)return result(404,{error:'Member profile unavailable'});
 const relationship=await memberRelation(owner,identity,sql);
 if(relationship.status!=='none')return result(200,{ok:true,relationship});
 const recent=await sql("SELECT count(*)::int AS count FROM coski_documents WHERE kind='social' AND doc->>'type'='connection' AND doc->>'from'=$1 AND (doc->>'createdAt')::bigint>$2",[identity.id,Date.now()-86400000]);
 if(recent[0].count>=50)return result(429,{error:'Daily connection request limit reached. Try again tomorrow.'});
 const id=connectionKey(identity.id,owner);
 const doc={id,type:'connection',from:identity.id,to:owner,fromName:from.name,toName:to.name,status:'pending',createdAt:Date.now()};
 await sql("INSERT INTO coski_documents(kind,id,doc) VALUES('social',$1,$2::jsonb) ON CONFLICT(kind,id) DO NOTHING",[id,JSON.stringify(doc)]);
 return result(200,{ok:true,relationship:await memberRelation(owner,identity,sql)});
}
