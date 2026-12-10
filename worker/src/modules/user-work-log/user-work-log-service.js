import {publicUser} from '../users/user-service.js';

export class UserWorkLogError extends Error {
  constructor(code,message,status=400){super(message);this.code=code;this.status=status;}
}
const fail=(code,message,status)=>{throw new UserWorkLogError(code,message,status);};
const text=value=>Array.isArray(value)?value.map(item=>item?.text||'').join(''):String(value??'').trim();
const WORK_STATUS={ACTIVE:'ACTIVE',ENDED:'ENDED'};
const END_REASONS=new Set(['COMPLETED','PAUSED']);

export function createUserWorkLogService(config,records,storage,{now=()=>Date.now()}={}){
  const args=tableId=>({appToken:config.appToken,tableId});
  function configured(){if(!config.userWorkLogTableId||!config.userTableId||!config.toolTableId)fail('USER_WORK_LOG_NOT_CONFIGURED','Configure USER WORK LOG, USER CLASS and TOOL CLASS table IDs.',503);}
  async function directory(userId,toolId){
    configured();
    const [userRows,toolRows]=await Promise.all([records.listRecords(args(config.userTableId)),records.listRecords(args(config.toolTableId))]);
    const userRow=userRows.find(row=>publicUser(row).userId===text(userId)),user=userRow&&publicUser(userRow);
    const toolRow=toolRows.find(row=>text(row.fields?.['TOOL ID'])===text(toolId)),fields=toolRow?.fields||{};
    const tool={toolId:text(fields['TOOL ID']),name:text(fields['TOOL NAME']),warehouse:text(fields.WAREHOUSE),clientId:text(fields['CLIENT ID']),status:text(fields.STATUS)||'Active'};
    if(!user||user.status!=='Active'||!tool.toolId||tool.status!=='Active')fail('OPERATOR_NOT_ELIGIBLE','Select an active maintained USER CLASS operator.',403);
    if(!user.displayName)fail('OPERATOR_IDENTITY_INVALID','The selected USER CLASS operator has no display name.',409);
    return {user,tool};
  }
  async function rowByWorkLogId(workLogId){return (await records.listRecords(args(config.userWorkLogTableId))).find(row=>text(row.fields?.['WORK LOG ID'])===workLogId);}
  async function allocate(){
    const rows=await records.listRecords(args(config.userWorkLogTableId));
    const max=Math.max(Number(await storage.get('work-log-sequence'))||0,...rows.map(row=>{const match=/^WL-(\d+)$/.exec(text(row.fields?.['WORK LOG ID']));return match?Number(match[1]):0;}));
    if(!Number.isSafeInteger(max)||max>=999999999)fail('WORK_LOG_ID_EXHAUSTED','USER WORK LOG numbering requires review.',409);
    const next=max+1;await storage.put('work-log-sequence',next);return `WL-${String(next).padStart(6,'0')}`;
  }
  async function start(input,resolvedDirectory=null){
    configured();
    const requestId=text(input?.requestId),referenceId=text(input?.referenceId),sourceRecordId=text(input?.sourceRecordId),objectId=text(input?.objectId);
    if(!/^[a-zA-Z0-9-]{16,80}$/.test(requestId))fail('WORK_LOG_REQUEST_ID_REQUIRED','A valid work-log request identity is required.',400);
    if(!referenceId||!sourceRecordId||!objectId)fail('WORK_LOG_REFERENCE_REQUIRED','The authoritative work reference is incomplete.',409);
    const key=`work-log-request:${requestId}`;let intent=await storage.get(key);
    if(intent){
      if(intent.userId!==text(input.userId)||intent.toolId!==text(input.toolId)||intent.referenceId!==referenceId||intent.sourceRecordId!==sourceRecordId||intent.objectId!==objectId)fail('WORK_LOG_REQUEST_CONFLICT','This work-log request belongs to another session.',409);
      const existing=await rowByWorkLogId(intent.workLogId);if(existing)return {workLogId:intent.workLogId,...existing.fields};
    }
    const {user,tool}=resolvedDirectory||await directory(input.userId,input.toolId);
    if(!intent){intent={requestId,userId:user.userId,toolId:tool.toolId,referenceId,sourceRecordId,objectId,workLogId:await allocate(),startedAt:now()};await storage.put(key,intent);}
    const fields={'WORK LOG ID':intent.workLogId,'USER ID':user.userId,'USER NAME':user.displayName,'TOOL ID':tool.toolId,'TOOL NAME':tool.name,'CLIENT ID':tool.clientId,WAREHOUSE:tool.warehouse,'REFERENCE ID':referenceId,'SOURCE RECORD ID':sourceRecordId,'OBJECT ID':objectId,'START TIME':intent.startedAt,'END TIME':null,'WORK STATUS':WORK_STATUS.ACTIVE,'END REASON':null,NOTE:''};
    await records.createRecord({...args(config.userWorkLogTableId),fields});
    const confirmed=await rowByWorkLogId(intent.workLogId);if(!confirmed)fail('WORK_LOG_START_UNCONFIRMED','The work log start was not confirmed. Retry the same operation.',502);
    return {workLogId:intent.workLogId,...confirmed.fields};
  }
  async function end({workLogId,endReason}){
    configured();workLogId=text(workLogId);endReason=text(endReason);
    if(!workLogId||!END_REASONS.has(endReason))fail('WORK_LOG_END_INVALID','A valid work log and end reason are required.',400);
    let row=await rowByWorkLogId(workLogId);if(!row)fail('WORK_LOG_NOT_FOUND','The active work log was not found.',409);
    const status=text(row.fields?.['WORK STATUS']),existingReason=text(row.fields?.['END REASON']);
    if(status===WORK_STATUS.ENDED){if(existingReason!==endReason)fail('WORK_LOG_END_CONFLICT','The work log already ended for another reason.',409);return {workLogId,...row.fields};}
    if(status!==WORK_STATUS.ACTIVE)fail('WORK_LOG_STATUS_INVALID','The work log status is invalid.',409);
    const endedAt=now();await records.updateRecord({...args(config.userWorkLogTableId),recordId:row.record_id,fields:{'END TIME':endedAt,'WORK STATUS':WORK_STATUS.ENDED,'END REASON':endReason}});
    row=await rowByWorkLogId(workLogId);if(text(row?.fields?.['WORK STATUS'])!==WORK_STATUS.ENDED||text(row?.fields?.['END REASON'])!==endReason)fail('WORK_LOG_END_UNCONFIRMED','The work log end was not confirmed. Retry the same operation.',502);
    return {workLogId,...row.fields};
  }
  return {start,end,directory};
}
