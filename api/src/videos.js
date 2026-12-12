import { randomUUID } from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import ffprobe from 'ffprobe-static';
import { BlobServiceClient, BlobSASPermissions } from '@azure/storage-blob';
import { originAllowed, profileStore, readSession } from './auth-core.js';
const reply=(status,jsonBody)=>({status,jsonBody,headers:{'Cache-Control':'no-store'}});
const container=()=>BlobServiceClient.fromConnectionString(process.env.VIDEO_STORAGE_CONNECTION_STRING).getContainerClient('videos');
const signed=(blob,permissions,minutes=60)=>blob.generateSasUrl({permissions:BlobSASPermissions.parse(permissions),startsOn:new Date(Date.now()-60000),expiresOn:new Date(Date.now()+minutes*60000)});
export async function videoHandler(request,context) {
 try {
  const db=profileStore();
  if(request.method==='GET') {
   const {resources}=await db.items.query("SELECT TOP 60 * FROM c WHERE c.type = 'video' AND c.status = 'published' ORDER BY c.createdAt DESC").fetchAll();
   return reply(200,{videos:await Promise.all(resources.map(async v=>({id:v.id,title:v.title,kind:v.kind,creator:v.creator,duration:v.duration,url:await signed(container().getBlockBlobClient(v.blob),'r')})))});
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
   const {resources}=await db.items.query({query:"SELECT VALUE COUNT(1) FROM c WHERE c.type='video' AND c.owner=@owner AND c.createdAt>@since",parameters:[{name:'@owner',value:identity.id},{name:'@since',value:Date.now()-86400000}]}).fetchAll();
   if(resources[0]>=5) return reply(429,{error:'You can upload up to five videos per day'});
   const id='video:'+randomUUID(),blob=id.slice(6)+'.mp4';
   await db.items.create({id,type:'video',owner:identity.id,creator:profile?.name||'COSKI member',title,kind:input.kind,size:input.size,blob,status:'pending',createdAt:Date.now()});
   return reply(200,{id,uploadUrl:await signed(container().getBlockBlobClient(blob),'cw',15)});
  }
  if(input.action!=='publish'||typeof input.id!=='string'||!input.id.startsWith('video:')) return reply(400,{error:'Invalid request'});
  const {resource:v}=await db.item(input.id,input.id).read();
  if(!v||v.owner!==identity.id) return reply(403,{error:'Video unavailable'});
  if(v.kind==='long'&&!tutor) return reply(403,{error:'Only tutors can post long videos'});
  if(v.status==='published') return reply(200,{ok:true});
  const blob=container().getBlockBlobClient(v.blob),props=await blob.getProperties();
  if(props.contentLength!==v.size) return reply(400,{error:'Uploaded file size does not match'});
  const {stdout}=await promisify(execFile)(ffprobe.path,['-v','error','-protocol_whitelist','https,tls,tcp','-show_entries','format=duration:stream=codec_type','-of','json',await signed(blob,'r',5)],{timeout:45000,maxBuffer:1024*1024});
  const info=JSON.parse(stdout),duration=Number(info.format?.duration);
  if(!info.streams?.some(s=>s.codec_type==='video')||!Number.isFinite(duration)||duration<=0||duration>(v.kind==='short'?90:1200)) {
   await blob.deleteIfExists();
   return reply(400,{error:v.kind==='short'?'Shorts must be videos of 90 seconds or less':'Long videos must be 20 minutes or less'});
  }
  // Copy to a separate key so an unexpired upload URL cannot alter a published video.
  const published=container().getBlockBlobClient('published/'+v.blob);
  await published.syncCopyFromURL(await signed(blob,'r',5), {sourceConditions:{ifMatch:props.etag}});
  v.blob='published/'+v.blob;v.status='published';v.duration=duration;
  await db.item(v.id,v.id).replace(v);
  await blob.deleteIfExists();
  return reply(200,{ok:true});
 } catch(error) {context.error('Video request failed',error.message);return reply(503,{error:'Could not process this video. Use an MP4 file and try again.'});}
}

