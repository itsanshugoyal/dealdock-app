import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require=createRequire(import.meta.url);
const dbUrl=process.env.TEST_DATABASE_URL;
assert.ok(dbUrl && process.env.REDIS_URL,'TEST_DATABASE_URL and REDIS_URL are required; this integration gate never skips');
for(const value of [dbUrl,process.env.REDIS_URL]) assert.ok(['localhost','127.0.0.1','[::1]'].includes(new URL(value).hostname),'Integration gate requires disposable loopback services');
process.env.DATABASE_URL=dbUrl;
process.env.NODE_ENV='test';process.env.DEALDOCK_AI_MODE='heuristic';process.env.DEALDOCK_DISABLE_AUTH='true';process.env.MOCK_WEBHOOK_SECRET='local-integration-only';
delete process.env.CLERK_SECRET_KEY;delete process.env.ANTHROPIC_API_KEY;
const db=require('@dealdock/db');
const {buildServer}=require('../apps/api/dist/index.js');
const {MockInstagramAdapter}=require('@dealdock/messaging');
const {startIngestionWorker}=require('../apps/worker/dist/consumers/ingestion.js');
const {startClassificationWorker}=require('../apps/worker/dist/consumers/classification.js');
const {startDraftingWorker}=require('../apps/worker/dist/consumers/drafting.js');
const {startOutboxDispatcher}=require('../apps/worker/dist/consumers/outbox.js');
const {Queue}=require('bullmq');const {QUEUES,parseRedisConnection}=require('@dealdock/core');
const workers=[],orgs=[],fixtureOrgIds=new Set();let app;
const wait=async(read,predicate,description)=>{const end=Date.now()+25000;while(Date.now()<end){const value=await read();if(predicate(value))return value;await new Promise(r=>setTimeout(r,150));}throw new Error(`Timed out: ${description}`)};
async function main(){
 const nonce=crypto.randomUUID();
 const first=await db.createOrganizationWithCreator({name:`Pilot integration ${nonce}`,creator:{clerkUserId:'user_demo_local',email:`${nonce}@example.test`},igAccount:{igUserId:`ig-${nonce}`,handle:'test.creator',accountType:'creator'}});orgs.push(first.org.id);fixtureOrgIds.add(first.org.id);
 const second=await db.createOrganizationWithCreator({name:`Foreign integration ${nonce}`,creator:{clerkUserId:`user-${nonce}`,email:`foreign-${nonce}@example.test`},igAccount:{igUserId:`foreign-ig-${nonce}`,handle:'foreign.creator',accountType:'creator'}});orgs.push(second.org.id);fixtureOrgIds.add(second.org.id);
 const orgId=db.asOrgId(first.org.id);process.env.DEALDOCK_DEV_ORG_ID=orgId;
 await db.setVoiceConsent(orgId,first.igAccount.id,first.seat.id,true);
 await db.upsertBusinessContext(orgId,{businessSummary:'Movement coach with a coaching programme',typicalCoachingMinor:{min:1000000,max:2500000}});
 app=buildServer();await app.ready();
 const headers={'x-demo-org':orgId};
 const request=(method,url,payload,extra={})=>app.inject({method,url,headers:{...headers,...extra},payload});
 assert.equal((await app.inject({method:'GET',url:'/inbox'})).statusCode,401,'No implicit authentication');
 assert.equal((await request('GET','/inbox',undefined,{'x-demo-org':second.org.id})).statusCode,401,'No caller-selected foreign tenant');
 assert.equal((await request('GET','/ready')).statusCode,200,'Database and Redis readiness');
 process.env.META_APP_ID='local-test-app';process.env.META_APP_SECRET='local-test-secret';delete process.env.IG_OAUTH_REDIRECT_URI;
 assert.equal((await request('POST','/ig/connect')).statusCode,503,'OAuth callback must be explicitly configured');
 process.env.IG_OAUTH_REDIRECT_URI='http://untrusted.example/ig/callback';
 assert.equal((await request('POST','/ig/connect')).statusCode,503,'OAuth callback refuses remote cleartext');
 process.env.IG_OAUTH_REDIRECT_URI='https://api.example.test/ig/callback';
 const authorize=(await request('POST','/ig/connect')).json().authorizeUrl;
 assert.equal(new URL(authorize).searchParams.get('redirect_uri'),process.env.IG_OAUTH_REDIRECT_URI,'OAuth uses the explicitly configured callback');
 delete process.env.META_APP_ID;delete process.env.META_APP_SECRET;delete process.env.IG_OAUTH_REDIRECT_URI;
 const foreign=await db.upsertInboundMessage(db.asOrgId(second.org.id),{igAccountId:second.igAccount.id,igThreadId:'foreign-thread',participantHandle:'foreign',participantIgId:'foreign',igMessageId:`foreign-message-${nonce}`,direction:'inbound',text:'private foreign message',sentAt:new Date()});
 assert.equal((await request('GET',`/threads/${foreign.threadId}`)).statusCode,404,'Foreign thread hidden');
 workers.push(startOutboxDispatcher());
 const payload={events:[{orgId,igAccountId:first.igAccount.id,igThreadId:`buyer-${nonce}`,participantHandle:'pilot.buyer',participantIgId:'buyer-id',igMessageId:`inbound-${nonce}`,direction:'inbound',text:'I want to join your coaching program. What is the price and how do I book?',sentAt:new Date().toISOString(),source:'live'}]};
 const bad=await request('POST','/webhooks/mock',payload,{'x-mock-secret':'wrong'});assert.equal(bad.statusCode,401);
 const ingest=await request('POST','/webhooks/mock',payload,{'x-mock-secret':process.env.MOCK_WEBHOOK_SECRET});assert.equal(ingest.statusCode,202,ingest.body);
 assert.equal((await request('POST','/webhooks/mock',payload,{'x-mock-secret':process.env.MOCK_WEBHOOK_SECRET})).json().deduplicated,true,'Webhook replay deduplicated durably');
 const ingressQueue=new Queue(QUEUES.ingestion,{connection:parseRedisConnection(process.env.REDIS_URL)});
 const queued=await wait(()=>ingressQueue.getJobs(['waiting']),jobs=>jobs.some(job=>job.data.orgId===orgId),'durable ingress reference publication');
 const ownJob=queued.find(job=>job.data.orgId===orgId);
 assert.ok(ownJob.data.ingressEventId,'Redis stores a durable reference');
 assert.equal(JSON.stringify(ownJob.data).includes(payload.events[0].text),false,'Redis must not copy customer DM content');
 await ingressQueue.close();
 workers.push(startIngestionWorker(),startClassificationWorker(),startDraftingWorker());
 await wait(()=>db.countClassifications(orgId),value=>value.total===1,'durable ingress → classify');
 const archiveBefore=await db.exportOrgArchive(orgId);assert.equal(archiveBefore.threads.flatMap(t=>t.messages).filter(m=>m.direction==='outbound').length,0,'Ingestion and AI never send');
 let inbox=(await request('GET','/inbox')).json().rows;
 let threadId=inbox[0]?.threadId;
 if(!threadId){const review=(await request('GET','/review-queue')).json().rows;assert.equal(review.length,1,'Uncertain message remains human-visible');threadId=review[0].threadId;const reviewed=await request('POST',`/classifications/${review[0].classificationId}/review`,{outcome:'overridden',overrideLabel:'coaching_lead'});assert.equal(reviewed.statusCode,200,reviewed.body);}
 const generate=await request('POST',`/threads/${threadId}/draft`);assert.equal(generate.statusCode,200,generate.body);
 const draft=generate.json();const finalText='Thanks! Let me send you the programme details. Which month works for you?';
 const sendUrl=`/threads/${threadId}/send`,sendPayload={draftId:draft.id,finalText,idempotencyKey:`approved-${nonce}`};
 assert.equal((await request('POST',sendUrl,{draftId:draft.id,finalText})).statusCode,400,'Approval requires a durable request key');
 const [sendA,sendB]=await Promise.all([request('POST',sendUrl,sendPayload),request('POST',sendUrl,sendPayload)]);
 assert.ok([sendA,sendB].some(r=>r.statusCode===200&&r.json().sent),`${sendA.statusCode} ${sendA.body} / ${sendB.statusCode} ${sendB.body}`);
 const sent=await db.getThreadDetail(orgId,threadId);assert.equal(sent.messages.filter(m=>m.direction==='outbound').length,1,'Concurrent human approvals cause one send');
 const persistedRetry=await request('POST',sendUrl,sendPayload);
 assert.equal(persistedRetry.statusCode,202,persistedRetry.body);assert.equal(persistedRetry.json().status,'persisted');
 assert.equal((await request('POST',sendUrl,{...sendPayload,finalText:'Different text'})).statusCode,409,'A retry cannot change the approved text');
 assert.equal((await request('POST',sendUrl,{...sendPayload,asVoice:true})).statusCode,409,'A retry cannot change the delivery mode');
 assert.equal((await request('POST',sendUrl,{...sendPayload,idempotencyKey:`different-${nonce}`})).statusCode,409,'A retry cannot change the key');
 assert.equal((await request('POST',`/threads/another-thread/send`,sendPayload)).statusCode,409,'A retry is bound to the original thread');
 assert.equal((await db.getThreadDetail(orgId,threadId)).messages.filter(m=>m.direction==='outbound').length,1,'A retried send never duplicates');
 // An in-flight and an ambiguous approval return their existing status, never send.
 const pendingRow=await db.upsertInboundMessage(orgId,{igAccountId:first.igAccount.id,igThreadId:`pending-${nonce}`,participantHandle:'pending',participantIgId:'pending',igMessageId:`pending-${nonce}`,direction:'inbound',text:'Question',sentAt:new Date()});
 const pendingDraft=await db.createDraft(orgId,{threadId:pendingRow.threadId,body:'Reply',modelVersion:'test',promptVersion:'test',expectedVoiceVersion:(await db.getVoiceProfileState(orgId,first.igAccount.id)).version});
 const pendingPayload={draftId:pendingDraft.id,finalText:'Approved reply',idempotencyKey:`pending-${nonce}`};
 const pending=await db.createSendIntentClaim(orgId,{...pendingPayload,seatId:first.seat.id});
 const pendingUrl=`/threads/${pendingRow.threadId}/send`;
 const pendingRetry=await request('POST',pendingUrl,pendingPayload);assert.equal(pendingRetry.statusCode,202,pendingRetry.body);assert.equal(pendingRetry.json().status,'pending');
 await db.markSendIntentUnknown(orgId,pending.intentId,'test ambiguous result');
 const unknownRetry=await request('POST',pendingUrl,pendingPayload);assert.equal(unknownRetry.statusCode,202,unknownRetry.body);assert.equal(unknownRetry.json().status,'unknown');
 assert.equal((await db.getThreadDetail(orgId,pendingRow.threadId)).messages.filter(m=>m.direction==='outbound').length,0,'Retries never send an in-flight or ambiguous approval');
 // Even an unusual non-Error provider failure is ambiguous and must not be retried.
 const failedRow=await db.upsertInboundMessage(orgId,{igAccountId:first.igAccount.id,igThreadId:`failure-${nonce}`,participantHandle:'failure',participantIgId:'failure',igMessageId:`failure-${nonce}`,direction:'inbound',text:'Question',sentAt:new Date()});
 const failedDraft=await db.createDraft(orgId,{threadId:failedRow.threadId,body:'Reply',modelVersion:'test',promptVersion:'test',expectedVoiceVersion:(await db.getVoiceProfileState(orgId,first.igAccount.id)).version});
 const failedPayload={draftId:failedDraft.id,finalText:'Approved',idempotencyKey:`failure-${nonce}`};
 const originalSend=MockInstagramAdapter.prototype.sendMessage;let calls=0;
 MockInstagramAdapter.prototype.sendMessage=async()=>{calls++;throw null};
 try {
   const failure=await request('POST',`/threads/${failedRow.threadId}/send`,failedPayload);
   assert.equal(failure.statusCode,202,failure.body);assert.equal(failure.json().status,'unknown');assert.ok(failure.json().intentId);
   const retry=await request('POST',`/threads/${failedRow.threadId}/send`,failedPayload);
   assert.equal(retry.statusCode,202,retry.body);assert.equal(retry.json().status,'unknown');assert.equal(calls,1,'Ambiguous result never triggers another provider send');
 } finally { MockInstagramAdapter.prototype.sendMessage=originalSend; }
 const closePayload={amountMinor:123456,dealType:'coaching',note:'Confirmed, "not estimated"'};
 const closes=await Promise.all([request('POST',`/threads/${threadId}/close`,closePayload,{'idempotency-key':`close-${nonce}`}),request('POST',`/threads/${threadId}/close`,closePayload,{'idempotency-key':`close-${nonce}`})]);
 for(const response of closes)assert.equal(response.statusCode,200,response.body);
 const ledger=(await request('GET','/ledger')).json();assert.equal(ledger.entries.length,1);assert.equal(ledger.totalMinor,123456);assert.equal(ledger.currencyCode,'INR');
 const csv=await request('GET','/ledger/export.csv');assert.equal(csv.statusCode,200);assert.match(csv.body,/fee_inr/);assert.match(csv.body,/""not estimated""/);
 assert.equal((await request('PUT','/settings/region',{currencyCode:'USD'})).statusCode,409,'Frozen currency enforced');
 assert.equal((await request('PUT','/settings/region',{timezone:'Mars/Olympus'})).statusCode,400,'Invalid timezone rejected before it can break ledger reads');
 assert.equal((await request('POST','/settings/export')).statusCode,200,'Authenticated archive export works');
 assert.equal((await request('DELETE','/account')).statusCode,200);assert.equal((await request('POST','/account/cancel-deletion')).json().cancelled,true,'Deletion undo is real');
 const metrics=await db.getWeeklyMetrics(orgId);assert.equal(metrics.voiceFidelity,null,'Heuristic sends excluded from production fidelity');
 // Production must reject even an explicit local bypass flag.
 process.env.NODE_ENV='production';assert.equal((await request('GET','/inbox')).statusCode,500);process.env.NODE_ENV='test';
 await db.hardDeleteOrg(orgId);orgs.splice(orgs.indexOf(orgId),1);assert.ok(Object.values(await db.countOrgResidue(orgId)).every(n=>n===0),'Deletion removes ledger, approved sends and durable ingress');
 console.log('PASS: real API → PostgreSQL outbox → Redis → classification → human approval → one send → ledger/CSV → deletion/undo/tenancy. Provider is explicitly mock; no live Instagram claim.');
}
let exitCode=0;
try{await main()}catch(error){console.error(error);exitCode=1}finally{
 await Promise.allSettled(workers.map(worker=>worker.close()));
 let remainingFixtureJobs=0;
 for(const name of Object.values(QUEUES)){
   const queue=new Queue(name,{connection:parseRedisConnection(process.env.REDIS_URL)});
   try {
     const states=['completed','failed','waiting','delayed','active','waiting-children'];
     for(const job of await queue.getJobs(states))if(fixtureOrgIds.has(job.data?.orgId))await job.remove();
     remainingFixtureJobs+=(await queue.getJobs(states)).filter(job=>fixtureOrgIds.has(job.data?.orgId)).length;
   } catch(error){console.error('Integration queue cleanup failed:',error);exitCode=1;remainingFixtureJobs++;}
   finally {await queue.close();}
 }
 console.log(`Pilot fixture queue jobs remaining: ${remainingFixtureJobs}`);
 if(remainingFixtureJobs)exitCode=1;
 for(const id of orgs)await db.hardDeleteOrg(id).catch(error=>{console.error('Integration cleanup failed',error.message);exitCode=1});
 await app?.close();
}
process.exit(exitCode);
