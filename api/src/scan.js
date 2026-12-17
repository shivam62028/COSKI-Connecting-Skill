import {createPublicKey,verify} from 'node:crypto';
import {blockedMetadata} from './video-policy.js';

// Only the public key is deployed. Rotate this when replacing the Windows worker.
const key=createPublicKey({format:'der',type:'spki',key:Buffer.from(
 '302a300506032b6570032100'+'5fff25c5a5d23a1de9f86a781f1b2d4d09b03f342e9943f2a982fb26650cca95','hex')});

export function authenticateScan(input) {
 try {
  if(typeof input.payload!=='string'||input.payload.length>1024||
    !verify(null,Buffer.from(input.payload),key,Buffer.from(input.signature,'hex')))return null;
  const job=JSON.parse(input.payload);
  if(!Number.isSafeInteger(job.time)||Math.abs(Date.now()-job.time)>120000)return null;
  return job;
 } catch{return null}
}

export function finishScan(video,job) {
 if(video.type!=='video'||video.status!=='scanning'||video.report||video.id!==job.id||
    video.blob!==job.blob||video.scan)return null;
 const categories=['Visual content','Speech flagged','Unclear audio','Learning relevance','Unsupported media','Scan failed'];
 const pass=job.result==='clear'&&Number.isInteger(job.frames)&&job.frames>=Math.max(1,Math.floor(video.duration*2))&&
  Number.isFinite(job.risk)&&job.risk>=0&&job.risk<0.12&&job.speech===true&&
  !blockedMetadata(video.title)&&!blockedMetadata(video.creator);
 const reason=pass?'Clear':categories.includes(job.result)?job.result:'Incomplete checks';
 const at=Date.now();
 return {...video,status:pass?'published':'review',scan:{at,reason,version:1},
   review:pass?{approved:true,by:'scanner-v1',at}:null};
}
