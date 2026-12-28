import { videoHandler } from './_src/videos.js';
import { authHandler } from './_src/auth.js';
import { handler as profileHandler } from './_src/profile.js';
import { courseHandler } from './_src/courses.js';
import { socialHandler } from './_src/social.js';
import { tutorHandler } from './_src/tutors.js';

import { opportunityHandler } from './_src/opportunities.js';

const handlers = {videos: videoHandler,auth: authHandler, profile: profileHandler, courses: courseHandler, social: socialHandler, tutors: tutorHandler, opportunities: opportunityHandler};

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



