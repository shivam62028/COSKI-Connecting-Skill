import {memberKey} from './member-overview.js';
import {database} from './auth-core.js';
import {blockedMetadata} from './video-policy.js';
import {publicName} from './profile-data.js';

export async function tutorHandler(request,context){
 if(request.method!=='GET')return {status:405,jsonBody:{error:'Method not allowed'}};
 try{
  const rows=await database()(`SELECT doc FROM coski_documents WHERE kind='profiles'
    AND doc->>'role' IN ('tutor','both')
    AND COALESCE(doc->'tutorProfile'->>'headline','')<>''
    ORDER BY doc->>'updatedAt' DESC LIMIT 100`);
  return {status:200,headers:{'Cache-Control':'no-store'},jsonBody:{tutors:rows.filter(({doc})=>![doc.name,doc.bio,doc.tutorProfile?.headline,doc.tutorProfile?.about].some(value=>value&&blockedMetadata(value))).map(({doc})=>({
   key:memberKey(doc.id),name:publicName(doc.name), bio:doc.bio||'',skill:doc.tutorProfile?.skill||'other',
   headline:doc.tutorProfile?.headline||'',about:doc.tutorProfile?.about||'',
   price:doc.tutorProfile?.price||0
  }))}};
 }catch(error){context.error('Tutor directory failed',error);return {status:503,jsonBody:{error:'Tutor directory unavailable'}}}
}
