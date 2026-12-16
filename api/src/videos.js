import { randomUUID } from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import ffprobe from 'ffprobe-static';
import { issueSignedToken, presignUrl, head, copy, del } from '@vercel/blob';
import { originAllowed, profileStore, readSession, listPublishedVideos, countRecentVideos } from './auth-core.js';
const reply=(status,jsonBody)=>({status,jsonBody,headers:{'Cache-Control':'no-store'}});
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
   const rawPage=new URL(request.url).searchParams.get('page')||'1';
   const page=Number(rawPage);
   if(!Number.isSafeInteger(page)||page<1||page>10000) return reply(400,{error:'Invalid page'});
   const resources=await listPublishedVideos((page-1)*20,21);
   return reply(200,{videos:await Promise.all(resources.slice(0,20).map(async v=>({id:v.id,title:v.title,kind:v.kind,creator:v.creator,duration:v.duration,url:await signed(v.blob,'get')}))),hasMore:resources.length>20,page});
  }
  if(request.method!=='POST') return reply(405,{error:'Method not allowed'});
  if(!originAllowed(request)) return reply(403,{error:'Invalid origin'});
  const identity=await readSession(request);
  if(!identity) return reply(401,{error:'Sign in to post a video'});
  const {resource:profile}=await db.item(identity.id,identity.id).read();
  const tutor=['tutor','both'].includes(profile?.role);
  const input=await request.json();
  if(input.action==='prepare') {
   if(!['short','long'].includes(input.kind)) return reply(400,{error:'Choose a video format'});
   if(input.kind==='long'&&!tutor) return reply(403,{error:'Only tutors can post long videos'});
   const title=String(input.title||'').trim();
   const limit=input.kind==='short'?30*1024*1024:200*1024*1024;
   if(!title||title.length>100||!Number.isInteger(input.size)||input.size<1||input.size>limit) return reply(400,{error:'Enter a title and choose a video within the size limit'});
   if(await countRecentVideos(identity.id,Date.now()-86400000)>=5) return reply(429,{error:'You can upload up to five videos per day'});
   const id='video:'+randomUUID(),blob='uploads/'+id.slice(6)+'.mp4';
   await db.items.create({id,type:'video',owner:identity.id,creator:profile?.name||'COSKI member',title,kind:input.kind,size:input.size,blob,status:'pending',createdAt:Date.now()});
   return reply(200,{id,uploadUrl:await signed(blob,'put',15,limit)});
  }
  if(input.action!=='publish'||typeof input.id!=='string'||!input.id.startsWith('video:')) return reply(400,{error:'Invalid request'});
  const {resource:v}=await db.item(input.id,input.id).read();
  if(!v||v.owner!==identity.id) return reply(403,{error:'Video unavailable'});
  if(v.kind==='long'&&!tutor) return reply(403,{error:'Only tutors can post long videos'});
  if(v.status==='published') return reply(200,{ok:true});
  const props=await head(v.blob);
  if(props.size!==v.size) return reply(400,{error:'Uploaded file size does not match'});
  const {stdout}=await promisify(execFile)(ffprobe.path,['-v','error','-protocol_whitelist','https,tls,tcp','-show_entries','format=duration:stream=codec_type','-of','json',await signed(v.blob,'get',5)],{timeout:45000,maxBuffer:1024*1024});
  const info=JSON.parse(stdout),duration=Number(info.format?.duration);
  if(!info.streams?.some(s=>s.codec_type==='video')||!Number.isFinite(duration)||duration<=0||duration>(v.kind==='short'?90:1200)) {
   await del(v.blob);
   return reply(400,{error:v.kind==='short'?'Shorts must be videos of 90 seconds or less':'Long videos must be 20 minutes or less'});
  }
  // Copy to a separate key so an unexpired upload URL cannot alter a published video.
  const published='published/'+v.blob.slice('uploads/'.length);
  await copy(v.blob,published,{access:'private',addRandomSuffix:false});
  v.blob=published;v.status='published';v.duration=duration;
  await db.item(v.id,v.id).replace(v);
  await del('uploads/'+v.blob.slice('published/'.length));
  return reply(200,{ok:true});
 } catch(error) {context.error('Video request failed',error.message);return reply(503,{error:'Could not process this video. Use an MP4 file and try again.'});}
}

