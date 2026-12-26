import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const source = readFileSync(new URL('../app/availability.js', import.meta.url), 'utf8');
const client = fetch => runInNewContext(source + '\nfeatureRequest', {fetch});

test('network, service and invalid response errors identify the temporarily unavailable feature', async () => {
  for (const fetch of [
    async () => { throw new TypeError('Failed to fetch'); },
    async () => Response.json({error:'internal diagnostic'}, {status:503}),
    async () => new Response('<html>Gateway error</html>')
  ]) {
    await assert.rejects(client(fetch)('Email sign-in', '/api/auth/request-otp'), {
      message: 'Email sign-in is temporarily unavailable. Please try again.'
    });
  }
});

test('user errors keep their specific message and status, and a retry can succeed', async () => {
  const replies = [
    Response.json({error:'Incorrect code'}, {status:400}),
    Response.json({ok:true})
  ];
  const request = client(async () => replies.shift());
  const verify = () => request('Email sign-in', '/api/auth/verify-otp');
  await assert.rejects(verify(), {message:'Incorrect code', status:400});
  assert.deepEqual(await verify(), {ok:true});
});
