import {publicName} from './profile-data.js';
import {authenticateScan,finishScan} from './scan.js';
import { blockedMetadata, canReview, decision, reasons } from './video-policy.js';
import { createHmac, randomUUID } from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import ffprobe from 'ffprobe-static';
import { issueSignedToken, presignUrl, head, copy, del } from '@vercel/blob';
import { nextScan, reviewQueue, listOwnedVideos, updateVideo, originAllowed, profileStore, readSession, listPublishedVideos, countRecentVideos, database } from './auth-core.js';
const reply=(status,jsonBody)=>({status,jsonBody,headers:{'Cache-Control':'no-store'}});
const skillChoices=new Set(['chess','design','coding','speaking','finance','photography','other']);
const skillNames={chess:'chess',design:'design',coding:'coding',speaking:'public speaking',finance:'personal finance',photography:'photography',other:'other skills'};
const publicVideo=async v=>({id:v.id,creatorKey:createHmac('sha256',process.env.AUTH_SECRET).update(v.owner).digest('hex').slice(0,40),title:v.title,kind:v.kind,skill:skillChoices.has(v.skill)?v.skill:'other',creator:publicName(v.creator),duration:v.duration,url:await signed(v.blob,'get')});
async function signed(pathname,operation,minutes=60,maxSize) {
 const validUntil=Date.now()+minutes*60000;
 const constraints=operation==='put'?{allowedContentTypes:['video/mp4'],maximumSizeInBytes:maxSize}:{};
 const token=await issueSignedToken({pathname,operations:[operation],validUntil,...constraints});
 const {presignedUrl}=await presignUrl(token,{pathname,operation,access:'private',validUntil,...constraints});
 return presignedUrl;
}
export async function videoHandler(request,context) {
 try {
  const db=profileStore();
  if(request.method==='GET') {
   const params=new URL(request.url).searchParams;
   const requested=params.get('video');
   if(requested){
    if(!/^video:[a-f0-9-]{36}$/.test(requested))return reply(400,{error:'Invalid video'});
    const rows=await database()("SELECT doc FROM coski_documents WHERE kind='profiles' AND id=$1 AND doc->>'type'='video' AND doc->>'status'='published' AND doc->'review'->>'approved'='true'",[requested]);
    return rows.length?reply(200,{video:await publicVideo(rows[0].doc)}):reply(404,{error:'Video unavailable'});
   }
   const rawPage=params.get('page')||'1';
   const page=Number(rawPage);
   if(!Number.isSafeInteger(page)||page<1||page>10000) return reply(400,{error:'Invalid page'});
   const skill=params.get('skill')||'',kind=params.get('kind')||'';
   if((skill&&!skillChoices.has(skill))||(kind&&!['short','long'].includes(kind)))return reply(400,{error:'Invalid filter'});
   const search=(params.get('q')||'').trim().toLowerCase().slice(0,100);
   const searchSkills=search?Object.keys(skillNames).filter(id=>skillNames[id].includes(search)):[];
   const resources=await listPublishedVideos((page-1)*20,21,{skill,kind,search,searchSkills});
   return reply(200,{videos:await Promise.all(resources.slice(0,20).map(publicVideo)),hasMore:resources.length>20,page});
  }
  if(request.method!=='POST') return reply(405,{error:'Method not allowed'});
  const input=await request.json();
  if(input?.action==='scanner'){
   const job=authenticateScan(input);
   if(!job)return reply(403,{error:'Unauthorized scanner'});
   if(job.action==='next'){
    const v=await nextScan();
    return reply(200,{item:v?{id:v.id,blob:v.blob,url:await signed(v.blob,'get',10),duration:v.duration,size:v.size}:null});
   }
   if(job.action!=='finish'||!/^video:[a-f0-9-]{36}$/.test(job.id))return reply(400,{error:'Invalid job'});
   const {resource:v}=await db.item(job.id).read();
   const after=finishScan(v,job);
   if(!after||!await updateVideo(v,after))return reply(409,{error:'Job changed'});
   return reply(200,{status:after.status,reason:after.scan.reason});
  }
  if(!originAllowed(request)) return reply(403,{error:'Invalid origin'});
  const identity=await readSession(request);
  if(!identity) return reply(401,{error:'Sign in to post a video'});



  const reviewer=canReview(identity);
  if(input.action==='permissions')return reply(200,{reviewer,reasons});
  if(input.action==='my-videos'){
   const videos=(await listOwnedVideos(identity.id)).map(v=>({
    id:v.id,title:v.title,kind:v.kind,status:v.status,courseId:v.courseId,duration:v.duration,
    reason:v.scan?.reason||v.report?.reason||'',
    createdAt:v.createdAt,queuedAt:v.queuedAt,scanStartedAt:v.scanStartedAt
   }));
   return reply(200,{videos});
  }
  if(['queue','approve','reject','preview'].includes(input.action)&&!reviewer)return reply(403,{error:'Reviewer access required'});
  if(input.action==='queue'){
   const videos=(await reviewQueue()).map(v=>({id:v.id,title:v.title,creator:v.creator,kind:v.kind,status:v.status,duration:v.duration,scan:v.scan?.reason,report:v.report?.reason,version:v.report?.at||0}));
   return reply(200,{videos});
  }
  if(['approve','reject','preview','report'].includes(input.action)){
   if(typeof input.id!=='string'||!input.id.startsWith('video:'))return reply(400,{error:'Invalid video'});
   const {resource:v}=await db.item(input.id).read();
   if(v.type!=='video')return reply(404,{error:'Unavailable'});
   if(input.action==='preview'){
    if(!['scanning','review','published'].includes(v.status))return reply(409,{error:'Unavailable'});
    return reply(200,{url:await signed(v.blob,'get',25)});
   }
   if(input.action==='approve'&&input.version!==(v.report?.at||0))return reply(409,{error:'Reload the review queue'});
   const next=decision(v,identity,input);
   if(!next&&input.action==='report')return reply(409,{error:'Already reported or unavailable.'});
   if(!next||!await updateVideo(v,next))return reply(409,{error:'Decision unavailable. Check the title, creator and review status.'});
   return reply(200,{ok:true});
  }
  const {resource:profile}=await db.item(identity.id,identity.id).read();
  const tutor=['tutor','both'].includes(profile?.role);
  if(input.action==='prepare') {
   if(!['short','long'].includes(input.kind)) return reply(400,{error:'Choose a video format'});
   if(input.kind==='long'&&!tutor) return reply(403,{error:'Only tutors can post long videos'});
   const courseId=input.courseId==null?'':String(input.courseId);
   if(courseId){
    if(input.kind!=='long'||!profile?.courses?.some(course=>course.id===courseId&&course.skill===input.skill))
     return reply(403,{error:'Choose one of your courses with the same skill'});
   }
   const title=String(input.title||'').trim();
   if(blockedMetadata(title)||blockedMetadata(profile?.name))return reply(400,{error:'Remove restricted terms or promotional links from your title and display name.'});
   const limit=input.kind==='short'?30*1024*1024:200*1024*1024;
   if(!title||title.length>100||!Number.isInteger(input.size)||input.size<1||input.size>limit) return reply(400,{error:'Enter a title and choose a video within the size limit'});
   if(await countRecentVideos(identity.id,Date.now()-86400000)>=5) return reply(429,{error:'You can upload up to five videos per day'});
   const id='video:'+randomUUID(),blob='uploads/'+id.slice(6)+'.mp4';
   const videoSkill=skillChoices.has(input.skill)?input.skill:'other';
   await db.items.create({id,type:'video',owner:identity.id,creator:profile?.name||'COSKI member',title,kind:input.kind,skill:videoSkill,courseId:courseId||undefined,size:input.size,blob,status:'pending',createdAt:Date.now()});
   return reply(200,{id,uploadUrl:await signed(blob,'put',15,limit)});
  }
  if(input.action!=='publish'||typeof input.id!=='string'||!input.id.startsWith('video:')) return reply(400,{error:'Invalid request'});
  const {resource:v}=await db.item(input.id,input.id).read();
  if(!v||v.owner!==identity.id) return reply(403,{error:'Video unavailable'});
  if(v.kind==='long'&&!tutor) return reply(403,{error:'Only tutors can post long videos'});
  if(v.type!=='video'||v.status!=='pending'||!v.blob.startsWith('uploads/'))return reply(409,{error:'Already submitted or unavailable'});
  if(blockedMetadata(v.title)||blockedMetadata(v.creator))return reply(400,{error:'Restricted title or creator name'});
  const snapshot='review/'+randomUUID()+'.mp4';
  await copy(v.blob,snapshot,{access:'private',addRandomSuffix:false});
  let retained=false;
  try {
  const props=await head(snapshot);
  if(props.size!==v.size) return reply(400,{error:'Uploaded file size does not match'});
  const {stdout}=await promisify(execFile)(ffprobe.path,['-v','error','-protocol_whitelist','https,tls,tcp','-show_entries','format=duration:stream=codec_type','-of','json',await signed(snapshot,'get',5)],{timeout:45000,maxBuffer:1024*1024});
  const info=JSON.parse(stdout),duration=Number(info.format?.duration);
  if(!info.streams?.some(s=>s.codec_type==='video')||!Number.isFinite(duration)||duration<=0||duration>(v.kind==='short'?90:1200)) {

   return reply(400,{error:v.kind==='short'?'Shorts must be videos of 90 seconds or less':'Long videos must be 20 minutes or less'});
  }
  const queued={...v,blob:snapshot,status:'scanning',duration,queuedAt:Date.now()};
  if(!await updateVideo(v,queued))return reply(409,{error:'Already submitted'});
  retained=true;
  await del(v.blob).catch(()=>{});
  return reply(202,{ok:true,status:'scanning'});
  } finally {
   if(!retained)await del(snapshot).catch(()=>{});
  }
 } catch(error) {context.error('Video request failed',error.code||'processing');return reply(503,{error:'Video service unavailable. Please try again.'});}
}
