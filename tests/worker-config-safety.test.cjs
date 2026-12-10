const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {checkWorkerConfig}=require('../scripts/check-worker-config.js');

test('deployment check accepts only the mkite-secure-api Worker configuration',()=>{
 assert.equal(checkWorkerConfig(),'mkite-secure-api');
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'mkite-worker-check-')),wrong=path.join(dir,'wrangler.toml');fs.writeFileSync(wrong,'name = "warehouse-toolbox"\n');
 assert.throws(()=>checkWorkerConfig(wrong),/Worker deployment blocked.*mkite-secure-api/);
 const base='name = "mkite-secure-api"\nFEISHU_CASE_CATEGORY_TABLE_ID = "tblCategories"\nFEISHU_USER_WORK_LOG_TABLE_ID = "tblWorkLogs"\nFEISHU_OPERATION_NEWS_TABLE_ID = "tblNews"\nFEISHU_DOWNLOAD_CENTER_TABLE_ID = "tblDownloads"\nFEISHU_DATA_ENVIRONMENT = "production"\nWORKER_RUNTIME_ENVIRONMENT = "production"\n';
 for(const value of ['', 'not-a-table']){fs.writeFileSync(wrong,`${base}FEISHU_USER_TABLE_ID = "${value}"\n`);assert.throws(()=>checkWorkerConfig(wrong),/FEISHU_USER_TABLE_ID/);}
 fs.writeFileSync(wrong,'name = "mkite-secure-api"\nFEISHU_USER_TABLE_ID = "tblUsers"\nFEISHU_OPERATION_NEWS_TABLE_ID = "tblNews"\nFEISHU_DOWNLOAD_CENTER_TABLE_ID = "tblDownloads"\n');assert.throws(()=>checkWorkerConfig(wrong),/FEISHU_CASE_CATEGORY_TABLE_ID/);
 fs.writeFileSync(wrong,'name = "mkite-secure-api"\nFEISHU_USER_TABLE_ID = "tblUsers"\nFEISHU_CASE_CATEGORY_TABLE_ID = "tblCategories"\nFEISHU_USER_WORK_LOG_TABLE_ID = "tblWorkLogs"\nFEISHU_DOWNLOAD_CENTER_TABLE_ID = "tblDownloads"\n');assert.throws(()=>checkWorkerConfig(wrong),/FEISHU_OPERATION_NEWS_TABLE_ID/);
 fs.writeFileSync(wrong,'name = "mkite-secure-api"\nFEISHU_USER_TABLE_ID = "tblUsers"\nFEISHU_CASE_CATEGORY_TABLE_ID = "tblCategories"\nFEISHU_USER_WORK_LOG_TABLE_ID = "tblWorkLogs"\nFEISHU_OPERATION_NEWS_TABLE_ID = "tblNews"\n');assert.throws(()=>checkWorkerConfig(wrong),/FEISHU_DOWNLOAD_CENTER_TABLE_ID/);
 fs.rmSync(dir,{recursive:true,force:true});
});
test('root scripts use explicit Worker config and safe local ports',()=>{
 const scripts=require('../package.json').scripts;assert.equal(scripts['worker:dev'],'npx wrangler dev --config worker/wrangler.toml --local --port 8787');assert.match(scripts['worker:deploy'],/^npm run worker:check && npx wrangler deploy --config worker\/wrangler\.toml$/);assert.equal(scripts['frontend:dev'],'node scripts/local-dev-server.js');assert.equal(scripts.dev,'node scripts/local-dev.js');
 assert.equal(scripts['worker:dev:download-center-e2e'],'node scripts/worker-dev-download-center-e2e.js');
 assert.match(fs.readFileSync('worker/wrangler.toml','utf8'),/^FEISHU_DOWNLOAD_CENTER_TABLE_ID = "tblHWe1ZH7F8IL8D"/m);
});
test('controlled Download Centre launcher is process-scoped, fixed-port, and secret-free',()=>{
 const launcher=require('../scripts/worker-dev-download-center-e2e.js'),args=[...launcher.WRANGLER_ARGS],source=fs.readFileSync('scripts/worker-dev-download-center-e2e.js','utf8'),packageSource=fs.readFileSync('package.json','utf8');
 assert.deepEqual(args,['wrangler','dev','--config','worker/wrangler.toml','--local','--port','8787','--var','DOWNLOAD_CENTER_LOCAL_E2E:enabled']);
 assert.doesNotMatch(source+packageSource,/OPERATION_NEWS_LOCAL_E2E_AUTHORIZATION\s*[:=]/);
 assert.doesNotMatch(source,/\.dev\.vars|writeFile|appendFile|localStorage|sessionStorage|document\.|window\.|cookie|authorization/i);
 let command,options,banner='';const child={once(){return child;},kill(){}};launcher.start({stdout:{write:value=>{banner+=value;}},spawnProcess:(name,spawnArgs,spawnOptions)=>(command={name,args:spawnArgs,options:spawnOptions},child)});
 assert.equal(command.name,'npx');assert.deepEqual(command.args,args);assert.equal(command.options.stdio,'inherit');assert.equal(command.options.env,process.env);assert.match(banner,/session only/i);assert.doesNotMatch(banner,/authorization/i);
});
test('developer secrets stay ignored, example values are placeholders, and runtime frontend contains no upstream credentials',()=>{
 const ignore=fs.readFileSync('.gitignore','utf8');assert.match(ignore,/^worker\/\.dev\.vars$/m);assert.match(ignore,/^!worker\/\.dev\.vars\.example$/m);
 const example=fs.readFileSync('worker/.dev.vars.example','utf8'),safeDefaults=new Set(['America/Toronto','https://alger-pixel.github.io,http://127.0.0.1:5501,http://localhost:5501','false','https://tool.mkite.cn/api/v1/open/warehouse-inventory/locations']);for(const line of example.split(/\r?\n/)){const match=line.match(/^([A-Z0-9_]+)=(.*)$/);if(match)assert.ok(/^(?:|<[^>]+>|YOUR_[A-Z0-9_]+|REPLACE_[A-Z0-9_]+|EXAMPLE_[A-Z0-9_]+)$/.test(match[2])||safeDefaults.has(match[2]),match[1]);}
 const files=fs.readdirSync('js',{recursive:true}).filter(name=>name.endsWith('.js'));for(const file of files){const source=fs.readFileSync(path.join('js',file),'utf8');assert.doesNotMatch(source,/MKITE_WAREHOUSE_API_KEY|X-API-Key|tool\.mkite\.cn/,file);}
});
