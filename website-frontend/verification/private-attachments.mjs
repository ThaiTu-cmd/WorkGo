import test from 'node:test';
import assert from 'node:assert/strict';
import {attachmentRoutes,privateDownloadUrl} from '../src/marketplace/api/privateAttachments.js';
const owner='00000000-0000-0000-0000-000000000001',file='00000000-0000-0000-0000-000000000002';
test('private file routes preserve owning case and content identity for every context',()=>{
 for(const kind of ['cancellation','report','sanction']){const r=attachmentRoutes(kind,owner);assert.ok(r.list.includes(owner));assert.ok(r.download(file).includes(file));assert.ok(r.content(file).includes(file));const path='/api/v1'+r.content(file)+'?expires=123&signature='+'a'.repeat(64);assert.equal(privateDownloadUrl(path,r.content(file),'https://workgo.test'),path);}
 assert.throws(()=>attachmentRoutes('sanction','../admin'));assert.throws(()=>attachmentRoutes('report',owner).download('../file'));
});
test('signed links reject another origin, a different case/file and malformed signatures',()=>{
 const r=attachmentRoutes('sanction',owner),path='/api/v1'+r.content(file),signature='?expires=123&signature='+'a'.repeat(64);
 for(const value of ['https://evil.test'+path+signature,path.replace(owner,file)+signature,path+'?signature=bad',path+signature+'&redirect=https://evil.test'])assert.throws(()=>privateDownloadUrl(value,r.content(file),'https://workgo.test'));
});
