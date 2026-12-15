import test from 'node:test';
import assert from 'node:assert/strict';
import {handleAuth} from '../src/lib/auth-bff.js';
const generation='00000000-0000-0000-0000-000000000001';
test('Google handoff keeps refresh credentials in the same-origin HttpOnly BFF cookie',async()=>{
 const body={flowId:generation,ticket:'t'.repeat(43),verifier:'v'.repeat(43)};
 const request=new Request('https://workgo.test/api/auth/google',{method:'POST',headers:{Origin:'https://workgo.test',Host:'workgo.test','X-WorkGo-Session':generation,'Content-Type':'application/json'},body:JSON.stringify(body)});
 let payload;const response=await handleAuth(request,'google',async(url,init)=>{assert.match(url,/identity\/auth\/google\/exchange$/);payload=JSON.parse(init.body);return Response.json({code:1000,result:{authenticated:true,token:'access',refreshToken:'r'.repeat(43),expiresAt:'2026-12-15T00:00:00Z'}});});
 assert.deepEqual(payload,body);assert.equal(response.status,200);assert.equal((await response.json()).result.refreshToken,undefined);assert.match(response.headers.get('Set-Cookie'),/HttpOnly; SameSite=Strict/);
});
test('Google BFF rejects cross-origin handoff before contacting Identity',async()=>{
 const request=new Request('https://workgo.test/api/auth/google',{method:'POST',headers:{Origin:'https://evil.test',Host:'workgo.test','X-WorkGo-Session':generation},body:'{}'});
 const response=await handleAuth(request,'google',()=>{throw new Error('must not call upstream');});assert.equal(response.status,403);
});
