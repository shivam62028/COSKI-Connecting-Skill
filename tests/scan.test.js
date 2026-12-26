import test from 'node:test';
import assert from 'node:assert/strict';
import {authenticateScan,finishScan} from '../api/_src/scan.js';
const video={type:'video',id:'video:1',blob:'review/file.mp4',duration:7,status:'scanning'};
const job={id:video.id,blob:video.blob,frames:14,risk:.03,speech:true,result:'clear'};
test('unsigned or forged decisions fail',()=>{
 assert.equal(authenticateScan({payload:JSON.stringify(job),signature:'ab'.repeat(64)}),null);
 assert.equal(authenticateScan({}),null);
});
test('only complete, low risk scans can publish',()=>{
 assert.equal(finishScan(video,job).review.approved,true);
 for(const change of [{frames:13},{risk:.12},{risk:NaN},{speech:false},{result:'Unclear audio'},{result:'Scan failed'}]){
  assert.equal(finishScan(video,{...job,...change}).status,'review');
 }
 for(const change of [{status:'review'},{status:'rejected'},{report:{}},{scan:{}},{blob:'another'}]){
  assert.equal(finishScan({...video,...change},job),null);
 }
});


