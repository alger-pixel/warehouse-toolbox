#!/usr/bin/env node
const BASE_ID='FGLSbhJ8taJ9KNsIp22cq9xDnuh';
const TABLE_NAME='USER WORK LOG';
const FIELDS=Object.freeze([
  {field_name:'WORK LOG ID',type:1,primary:true},
  {field_name:'USER ID',type:1},{field_name:'USER NAME',type:1},{field_name:'TOOL ID',type:1},{field_name:'TOOL NAME',type:1},
  {field_name:'CLIENT ID',type:1},{field_name:'WAREHOUSE',type:1},{field_name:'REFERENCE ID',type:1},{field_name:'SOURCE RECORD ID',type:1},{field_name:'OBJECT ID',type:1},
  {field_name:'START TIME',type:5,property:{date_formatter:'yyyy-MM-dd HH:mm'}},{field_name:'END TIME',type:5,property:{date_formatter:'yyyy-MM-dd HH:mm'}},
  {field_name:'WORK STATUS',type:3,property:{options:[{name:'ACTIVE'},{name:'ENDED'}]}},
  {field_name:'END REASON',type:3,property:{options:[{name:'COMPLETED'},{name:'PAUSED'}]}},
  {field_name:'NOTE',type:1}
]);
const optionNames=field=>(field.property?.options||[]).map(option=>option.name);
function inspect(fields){
  const byName=new Map();for(const field of fields){if(byName.has(field.field_name))throw Error(`Duplicate field: ${field.field_name}`);byName.set(field.field_name,field);}
  const missing=[],incompatible=[];
  for(const expected of FIELDS){const live=byName.get(expected.field_name);if(!live){missing.push(expected);continue;}if(live.type!==expected.type)incompatible.push(`${expected.field_name}: expected ${expected.type}, found ${live.type}`);if(expected.property?.options){const actual=optionNames(live),wanted=optionNames(expected);if(actual.length!==wanted.length||wanted.some((name,index)=>actual[index]!==name))incompatible.push(`${expected.field_name}: expected options ${wanted.join(', ')}, found ${actual.join(', ')}`);}}
  if(incompatible.length)throw Error(`USER WORK LOG has incompatible schema: ${incompatible.join('; ')}`);
  return {missing,verified:missing.length===0};
}
async function ensureUserWorkLogSchema(service,{apply=false}={}){
  const matches=(await service.listTables({appToken:BASE_ID})).filter(table=>table.name===TABLE_NAME);if(matches.length>1)throw Error('Multiple USER WORK LOG tables exist; no change was made.');
  let table=matches[0],createdTable=false;
  if(!table){if(!apply)return {baseId:BASE_ID,tableId:null,tableName:TABLE_NAME,mode:'plan',createdTable:false,createdFields:[],missing:FIELDS.map(f=>f.field_name),verified:false};table=await service.createTable({appToken:BASE_ID,name:TABLE_NAME,defaultViewName:'USER WORK LOG',fields:[{field_name:'WORK LOG ID',type:1}]});if(!table.table_id)throw Error('USER WORK LOG table creation was not confirmed.');createdTable=true;}
  let fields=await service.listFields({appToken:BASE_ID,tableId:table.table_id});
  if(createdTable){const primary=fields.find(field=>field.is_primary)||fields[0];if(!primary)throw Error('New USER WORK LOG table has no primary field.');if(primary.field_name!=='WORK LOG ID')await service.updateField({appToken:BASE_ID,tableId:table.table_id,fieldId:primary.field_id,field:{field_name:'WORK LOG ID',type:1}});fields=await service.listFields({appToken:BASE_ID,tableId:table.table_id});}
  let plan=inspect(fields),createdFields=[];
  if(apply)for(const field of plan.missing){if(field.primary)continue;createdFields.push(await service.createField({appToken:BASE_ID,tableId:table.table_id,field:{field_name:field.field_name,type:field.type,...(field.property?{property:field.property}:{})}}));}
  const final=await service.listFields({appToken:BASE_ID,tableId:table.table_id}),verified=inspect(final);
  return {baseId:BASE_ID,tableId:table.table_id,tableName:table.name||TABLE_NAME,mode:apply?'apply':'plan',createdTable,createdFields:createdFields.map(field=>field.field_name),missing:verified.missing.map(field=>field.field_name),verified:verified.verified,fieldCount:final.length,fields:final.map(field=>({name:field.field_name,type:field.type,primary:Boolean(field.is_primary),options:optionNames(field)}))};
}
async function main(args=process.argv.slice(2)){
  if(args.some(arg=>!['--apply','--json'].includes(arg)))throw Error('Usage: node --env-file=worker/.dev.vars scripts/ensure-user-work-log-schema.js [--apply] [--json]');
  const {getFeishuConfig}=await import('../worker/src/config/feishu-config.js'),{createFeishuAuthService}=await import('../worker/src/services/feishu-auth-service.js'),{createFeishuRecordService}=await import('../worker/src/services/feishu-record-service.js');
  const service=createFeishuRecordService(createFeishuAuthService(getFeishuConfig(process.env))),report=await ensureUserWorkLogSchema(service,{apply:args.includes('--apply')});
  console.log(args.includes('--json')?JSON.stringify(report,null,2):`${TABLE_NAME} ${report.tableId||'(not created)'}: ${report.verified?'verified':`missing ${report.missing.join(', ')}`}.`);
}
if(require.main===module)main().catch(error=>{console.error(JSON.stringify({message:error.message,operation:error.operation||null,httpStatus:error.httpStatus||null,feishuCode:error.feishuCode??null}));process.exitCode=1;});
module.exports={BASE_ID,TABLE_NAME,FIELDS,inspect,ensureUserWorkLogSchema};
