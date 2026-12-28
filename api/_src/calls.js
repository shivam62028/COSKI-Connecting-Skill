import {randomUUID} from 'node:crypto';
import {database} from './auth-core.js';

const linkId = /^connection:[0-9a-f]{64}$/;
const callId = /^[0-9a-f-]{36}$/;
const linkAccess = "link.kind='social' AND link.doc->>'status'='accepted' AND link.doc->>'type'='connection' AND $1 IN (link.doc->>'from',link.doc->>'to')";
const activeCalls = "(c.doc->>'expiresAt')::bigint>$2 AND c.doc->>'status' IN ('preparing','ringing','accepted')";
const result = (status,jsonBody) => ({status,jsonBody,headers:{'Cache-Control':'private, no-store'}});
const denied = () => result(403,{error:'This call is unavailable for your account.'});

function view(call, identity) {
 const {id, connection, mode, status, offer, answer, expiresAt} = call;
 return {id, connection, mode, status, offer, answer, expiresAt, outgoing: call.caller === identity};
}

export async function getCalls(params, identity, sql = database()) {
 const connection = params.get('call');
 const id = params.get('id');
 if (connection !== null && (!linkId.test(connection) || !callId.test(id || ''))) return result(400,{error:'Invalid call.'});
 if (connection) {
  const rows = await sql(`SELECT c.doc FROM coski_documents c
   JOIN coski_documents link ON link.id=c.id AND ${linkAccess}
   WHERE c.kind='call' AND c.id=$2 AND c.doc->>'id'=$3`,[identity,connection,id]);
  if (!rows.length) return denied();
  const call = rows[0].doc;
  return result(200,{call:view(call.expiresAt > Date.now() ? call : {...call,status:'expired',offer:undefined,answer:undefined},identity)});
 }
 const rows = await sql(`SELECT c.doc,CASE WHEN link.doc->>'from'=$1 THEN link.doc->>'toName' ELSE link.doc->>'fromName' END AS name
  FROM coski_documents link JOIN coski_documents c ON c.kind='call' AND c.id=link.id
  WHERE ${linkAccess} AND ${activeCalls} AND c.doc->>'status'='ringing' AND c.doc->>'caller'<>$1
  ORDER BY (c.doc->>'expiresAt')::bigint DESC LIMIT 1`,[identity,Date.now()]);
 return result(200,{incoming:rows.length ? {...view(rows[0].doc,identity),name:rows[0].name} : null});
}

function description(value,type) {
 return value && typeof value.sdp === 'string' && value.sdp.startsWith('v=0')
  && value.sdp.length <= 24000 && !value.sdp.includes('\u0000') ? {type,sdp:value.sdp} : null;
}

async function relay() {
 const stun = {urls:'stun:stun.cloudflare.com:3478'};
 const {COSKI_TURN_KEY_ID:key,COSKI_TURN_API_TOKEN:token} = process.env;
 if (!key || !token) return {iceServers:[stun],relayed:false};
 try {
  const response = await fetch('https://rtc.live.cloudflare.com/v1/turn/keys/'+encodeURIComponent(key)+'/credentials/generate-ice-servers', {
   method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
   body:JSON.stringify({ttl:7200}),signal:AbortSignal.timeout(5000)
  });
  if (!response.ok) throw new Error('TURN failed');
  const {iceServers} = await response.json();
  return {iceServers:Array.isArray(iceServers) ? iceServers : [iceServers],relayed:true};
 } catch {
  return {iceServers:[stun],relayed:false};
 }
}

export async function changeCall(input, identity, sql = database()) {
 const {action, connection, id} = input;
 if (typeof connection !== 'string' || !linkId.test(connection) ||
     (action !== 'call-start' && (typeof id !== 'string' || !callId.test(id)))) {
  return result(400,{error:'Invalid call.'});
 }
 const now = Date.now();
 if (action === 'call-start') {
  if (input.mode !== 'voice' && input.mode !== 'video') return result(400,{error:'Invalid call type.'});
  const doc = {id:randomUUID(),connection,caller:identity,mode:input.mode,status:'preparing',expiresAt:now+45000};
  const rows = await sql(`INSERT INTO coski_documents AS c(kind,id,doc)
   SELECT 'call',link.id,$3::jsonb FROM coski_documents link WHERE ${linkAccess} AND link.id=$4
   ON CONFLICT(kind,id) DO UPDATE SET doc=EXCLUDED.doc WHERE NOT (${activeCalls})
   RETURNING doc`,[identity,now,JSON.stringify(doc),connection]);
  return rows.length ? result(200,{call:view(rows[0].doc,identity)}) : result(409,{error:'An accepted connection is required, and only one call can be active per conversation.'});
 }
 if (action === 'call-ice') {
  const side = "CASE WHEN c.doc->>'caller'=$1 THEN 'iceCallerAt' ELSE 'iceReceiverAt' END";
  const rows = await sql(`UPDATE coski_documents c SET doc=c.doc || jsonb_build_object(${side},$2::bigint)
   FROM coski_documents link WHERE link.id=c.id AND ${linkAccess}
   AND c.kind='call' AND c.id=$3 AND c.doc->>'id'=$4 AND ${activeCalls}
   AND (c.doc->>'caller'=$1 OR c.doc->>'status'<>'preparing')
   AND COALESCE((c.doc->>(${side}))::bigint,0)<$2::bigint-15000
   RETURNING c.id`,[identity,now,connection,id]);
  return rows.length ? result(200,await relay()) : denied();
 }
 const outgoing = action === 'call-ring';
 const accepting = action === 'call-answer';
 const declining = action === 'call-decline';
 const ending = action === 'call-end';
 if (!outgoing && !accepting && !declining && !ending) return result(400,{error:'Unknown call action.'});
 const status = outgoing ? 'ringing' : accepting ? 'accepted' : declining ? 'declined' : 'ended';
 const sdp = outgoing || accepting ? description(input.description,outgoing ? 'offer' : 'answer') : null;
 if ((outgoing || accepting) && !sdp) return result(400,{error:'Call setup did not complete.'});
 // A call can advance only from its expected stage and only by the correct participant.
 const stage = outgoing ? "c.doc->>'status'='preparing' AND c.doc->>'caller'=$1"
   : accepting || declining ? "c.doc->>'status'='ringing' AND c.doc->>'caller'<>$1"
   : 'true';
 const update = {status,expiresAt:now+(accepting ? 7200000 : 60000)};
 if (outgoing) update.offer = sdp;
 if (accepting) update.answer = sdp;
 const docUpdate = declining || ending ? "(c.doc - 'offer' - 'answer') || $5::jsonb" : "c.doc || $5::jsonb";
 const rows = await sql(`UPDATE coski_documents c SET doc=${docUpdate} FROM coski_documents link
  WHERE c.kind='call' AND c.id=$3 AND c.doc->>'id'=$4 AND ${activeCalls} AND (${stage})
  AND link.id=c.id AND ${linkAccess} RETURNING c.doc`,[identity,now,connection,id,JSON.stringify(update)]);
 return rows.length ? result(200,{call:view(rows[0].doc,identity)}) : denied();
}
