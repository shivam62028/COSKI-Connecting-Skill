import { listCourses, database } from './auth-core.js';
import { blockedMetadata } from './video-policy.js';

export async function courseHandler(_request, context) {
    try {
      const resources = await listCourses();
      const courses = resources.flatMap(profile => (profile.courses || []).filter(course=>!blockedMetadata([course.title,course.description,profile.name].join(' '))).map(course => ({
        ...course,
        tutorId: profile.id,
        tutorName: profile.name,
        skillChecked: (profile.verifiedSkills || []).includes(course.skill)
      }))).slice(0,100);
      const courseIds=courses.map(course=>course.id);
      const rows=courseIds.length?await database()(`SELECT doc FROM coski_documents WHERE kind='profiles'
        AND doc->>'type'='video' AND doc->>'kind'='long' AND doc->>'status'='published'
        AND doc->'review'->>'approved'='true' AND doc->>'courseId'=ANY($1::text[])
        ORDER BY (doc->>'createdAt')::bigint,id`,[courseIds]):[];
      const lessons=new Map();
      for(const {doc:video} of rows){
        const key=video.owner+':'+video.courseId;
        if(!lessons.has(key))lessons.set(key,[]);
        lessons.get(key).push({id:video.id,title:video.title,duration:video.duration});
      }
      return {status: 200, jsonBody: {courses:courses.map(course=>({...course,lessons:lessons.get(course.tutorId+':'+course.id)||[]}))}};
    } catch (error) {
      context.error('Course catalog failed', error);
      return {status: 503, jsonBody: {error: 'Course catalog is temporarily unavailable'}};
    }
}
