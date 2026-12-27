import test from 'node:test';
import assert from 'node:assert/strict';
import {handler} from '../api/_src/profile.js';
import {cleanProfile, publicProfile} from '../api/_src/profile-data.js';

test('signed-out visitors cannot fetch teaching activity or a private lesson list', async () => {
  const request = new Request('https://example.org/api/profile?view=insights');
  const result = await handler(request, {error: assert.fail});
  assert.equal(result.status, 401);
  assert.deepEqual(result.jsonBody, {error: 'Sign in required'});
});

test('editing a teaching profile preserves the course IDs used to link lessons', () => {
  const course = {id: 'photos-1', title: 'Outdoor light', description: 'Take pictures at sunrise', skill: 'photography', price: 0};
  const identity = {id: 'email:tutor@example.org', provider: 'email', accountName: 'Teacher'};
  const initial = cleanProfile({name: 'Teacher', role: 'both', courses: [course]}, identity);
  const {profile} = publicProfile(initial);
  const edited = cleanProfile({...profile, bio: 'I teach photography.', goals: ['design']}, identity, initial);
  assert.equal(edited.role, 'both');
  assert.deepEqual(publicProfile(edited).profile.courses, [course]);
});
