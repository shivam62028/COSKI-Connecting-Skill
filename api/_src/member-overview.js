import {createHash,createHmac} from 'node:crypto';
import {database} from './auth-core.js';
import {publicName} from './profile-data.js';

export function memberKey(id) {
 return createHmac('sha256',process.env.AUTH_SECRET).update(id).digest('hex').slice(0,40);
}

export function overview(doc) {
 const tutor = ['tutor','both'].includes(doc.role);
 return {
  name:publicName(doc.name), bio:doc.bio || '', role:doc.role,
  interests:Array.isArray(doc.goals) ? doc.goals : [],
  teaching:tutor ? {
   skill:doc.tutorProfile?.skill || '', headline:doc.tutorProfile?.headline || '',
   about:doc.tutorProfile?.about || '', price:doc.tutorProfile?.price || 0,
  } : null,
  courses:tutor ? (doc.courses || []).map(course => ({
   title:course.title, description:course.description, skill:course.skill, price:course.price,
  })) : [],
 };
}

export const connectionKey=(a,b)=>'connection:'+createHash('sha256').update([a,b].sort().join('|')).digest('hex');

export async function resolveMember(params,identity,sql=database()) {
 let owner;
 if (params.has('connection')) {
  if(!identity)return {status:401,jsonBody:{error:'Sign in to view a connection'}};
  const id=params.get('connection');
  if(!/^connection:[a-f0-9]{64}$/.test(id))return {status:400,jsonBody:{error:'Invalid connection'}};
  const rows=await sql(
   "SELECT doc FROM coski_documents WHERE kind='social' AND id=$1 AND doc->>'type'='connection' AND (doc->>'from'=$2 OR doc->>'to'=$2)",[id,identity.id]);
  if(rows.length)owner=rows[0].doc.from===identity.id?rows[0].doc.to:rows[0].doc.from;
 } else if (params.has('video')) {
  const id=params.get('video');
  if(!/^video:[a-f0-9-]{36}$/.test(id))return {status:400,jsonBody:{error:'Invalid video'}};
  const rows=await sql(
   "SELECT doc->>'owner' AS owner FROM coski_documents WHERE kind='profiles' AND id=$1 AND doc->>'type'='video' AND doc->>'status'='published' AND doc->'review'->>'approved'='true'",[id]);
  owner=rows[0]?.owner;
 } else if (params.has('tutor')) {
  const key=params.get('tutor');
  if(!/^[a-f0-9]{40}$/.test(key))return {status:400,jsonBody:{error:'Invalid tutor'}};
  const rows=await sql("SELECT doc FROM coski_documents WHERE kind='profiles' AND doc->>'role' IN ('tutor','both') AND COALESCE(doc->'tutorProfile'->>'headline','')<>'' ORDER BY doc->>'updatedAt' DESC LIMIT 100");
  owner=rows.find(({doc})=>memberKey(doc.id)===key)?.doc.id;
 }
 if(!owner)return {status:404,jsonBody:{error:'Profile unavailable'}};
 return {owner};
}

export async function memberRelation(owner,identity,sql=database()) {
 if(!identity)return {status:'guest'};
 if(owner===identity.id)return {status:'self'};
 const id=connectionKey(owner,identity.id);
 const rows=await sql("SELECT doc FROM coski_documents WHERE kind='social' AND id=$1 AND doc->>'type'='connection'",[id]);
 const doc=rows[0]?.doc;
 if(!doc)return {status:'none'};
 return {id,status:doc.status==='accepted'?'accepted':doc.to===identity.id?'incoming':'outgoing'};
}

export async function memberOverview(request,identity) {
 const sql=database();
 const resolved=await resolveMember(new URL(request.url).searchParams,identity,sql);
 if(!resolved.owner)return resolved;
 const owner=resolved.owner;
 const rows=await sql("SELECT doc FROM coski_documents WHERE kind='profiles' AND id=$1 AND doc ? 'role'",[owner]);
 return rows.length ? {status:200,headers:{'Cache-Control':'private, no-store'},jsonBody:{member:overview(rows[0].doc),relationship:await memberRelation(owner,identity,sql)}} : {status:404,jsonBody:{error:'Profile unavailable'}};
}
