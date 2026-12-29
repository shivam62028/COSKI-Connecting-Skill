import test from 'node:test';
import assert from 'node:assert/strict';
import {overview} from '../api/_src/member-overview.js';

test('member overviews expose only the intended profile fields',()=>{
 const doc={id:'email:private@example.test',name:'Tutor',role:'both',bio:'My bio',goals:['coding'],
  tutorProfile:{skill:'coding',headline:'Code teacher',about:'Build things',price:500,secret:'private'},
  courses:[{id:'course:private',title:'Websites',description:'Build a site',skill:'coding',price:100}],
  journal:[{note:'Private'}],connections:['private'],bookings:['private'],accountName:'private',blockedCreators:['private']};
 const result=overview(doc);
 assert.deepEqual(Object.keys(result).sort(),['bio','courses','interests','name','role','teaching']);
 assert.equal(JSON.stringify(result).includes('private'),false);
 assert.equal(result.teaching.price,500);
 assert.equal(result.courses[0].title,'Websites');
});

test('learner overviews do not expose stale teaching or course data',()=>{
 const result=overview({name:'Learner',role:'learner',courses:[{title:'old course'}],tutorProfile:{headline:'old teaching'}});
 assert.equal(result.teaching,null);
 assert.deepEqual(result.courses,[]);
 assert.deepEqual(result.interests,[]);
});
