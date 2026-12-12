import test from 'node:test';
import assert from 'node:assert/strict';
import { createDirectory } from '../server/access/directory.mjs';
test('directory coalesces photo requests, expires within five seconds and never serves stale authorization on failure', async () => {
  let clock = 0, calls = 0, fail = false;
  const directory = createDirectory({ spreadsheetId: 'test', tabs: {users:'USERS',roles:'ROLES',schools:'SCHOOLS'}, now:()=>clock, auth: {async request({url}) {
    calls++;
    if(fail) throw {response:{status:429}};
    if(!url.includes('batchGet')) return {data:{sheets:['USERS','ROLES','SCHOOLS'].map(title=>({properties:{title}}))}};
    return {data:{valueRanges:[
      {values:[['USER_ID','AUTH_USER_ID','USERNAME','EMAIL','FULL_NAME','ROLE','SCHOOL_ID','STATUS']]},
      {values:[['ROLE_ID','ROLE_NAME','DESCRIPTION']]},
      {values:[['SCHOOL_ID','SCHOOL_NAME','STATUS']]},
    ]}};
  }}});
  await Promise.all(Array.from({length:50},()=>directory.read()));
  assert.equal(calls,2);
  clock=4999;await directory.read();assert.equal(calls,2);
  clock=5000;fail=true;
  await assert.rejects(directory.read(), /Kuota baca/);
  await assert.rejects(directory.read(), /Kuota baca/);
  fail=false;await directory.read();assert.equal(calls,6);
});
