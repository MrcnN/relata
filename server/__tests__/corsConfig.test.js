import assert from 'node:assert/strict';
import test from 'node:test';
import { buildCorsOriginChecker, parseAllowedOrigins } from '../utils/corsConfig.js';

function checkOrigin(checker, origin) {
  return new Promise((resolve, reject) => {
    checker(origin, (err, allowed) => {
      if (err) reject(err);
      else resolve(allowed);
    });
  });
}

test('parseAllowedOrigins splits comma-separated URLs and trims trailing slashes', () => {
  const set = parseAllowedOrigins(' https://relata.vercel.app/ , http://localhost:5173 ');
  assert.deepEqual([...set], ['https://relata.vercel.app', 'http://localhost:5173']);
});

test('buildCorsOriginChecker accepts whitelisted origins and non-browser requests, rejects strangers', async () => {
  const checker = buildCorsOriginChecker('https://relata.vercel.app,http://localhost:5173');

  assert.equal(await checkOrigin(checker, undefined), true);
  assert.equal(await checkOrigin(checker, 'https://relata.vercel.app'), true);
  assert.equal(await checkOrigin(checker, 'http://localhost:5173/'), true);
  assert.equal(await checkOrigin(checker, 'https://evil.example.com'), false);
});

test('buildCorsOriginChecker honors wildcard *', async () => {
  const checker = buildCorsOriginChecker('*');
  assert.equal(await checkOrigin(checker, 'https://any-preview.vercel.app'), true);
});
