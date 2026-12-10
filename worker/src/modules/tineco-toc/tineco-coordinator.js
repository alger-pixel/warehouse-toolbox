import {getFeishuConfig} from '../../config/feishu-config.js';
import {createFeishuAuthService} from '../../services/feishu-auth-service.js';
import {createFeishuRecordService} from '../../services/feishu-record-service.js';
import {createTinecoService} from './tineco-service.js';
import {TinecoError} from './tineco-fields.js';
import {createPartUsedCoordinatorClient} from '../part-used/part-used-coordinator.js';
import {createUserWorkLogService,UserWorkLogError} from '../user-work-log/user-work-log-service.js';
const TOOL_ID='CT-MKS66-TINECO-TOC-0001';
export async function orchestrateTinecoAction(action,body,service,workLogs,storage){
  const method=action==='client-return'?'clientReturn':action,starting=['begin','resume','client-return'].includes(action),resolvedDirectory=starting?await workLogs.directory(body.operatorUserId,TOOL_ID):null,data=await service[method](body),sessionKey=`tineco-work-log:${data.requestId}`;
  if(starting&&data.phase==='draft'){
    const started=await workLogs.start({requestId:data.requestId,userId:body.operatorUserId,toolId:TOOL_ID,referenceId:data.unitId,sourceRecordId:data.recordId,objectId:data.sn},resolvedDirectory);
    await storage.put(sessionKey,started.workLogId);data.workLogId=started.workLogId;data.operatorUserId=started['USER ID'];data.operatorName=started['USER NAME'];
  }else if(['finish','pause','cancel'].includes(action)){
    const workLogId=await storage.get(sessionKey);
    if(!workLogId)throw new UserWorkLogError('WORK_LOG_SESSION_MISSING','The exact work log for this TINECO session is missing.',409);
    await workLogs.end({workLogId,endReason:action==='finish'?'COMPLETED':'PAUSED'});data.workLogId=workLogId;
  }
  return data;
}
export class TinecoTocCoordinator {
  constructor(ctx,env) {this.ctx=ctx;this.env=env;this.tail=Promise.resolve();}
  fetch(request) {const run=this.tail.then(()=>this.handle(request));this.tail=run.catch(()=>{});return run;}
  async handle(request) {
    const action=new URL(request.url).pathname.slice(1);
    try {
      if(!['begin','resume','step','finish','pause','cancel','client-return'].includes(action)) return Response.json({ok:false,error:{code:'NOT_FOUND',message:'Unknown repair action.'}},{status:404});
      const config=getFeishuConfig(this.env),records=createFeishuRecordService(createFeishuAuthService(config));
      const service=createTinecoService(config,records,this.ctx.storage,{partUsed:createPartUsedCoordinatorClient(this.env)});
      const workLogs=createUserWorkLogService(config,records,this.ctx.storage);
      const body=await request.json(),data=await orchestrateTinecoAction(action,body,service,workLogs,this.ctx.storage);
      return Response.json({ok:true,data});
    } catch(error) {
      const known=error instanceof TinecoError||error instanceof UserWorkLogError,clientReturnWrite=action==='client-return'&&error?.name==='FeishuRecordError'&&error?.operation==='record update',code=known?error.code:clientReturnWrite?'TINECO_CLIENT_RETURN_WRITE_FAILED':'TINECO_TOC_SAVE_FAILED';
      console.error(JSON.stringify({route:'tineco-toc',action,code,httpStatus:error.httpStatus,feishuCode:error.feishuCode}));
      return Response.json({ok:false,error:{code,message:known?error.message:clientReturnWrite?'Unable to save the client return. Retry the same session.':'Unable to confirm the repair operation. Retry the same session.',retryable:!known}},{status:known?error.status:502});
    }
  }
}
