import { videoHandler } from '../server/videos.js';
import { authHandler } from '../server/auth.js';
import { handler as profileHandler } from '../server/profile.js';
import { courseHandler } from '../server/courses.js';
import { socialHandler } from '../server/social.js';
import { tutorHandler } from '../server/tutors.js';

const handlers = {videos: videoHandler,auth: authHandler, profile: profileHandler, courses: courseHandler, social: socialHandler, tutors: tutorHandler};

export default async function handler(req, res) {
  const url = new URL(req.url, `https://${req.headers.host}`);
  const route = url.searchParams.get('route');
  const selected = handlers[route];
  if (!selected) return res.status(404).json({error: 'Not found'});
  const body = ['GET', 'HEAD'].includes(req.method) ? undefined : JSON.stringify(req.body ?? {});
  const request = new Request(url, {method: req.method, headers: req.headers, body});
  request.params = {action: url.searchParams.get('action')};
  const context = {error: (...args) => console.error(...args)};
  const result = await selected(request, context);
  for (const [key, value] of Object.entries(result.headers || {})) res.setHeader(key, value);
  res.status(result.status || 200).json(result.jsonBody || {});
}


