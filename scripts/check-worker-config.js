const fs=require('node:fs');
const path=require('node:path');
const EXPECTED_NAME='mkite-secure-api';
const REQUIRED_OPERATIONAL_TABLES=['FEISHU_CASE_CATEGORY_TABLE_ID','FEISHU_USER_TABLE_ID','FEISHU_USER_WORK_LOG_TABLE_ID','FEISHU_OPERATION_NEWS_TABLE_ID','FEISHU_DOWNLOAD_CENTER_TABLE_ID','FEISHU_MATERIAL_CLASS_TABLE_ID','FEISHU_MATERIAL_TRANSACTION_TABLE_ID','FEISHU_PRODUCTION_ACTION_TABLE_ID','FEISHU_PRODUCTION_MATERIAL_RECIPE_TABLE_ID','FEISHU_PRODUCTION_RESULT_AUTOMATION_TABLE_ID'];
const REQUIRED_RUNTIME_VARS={FEISHU_DATA_ENVIRONMENT:'production',WORKER_RUNTIME_ENVIRONMENT:'production'};

function configuredVar(source,key){
  const match=source.match(new RegExp(`^\\s*${key}\\s*=\\s*["']([^"']*)["']`,`m`));
  return match&&match[1].trim();
}

function checkWorkerConfig(file=path.join(__dirname,'..','worker','wrangler.toml')) {
  const source=fs.readFileSync(file,'utf8');
  const match=source.match(/^\s*name\s*=\s*["']([^"']+)["']/m);
  if(!match||match[1]!==EXPECTED_NAME)throw new Error(`Worker deployment blocked: expected name = "${EXPECTED_NAME}" in worker/wrangler.toml.`);
  for(const key of REQUIRED_OPERATIONAL_TABLES){
    const value=configuredVar(source,key);
    if(!value||!/^tbl[A-Za-z0-9]+$/.test(value))throw new Error(`Worker deployment blocked: ${key} must contain the existing Feishu table ID in worker/wrangler.toml.`);
  }
  for(const [key,expected] of Object.entries(REQUIRED_RUNTIME_VARS))if(configuredVar(source,key)!==expected)throw new Error(`Worker deployment blocked: ${key} must be "${expected}" in worker/wrangler.toml.`);
  return match[1];
}

if(require.main===module){
  try{const name=checkWorkerConfig(process.argv[2]);console.log(`Worker configuration verified: ${name}`);}
  catch(error){console.error(error.message);process.exitCode=1;}
}

module.exports={EXPECTED_NAME,REQUIRED_OPERATIONAL_TABLES,REQUIRED_RUNTIME_VARS,checkWorkerConfig};
