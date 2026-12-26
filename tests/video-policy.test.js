import test from 'node:test';
import assert from 'node:assert/strict';
import {blockedMetadata,decision,reasons} from '../api/_src/video-policy.js';

const admin={id:'reviewer',email:'coski2025@gmail.com'};
const member={id:'user',role:'tutor',name:admin.email,email:'other@example.com'};
const video={status:'review',title:'Chess tactics',creator:'Instructor'};
const approve={action:'approve',checked:true};
test('metadata screen catches common disguises',()=>{
 for(const text of ['p.0.r.n','p o r n','po-rn','ＰＯＲＮ','p\u200born','पोर्न','https://example.com'])assert.ok(blockedMetadata(text));
 for(const text of ['Learn chess','Biology class','Design basics','Should I stop or not?','Step or note reading','stop/or/not'])assert.ok(!blockedMetadata(text));
});
test('only an authenticated reviewer can approve a submitted upload',()=>{
 for(const actor of [null,member])assert.equal(decision(video,actor,approve),null);
 assert.equal(decision(video,admin,{action:'approve'}),null);
 for(const status of ['pending','rejected'])assert.equal(decision({...video,status},admin,approve),null);
 assert.equal(decision({...video,status:'scanning'},admin,approve).status,'published');
 assert.equal(decision({...video,title:'porn'},admin,approve),null);
 assert.equal(decision({...video,status:'published'},admin,approve).review.approved,true);
});
const reporter=n=>({id:'user'+n});
test('ordinary reports queue a video for review and hide it after three accounts',()=>{
 let held=decision(video,admin,approve);
 const report={action:'report',reason:'Spam or unrelated to learning'};
 held=decision(held,reporter(1),report);
 assert.equal(held.status,'published');
 assert.equal(held.report.count,1);
 assert.equal(decision(held,reporter(1),report),null);
 const kept=decision(held,admin,approve);
 assert.equal(kept.report,null);
 assert.equal(decision(kept,reporter(2),report).status,'published');
 held=decision(decision(held,reporter(2),report),reporter(3),report);
 assert.equal(held.status,'review');
 assert.equal(held.review,null);
 const rejected=decision(held,admin,{action:'reject',reason:reasons[0]});
 assert.equal(rejected.status,'rejected');
 assert.equal(decision(rejected,admin,approve),null);
});
test('urgent reports hide a scanner-approved video until a person clears it',()=>{
 const scanned={...video,status:'published',review:{approved:true,by:'scanner-v1'}};
 const report={action:'report',reason:'Child safety'};
 const held=decision(scanned,reporter(1),report);
 assert.equal(held.status,'review');
 const cleared=decision(held,{...admin,id:'email:'+admin.email},approve);
 assert.equal(decision(cleared,reporter(2),report).status,'published');
});


