import { database } from './auth-core.js';

export async function tutorInsights(owner) {
  const [stats] = await database()(`
    WITH videos AS (
      SELECT id, doc FROM coski_documents
      WHERE kind='profiles' AND doc->>'type'='video' AND doc->>'owner'=$1
    ), activity AS (
      SELECT s.doc FROM coski_documents s JOIN videos v ON s.doc->>'video'=v.id
      WHERE s.kind='social' AND s.doc->>'type' IN ('like','comment','share')
        AND s.doc->>'from' <> $1
    )
    SELECT count(DISTINCT doc->>'from')::int AS audience,
      count(*) FILTER (WHERE doc->>'type'='like')::int AS likes,
      count(*) FILTER (WHERE doc->>'type'='comment')::int AS comments,
      count(*) FILTER (WHERE doc->>'type'='share')::int AS shares,
      (SELECT count(*)::int FROM videos WHERE doc->>'status'='published' AND doc->'review'->>'approved'='true') AS published,
      (SELECT json_agg(json_build_object(
          'id',id,'courseId',doc->>'courseId','title',doc->>'title','duration',doc->'duration'
        ) ORDER BY (doc->>'createdAt')::bigint, id)
        FROM videos WHERE doc->>'kind'='long' AND doc->>'courseId' IS NOT NULL
          AND doc->>'status'='published' AND doc->'review'->>'approved'='true') AS lessons,
      (SELECT count(*)::int FROM coski_documents WHERE kind='profiles' AND doc ? 'role') AS members,
      (SELECT count(*)::int FROM coski_documents WHERE kind='social' AND doc->>'type'='connection'
        AND doc->>'status'='accepted' AND $1 IN (doc->>'from',doc->>'to')) AS connections
    FROM activity`, [owner]);
  return stats;
}
