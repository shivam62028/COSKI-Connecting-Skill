import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';

const file = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');

test('Android and website refer to the same COSKI origin and package', () => {
  const manifest = file('android/AndroidManifest.xml');
  const [association] = JSON.parse(file('app/.well-known/assetlinks.json'));
  const origin = file('android/src/MainActivity.java').match(/String SITE="([^"]+)"/)[1];
  assert.equal(origin, 'https://coski-azure.vercel.app');
  assert.ok(file('android/res/values/styles.xml').includes(origin));
  assert.ok(manifest.includes('package="' + association.target.package_name + '"'));
  assert.match(association.target.sha256_cert_fingerprints[0], /^([\dA-F]{2}:){31}[\dA-F]{2}$/);
});

test('the website links to the packaged Android installer', () => {
  const relative = file('app/index.html').match(/class="app-download" download href="([^"]+)"/)[1];
  assert.equal(relative, '/downloads/COSKI-Android.apk');
  const apk = readFileSync(new URL('../app' + relative, import.meta.url));
  assert.equal(apk.readUInt32LE(0), 0x04034b50);
});
