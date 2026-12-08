import { app } from '@azure/functions';
import { profileStore } from './auth-core.js';

export async function courseHandler(_request, context) {
    try {
      const query = {query: 'SELECT c.id, c.name, c.courses, c.verifiedSkills FROM c WHERE ARRAY_LENGTH(c.courses) > 0'};
      const {resources} = await profileStore().items.query(query).fetchAll();
      const courses = resources.flatMap(profile => (profile.courses || []).map(course => ({
        ...course,
        tutorId: profile.id,
        tutorName: profile.name,
        skillChecked: (profile.verifiedSkills || []).includes(course.skill)
      })));
      return {status: 200, jsonBody: {courses: courses.slice(0, 100)}};
    } catch (error) {
      context.error('Course catalog failed', error);
      return {status: 503, jsonBody: {error: 'Course catalog is temporarily unavailable'}};
    }
}

app.http('courses', {
  route: 'courses',
  methods: ['GET'],
  authLevel: 'anonymous',
  handler: courseHandler
});
