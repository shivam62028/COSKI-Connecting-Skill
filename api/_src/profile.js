import { memberOverview } from './member-overview.js';
import { tutorInsights } from './tutor-insights.js';
import { cleanProfile, profileProblem, publicProfile } from './profile-data.js';
import { originAllowed, profileStore, readSession } from './auth-core.js';
async function readDocument(db,id) {
  try {return (await db.item(id,id).read()).resource||null}
  catch(error) {if(error.code===404||error.statusCode===404) return null;throw error}
}
export async function handler(request,context) {
  let identity;
  try { identity=await readSession(request); }
  catch(error) {context.error('Session lookup failed',error);return {status:503,jsonBody:{error:'Profile storage is temporarily unavailable'}};}
  if(request.method==='GET' && new URL(request.url).searchParams.get('view')==='member') {
   try {return await memberOverview(request,identity)}
   catch(error){context.error('Member overview failed',error);return {status:503,jsonBody:{error:'Profile is temporarily unavailable'}}}
  }
  if(!identity) return {status:401,jsonBody:{error:'Sign in required'}};
  if(request.method==='PUT'&&!originAllowed(request)) return {status:403,jsonBody:{error:'Invalid request origin'}};
  try {
    const db=profileStore();
    const existing=await readDocument(db,identity.id);
    if(request.method==='GET') {
      if(new URL(request.url).searchParams.get('view')==='insights'){
        if(!['tutor','both'].includes(existing?.role)) return {status:403,jsonBody:{error:'Tutor account required'}};
        return {status:200,headers:{'Cache-Control':'private, no-store'},jsonBody:await tutorInsights(identity.id)};
      }
      if(existing) return {status:200,jsonBody:publicProfile(existing)};
      const initial=cleanProfile({name:identity.accountName,role:'learner',goals:[]},identity);
      try {await db.items.create(initial)} catch(error) {if(error.code!==409&&error.statusCode!==409) throw error}
      const saved=await readDocument(db,identity.id);
      return {status:200,jsonBody:{...publicProfile(saved||initial),firstLogin:true}};
    }
    if(request.method==='PUT') {
      const raw=await request.text();
      if(raw.length>40000) return {status:413,jsonBody:{error:'Profile is too large'}};
      let input;
      try {input=JSON.parse(raw)} catch {return {status:400,jsonBody:{error:'Invalid JSON'}}}
      const profile=cleanProfile(input,identity,existing||{});
      const problem=profileProblem(profile,existing||{});
      if(problem) return {status:400,jsonBody:{error:problem}};
      await db.items.upsert(profile);
      return {status:200,jsonBody:publicProfile(profile)};
    }
    return {status:405,jsonBody:{error:'Method not allowed'}};
  } catch(error) {
    context.error('Profile request failed',error);
    return {status:503,jsonBody:{error:'Profile storage is temporarily unavailable'}};
  }
}
