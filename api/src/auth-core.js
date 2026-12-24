import { createHash, randomBytes } from 'node:crypto';
import { neon } from '@neondatabase/serverless';

const SESSION_SECONDS = 7 * 24 * 60 * 60;
let client;
export function database() {
  if (!process.env.DATABASE_URL) throw new Error('Database connection is missing');
  client ||= neon(process.env.DATABASE_URL).query;
  return client;
}
const missing = () => Object.assign(new Error('Document not found'), {code:404});
function store(kind) {
  const sql=database();
  return {
    item(id) {return {
      async read() {const rows=await sql('SELECT doc FROM coski_documents WHERE kind=$1 AND id=$2',[kind,id]);if(!rows.length)throw missing();return {resource:rows[0].doc};},
      async delete() {const rows=await sql('DELETE FROM coski_documents WHERE kind=$1 AND id=$2 RETURNING id',[kind,id]);if(!rows.length)throw missing();},
      async replace(doc) {const rows=await sql('UPDATE coski_documents SET doc=$3::jsonb WHERE kind=$1 AND id=$2 RETURNING id',[kind,id,JSON.stringify(doc)]);if(!rows.length)throw missing();return {resource:doc};}
    };},
    items: {
      async create(doc) {try {await sql('INSERT INTO coski_documents(kind,id,doc) VALUES($1,$2,$3::jsonb)',[kind,doc.id,JSON.stringify(doc)]);}catch(error){if(error.code==='23505')error.code=409;throw error;}return {resource:doc};},
      async upsert(doc) {await sql('INSERT INTO coski_documents(kind,id,doc) VALUES($1,$2,$3::jsonb) ON CONFLICT(kind,id) DO UPDATE SET doc=EXCLUDED.doc',[kind,doc.id,JSON.stringify(doc)]);return {resource:doc};}
    }
  };
}
export const authStore = () => store('auth');
export const profileStore = () => store('profiles');
export async function listCourses() {const rows=await database()('SELECT doc FROM coski_documents WHERE kind=$1 AND jsonb_array_length(CASE WHEN jsonb_typeof(doc->\'courses\')=\'array\' THEN doc->\'courses\' ELSE \'[]\'::jsonb END)>0',['profiles']);return rows.map(row=>row.doc);}
const approvedVideo = "(doc->>'status'='published' AND COALESCE(doc->'review'->'approved','false'::jsonb)='true'::jsonb)";
export async function listPublishedVideos(offset=0,limit=20,{skill='',kind='',search='',searchSkills=[]}={}) {
  const params=[limit,offset],where=[];
  if(skill){params.push(skill);where.push(`AND doc->>'skill'=$${params.length}`);}
  if(kind){params.push(kind);where.push(`AND doc->>'kind'=$${params.length}`);}
  if(search){
    params.push('%'+search.replace(/[\\%_]/g,'\\$&')+'%',searchSkills);
    const text=`$${params.length-1}`;
    where.push(`AND (doc->>'title' ILIKE ${text} OR (doc->>'creator' ILIKE ${text} AND doc->>'creator' NOT LIKE '%@%')
      OR doc->>'skill'=ANY($${params.length}::text[]))`);
  }
  const rows=await database()(`SELECT doc FROM coski_documents WHERE kind='profiles'
    AND doc->>'type'='video' AND ${approvedVideo} ${where.join(' ')}
    ORDER BY (doc->>'createdAt')::bigint DESC,id DESC LIMIT $1 OFFSET $2`,params);
  return rows.map(row=>row.doc);
}
export async function nextScan(){
  const rows=await database()(`SELECT doc FROM coski_documents WHERE kind='profiles'
    AND doc->>'type'='video' AND doc->>'status'='scanning'
    ORDER BY CASE WHEN doc->>'kind'='short' THEN 0 ELSE 1 END,(doc->>'createdAt')::bigint,id LIMIT 1`);
  const video=rows[0]?.doc;
  if(!video||video.scanStartedAt)return video;
  const started={...video,scanStartedAt:Date.now()};
  return await updateVideo(video,started)?started:video;
}
export async function listOwnedVideos(owner) {
  await expireStaleScans();
  const rows=await database()(`SELECT doc FROM coski_documents WHERE kind='profiles'
    AND doc->>'type'='video' AND doc->>'owner'=$1
    ORDER BY (doc->>'createdAt')::bigint DESC LIMIT 25`,[owner]);
  return rows.map(row=>row.doc);
}
export async function reviewQueue() {
  await expireStaleScans();
  const rows=await database()(`SELECT doc FROM coski_documents WHERE kind='profiles'
    AND doc->>'type'='video' AND doc->>'status' IN ('scanning','review','published')
    AND (NOT ${approvedVideo} OR jsonb_typeof(doc->'report')='object')
    ORDER BY COALESCE(jsonb_typeof(doc->'report')='object',false) DESC,(doc->>'createdAt')::bigint,id LIMIT 20`);
  return rows.map(row=>row.doc);
}
// Keep uploads reviewable when the local scanner is offline or fails mid-job.
async function expireStaleScans() {
  await database()(`UPDATE coski_documents
    SET doc=jsonb_set(jsonb_set(doc,'{status}','"review"'::jsonb),'{scan}',
      jsonb_build_object('at',$1::bigint,'reason','Scanner unavailable','version',1))
    WHERE kind='profiles' AND doc->>'type'='video' AND doc->>'status'='scanning'
      AND COALESCE((doc->>'queuedAt')::bigint,(doc->>'createdAt')::bigint)<$2`,
    [Date.now(),Date.now()-60*60*1000]);
}
// Compare-and-swap keeps stale reviews and concurrent uploads from overwriting decisions.
export async function updateVideo(before,after) {
  const rows=await database()(`UPDATE coski_documents SET doc=$3::jsonb WHERE kind='profiles'
    AND id=$1 AND doc=$2::jsonb RETURNING id`,[before.id,JSON.stringify(before),JSON.stringify(after)]);
  return rows.length===1;
}
export async function countRecentVideos(owner,since) {const rows=await database()('SELECT count(*)::int AS count FROM coski_documents WHERE kind=$1 AND doc->>\'type\'=\'video\' AND doc->>\'owner\'=$2 AND (doc->>\'createdAt\')::bigint>$3',['profiles',owner,since]);return rows[0].count;}
// Count the guess and check the limit in one statement so simultaneous guesses cannot skip it.
export async function claimOtpAttempt(id) {
  const rows=await database()(`UPDATE coski_documents
    SET doc=jsonb_set(doc,'{attempts}',to_jsonb(COALESCE((doc->>'attempts')::int,0)+1))
    WHERE kind='auth' AND id=$1 AND (doc->>'expiresAt')::bigint>$2
      AND COALESCE((doc->>'attempts')::int,0)<5 RETURNING doc`,[id,Date.now()]);
  return rows[0]?.doc||null;
}
export const hash = value => createHash('sha256').update(value).digest('hex');
export function emailAddress(value) {
  const email = typeof value === 'string' ? value.trim().toLowerCase() : '';
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : null;
}
export function originAllowed(request) {
  const expected = process.env.APP_ORIGIN;
  return Boolean(expected && request.headers.get('origin') === expected);
}
export function readCookie(request, name) {
  const cookies = request.headers.get('cookie') || '';
  for (const part of cookies.split(';')) {
    const [key, ...value] = part.trim().split('=');
    if (key === name) return value.join('=');
  }
  return null;
}
export const sessionCookie = token => `coski_session=${token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${SESSION_SECONDS}`;
export const clearSessionCookie = 'coski_session=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0';
export async function newSession(email, name, provider) {
  const token = randomBytes(32).toString('base64url');
  const id = `session:${hash(token)}`;
  await authStore().items.create({id, email, name: String(name || email).slice(0, 120), provider, expiresAt: Date.now() + SESSION_SECONDS * 1000, ttl: SESSION_SECONDS});
  return sessionCookie(token);
}
export async function readSession(request) {
  const token = readCookie(request, 'coski_session');
  if (!token || !/^[A-Za-z0-9_-]{43}$/.test(token)) return null;
  const id = `session:${hash(token)}`;
  try {
    const {resource} = await authStore().item(id, id).read();
    if (!resource || resource.expiresAt <= Date.now()) return null;
    return {id:`email:${resource.email}`,provider:resource.provider,userId:resource.email,accountName:resource.name,email:resource.email};
  } catch (error) {
    if (error.code === 404 || error.statusCode === 404) return null;
    throw error;
  }
}
export async function endSession(request) {
  const token = readCookie(request, 'coski_session');
  if (!token || !/^[A-Za-z0-9_-]{43}$/.test(token)) return;
  const id = `session:${hash(token)}`;
  try { await authStore().item(id, id).delete(); }
  catch (error) { if (error.code !== 404 && error.statusCode !== 404) throw error; }
}
