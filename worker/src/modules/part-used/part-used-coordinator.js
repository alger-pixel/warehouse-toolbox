import {getFeishuConfig} from '../../config/feishu-config.js';
import {createFeishuAuthService} from '../../services/feishu-auth-service.js';
import {createFeishuRecordService} from '../../services/feishu-record-service.js';
import {createFeishuAttachmentService} from '../../services/feishu-attachment-service.js';
import {createPartUsedService,PartUsedError} from './part-used-service.js';
import {createReportIdAllocator} from './inventory-count-foundation.js';
import {createInventoryCountService} from './inventory-count-service.js';
import {createWarehouseInventoryLookupService} from '../inventory-lookup/inventory-service.js';
export class PartUsedCoordinator{
 constructor(ctx,env){this.ctx=ctx;this.env=env;this.tail=Promise.resolve();}
 fetch(request){const run=this.tail.then(()=>this.handle(request));this.tail=run.catch(()=>{});return run;}
 async handle(request){
  const action=new URL(request.url).pathname.slice(1);let input={};
  try{
   const config=getFeishuConfig(this.env),auth=createFeishuAuthService(config),records=createFeishuRecordService(auth),service=createPartUsedService(config,records);
   input=request.method==='GET'?Object.fromEntries(new URL(request.url).searchParams):await request.json();
   const reports=createInventoryCountService(config,records,service,createWarehouseInventoryLookupService(this.env),{allocateReportId:createReportIdAllocator(config,records,{storage:this.ctx.storage}),attachments:createFeishuAttachmentService(auth)});let data;
   if(action==='record')data=await service.recordPartUsage(input);
   else if(action==='summary')data=await service.summary(input);
   else if(action==='query')data=await service.query(input);
   else if(action==='allocate-report-id')data={reportId:await createReportIdAllocator(config,records,{storage:this.ctx.storage})()};
   else if(action==='report-create'){
    const requestId=String(input.requestId||'').trim(),storageKey=`part-used-report-create:${requestId}`,fingerprint=JSON.stringify(input);let envelope=requestId?await this.ctx.storage.get(storageKey):null;
    if(envelope&&envelope.fingerprint!==fingerprint)throw new PartUsedError('INVALID_REPORT_REQUEST','The generation request does not match its existing retry state.',409);
    if(!envelope){const prepared=await reports.prepareCreate(input);if(prepared.done)data=prepared.report;else{envelope={fingerprint,state:prepared.state};await this.ctx.storage.put(storageKey,envelope);}}
    if(!data&&envelope.state.nextIndex<envelope.state.skus.length){await reports.matchCreateBatch(envelope.state);await this.ctx.storage.put(storageKey,envelope);data={pending:true,stage:envelope.state.stage,completedSkuCount:envelope.state.nextIndex,totalSkuCount:envelope.state.skus.length};}
    else if(!data){data=await reports.savePrepared(envelope.state);await this.ctx.storage.delete(storageKey);}
   }
   else if(action==='report-list')data=await reports.list(input);
   else if(action==='report-get')data=await reports.get(input.reportId);
   else if(action==='report-results')data=await reports.results(input.reportId,input);
   else if(action==='report-matched')data=await reports.matched(input.reportId,input);
   else if(action==='report-discrepancy')data=await reports.discrepancy(input.reportId,input);
   else if(action==='report-picture-add')data=await reports.addPicture(input.reportId,input);
   else if(action==='report-picture-remove')data=await reports.removePicture(input.reportId,input.pictureId,input);
   else if(action==='report-picture-get')data=await reports.picture(input.reportId,input.pictureId);
   else if(action==='report-close')data=await reports.close(input.reportId,input);
   else if(action==='report-archive')data=await reports.archive(input.reportId,input);
   if(!data)return Response.json({ok:false,error:{code:'NOT_FOUND',message:'Unknown Part Used operation.'}},{status:404});if(data instanceof Response)return data;return Response.json({ok:true,data});
  }catch(error){
   const known=error instanceof PartUsedError,diagnostic=error?.diagnostic||{};
   if(action==='report-create'){const safe=value=>/^[A-Z0-9_:-]{1,80}$/.test(String(value||''))?String(value):'UNEXPECTED';console.error(JSON.stringify({event:'part_used_report_generation_failed',requestId:String(input?.requestId||'').slice(0,100),stage:diagnostic.stage||'unexpected',totalSkuCount:Number.isSafeInteger(diagnostic.totalSkuCount)?diagnostic.totalSkuCount:null,completedSkuCount:Number.isSafeInteger(diagnostic.completedSkuCount)?diagnostic.completedSkuCount:null,reportId:typeof diagnostic.reportId==='string'?diagnostic.reportId.slice(0,100):null,errorName:/^[A-Za-z][A-Za-z0-9]{0,79}$/.test(String(diagnostic.errorName||error?.name||''))?String(diagnostic.errorName||error.name):'Error',safeErrorCode:safe(diagnostic.safeErrorCode||error?.code)}));}
   return Response.json({ok:false,error:{code:known?error.code:'PART_USED_FAILED',message:known?error.message:'Unable to confirm Part Used operation.',retryable:known?error.status>=500:true}},{status:known?error.status:502});
  }
 }
}
export function createPartUsedCoordinatorClient(env){function stub(action,input,method='POST'){if(!env.PART_USED)throw new PartUsedError('PART_USED_COORDINATOR_NOT_CONFIGURED','Part Used coordinator is not configured.',503);const id=env.PART_USED.idFromName('part-used-ledger');return env.PART_USED.get(id).fetch(new Request(`https://part-used/${action}`,{method,headers:{'Content-Type':'application/json'},...(method==='POST'?{body:JSON.stringify(input)}:{})}));}async function call(action,input={}){const response=await stub(action,input),payload=await response.json();if(!response.ok||!payload.ok)throw new PartUsedError(payload.error?.code||'PART_USED_FAILED',payload.error?.message||'Unable to confirm Part Used operation.',response.status);return payload.data;}async function createReport(input){for(let step=0;step<100;step++){const data=await call('report-create',input);if(!data?.pending)return data;}throw new PartUsedError('PART_USED_REPORT_PROGRESS_STALLED','Report generation did not finish within its bounded processing steps. Retry safely.',503);}return {recordPartUsage:input=>call('record',input),query:input=>call('query',input),summary:input=>call('summary',input),allocateReportId:()=>call('allocate-report-id'),createReport,listReports:input=>call('report-list',input),getReport:reportId=>call('report-get',{reportId}),saveResults:(reportId,input)=>call('report-results',{...input,reportId}),markMatched:(reportId,input)=>call('report-matched',{...input,reportId}),submitDiscrepancy:(reportId,input)=>call('report-discrepancy',{...input,reportId}),addPicture:(reportId,input)=>call('report-picture-add',{...input,reportId}),removePicture:(reportId,pictureId,input)=>call('report-picture-remove',{...input,reportId,pictureId}),picture:(reportId,pictureId)=>stub('report-picture-get',{reportId,pictureId}),closeReport:(reportId,input)=>call('report-close',{...input,reportId}),archiveReport:(reportId,input)=>call('report-archive',{...input,reportId})};}
