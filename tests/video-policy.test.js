import test from 'node:test';
import assert from 'node:assert/strict';
import {blockedMetadata,decision,reasons} from '../api/src/video-policy.js';

const admin={id:'reviewer',email:'coski2025@gmail.com'};
const member={id:'user',role:'tutor',name:admin.email,email:'other@example.com'};
const video={status:'review',title:'Chess tactics',creator:'Instructor'};
const approve={action:'approve',checked:true};
test('metadata screen catches common disguises',()=>{
 for(const text of ['p.0.r.n','ＰＯＲＮ','p\u200born','पोर्न','https://example.com'])assert.ok(blockedMetadata(text));
 for(const text of ['Learn chess','Biology class','Design basics'])assert.ok(!blockedMetadata(text));
});
test('only an authenticated reviewer can approve a submitted upload',()=>{
 for(const actor of [null,member])assert.equal(decision(video,actor,approve),null);
 assert.equal(decision(video,admin,{action:'approve'}),null);
 for(const status of ['pending','rejected'])assert.equal(decision({...video,status},admin,approve),null);
 assert.equal(decision({...video,status:'scanning'},admin,approve).status,'published');
 assert.equal(decision({...video,title:'porn'},admin,approve),null);
 assert.equal(decision({...video,status:'published'},admin,approve).review.approved,true);
});
test('report withdraws approval, rejection is terminal',()=>{
 const published=decision(video,admin,approve);
 assert.equal(published.status,'published');
 const report={action:'report',reason:reasons[0]};
 const held=decision(published,member,report);
 assert.equal(held.status,'review');
 assert.equal(held.review,null);
 assert.equal(decision(held,member,report),null);
 assert.equal(decision(decision(held,admin,approve),member,report),null);
 const rejected=decision(held,admin,{...report,action:'reject'});
 assert.equal(rejected.status,'rejected');
 assert.equal(decision(rejected,admin,approve),null);
});
