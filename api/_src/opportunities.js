const feeds = {
  jobs: 'https://remotive.com/api/remote-jobs',
  coding: 'https://codeforces.com/api/contest.list?gym=false',
  chess: 'https://lichess.org/api/tournament',
};
const lifetime = {jobs: 21600, coding: 900, chess: 120};
const cache = new Map();

function validLink(value, host, path) {
  try {
    const url = new URL(value);
    return url.origin === 'https://' + host && url.pathname.startsWith(path) ? url.href : '';
  } catch {
    return '';
  }
}

function jobs(data) {
  return data.jobs.map(job => ({
    title: job.title,
    company: job.company_name,
    location: job.candidate_required_location,
    category: job.category,
    tags: Array.isArray(job.tags) ? job.tags.slice(0, 35) : [],
    type: job.job_type,
    url: validLink(job.url, 'remotive.com', '/remote-jobs/'),
    published: Date.parse(job.publication_date),
  })).filter(job => job.url && job.title && job.company)
    .sort((a, b) => (b.published || 0) - (a.published || 0));
}

function contests(data, source) {
  if (source === 'coding' && data.status !== 'OK') throw new Error('Contest feed unavailable');
  const chess = source === 'chess';
  const entries = chess ? data.created.concat(data.started).filter(event => event.createdBy === 'lichess') : data.result;
  const now = Date.now();
  return entries.map(event => {
    const start = chess ? event.startsAt : event.startTimeSeconds * 1000;
    const end = chess ? event.finishesAt : start + event.durationSeconds * 1000;
    const validId = chess ? /^[a-zA-Z0-9]{8}$/.test(event.id) : Number.isSafeInteger(event.id);
    return {
      start, end,
      title: chess ? event.fullName : event.name,
      phase: chess ? (start > now ? 'BEFORE' : 'CODING') : event.phase,
      url: validId ? feeds[source].split('/api/')[0] + (chess ? '/tournament/' : '/contest/') + event.id : '',
    };
  }).filter(event => event.title && event.url && Number.isFinite(event.start) && event.end > now
     && ['BEFORE', 'CODING'].includes(event.phase))
    .sort((a, b) => a.start - b.start).slice(0, 20);
}

async function readFeed(source) {
  const existing = cache.get(source);
  if (existing && existing.until > Date.now()) return existing.data;
  const pending = (async () => {
    const response = await fetch(feeds[source], {signal: AbortSignal.timeout(6500)});
    if (!response.ok) throw new Error('Opportunity feed unavailable');
    const data = await response.json();
    return source === 'jobs' ? jobs(data) : contests(data, source);
  })();
  cache.set(source, {data: pending, until: Date.now() + lifetime[source] * 1000});
  try {
    return await pending;
  } catch (error) {
    // Coalesce failures briefly as well, so retries do not flood the provider.
    cache.get(source).until = Date.now() + 15000;
    throw error;
  }
}

export async function opportunityHandler(request) {
  if (request.method !== 'GET') return {status: 405, headers: {Allow: 'GET'}};
  const source = new URL(request.url).searchParams.get('source');
  if (!Object.hasOwn(feeds, source)) return {status: 400, jsonBody: {error: 'Unknown opportunities feed'}};
  try {
    const items = await readFeed(source);
    return {status: 200, headers: {'Cache-Control': 'public, max-age=60, s-maxage=' + lifetime[source]}, jsonBody: {items}};
  } catch {
    return {status: 503, jsonBody: {error: 'Live listings are temporarily unavailable.'}};
  }
}
