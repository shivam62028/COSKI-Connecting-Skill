import {database} from './auth-core.js';

const connectionPattern = /^connection:[a-f0-9]{64}$/;
const requestPattern = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
const accepted = "kind='social' AND id=$1 AND doc->>'type'='connection' AND doc->>'status'='accepted' AND (doc->>'from'=$2 OR doc->>'to'=$2)";
const pageSize = 40;
const result = (status, jsonBody) => ({status, jsonBody, headers: {'Cache-Control': 'private, no-store'}});

function messageId(id, prefix) {
 return typeof id === 'string' && id.startsWith(prefix)
  && /^[a-f0-9-]{36}:[ab]$/.test(id.slice(prefix.length));
}

function publicMessage(doc, identity) {
 return {id: doc.id, text: doc.text, sentAt: doc.sentAt, mine: doc.from === identity};
}

export function chatSummary(connection, account) {
 const chat = connection.lastChat;
 if (!chat) return null;
 const side = connection.from === account ? 'From' : 'To';
 return {
  text: chat.preview,
  sentAt: chat.sentAt,
  mine: chat.from === account,
  unread: Boolean(connection['chatReceived' + side] &&
    connection['chatReceived' + side] !== connection['chatRead' + side]),
 };
}

export async function readChat(connection, identity, before, sql = database()) {
 if (typeof connection !== 'string' || !connectionPattern.test(connection)) return result(400, {error: 'Invalid conversation'});
 const prefix = 'chat:' + connection + ':';
 if (before && !messageId(before, prefix)) return result(400, {error: 'Invalid message cursor'});
 const rows = await sql(
  `SELECT c.id, COALESCE(history.messages, '[]'::jsonb) AS messages,
    receipt.doc AS receipt,
    CASE WHEN c.doc->>'from'=$2 THEN c.doc->>'typingToUntil' ELSE c.doc->>'typingFromUntil' END AS typing_until
   FROM coski_documents c
   LEFT JOIN coski_documents receipt ON receipt.kind='chat' AND receipt.id=
    CASE WHEN c.doc->>'from'=$2 THEN c.doc->>'chatReadTo' ELSE c.doc->>'chatReadFrom' END
   CROSS JOIN LATERAL (
    SELECT jsonb_agg(m.doc ORDER BY m.doc->>'sentAt' DESC, m.id DESC) AS messages
    FROM (
      SELECT id,doc FROM coski_documents
      WHERE kind='chat' AND id >= $3 AND id < $3 || '~'
        AND ($4::text IS NULL OR (doc->>'sentAt', id) <
          (SELECT doc->>'sentAt', id FROM coski_documents WHERE kind='chat' AND id=$4))
      ORDER BY doc->>'sentAt' DESC,id DESC LIMIT 41
    ) m
   ) history
   WHERE ${accepted.replace('kind=', 'c.kind=').replace('id=$1', 'c.id=$1').replaceAll('doc->','c.doc->')}`,
  [connection, identity, prefix, before || null]
 );
 if (!rows.length) return result(403, {error: 'You can only message accepted connections'});
 const {messages,receipt,typing_until} = rows[0];
 const slice = messages.slice(0, pageSize);
 return result(200, {
  messages: slice.reverse().map(message => publicMessage(message, identity)),
  hasOlder: messages.length > pageSize,
  peerRead: receipt && receipt.from===identity ? {id:receipt.id,sentAt:receipt.sentAt} : null,
  typing: Number(typing_until)>Date.now(),
 });
}

