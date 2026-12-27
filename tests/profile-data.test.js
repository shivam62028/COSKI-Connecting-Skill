import test from 'node:test';
import assert from 'node:assert/strict';
import {cleanProfile,profileProblem,publicName} from '../api/_src/profile-data.js';

const identity={id:'email:a@example.com',userId:'a@example.com',accountName:'a@example.com',provider:'email'};
test('an email address never becomes the public name',()=>{
 assert.equal(cleanProfile({},identity).name,'COSKI member');
 assert.equal(publicName('Asha Rao'),'Asha Rao');
});
test('blocked public text is reported when it is added',()=>{
 const tutor=about=>cleanProfile({name:'Asha',role:'tutor',tutorProfile:{headline:'Chess',about}},identity);
 const linked=tutor('See https://example.com');
 assert.match(profileProblem(linked),/lesson description/);
 assert.equal(profileProblem(tutor('Openings')),'');
 assert.equal(profileProblem(linked,linked),'');
 assert.match(profileProblem(linked,{...linked,role:'learner'}),/lesson description/);
});


