const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
function setup(saved=null,operatorResponse=null) {
 const nodes=new Map();const node=selector=>{if(!nodes.has(selector))nodes.set(selector,{innerHTML:'',value:'',textContent:'',focus(){},showModal(){this.open=true;},close(){this.open=false;},querySelector:node,querySelectorAll:()=>[],addEventListener(type,fn){this['on'+type]=fn;}});return nodes.get(selector);};
 let stored=saved,uuid=0;const calls=[];const operator={userId:'U-0001',displayName:'ALGER',status:'Active',isAdmin:false,warehouses:['MKS66'],clients:['TINECO-TOC'],toolIds:['CT-MKS66-TINECO-TOC-0001'],hasUserPic:true,pictureUrl:'/api/users/U-0001/picture'};const window={crypto:{randomUUID:()=>uuid++?'visit-next-1234567890':'visit-1234567890123456'},setInterval(){},clearInterval(){},confirm:()=>true,MkiteApiClient:{url:path=>`http://local${path}`,post:async(path,body)=>{if(path==='/api/users/list')return operatorResponse||{ok:true,data:[operator]};calls.push({path,body});if(path.endsWith('/begin'))return {ok:true,data:{requestId:body.requestId,sn:body.sn,operatorUserId:body.operatorUserId,workLogId:'WL-000001',unitId:'TCU-20260908-0001',entry:1,phase:'draft',step:0,startedAt:Date.now(),data:{totalPartsUsed:'0'},repairLevels:['Level 1']}};return {ok:true,data:{...stored,pending:undefined,phase:path.endsWith('/cancel')?'cancelled':path.endsWith('/finish')?'saved':path.endsWith('/pause')?'paused':'draft',step:body.to??stored.step,data:body.data||stored.data,result:{sn:stored.sn,unitId:stored.unitId,entry:1,laborMinutes:1,pauseNote:body.pauseNote,repairResult:body.outcome}}};}}};
 vm.runInNewContext(fs.readFileSync('js/services/inventory-location-lookup.js','utf8'),{window});
 vm.runInNewContext(fs.readFileSync('js/client-tools/tineco-toc/tineco-toc.js','utf8'),{window});
 const module=window.MkiteClientToolModules['tineco.toc'];const ctx={root:node('root'),warehouse:'MKS66',clientId:'TINECO-TOC',storage:{get:()=>stored,set:(_,v)=>stored=structuredClone(v),remove:()=>stored=null},toast:{show(){}},audio:{success(){}}};module.init(ctx);
 return {module,t:module._test,window,calls,node,ctx,get saved(){return stored;}};
}
const flush=()=>new Promise(resolve=>setImmediate(resolve));
test('Tineco registry identity, directory filters and warehouse-aware route',()=>{
 const window={location:{hash:'#client/MKS66/TINECO-TOC/tool/tineco-toc'},addEventListener(){}};
 for(const path of ['js/client-tools-registry.js','js/router.js'])vm.runInNewContext(fs.readFileSync(path,'utf8'),{window});
 const r=window.MkiteClientToolRegistry;assert.equal(r.filter().length,3);assert.equal(r.filter({warehouse:'MKS66'}).length,3);assert.equal(r.filter({clientId:'TINECO-TOC'}).length,2);const tool=r.filter({query:'CT-MKS66-TINECO-TOC-0001'})[0];assert.equal(tool.name,'TINECO TOC');assert.equal(window.MkiteRouter.current().warehouse,'MKS66');assert.equal(r.get('TINECO-TOC','tineco-toc','MKS66'),tool);
});
test('start panel renders the maintained rich operator picker and keeps BEGIN UNIT guarded',async()=>{const h=setup();assert.match(h.node('#tcu-app').innerHTML,/Loading operators…/);await flush();const html=h.node('#tcu-app').innerHTML;for(const value of ['OPERATOR *','Select Operator','ALGER','U-0001 · MKS66','data-operator-picture','role="listbox"','aria-selected="false"','data-begin-unit disabled'])assert.match(html,new RegExp(value));assert.match(html,/http:\/\/local\/api\/users\/U-0001\/picture/);assert.doesNotMatch(html,/<select|id="tcu-operator"/);h.t.begin('ABC123','U-0001');await flush();assert.equal(h.calls[0].body.operatorUserId,'U-0001');assert.equal(h.saved.workLogId,'WL-000001');h.module.cleanup();});
test('operator picker uses fallback initials, Active directory eligibility, and concise authoritative metadata',()=>{const h=setup({phase:'draft',requestId:'visit',sn:'SN',step:0,data:{}});assert.equal(h.t.operatorInitials('MKS-JEFF','U-0002'),'MJ');assert.equal(h.t.operatorInitials('','U-0002'),'U0002'.slice(-2));assert.equal(h.t.operatorMeta({userId:'U-0001',isAdmin:true,warehouses:['MKS66']}),'U-0001 · Admin · MKS66');assert.equal(h.t.eligibleOperator({userId:'U-X',displayName:'Inactive',status:'Inactive',isAdmin:true}),false);assert.equal(h.t.eligibleOperator({userId:'U-X',displayName:'Active Worker',status:'Active',isAdmin:false,warehouses:['OTHER'],clients:['OTHER'],toolIds:['OTHER']}),true);h.module.cleanup();});
test('operator fuzzy search ranks partial names and matches normalized ids and warehouse metadata',()=>{const h=setup({phase:'draft',requestId:'visit',sn:'SN',step:0,data:{}}),items=[{userId:'U-0001',displayName:'ALGER',status:'Active',warehouses:['MKS66']},{userId:'U-0002',displayName:'MKS-JEFF',status:'Active',warehouses:['MKS66']},{userId:'U-0003',displayName:'JUSTIN',status:'Active',warehouses:['OTHER']}];assert.deepEqual(structuredClone(h.t.operatorMatches(items,'alg')).map(user=>user.userId),['U-0001']);assert.deepEqual(structuredClone(h.t.operatorMatches(items,'JEFF')).map(user=>user.userId),['U-0002']);assert.deepEqual(structuredClone(h.t.operatorMatches(items,'u0001')).map(user=>user.userId),['U-0001']);assert.deepEqual(structuredClone(h.t.operatorMatches(items,'mks jeff')).map(user=>user.userId),['U-0002']);assert.deepEqual(structuredClone(h.t.operatorMatches(items,'mks66')).map(user=>user.userId),['U-0001','U-0002']);assert.deepEqual(structuredClone(h.t.operatorMatches(items,'nobody')),[]);assert.deepEqual(structuredClone(h.t.operatorMatches(items,'')).map(user=>user.displayName),['ALGER','JUSTIN','MKS-JEFF']);h.module.cleanup();});
test('all valid Active users render even without TINECO application access while Inactive users stay hidden',async()=>{const users=[{userId:'U-A',displayName:'ACTIVE OTHER',status:'Active',isAdmin:false,warehouses:['OTHER'],clients:['OTHER'],toolIds:['OTHER']},{userId:'U-I',displayName:'INACTIVE USER',status:'Inactive',isAdmin:true,warehouses:['MKS66'],clients:['TINECO-TOC'],toolIds:['CT-MKS66-TINECO-TOC-0001']}],h=setup(null,{ok:true,data:users});await flush();const html=h.node('#tcu-app').innerHTML;assert.match(html,/ACTIVE OTHER/);assert.doesNotMatch(html,/INACTIVE USER/);assert.equal(h.t.getOperators().length,1);h.module.cleanup();});
test('operator picker has truthful empty and error states without broadening eligibility',async()=>{const empty=setup(null,{ok:true,data:[]});await flush();assert.match(empty.node('#tcu-app').innerHTML,/No ACTIVE users available/);assert.match(empty.node('#tcu-app').innerHTML,/data-begin-unit disabled/);empty.module.cleanup();const failed=setup(null,{ok:false,error:{message:'Directory unavailable'}});await flush();assert.match(failed.node('#tcu-app').innerHTML,/Unable to load operators/);assert.match(failed.node('#tcu-app').innerHTML,/Directory unavailable/);assert.match(failed.node('#tcu-app').innerHTML,/data-begin-unit disabled/);failed.module.cleanup();});
test('serial start mandatory and opaque; exactly one SOP stage visible',async()=>{const h=setup();h.t.begin(' ');assert.equal(h.calls.length,0);h.t.begin(' ABC/123@T-_.# ');await flush();assert.equal(h.calls[0].body.sn,'ABC/123@T-_.#');assert.match(h.node('#tcu-app').innerHTML,/ISSUE FOUND/);assert.doesNotMatch(h.node('#tcu-app').innerHTML,/data-field="partUsedDetail"/);h.t.move(2);assert.equal(h.calls.length,1);h.module.cleanup();});
test('forward/back preserves draft, refresh restores stage and pending data',async()=>{const h=setup();h.t.begin('SN');await flush();h.t.getSession().data.preQcNote='keep';h.t.move(1);await flush();h.t.getSession().data.partUsedDetail='Filter';h.t.move(0);await flush();assert.equal(h.saved.data.partUsedDetail,'Filter');h.module.cleanup();h.module.init(h.ctx);assert.equal(h.t.getSession().data.preQcNote,'keep');h.module.cleanup();});
test('double submit suppressed, successful save is never restored as active',async()=>{const h=setup();h.t.begin('SN');await flush();h.t.finish('NFF');h.t.finish('NFF');await flush();assert.equal(h.calls.filter(c=>c.path.endsWith('/finish')).length,1);assert.match(h.node('#tcu-app').innerHTML,/REPAIR DATA SAVED/);h.module.cleanup();h.module.init(h.ctx);assert.equal(h.t.getSession().phase,'saved');assert.match(h.node('#tcu-app').innerHTML,/START NEXT UNIT/);h.module.cleanup();});
test('cancel draft invokes only cancel and removes local session',async()=>{const h=setup();h.t.begin('SN');await flush();await h.t.run('cancel',{requestId:h.saved.requestId});assert.equal(h.saved,null);assert.equal(h.calls.filter(c=>c.path.endsWith('/finish')).length,0);h.module.cleanup();});
for(const step of [0,1,2])test(`step ${step+1} shows PAUSE and requires a note before saving`,async()=>{
 const h=setup({phase:'draft',requestId:'visit-1234567890123456',recordId:'existing',unitId:'TCU-old',sn:'SN',entry:2,step,clientStatus:'Pending',previousLaborMinutes:15,startedAt:Date.now(),resumed:true,generalNote:'Earlier note',data:{trackingNumber:'TRACK',issueFound:'Issue',partUsedDetail:'Motor\nFilter',totalPartsUsed:'2',repairLevel:'Level 1',finalQcNote:'draft'}});
 assert.match(h.node('#tcu-app').innerHTML,/id="tcu-pause"/);assert.match(h.node('#tcu-app').innerHTML,/GENERAL NOTE HISTORY/);h.node('#tcu-pause').onclick();assert.equal(h.node('#tcu-pause-dialog').open,true);
 h.node('#tcu-confirm-pause').onclick();assert.match(h.node('#tcu-pause-error').textContent,/required/);assert.equal(h.calls.length,0);
 h.node('#tcu-pause-note').value='End of shift';h.node('#tcu-confirm-pause').onclick();await flush();assert.equal(h.calls[0].path,'/api/tineco-toc/pause');assert.equal(h.calls[0].body.pauseNote,'End of shift');assert.equal(h.calls[0].body.data.partUsedDetail,'Motor\nFilter');assert.equal(h.saved.phase,'paused');assert.match(h.node('#tcu-app').innerHTML,/UNIT PAUSED/);assert.match(h.node('#tcu-app').innerHTML,new RegExp(['Pre-QC','Repair','Final QC'][step]));h.module.cleanup();
});
test('failed pause keeps the exact pending request for refresh recovery',async()=>{
 const h=setup({phase:'draft',requestId:'visit-1234567890123456',recordId:'existing',unitId:'TCU-old',sn:'SN',entry:2,step:1,clientStatus:'Pending',previousLaborMinutes:15,startedAt:Date.now(),data:{partUsedDetail:'Motor',totalPartsUsed:'1',repairLevel:'Level 1'}});h.window.MkiteApiClient.post=async()=>({ok:false,error:{code:'CONNECTION_ERROR',message:'Retry'}});
 h.t.run('pause',{requestId:h.saved.requestId,pauseNote:'Break',data:h.saved.data});await flush();const pending=structuredClone(h.saved.pending);assert.equal(pending.action,'pause');assert.match(h.node('#tcu-app').innerHTML,/RETRY SAVE/);h.module.cleanup();h.module.init(h.ctx);await flush();assert.deepEqual(h.saved.pending,pending);h.module.cleanup();
});
test('failed save persists frozen request through refresh and retry',async()=>{const h=setup();h.t.begin('SN');await flush();h.window.MkiteApiClient.post=async()=>({ok:false,error:{code:'CONNECTION_ERROR',message:'Retry'}});h.t.finish('NFF');await flush();const original=structuredClone(h.saved.pending);assert.equal(original.action,'finish');h.module.cleanup();h.module.init(h.ctx);assert.deepEqual(h.saved.pending,original);assert.match(h.node('#tcu-app').innerHTML,/RETRY SAVE/);h.module.cleanup();});
test('real API helper unwraps successful HTTP 200 and clears operation lock while retaining authoritative visit',async()=>{
 const h=setup();let release;h.window.MkiteApiConfig={baseUrl:'https://api.example'};
 h.window.fetch=()=>new Promise(resolve=>release=resolve);
 vm.runInNewContext(fs.readFileSync('js/services/api-client.js','utf8'),{window:h.window});
 h.t.begin('SN');assert.equal(h.saved.pending.action,'begin');assert.match(h.node('#tcu-app').innerHTML,/<fieldset disabled>/);
 const visit={requestId:h.saved.requestId,sn:'SN',unitId:'TCU-20260908-0009',entry:3,startedAt:123456789,step:0,phase:'draft',data:{totalPartsUsed:'0'},repairLevels:['Level 1']};
 release({ok:true,status:200,json:async()=>({ok:true,data:visit})});await flush();
 assert.equal(h.saved.pending,undefined);assert.equal(h.saved.unitId,visit.unitId);assert.equal(h.saved.entry,3);assert.equal(h.saved.startedAt,visit.startedAt);assert.equal(h.saved.step,0);assert.equal(h.saved.sn,'SN');
 assert.doesNotMatch(h.node('#tcu-app').innerHTML,/<fieldset disabled>|Starting visit|Pending operation/);assert.match(h.node('#tcu-app').innerHTML,/CONTINUE TO REPAIR/);h.module.cleanup();
});
test('refresh before begin response automatically recovers same identity and clears persisted lock',async()=>{
 const h=setup();let release;const normal=h.window.MkiteApiClient.post;h.window.MkiteApiClient.post=()=>new Promise(resolve=>release=resolve);
 h.t.begin('SN');const pending=structuredClone(h.saved.pending);h.module.cleanup();
 // Late success from the previous mount cannot touch the restored session.
 h.window.MkiteApiClient.post=normal;h.module.init(h.ctx);await flush();release({ok:true,data:{}});await flush();
 assert.equal(h.calls.length,1);assert.deepEqual(h.calls[0].body,pending.body);assert.equal(h.saved.requestId,pending.body.requestId);assert.equal(h.saved.pending,undefined);assert.equal(h.saved.phase,'draft');assert.doesNotMatch(h.node('#tcu-app').innerHTML,/<fieldset disabled>/);h.module.cleanup();
});
test('true begin failure shows retry and cancel; retry reuses identity and unlocks',async()=>{
 const h=setup(),normal=h.window.MkiteApiClient.post;h.window.MkiteApiClient.post=async()=>({ok:false,error:{code:'CONNECTION_ERROR',message:'Connection lost'}});
 h.t.begin('SN');await flush();const pending=structuredClone(h.saved.pending);
 assert.match(h.node('#tcu-app').innerHTML,/UNABLE TO START REPAIR VISIT/);assert.match(h.node('#tcu-app').innerHTML,/RETRY START/);assert.match(h.node('#tcu-app').innerHTML,/id="tcu-cancel-start"/);assert.match(h.node('#tcu-app').innerHTML,/<fieldset disabled>/);
 h.window.MkiteApiClient.post=normal;await h.t.run('begin',pending.body);assert.deepEqual(h.calls[0].body,pending.body);assert.equal(h.saved.pending,undefined);assert.doesNotMatch(h.node('#tcu-app').innerHTML,/<fieldset disabled>/);h.module.cleanup();
});
for(const step of [0,1])test(`UNIT_ALREADY_ACTIVE recovers authoritative ${step===0?'Pre-QC':'Repair'} visit without local state`,async()=>{
 const h=setup(),active={requestId:'server-active-12345678',recordId:'existing',unitId:'TCU-existing',sn:'SN',entry:4,timesOfReEnter:4,step,startedAt:Date.now()-11*60000,phase:'draft',clientStatus:'Pending',previousLaborMinutes:27,resumed:true,data:{trackingNumber:'TRACK',issueFound:'Saved issue',preQcNote:'Saved note',partUsedDetail:'Motor\nFilter',totalPartsUsed:'2',repairLevel:'Level 1'},repairLevels:['Level 1']};
 h.window.MkiteApiClient.post=async(path,body)=>{h.calls.push({path,body:structuredClone(body)});if(path.endsWith('/begin'))return {ok:false,error:{code:'UNIT_ALREADY_ACTIVE',message:'This SN already has an active entry.'}};return {ok:true,data:active};};
 h.t.begin('SN');await flush();assert.deepEqual(h.calls.map(call=>call.path),['/api/tineco-toc/begin','/api/tineco-toc/resume']);assert.deepEqual(h.calls[1].body,{sn:'SN',operatorUserId:'U-0001'});
 assert.equal(h.saved.requestId,active.requestId);assert.equal(h.saved.step,step);assert.equal(h.saved.previousLaborMinutes,27);assert.equal(h.saved.startedAt,active.startedAt);assert.equal(h.saved.entry,4);assert.match(h.node('#tcu-app').innerHTML,/EXISTING UNIT FOUND/);assert.doesNotMatch(h.node('#tcu-app').innerHTML,/Unable to Load Unit/);
 assert.ok(h.t.minutes()>=11);h.module.cleanup();
});
test('active recovery displays a temporary recovery state and never sends a second begin',async()=>{
 const h=setup();let release;
 h.window.MkiteApiClient.post=async(path,body)=>{h.calls.push({path,body:structuredClone(body)});if(path.endsWith('/begin'))return {ok:false,error:{code:'UNIT_ALREADY_ACTIVE',message:'active'}};return new Promise(resolve=>release=resolve);};
 h.t.begin('SN');await flush();assert.match(statusHtml(h),/Existing Active Visit Found/);assert.match(statusHtml(h),/Loading the existing visit/);assert.equal(h.calls.filter(call=>call.path.endsWith('/begin')).length,1);
 release({ok:true,data:{requestId:'server-active-12345678',unitId:'TCU-existing',sn:'SN',entry:2,step:0,startedAt:Date.now(),phase:'draft',data:{totalPartsUsed:'0'}}});await flush();assert.equal(h.saved.requestId,'server-active-12345678');h.module.cleanup();
});
test('failed active recovery stays controlled, retries only resume, and cannot create a duplicate',async()=>{
 const h=setup();let resumes=0;
 h.window.MkiteApiClient.post=async(path,body)=>{h.calls.push({path,body:structuredClone(body)});if(path.endsWith('/begin'))return {ok:false,error:{code:'UNIT_ALREADY_ACTIVE',message:'active'}};resumes++;return {ok:false,error:{code:'ACTIVE_VISIT_NOT_FOUND',message:'Unable to resolve active visit.'}};};
 h.t.begin('SN');await flush();assert.equal(h.saved.pending.action,'resume');assert.match(statusHtml(h),/Active Visit Found — Unable to Resume/);assert.match(h.node('#tcu-app').innerHTML,/RETRY \/ RESUME/);
 await h.t.run(h.saved.pending.action,h.saved.pending.body);assert.equal(resumes,2);assert.equal(h.calls.filter(call=>call.path.endsWith('/begin')).length,1);assert.equal(h.saved.pending.action,'resume');h.module.cleanup();
});
test('active recovery preserves an authoritatively completed pending outcome',async()=>{
 const h=setup(),saved={requestId:'server-active-12345678',unitId:'TCU-existing',sn:'SN',entry:3,step:1,startedAt:Date.now()-60000,phase:'saved',clientStatus:'Awaiting Parts',previousLaborMinutes:19,data:{partUsedDetail:'Motor',totalPartsUsed:'1',repairLevel:'Level 1'},result:{sn:'SN',unitId:'TCU-existing',repairResult:'Awaiting Parts',laborMinutes:19,entry:3,resumeStep:1}};
 h.window.MkiteApiClient.post=async path=>path.endsWith('/begin')?{ok:false,error:{code:'UNIT_ALREADY_ACTIVE',message:'active'}}:{ok:true,data:saved};
 h.t.begin('SN');await flush();assert.equal(h.saved.phase,'saved');assert.match(h.node('#tcu-app').innerHTML,/AWAITING PARTS/);assert.match(h.node('#tcu-app').innerHTML,/LABOR MINUTES/);assert.match(h.node('#tcu-app').innerHTML,/19/);h.module.cleanup();
});
test('unrelated begin errors retain generic failure handling and never call active resume',async()=>{
 const h=setup();h.window.MkiteApiClient.post=async(path)=>{h.calls.push({path});return {ok:false,error:{code:'OTHER_CONFLICT',message:'Other failure'}};};h.t.begin('SN');await flush();
 assert.match(statusHtml(h),/Unable to Load Unit/);assert.equal(h.calls.length,1);assert.equal(h.saved.pending.action,'begin');h.module.cleanup();
});
test('malformed HTTP success retains recoverable start instead of enabling an invalid visit',async()=>{
 const h=setup();h.window.MkiteApiClient.post=async()=>({ok:true,data:{}});h.t.begin('SN');await flush();assert.equal(h.saved.pending.action,'begin');assert.match(h.node('#tcu-app').innerHTML,/INVALID_VISIT_RESPONSE/);assert.match(h.node('#tcu-app').innerHTML,/UNABLE TO START/);
 await h.node('#tcu-cancel-start').onclick();assert.equal(h.saved.pending.action,'begin');h.module.cleanup();
});
test('success explicitly removes stale pending metadata from returned active visit',async()=>{
 const h=setup(),normal=h.window.MkiteApiClient.post;h.window.MkiteApiClient.post=async(...args)=>{const response=await normal(...args);response.data.pending={action:'begin'};return response;};h.t.begin('SN');await flush();assert.equal(h.saved.pending,undefined);assert.doesNotMatch(h.node('#tcu-app').innerHTML,/<fieldset disabled>/);h.module.cleanup();
});
test('exit outcomes remain visible and separated in every stage',async()=>{
 const h=setup();h.t.begin('SN');await flush();
 for(const [step,outcomes] of [[0,['NFF','Awaiting Parts','EC Check']],[1,['Can Not Be Fixed','Awaiting Parts']],[2,['Final QC Fail']]]){
   if(step){h.t.move(step);await flush();}
   const html=h.node('#tcu-app').innerHTML;
   assert.match(html,/class="tcu-main-action"/);assert.match(html,/class="tcu-exit-actions"/);assert.match(html,/EXIT — save outcome/);assert.match(html,/class="tcu-cancel-action"/);assert.doesNotMatch(html,/<details>/);
   for(const outcome of outcomes)assert.ok(html.includes(`data-outcome="${outcome}"`));
 }
 h.module.cleanup();
});
test('part Enter and Add preserve duplicate opaque items, removal updates list and count, payload stays compatible',async()=>{
 const h=setup();h.t.begin('SN');await flush();h.t.move(1);await flush();
 const enter=value=>h.node('#tcu-part-input').onkeydown({key:'Enter',target:{value},preventDefault(){}});
 enter(' ABC/123@part ');enter('ABC/123@part');
 h.node('#tcu-part-input').value='Filter#2';h.node('#tcu-add-part').onclick();
 assert.equal(h.saved.data.partUsedDetail,'ABC/123@part\nABC/123@part\nFilter#2');assert.equal(h.saved.data.totalPartsUsed,'3');
 assert.equal((h.node('#tcu-app').innerHTML.match(/data-remove-part=/g)||[]).length,3);
 h.t.removePart(1);assert.equal(h.saved.data.partUsedDetail,'ABC/123@part\nFilter#2');assert.equal(h.saved.data.totalPartsUsed,'2');assert.match(h.node('#tcu-app').innerHTML,/TOTAL PARTS USED: <strong>2/);
 h.t.getSession().data.repairLevel='Level 1';h.t.finish('Can Not Be Fixed');await flush();
 const payload=h.calls.at(-1).body.data;assert.equal(payload.partUsedDetail,'ABC/123@part\nFilter#2');assert.equal(payload.totalPartsUsed,'2');assert.equal(h.calls.at(-1).path,'/api/tineco-toc/finish');h.module.cleanup();
});
test('parts survive back navigation and refresh; empty list is zero',async()=>{
 const h=setup();h.t.begin('SN');await flush();h.t.move(1);await flush();h.t.addPart('Part');h.t.move(0);await flush();h.t.move(1);await flush();h.module.cleanup();h.module.init(h.ctx);assert.match(h.node('#tcu-app').innerHTML,/Part/);h.t.removePart(0);assert.equal(h.saved.data.totalPartsUsed,'0');assert.equal(h.saved.data.partUsedDetail,'');h.module.cleanup();
});
test('expanded saved summary displays visit and repair details safely',()=>{
 const h=setup({phase:'saved',result:{sn:'SN<1>',unitId:'TCU-20260908-0001',repairResult:'Completed',laborMinutes:12,entry:3},data:{totalPartsUsed:'2',partUsedDetail:'A\nB',repairLevel:'Level 2',trackingNumber:'TRACK/123'}});
 const html=h.node('#tcu-app').innerHTML;
 assert.match(html,/tcu-summary-grid/);for(const value of ['SN&lt;1&gt;','TCU-20260908-0001','Completed','LABOR MINUTES','RE-ENTRY','PARTS USED','REPAIR LEVEL','Level 2','TRACK/123','START NEXT UNIT'])assert.ok(html.includes(value));h.module.cleanup();
});
for(const step of [0,1,2])test(`Pending unit resumes directly at stage ${step+1} with cumulative context`,()=>{
 const h=setup({phase:'draft',requestId:'resume-1234567890123',recordId:'existing',unitId:'TCU-old',sn:'SN',entry:2,step,clientStatus:'Pending',previousLaborMinutes:15,startedAt:Date.now()-7*60000,resumed:true,data:{trackingNumber:'TRACK',issueFound:'Issue',partUsedDetail:'Motor\nFilter',totalPartsUsed:'2',repairLevel:'Level 1',finalQcNote:'old failure'}});
 const html=h.node('#tcu-app').innerHTML;assert.match(html,/EXISTING UNIT FOUND/);assert.ok(html.includes(`tcu-stage-${step}`));assert.match(html,/Previous Labor: 15 min/);assert.match(html,/Client Status: Pending/);
 if(step===1){assert.match(html,/Motor/);assert.match(html,/Filter/);h.t.addPart('Brush');h.t.removePart(0);assert.equal(h.saved.data.partUsedDetail,'Filter\nBrush');}
 if(step===2)assert.match(html,/old failure/);h.module.cleanup();
});
for(const status of ['Completed','Disposal'])test(`${status} response displays read-only state without active form`,async()=>{
 const h=setup();h.window.MkiteApiClient.post=async(_,body)=>({ok:true,data:{requestId:body.requestId,sn:body.sn,unitId:'TCU-existing',phase:status.toLowerCase(),clientStatus:status,previousLaborMinutes:23,result:{repairResult:'Completed'}}});h.t.begin('SN');await flush();const html=h.node('#tcu-app').innerHTML;assert.match(html,status==='Completed'?/COMPLETED UNIT FOUND/:/UNIT MARKED FOR DISPOSAL/);assert.doesNotMatch(html,/<fieldset/);assert.match(html,/23/);if(status==='Completed'){assert.match(html,/CONFIRM CLIENT RETURN/);assert.match(html,/CLIENT RETURN COUNT/);}h.module.cleanup();
});
test('completed unit requires explicit client-return confirmation and Cancel performs no write',async()=>{const saved={phase:'completed',requestId:'visit-1234567890123456',recordId:'existing',unitId:'TCU-old',sn:'SN',entry:2,step:2,clientStatus:'Completed',previousLaborMinutes:23,clientReturnCount:1,latestClientReturnAt:Date.now()-1000,result:{repairResult:'Completed',completedAt:Date.now()-5000},data:{}};const h=setup(saved);assert.equal(h.calls.length,0);h.node('#tcu-open-client-return').onclick();assert.equal(h.node('#tcu-client-return-dialog').open,true);assert.equal(h.calls.length,0);assert.match(h.node('#tcu-app').innerHTML,/CONFIRMED BY/);h.node('#tcu-confirm-client-return').onclick();assert.equal(h.calls.length,0);assert.equal(h.node('#tcu-return-error').textContent,'Confirmed By is required.');h.module.cleanup();});
test('confirmed completed-unit return posts the existing visit identity and opens Pre-QC',async()=>{const saved={phase:'completed',requestId:'visit-1234567890123456',recordId:'existing',unitId:'TCU-old',sn:'SN',entry:2,step:2,clientStatus:'Completed',previousLaborMinutes:23,clientReturnCount:0,result:{repairResult:'Completed'},data:{}};const h=setup(saved);h.window.MkiteApiClient.post=async(path,body)=>{h.calls.push({path,body});return {ok:true,data:{...saved,phase:'draft',resumed:true,step:0,entry:3,startedAt:Date.now(),clientStatus:'Pending',clientReturnCount:1,result:{returnId:'RET-001',repairId:'REP-001'},data:{totalPartsUsed:'0'}}};};h.node('#tcu-return-confirmed-by').value='ALGER';h.node('#tcu-confirm-client-return').onclick();await flush();assert.equal(h.calls[0].path,'/api/tineco-toc/client-return');assert.equal(h.calls[0].body.requestId,saved.requestId);assert.equal(h.calls[0].body.confirmedBy,'ALGER');assert.equal(h.saved.phase,'draft');assert.match(h.node('#tcu-app').innerHTML,/NEW CLIENT RETURN VISIT/);assert.match(h.node('#tcu-app').innerHTML,/CONTINUE TO REPAIR/);h.module.cleanup();});
test('repair history renders collapsed and historical parts have no edit controls',()=>{const saved={phase:'draft',requestId:'visit-1234567890123456',recordId:'existing',unitId:'TCU-old',sn:'SN',entry:3,step:1,startedAt:Date.now(),clientStatus:'Pending',previousLaborMinutes:23,resumed:true,repairLevels:['Level 1'],repairHistory:{schemaVersion:1,repairs:[{repairId:'REP-001',visitNumber:1,entryNumber:2,completedAt:'2026-10-08T14:00:00.000Z',repairResult:'Completed',labor:{preQcMinutes:2,repairMinutes:5,finalQcMinutes:1,totalMinutes:8},finalQc:{result:'Pass',note:'Passed'},partsUsed:[{partSku:'Battery',quantity:1},{partSku:'Filter',quantity:2}]}]},repairHistoryCount:1,data:{partUsedDetail:'Current-Part',totalPartsUsed:'1',repairLevel:'Level 1'}};const h=setup(saved),html=h.node('#tcu-app').innerHTML;assert.match(html,/REPAIR HISTORY · 1 PREVIOUS REPAIR/);assert.match(html,/PARTS USED — HISTORICAL \/ READ ONLY/);assert.match(html,/Battery/);assert.match(html,/×2/);assert.equal((html.match(/data-remove-part=/g)||[]).length,1);assert.doesNotMatch(html,/data-remove-history/);h.module.cleanup();});
test('next-step colors correspond to destination stage and Issue Found error unlocks editing',async()=>{
 const h=setup();h.t.begin('SN');await flush();assert.match(h.node('#tcu-app').innerHTML,/tcu-next-repair/);h.t.move(1);await flush();assert.match(h.node('#tcu-app').innerHTML,/tcu-next-final/);h.t.move(0);await flush();h.window.MkiteApiClient.post=async()=>({ok:false,error:{code:'ISSUE_FOUND_REQUIRED',message:'ISSUE FOUND is required.'}});h.t.move(1);await flush();assert.equal(h.saved.pending,undefined);assert.match(h.node('#tcu-app').innerHTML,/ISSUE_FOUND_REQUIRED/);assert.doesNotMatch(h.node('#tcu-app').innerHTML,/<fieldset disabled>/);h.module.cleanup();
});
test('desktop scanner layout is responsive and retains autofocus and form submit',async()=>{
 const h=setup();let focused=false;
 h.module.cleanup();h.node('#tcu-sn').focus=()=>focused=true;h.module.init(h.ctx);
 assert.equal(focused,true);h.t.selectOperator('U-0001');h.node('#tcu-sn').value='SN/desktop';let prevented=false;
 h.node('#tcu-start').onsubmit({preventDefault(){prevented=true;}});await flush();
 assert.equal(prevented,true);assert.equal(h.calls[0].body.sn,'SN/desktop');h.module.cleanup();
 const css=fs.readFileSync('css/client-tools/tineco-toc.css','utf8');
 assert.match(css,/\.tcu-app:has\(#tcu-start\).*width:100%/);
 assert.match(css,/#tcu-start #tcu-sn.*height:80px/);
 assert.match(css,/@media\(max-width:600px\).*#tcu-start.*min-width:0/);
});

const statusHtml=h=>h.node('#tcu-app').innerHTML.match(/<aside class="tcu-status[\s\S]*?<\/aside>/)?.[0]||'';
test('status moves from idle through pending history lookup to new unit without extra API calls',async()=>{
 const h=setup(),normal=h.window.MkiteApiClient.post;
 assert.match(statusHtml(h),/CURRENT STATUS/);assert.match(statusHtml(h),/Ready for SN/);
 assert.match(statusHtml(h),/Scan or enter a machine serial number to begin/);
 let release;h.window.MkiteApiClient.post=(...args)=>new Promise(resolve=>{release=async()=>resolve(await normal(...args));});
 h.t.begin('SN');assert.match(statusHtml(h),/Checking machine history\.\.\./);
 assert.match(statusHtml(h),/Looking for previous record, current step, labor, and parts/);
 assert.match(statusHtml(h),/tcu-status-spinner/);assert.match(h.node('#tcu-app').innerHTML,/<fieldset disabled>/);
 await release();await flush();assert.match(statusHtml(h),/New Unit/);assert.match(statusHtml(h),/Pre-QC Ready/);
 assert.match(statusHtml(h),/#1/);assert.doesNotMatch(statusHtml(h),/spinner|Checking/);assert.equal(h.calls.length,1);h.module.cleanup();
});
for(const step of [0,1,2])test(`lookup status presents existing Pending summary for step ${step}`,async()=>{
 const h=setup(),normal=h.window.MkiteApiClient.post;
 h.window.MkiteApiClient.post=async(...args)=>{const r=await normal(...args);Object.assign(r.data,{resumed:true,step,entry:3,timesOfReEnter:3,previousLaborMinutes:27,clientStatus:'Pending',data:{partUsedDetail:'Motor\nFilter',totalPartsUsed:'2'}});return r;};
 h.t.begin('SN');await flush();const html=statusHtml(h);
 for(const value of ['Existing Unit Found','#3','Current Step',['Pre-QC','Repair','Final QC'][step],'Previous Labor','27 min','Parts Loaded','<dd>2</dd>'])assert.ok(html.includes(value),value);
 assert.doesNotMatch(html,/New Unit|Checking/);h.module.cleanup();
});
for(const phase of ['completed','disposal'])test(`${phase} lookup status has distinct presentation`,async()=>{
 const h=setup();h.window.MkiteApiClient.post=async(_,body)=>({ok:true,data:{requestId:body.requestId,phase,sn:body.sn}});
 h.t.begin('SN');await flush();const html=statusHtml(h);
 assert.ok(html.includes(`is-${phase}`));assert.match(html,phase==='completed'?/Completed Unit Found/:/Unit Marked for Disposal/);
 assert.match(html,phase==='completed'?/Confirm a physical client return/:/not available for normal TOC/);
 assert.doesNotMatch(h.node('#tcu-app').innerHTML,/<fieldset/);
 h.node('#tcu-next-unit').onclick();assert.match(statusHtml(h),/Ready for SN/);h.module.cleanup();
});
for(const code of ['DUPLICATE_SN_RECORDS','CONNECTION_ERROR'])test(`${code} status preserves retry and cancel and clears on success`,async()=>{
 const h=setup(),normal=h.window.MkiteApiClient.post;
 h.window.MkiteApiClient.post=async()=>({ok:false,error:{code,message:'Lookup failed'}});
 h.t.begin('SN');await flush();assert.match(statusHtml(h),code==='DUPLICATE_SN_RECORDS'?/Duplicate SN Conflict/:/Unable to Load Unit/);
 assert.match(statusHtml(h),code==='DUPLICATE_SN_RECORDS'?/Manual review is required/:/Retry the lookup or cancel/);
 assert.match(h.node('#tcu-app').innerHTML,/id="tcu-retry"/);assert.match(h.node('#tcu-app').innerHTML,/id="tcu-cancel-start"/);
 h.window.MkiteApiClient.post=normal;await h.t.run('begin',h.saved.pending.body);
 assert.match(statusHtml(h),/New Unit/);assert.doesNotMatch(statusHtml(h),/Conflict|Unable|Checking/);h.module.cleanup();
});
test('status layout stacks on tablet and honors reduced motion',()=>{
 const css=fs.readFileSync('css/client-tools/tineco-toc.css','utf8');
 assert.match(css,/grid-template-columns:minmax\(0,1.4fr\) minmax\(300px,1fr\)/);
 assert.match(css,/@media\(max-width:900px\)\s*\{[\s\S]*?\.tcu-workspace > \.tcu-status[^}]*grid-column:1; grid-row:1/);
 assert.match(css,/@media\(prefers-reduced-motion:reduce\).*animation:none/);
 const h=setup();assert.match(statusHtml(h),/role="status" aria-live="polite" aria-atomic="true"/);h.module.cleanup();
});

for(const [step,outcome] of [[0,'NFF'],[0,'Awaiting Parts'],[1,'Awaiting Parts'],[1,'Can Not Be Fixed'],[2,'Completed'],[2,'Final QC Fail']])test(`${outcome} shows live save status and locks mutations until authoritative success`,async()=>{
 const h=setup();h.t.begin('SN');await flush();
 for(let to=1;to<=step;to++){h.t.move(to);await flush();}
 const normal=h.window.MkiteApiClient.post;let release;h.window.MkiteApiClient.post=(...args)=>new Promise(resolve=>{release=async()=>resolve(await normal(...args));});
 h.t.finish(outcome);
 assert.match(statusHtml(h),/Saving to Lark\.\.\./);assert.match(statusHtml(h),/Updating the TINECO TO C UNIT CLASS record/);
 assert.ok(statusHtml(h).includes(outcome));assert.match(statusHtml(h),/tcu-status-spinner/);
 const html=h.node('#tcu-app').innerHTML;assert.match(html,/<fieldset disabled>[\s\S]*id="tcu-cancel"[\s\S]*<\/fieldset>/);
 assert.match(html,/id="tcu-retry" disabled/);assert.equal((html.match(/data-step="\d" disabled/g)||[]).length,3);
 assert.doesNotMatch(html,/tcu-success/);const pending=structuredClone(h.saved.pending);
 h.t.finish(outcome);h.t.move(step===0?1:step-1);h.t.addPart('unwanted');assert.deepEqual(h.saved.pending,pending);
 await release();await flush();assert.match(statusHtml(h),/Repair Data Saved/);
 assert.match(statusHtml(h),/successfully updated in Lark/);assert.match(h.node('#tcu-app').innerHTML,/tcu-summary-grid/);
 assert.equal(h.calls.filter(c=>c.path.endsWith('/finish')).length,1);h.module.cleanup();
});

test('failed save retains data and Keep Current Unit; retry preserves request and frozen labor time',async()=>{
 const h=setup();h.t.begin('SN');await flush();h.t.move(1);await flush();h.t.addPart('Motor');
 Object.assign(h.t.getSession().data,{preQcNote:'keep note',issueFound:'issue',repairLevel:'Level 1'});
 h.t.getSession().startedAt=Date.now()-600000;
 const normal=h.window.MkiteApiClient.post,requests=[];
 h.window.MkiteApiClient.post=async(path,body)=>{requests.push(structuredClone(body));throw new Error('Connection lost');};
 h.t.finish('Can Not Be Fixed');await flush();const retained=structuredClone(h.saved),labor=h.t.minutes();
 assert.match(statusHtml(h),/Unable to Save Repair Data/);assert.match(statusHtml(h),/not confirmed as saved/);
 assert.match(h.node('#tcu-app').innerHTML,/RETRY SAVE/);h.node('#tcu-keep-unit').onclick();assert.deepEqual(h.saved,retained);
 let release;h.window.MkiteApiClient.post=(path,body)=>{requests.push(structuredClone(body));return new Promise(resolve=>{release=async()=>resolve(await normal(path,body));});};
 h.node('#tcu-retry').onclick();assert.match(statusHtml(h),/Retrying Save/);assert.match(statusHtml(h),/is-recovering/);
 assert.deepEqual(h.saved.pending,retained.pending);assert.deepEqual(requests[1],requests[0]);assert.equal(h.t.minutes(),labor);
 for(const key of ['sn','unitId','entry','step','startedAt','data'])assert.deepEqual(h.saved[key],retained[key]);
 await release();await flush();assert.match(statusHtml(h),/Repair Data Saved/);h.module.cleanup();
});

test('refresh automatically recovers the frozen save; late previous response cannot replace recovered success',async()=>{
 const h=setup();h.t.begin('SN');await flush();const normal=h.window.MkiteApiClient.post;
 let oldRelease;h.window.MkiteApiClient.post=()=>new Promise(resolve=>oldRelease=resolve);
 h.t.finish('NFF');const retained=structuredClone(h.saved),labor=h.t.minutes();h.module.cleanup();
 let release,recoveryBody;h.window.MkiteApiClient.post=(path,body)=>{recoveryBody=structuredClone(body);return new Promise(resolve=>{release=async()=>resolve(await normal(path,body));});};
 h.module.init(h.ctx);assert.match(statusHtml(h),/Recovering Save/);assert.deepEqual(recoveryBody,retained.pending.body);
 assert.deepEqual(h.saved.pending,retained.pending);assert.equal(h.t.minutes(),labor);
 await release();await flush();assert.match(statusHtml(h),/Repair Data Saved/);assert.match(h.node('#tcu-app').innerHTML,/REPAIR DATA SAVED/);
 oldRelease({ok:false,error:{code:'CONNECTION_ERROR',message:'old failure'}});await flush();assert.match(statusHtml(h),/Repair Data Saved/);h.module.cleanup();
});

test('refresh recovery failure keeps pending save available for another retry',async()=>{
 const h=setup();h.t.begin('SN');await flush();h.window.MkiteApiClient.post=async()=>({ok:false,error:{code:'CONNECTION_ERROR',message:'unavailable'}});
 h.t.finish('Awaiting Parts');await flush();const pending=structuredClone(h.saved.pending);
 h.module.cleanup();h.module.init(h.ctx);assert.match(statusHtml(h),/Recovering Save/);await flush();
 assert.match(statusHtml(h),/Unable to Save Repair Data/);assert.deepEqual(h.saved.pending,pending);assert.match(h.node('#tcu-app').innerHTML,/RETRY SAVE/);h.module.cleanup();
});

for(const [from,to] of [[0,1],[1,2],[1,0],[2,1]])test(`step status ${from+1} to ${to+1} follows actual request then confirmed ready state`,async()=>{
 const h=setup();h.t.begin('SN');await flush();
 assert.match(statusHtml(h),/Pre-QC Ready/);assert.match(statusHtml(h),/Inspect the machine and record the issue found/);
 for(let step=1;step<=from;step++){h.t.move(step);await flush();}
 const normal=h.window.MkiteApiClient.post;let release;
 h.window.MkiteApiClient.post=(...args)=>new Promise(resolve=>{release=async()=>resolve(await normal(...args));});
 h.t.move(to);const name=['Pre-QC','Repair','Final QC'][to];
 assert.ok(statusHtml(h).includes(`${to<from?'Returning':'Switching'} to ${name}...`));
 assert.ok(statusHtml(h).includes(`Preparing the ${name} step.`));assert.doesNotMatch(statusHtml(h),/Ready|Lark|spinner/);
 assert.equal(h.saved.step,from);assert.equal(h.saved.pending.body.to,to);
 await release();await flush();assert.equal(h.saved.step,to);
 assert.ok(statusHtml(h).includes(`${name} Ready`));assert.ok(statusHtml(h).includes(`is-ready-${to}`));
 assert.ok(statusHtml(h).includes(['Inspect the machine and record the issue found.','Record parts used and continue repair work.','Perform final quality inspection and choose the outcome.'][to]));
 h.module.cleanup();
});
for(const step of [0,1,2])test(`resumed CURRENT STEP ${step+1} shows its ready title`,()=>{
 const h=setup({phase:'draft',step,resumed:true,entry:4,sn:'SN',unitId:'UNIT',startedAt:Date.now(),previousLaborMinutes:20,data:{partUsedDetail:'Filter'}});
 assert.ok(statusHtml(h).includes(`${['Pre-QC','Repair','Final QC'][step]} Ready`));assert.match(statusHtml(h),/Existing Unit Found/);
 assert.match(statusHtml(h),/Current Step/);assert.match(statusHtml(h),/20 min/);h.module.cleanup();
});
test('save and save failure override ready state and cannot be replaced by navigation',async()=>{
 const h=setup();h.t.begin('SN');await flush();let release;
 h.window.MkiteApiClient.post=()=>new Promise(resolve=>release=resolve);
 h.t.finish('NFF');h.t.move(1);assert.match(statusHtml(h),/Saving to Lark/);assert.doesNotMatch(statusHtml(h),/Ready|Switching/);
 release({ok:false,error:{code:'CONNECTION_ERROR',message:'Save not confirmed'}});await flush();h.t.move(1);
 assert.match(statusHtml(h),/Unable to Save Repair Data/);assert.doesNotMatch(statusHtml(h),/Ready|Switching/);h.module.cleanup();
});
for(const code of ['CONNECTION_ERROR','ISSUE_FOUND_REQUIRED'])test(`step error ${code} overrides ready state and retry can recover`,async()=>{
 const h=setup();h.t.begin('SN');await flush();const normal=h.window.MkiteApiClient.post;
 h.window.MkiteApiClient.post=async()=>({ok:false,error:{code,message:'Cannot continue'}});
 h.t.move(1);await flush();assert.match(statusHtml(h),/is-error/);assert.doesNotMatch(statusHtml(h),/Ready|Switching/);
 assert.equal(h.saved.step,0);h.window.MkiteApiClient.post=normal;
 if(h.saved.pending)await h.t.run(h.saved.pending.action,h.saved.pending.body);else{h.t.move(1);await flush();}
 assert.match(statusHtml(h),/Repair Ready/);h.module.cleanup();
});
test('invalid direct step jump leaves ready status and request count unchanged',async()=>{
 const h=setup();h.t.begin('SN');await flush();const calls=h.calls.length;
 h.t.move(2);assert.equal(h.calls.length,calls);assert.match(statusHtml(h),/Pre-QC Ready/);h.module.cleanup();
});

test('client-confirmed disposal is a Final QC exit and retains removed parts and note in save request',async()=>{
 const h=setup();h.t.begin('SN');await flush();assert.doesNotMatch(h.node('#tcu-app').innerHTML,/data-outcome="Client Confirmed Disposal"/);
 h.t.move(1);await flush();h.t.addPart('Motor');h.t.addPart('Filter');h.t.removePart(0);
 assert.doesNotMatch(h.node('#tcu-app').innerHTML,/data-outcome="Client Confirmed Disposal"/);
 h.t.move(2);await flush();assert.match(h.node('#tcu-app').innerHTML,/data-outcome="Client Confirmed Disposal">CLIENT CONFIRMED DISPOSAL/);
 h.t.getSession().data.finalQcNote='Client approved disposal';
 h.t.finish('Client Confirmed Disposal');assert.match(statusHtml(h),/Saving to Lark/);await flush();
 const input=h.calls.at(-1).body;assert.equal(input.outcome,'Client Confirmed Disposal');assert.equal(input.data.partUsedDetail,'Filter');assert.equal(input.data.finalQcNote,'Client approved disposal');h.module.cleanup();
});
test('Repair Awaiting Parts saves current work and shows Repair as the resumable step',async()=>{const h=setup();h.t.begin('SN');await flush();h.t.move(1);await flush();h.t.addPart('Part A');h.t.getSession().data.repairLevel='Level 1';assert.match(h.node('#tcu-app').innerHTML,/data-outcome="Awaiting Parts">AWAITING PARTS/);h.t.finish('Awaiting Parts');await flush();assert.equal(h.calls.at(-1).body.outcome,'Awaiting Parts');assert.equal(h.calls.at(-1).body.data.partUsedDetail,'Part A');assert.equal(h.calls.at(-1).body.data.repairLevel,'Level 1');assert.match(h.node('#tcu-app').innerHTML,/WAITING FOR PARTS/);assert.match(h.node('#tcu-app').innerHTML,/CURRENT STEP[\s\S]*Repair/);assert.match(h.node('#tcu-app').innerHTML,/START NEXT UNIT/);h.module.cleanup();});
test('missing disposal note unlocks the form for correction',async()=>{
 const h=setup();h.t.begin('SN');await flush();h.t.move(1);await flush();h.t.move(2);await flush();
 h.window.MkiteApiClient.post=async()=>({ok:false,error:{code:'DISPOSAL_NOTE_REQUIRED',message:'Write disposal details'}});
 h.t.finish('Client Confirmed Disposal');await flush();assert.equal(h.saved.pending,undefined);assert.equal(h.saved.step,2);
 assert.doesNotMatch(h.node('#tcu-app').innerHTML,/<fieldset disabled>/);assert.match(statusHtml(h),/Unable to Save Repair Data/);h.module.cleanup();
});

async function inventorySetup(){const h=setup();h.t.begin('SN');await flush();h.t.move(1);await flush();const normal=h.window.MkiteApiClient.post;h.lookups=[];h.releases=[];h.window.MkiteApiClient.post=(path,body)=>{if(path!=='/api/inventory/lookup')return normal(path,body);h.lookups.push(structuredClone(body));return new Promise((resolve,reject)=>h.releases.push({resolve,reject}));};return h;}
const location=(locationCode,availableQuantity,inventoryQuantity=availableQuantity)=>({locationCode,availableQuantity,warehouseCode:'MKS66',inventoryQuantity});
const lookupReply=(sku,locations)=>({ok:true,data:{ok:true,sku,total:locations.length,locations}});
test('accepted SKU lookup uses shared helper, caches duplicate/inflight scans, preserves all locations and order',async()=>{
 const h=await inventorySetup();h.t.addPart('  Part/A  ');h.t.addPart('Part/A');
 assert.deepEqual(h.lookups,[{sku:'Part/A',warehouseCode:'MKS66'}]);assert.equal(h.saved.data.partUsedDetail,'Part/A\nPart/A');assert.match(h.t.inventoryHtml(),/Looking up inventory location/);assert.doesNotMatch(h.node('#tcu-app').innerHTML,/<fieldset disabled>/);
 h.releases[0].resolve(lookupReply('Part/A',[location('Z-LAST',1),location('<A-FIRST>',0),location('NULL',null)]));await flush();
 const html=h.t.inventoryHtml();assert.match(html,/Z-LAST<\/td><td>2 \/ 1/);assert.match(html,/&lt;A-FIRST&gt;<\/td><td>2 \/ 0/);assert.match(html,/NULL<\/td><td>2 \/ —/);assert.match(html,/tcu-stock-insufficient/);assert.ok(html.indexOf('Z-LAST')<html.indexOf('&lt;A-FIRST&gt;'));assert.doesNotMatch(html,/999|recommended|preferred|primary|best location/i);
 h.t.addPart('Part/A');assert.equal(h.lookups.length,1);assert.equal(h.saved.data.totalPartsUsed,'3');assert.match(h.t.inventoryHtml(),/Z-LAST<\/td><td>3 \/ 1/);h.t.removePart(0);assert.match(h.t.inventoryHtml(),/Z-LAST<\/td><td>2 \/ 1/);assert.doesNotMatch(JSON.stringify(h.saved),/Z-LAST|availableQuantity|locations|inventoryCache/);h.module.cleanup();
});
test('empty and invalid parts do not lookup; two SKUs and removed parts remain isolated',async()=>{
 const h=await inventorySetup();h.t.addPart(' ');h.t.addPart('A\nB');assert.equal(h.lookups.length,0);
 h.t.addPart('A');h.t.addPart('B');assert.equal(h.lookups.length,2);h.t.removePart(0);
 h.releases[0].resolve(lookupReply('A',[location('STALE-A',2)]));h.releases[1].resolve(lookupReply('B',[location('ONLY-B',7)]));await flush();
 assert.doesNotMatch(h.t.inventoryHtml(),/STALE-A/);assert.match(h.t.inventoryHtml(),/B<\/h4>.*ONLY-B/);assert.equal(h.saved.data.partUsedDetail,'B');
 h.t.addPart('A');assert.equal(h.lookups.length,2);assert.match(h.t.inventoryHtml(),/A<\/h4>.*STALE-A/);h.module.cleanup();
});
for(const failure of ['zero','error','reject','wrong-sku','cross-warehouse'])test(`advisory lookup ${failure} keeps parts and Pause payload unchanged`,async()=>{
 const h=await inventorySetup();h.t.addPart('P');
 if(failure==='reject')h.releases[0].reject(Error('private upstream secret'));
 else h.releases[0].resolve(failure==='zero'?lookupReply('P',[]):failure==='wrong-sku'?lookupReply('OTHER',[location('WRONG',1)]):failure==='cross-warehouse'?lookupReply('P',[{...location('WRONG',1),warehouseCode:'OTHER'}]):{ok:false,error:{message:'private upstream secret'}});
 await flush();assert.match(h.t.inventoryHtml(),failure==='zero'?/No inventory location found/:/Inventory location unavailable/);assert.doesNotMatch(h.t.inventoryHtml(),/secret|WRONG/);assert.equal(h.saved.data.partUsedDetail,'P');
 const expected=structuredClone(h.saved.data);h.node('#tcu-pause-note').value='Break';h.node('#tcu-confirm-pause').onclick();await flush();const call=h.calls.at(-1);assert.equal(call.path,'/api/tineco-toc/pause');assert.deepEqual(structuredClone(call.body.data),expected);assert.equal(call.body.pauseNote,'Break');assert.equal(h.saved.phase,'paused');h.module.cleanup();
});
for(const outcome of ['Completed','Client Confirmed Disposal'])test(`pending lookup does not block transition or ${outcome}`,async()=>{
 const h=await inventorySetup();h.t.addPart('P');h.t.getSession().data.repairLevel='Level 1';const expected=structuredClone(h.t.getSession().data),started=h.saved.startedAt;
 h.t.move(2);await flush();assert.deepEqual(structuredClone(h.calls.at(-1).body.data),expected);assert.equal(h.saved.startedAt,started);h.t.getSession().data.finalQcNote='Client note';h.t.finish(outcome);await flush();assert.equal(h.saved.phase,'saved');assert.equal(h.calls.at(-1).body.outcome,outcome);assert.equal(h.calls.at(-1).body.data.partUsedDetail,'P');
 const before=structuredClone(h.saved),html=h.node('#tcu-app').innerHTML;h.releases[0].resolve(lookupReply('P',[location('LATE',1)]));await flush();assert.deepEqual(h.saved,before);assert.equal(h.node('#tcu-app').innerHTML,html);h.module.cleanup();
});
test('lookup completion preserves typed part input and cleanup isolates previous mount',async()=>{
 const h=await inventorySetup();h.t.addPart('P');h.node('#tcu-part-input').value='typing next part';h.releases[0].resolve(lookupReply('P',[location('ONE',1)]));await flush();assert.equal(h.node('#tcu-part-input').value,'typing next part');assert.match(h.node('#tcu-inventory-results').innerHTML,/ONE/);
 h.t.addPart('Q');const release=h.releases[1];h.module.cleanup();h.module.init(h.ctx);assert.equal(h.t.inventoryHtml(),'');release.resolve(lookupReply('Q',[location('OLD-MOUNT',1)]));await flush();assert.equal(h.t.inventoryHtml(),'');h.module.cleanup();
});
test('advisory location tables use semantic headings and narrow-screen wrapping',()=>{
 const css=fs.readFileSync('css/client-tools/tineco-toc.css','utf8'),js=fs.readFileSync('js/client-tools/tineco-toc/tineco-toc.js','utf8');assert.match(css,/\.tcu-inventory-part table \{[^}]*width:100%[^}]*min-width:0[^}]*table-layout:fixed/);assert.match(css,/\.tcu-inventory-part th,\.tcu-inventory-part td \{[^}]*overflow-wrap:anywhere/);assert.match(js,/scope="col">LOCATION/);assert.match(js,/scope="col">NEEDED \/ ACTUAL/);assert.match(js,/id="tcu-inventory-results" aria-live="polite"/);
});
test('Repair displays physical inventoryQuantity rather than availableQuantity and aggregates duplicate locations',async()=>{const h=await inventorySetup();h.t.addPart('9FWRU1D00US');h.releases[0].resolve(lookupReply('9FWRU1D00US',[location('ZONE1-RACK02-05-B01',1,6),location('66-MKS-PART-USED',1,1),location('CS-PART-STORAGE-04',1,10),location('66-MKS-PART-USED',1,3)]));await flush();const html=h.t.inventoryHtml();assert.match(html,/ZONE1-RACK02-05-B01<\/td><td>1 \/ 6/);assert.match(html,/66-MKS-PART-USED<\/td><td>1 \/ 4/);assert.match(html,/CS-PART-STORAGE-04<\/td><td>1 \/ 10/);assert.equal((html.match(/66-MKS-PART-USED/g)||[]).length,1);assert.doesNotMatch(html,/1 \/ 2/);h.module.cleanup();});
test('Needed uses current visit only, keeps distinct locations, and excludes repair history',async()=>{const h=await inventorySetup();h.t.getSession().repairHistory={schemaVersion:1,repairs:[{repairId:'REP-001',partsUsed:[{partSku:'P',quantity:5}]}]};h.t.addPart('P');h.releases[0].resolve(lookupReply('P',[location('A',10),location('B',3)]));await flush();const html=h.t.inventoryHtml();assert.match(html,/A<\/td><td>1 \/ 10/);assert.match(html,/B<\/td><td>1 \/ 3/);assert.doesNotMatch(html,/6 \/ 10/);h.module.cleanup();});

test('real shared API helper unwraps inventory endpoint top-level contract',async()=>{
 const h=await inventorySetup();h.window.MkiteApiConfig={baseUrl:'http://127.0.0.1:8787'};h.window.fetch=async(url,init)=>{
  assert.equal(url,'http://127.0.0.1:8787/api/inventory/lookup');assert.deepEqual(JSON.parse(init.body),{sku:'9FWPT011100',warehouseCode:'MKS66'});assert.deepEqual(Object.keys(init.headers),['Content-Type']);
  return {ok:true,status:200,json:async()=>({ok:true,sku:'9FWPT011100',total:1,locations:[location('FROM-API',3)]})};
 };
 vm.runInNewContext(fs.readFileSync('js/services/api-client.js','utf8'),{window:h.window});h.t.addPart('9FWPT011100');await flush();assert.match(h.node('#tcu-inventory-results').innerHTML,/FROM-API<\/td><td>1 \/ 3/);h.module.cleanup();
});

for(const action of ['step','finish','pause'])test(`${action} conflict is durable, never retries on refresh, and reload replaces only the active unit`,async()=>{
 const h=setup();h.t.begin('TESTMYSN');await flush();h.t.move(1);await flush();
 const originalId=h.saved.requestId;h.t.getSession().unitId='TCU-20260924-0002';h.t.getSession().startedAt=Date.now()-26889*60000;
 h.t.addPart('UNSAVED');h.t.getSession().data.preQcNote='unsaved note';
 const storage=new Map([[h.t.KEY,structuredClone(h.saved)],['other-tineco-session',{sn:'OTHER',pending:{action:'step'}}],['app.preference','keep']]);
 h.ctx.storage={get:(key,fallback)=>structuredClone(storage.get(key)??fallback),set:(key,value)=>storage.set(key,structuredClone(value)),remove:key=>storage.delete(key)};
 const requests=[];h.window.MkiteApiClient.post=async(path,body)=>{requests.push({path,body:structuredClone(body)});return {ok:false,error:{code:'UNIT_RECORD_CONFLICT',message:'Unit state changed outside this entry.'}};};
 if(action==='step')h.t.move(2);else if(action==='finish')h.t.finish('Can Not Be Fixed');else await h.t.run('pause',{requestId:originalId,pauseNote:'break',data:h.t.getSession().data});
 await flush();const stale=structuredClone(storage.get(h.t.KEY).pending);
 assert.equal(storage.get(h.t.KEY).conflict.code,'UNIT_RECORD_CONFLICT');assert.equal(h.t.minutes(),0);
 assert.match(statusHtml(h),/UNIT UPDATED/);assert.match(h.node('#tcu-app').innerHTML,/RELOAD LATEST UNIT STATE/);assert.doesNotMatch(h.node('#tcu-app').innerHTML,/tcu-retry|Unable to Switch Step|RETRY SAVE|tcu-success/);
 await h.t.run(stale.action,stale.body);assert.equal(requests.length,1);
 for(let i=0;i<2;i++){h.module.cleanup();h.module.init(h.ctx);await flush();assert.equal(requests.length,1);assert.match(statusHtml(h),/UNIT UPDATED/);}
 const before=Date.now();const latest={requestId:'visit-next-1234567890',phase:'draft',sn:'TESTMYSN',unitId:'TCU-20260924-0002',recordId:'existing',entry:4,timesOfReEnter:4,step:2,clientStatus:'Pending',previousLaborMinutes:12,startedAt:before,resumed:true,generalNote:'server history',data:{partUsedDetail:'Filter',totalPartsUsed:'1',preQcNote:'server note',repairLevel:'Level 1'}};
 h.window.MkiteApiClient.post=async(path,body)=>{requests.push({path,body:structuredClone(body)});assert.equal(path,'/api/tineco-toc/begin');assert.deepEqual(structuredClone(body),{requestId:latest.requestId,sn:'TESTMYSN',recoverFrom:originalId,operatorUserId:'U-0001'});return {ok:true,data:latest};};
 await h.node('#tcu-reload-latest').onclick();
 assert.equal(requests.length,2);assert.equal(storage.get(h.t.KEY).pending,undefined);assert.equal(storage.get(h.t.KEY).conflict,undefined);assert.equal(h.t.getSession().step,2);assert.match(statusHtml(h),/Final QC Ready/);
 assert.equal(h.t.getSession().entry,4);assert.equal(h.t.getSession().previousLaborMinutes,12);assert.equal(h.t.minutes(),1);assert.deepEqual(structuredClone(h.t.getSession().data),latest.data);assert.equal(h.t.getSession().generalNote,'server history');
 assert.deepEqual(storage.get('other-tineco-session'),{sn:'OTHER',pending:{action:'step'}});assert.equal(storage.get('app.preference'),'keep');
 h.module.cleanup();h.module.init(h.ctx);await flush();assert.equal(requests.length,2);h.module.cleanup();
});

test('failed reload and lost acknowledgement keep the new recovery identity across refresh without automatic calls',async()=>{
 const h=setup();h.t.begin('SN');await flush();
 h.window.MkiteApiClient.post=async()=>({ok:false,error:{code:'UNIT_RECORD_CONFLICT',message:'changed'}});h.t.move(1);await flush();
 const requests=[];h.window.MkiteApiClient.post=async(path,body)=>{requests.push({path,body:structuredClone(body)});throw Error('lost acknowledgement');};
 await h.t.reloadLatest();const recovery=structuredClone(h.saved.conflict.recoveryBody);assert.equal(h.saved.pending.action,'begin');assert.equal(h.saved.pending.body.recoverFrom,'visit-1234567890123456');
 h.module.cleanup();h.module.init(h.ctx);await flush();assert.equal(requests.length,1);assert.doesNotMatch(h.node('#tcu-app').innerHTML,/tcu-retry/);
 await h.t.reloadLatest();assert.equal(requests.length,2);assert.deepEqual(requests[1].body,recovery);
 h.window.MkiteApiClient.post=async()=>({ok:true,data:{}});await h.t.reloadLatest();assert.ok(h.saved.conflict);assert.match(statusHtml(h),/UNIT UPDATED/);
 h.window.MkiteApiClient.post=async()=>({ok:false,error:{code:'UNIT_RECORD_CONFLICT',message:'ownership changed'}});await h.t.reloadLatest();assert.deepEqual(h.saved.conflict.recoveryBody,recovery);assert.equal(h.saved.conflict.requestId,recovery.recoverFrom);h.module.cleanup();
});

test('real HTTP 409 is classified as conflict with explicit reload instead of Retry',async()=>{
 const h=setup();h.t.begin('SN');await flush();h.window.MkiteApiConfig={baseUrl:'https://api.example'};
 let count=0;h.window.fetch=async()=>{count++;return {ok:false,status:409,json:async()=>({ok:false,error:{code:'UNIT_RECORD_CONFLICT',message:'Unit state changed outside this entry.',retryable:false}})};};
 vm.runInNewContext(fs.readFileSync('js/services/api-client.js','utf8'),{window:h.window});h.t.move(1);await flush();assert.equal(h.saved.conflict.code,'UNIT_RECORD_CONFLICT');assert.match(statusHtml(h),/UNIT UPDATED/);
 h.module.cleanup();h.module.init(h.ctx);await flush();assert.equal(count,1);h.module.cleanup();
});

test('reload refuses a successful response for another unit and retains the recovery lock',async()=>{
 const h=setup();h.t.begin('SN');await flush();const original=structuredClone(h.saved);
 h.window.MkiteApiClient.post=async()=>({ok:false,error:{code:'UNIT_RECORD_CONFLICT',message:'changed'}});h.t.move(1);await flush();
 h.window.MkiteApiClient.post=async(path,body)=>({ok:true,data:{...original,requestId:body.requestId,unitId:'DIFFERENT-UNIT'}});
 await h.t.reloadLatest();assert.equal(h.saved.unitId,original.unitId);assert.ok(h.saved.conflict);assert.match(h.node('#tcu-app').innerHTML,/Reload did not confirm the same unit/);assert.doesNotMatch(h.node('#tcu-app').innerHTML,/tcu-retry/);h.module.cleanup();
});
