import { listCourses } from './auth-core.js';
import { blockedMetadata } from './video-policy.js';

export async function courseHandler(_request, context) {
    try {
      const resources = await listCourses();
      const courses = resources.flatMap(profile => (profile.courses || []).filter(course=>!blockedMetadata([course.title,course.description,profile.name].join(' '))).map(course => ({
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
