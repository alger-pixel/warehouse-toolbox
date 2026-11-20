// Local administration only. Defaults to read-only discovery.
const BASE_ID='FGLSbhJ8taJ9KNsIp22cq9xDnuh';
const TABLE_ID='tblH0ORSMjLeqPZA';
const REQUIRED=Object.freeze({field_name:'USER PIC',type:17});
const target={appToken:BASE_ID,tableId:TABLE_ID};

function inspect(fields){
  const matches=fields.filter(field=>field.field_name===REQUIRED.field_name);
  if(matches.length>1)throw Error('USER PIC has duplicate field names. No change was made.');
  if(matches[0]&&matches[0].type!==REQUIRED.type)throw Error(`USER PIC exists with incompatible type ${matches[0].type}. No change was made.`);
  return {exists:!!matches[0],field:matches[0]||null};
}
async function ensureUserPicSchema(service,{apply=false}={}){
  const before=await service.listFields(target),plan=inspect(before);
  if(!apply||plan.exists)return {baseId:BASE_ID,tableId:TABLE_ID,mode:apply?'apply':'plan',before,created:[],final:before,verified:plan.exists};
  const created=await service.createField({...target,field:REQUIRED});
  if(!created?.field_id||created.field_name!==REQUIRED.field_name||created.type!==REQUIRED.type)throw Error('USER PIC creation could not be verified.');
  const final=await service.listFields(target),verified=inspect(final);
  if(!verified.exists)throw Error('USER PIC is missing after creation.');
  for(const original of before){const saved=final.find(field=>field.field_id===original.field_id);if(!saved||saved.field_name!==original.field_name||saved.type!==original.type)throw Error(`Existing USER CLASS field changed: ${original.field_name}`);}
  return {baseId:BASE_ID,tableId:TABLE_ID,mode:'apply',before,created:[created],final,verified:true};
}
async function main(args=process.argv.slice(2)){
  if(args.some(arg=>!['--apply','--json'].includes(arg)))throw Error('Usage: node --env-file=worker/.dev.vars scripts/ensure-user-pic-schema.js [--apply] [--json]');
  const {getFeishuConfig}=await import('../worker/src/config/feishu-config.js'),{createFeishuAuthService}=await import('../worker/src/services/feishu-auth-service.js'),{createFeishuRecordService}=await import('../worker/src/services/feishu-record-service.js');
  const service=createFeishuRecordService(createFeishuAuthService(getFeishuConfig(process.env))),report=await ensureUserPicSchema(service,{apply:args.includes('--apply')});
  if(args.includes('--json'))console.log(JSON.stringify(report,null,2));else console.log(`USER CLASS ${TABLE_ID}: USER PIC ${report.verified?'verified':report.created.length?'created':'missing; apply required'}.`);
}
if(require.main===module)main().catch(error=>{console.error(error.message);process.exitCode=1;});
module.exports={BASE_ID,TABLE_ID,REQUIRED,inspect,ensureUserPicSchema};