export async function sendChat(input, identity, sql = database()) {
 const {connection, requestId} = input;
 const text = typeof input.text === 'string' ? input.text.trim() : '';
 if (typeof connection !== 'string' || !connectionPattern.test(connection) ||
     typeof requestId !== 'string' || !requestPattern.test(requestId)) return result(400, {error: 'Invalid conversation or message'});
 if (!text || text.length > 2000 || text.includes('\u0000')) return result(400, {error: 'Enter a message of 1 to 2,000 characters'});
 const prefix = 'chat:' + connection + ':';
 const rows = await sql(
  `WITH link AS MATERIALIZED (
    SELECT id,doc,doc->>'from'=$2 AS sender_is_from FROM coski_documents
    WHERE ${accepted} FOR UPDATE
   ), candidate AS (
    SELECT $3 || $4 || (CASE WHEN sender_is_from THEN ':a' ELSE ':b' END) AS id,
      sender_is_from, to_char(clock_timestamp() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS sent_at
    FROM link
   ), inserted AS (
    INSERT INTO coski_documents(kind,id,doc)
    SELECT 'chat',id,jsonb_build_object('id',id,'from',$2::text,'text',$5::text,'sentAt',sent_at) FROM candidate
    WHERE (SELECT count(*) FROM (
      SELECT id FROM coski_documents WHERE kind='chat' AND id >= $3 AND id < $3 || '~'
       AND doc->>'from'=$2 AND doc->>'sentAt' > to_char((now() - interval '1 minute') AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')
       LIMIT 40
    ) recent) < 40
    ON CONFLICT (kind,id) DO NOTHING RETURNING id,doc
   ), summary AS (
    UPDATE coski_documents c SET doc=c.doc || jsonb_build_object(
      'lastChat',jsonb_build_object('preview',left($5::text,120),'from',$2::text,'sentAt',i.doc->>'sentAt'),
      CASE WHEN l.sender_is_from THEN 'chatReceivedTo' ELSE 'chatReceivedFrom' END,i.id
    )
    FROM inserted i,link l WHERE c.kind='social' AND c.id=l.id
   )
   SELECT true AS allowed, COALESCE(i.doc, existing.doc) AS message FROM candidate a
   LEFT JOIN inserted i ON i.id=a.id
   LEFT JOIN coski_documents existing ON existing.kind='chat' AND existing.id=a.id`,
  [connection, identity, prefix, requestId, text]
 );
 if (!rows.length) return result(403, {error: 'You can only message accepted connections'});
 if (!rows[0].message) return result(429, {error: 'Too many messages. Wait a moment and try again.'});
 return result(200, {message: publicMessage(rows[0].message, identity)});
}

export async function markChatRead(input, identity, sql = database()) {
 const {connection, message} = input;
 if (typeof connection !== 'string' || !connectionPattern.test(connection)
     || !messageId(message, 'chat:' + connection + ':')) return result(400, {error: 'Invalid conversation or message'});
 const side="CASE WHEN c.doc->>'from'=$2 THEN 'chatReadFrom' ELSE 'chatReadTo' END";
 const rows=await sql(
  `UPDATE coski_documents c SET doc=c.doc || jsonb_build_object(${side},$3::text)
   FROM coski_documents m
   WHERE ${accepted.replace('kind=', 'c.kind=').replace('id=$1', 'c.id=$1').replaceAll('doc->','c.doc->')}
    AND m.kind='chat' AND m.id=$3 AND m.doc->>'from'<>$2
    AND m.doc->>'from' IN (c.doc->>'from',c.doc->>'to')
    AND NOT EXISTS (
      SELECT 1 FROM coski_documents previous WHERE previous.kind='chat'
       AND previous.id=c.doc->>(${side})
       AND (previous.doc->>'sentAt',previous.id)>(m.doc->>'sentAt',m.id)
    )
   RETURNING c.id`,[connection,identity,message]);
 return result(200,{read:Boolean(rows.length)});
}

export async function updateTyping(input,identity,sql=database()) {
 const {connection,typing}=input;
 if(typeof connection!=='string'||!connectionPattern.test(connection)||typeof typing!=='boolean')
  return result(400,{error:'Invalid typing status'});
 const until=typing?Date.now()+7000:0;
 const rows=await sql(
  `UPDATE coski_documents SET doc=doc || jsonb_build_object(
    CASE WHEN doc->>'from'=$2 THEN 'typingFromUntil' ELSE 'typingToUntil' END,$3::bigint
   ) WHERE ${accepted} RETURNING id`,[connection,identity,until]);
 return rows.length?result(200,{ok:true}):result(403,{error:'Accepted connection required'});
}
