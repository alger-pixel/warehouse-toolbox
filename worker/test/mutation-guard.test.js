import test from 'node:test';
import assert from 'node:assert/strict';
import { handleRequest } from '../src/index.js';
import { isMutationRequest,localAuthorizedMutationAllowed,materialControlLocalIntegrationAllowed,materialControlLocalIntegrationEnabled,shouldBlockProductionMutation } from '../src/security/mutation-guard.js';

const origin='http://127.0.0.1:5501';
const base={ALLOWED_ORIGINS:origin,FEISHU_DATA_ENVIRONMENT:'production',WORKER_RUNTIME_ENVIRONMENT:'development'};
const configured={...base,FEISHU_APP_ID:'app',FEISHU_APP_SECRET:'secret',FEISHU_BASE_APP_TOKEN:'base',FEISHU_PACKAGE_TABLE_ID:'packages',FEISHU_CLIENT_TABLE_ID:'clients',FEISHU_PICKING_LIST_TABLE_ID:'lists',FEISHU_TINECO_TOC_UNIT_TABLE_ID:'tineco'};
const request=(path,body={})=>new Request(`http://127.0.0.1:8787${path}`,{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify(body)});
const productionRequest=(path,body={})=>{const value=request(path,body);Object.defineProperty(value,'cf',{value:{colo:'YYZ'}});return value;};

test('local runtime blocks production-data mutation routes before any coordinator runs',async()=>{
 for(const path of ['/api/b044/put-away/create-picking-list','/api/b044/put-away/cancel-picking-list','/api/b044/put-away/reconcile/execute','/api/tineco-toc/begin','/api/receiving','/api/location-move','/api/clients','/api/users/create','/api/operation-news','/api/download-center/register','/api/material-control/materials','/api/material-control/operations/check-in']){
  const response=await handleRequest(request(path),configured),payload=await response.json();
  assert.equal(response.status,403,path);assert.equal(payload.error.code,'LOCAL_PRODUCTION_MUTATION_BLOCKED',path);
 }
 const statusRequest=new Request('http://127.0.0.1:8787/api/operation-news/NEWS-20261026-AAAAAA/status',{method:'PATCH',headers:{Origin:origin,'Content-Type':'application/json'},body:'{}'}),statusResponse=await handleRequest(statusRequest,configured);assert.equal(statusResponse.status,403);assert.equal((await statusResponse.json()).error.code,'LOCAL_PRODUCTION_MUTATION_BLOCKED');
});

test('read-only B044 diagnosis remains available in local runtime against production data',async()=>{
 let called=false;const env={...configured,B044_PUT_AWAY:{idFromName:name=>name,get:()=>({fetch:async()=>{called=true;return Response.json({ok:true,data:{phase:'operational'}});}})}};
 const response=await handleRequest(request('/api/b044/put-away/reconcile/diagnose'),env);
 assert.equal(response.status,200);assert.equal(called,true);
});

test('Material Control Hook Up POST is narrowly classified read-only while every other Material Control POST remains guarded',()=>{assert.equal(isMutationRequest('material-control',{action:'production-source-hook-up',readOnly:true},'POST'),false);assert.equal(isMutationRequest('material-control',{action:'production-source-hook-up'},'POST'),true);assert.equal(isMutationRequest('material-control',{action:'materials',readOnly:false},'POST'),true);});

test('production Cloudflare runtime preserves authorized production mutation behavior',async()=>{
 let b044=false,tineco=false;const env={...configured,WORKER_RUNTIME_ENVIRONMENT:'production',PRODUCTION_MUTATION_AUTHORIZATION:'test-only-production-authorization',B044_PUT_AWAY:{idFromName:name=>name,get:()=>({fetch:async()=>{b044=true;return Response.json({ok:true,data:{phase:'operational'}});}})},TINECO_TOC:{idFromName:name=>name,get:()=>({fetch:async()=>{tineco=true;return Response.json({ok:true,data:{phase:'draft'}});}})}};
 assert.equal((await handleRequest(productionRequest('/api/b044/put-away/create-picking-list'),env)).status,200);
 assert.equal((await handleRequest(productionRequest('/api/tineco-toc/begin'),env)).status,200);
 assert.equal(b044,true);assert.equal(tineco,true);
});

test('production-shaped requests still fail closed when the deployment-only authorization secret is absent',async()=>{
 const response=await handleRequest(productionRequest('/api/b044/put-away/create-picking-list'),{...configured,WORKER_RUNTIME_ENVIRONMENT:'production'});
 assert.equal(response.status,403);assert.equal((await response.json()).error.code,'LOCAL_PRODUCTION_MUTATION_BLOCKED');
});

test('local authorized mutation mode is disabled by default and rejects false or invalid server values',()=>{
 for(const value of [undefined,'','false','disabled','ENABLED',' enabled ']){
  const env={...configured,...(value===undefined?{}:{MKITE_LOCAL_PRODUCTION_MUTATIONS:value})};
  assert.equal(localAuthorizedMutationAllowed(env),false);assert.equal(shouldBlockProductionMutation(request('/api/part-used-inventory-count/reports'),env,'part-used-report-create',null),true);
 }
});

test('explicit server-side local authorization permits classified mutations while preserving downstream Part Used validation',async()=>{
 let called=0;const local={...configured,MKITE_LOCAL_PRODUCTION_MUTATIONS:'enabled',PART_USED:{idFromName:name=>{assert.equal(name,'part-used-ledger');return name;},get:()=>({fetch:async()=>{called++;return Response.json({ok:false,error:{code:'INVALID_REPORT_REQUEST',message:'A stable generation request is required.',retryable:false}},{status:400});}})}};
 assert.equal(localAuthorizedMutationAllowed(local),true);assert.equal(shouldBlockProductionMutation(request('/api/part-used-inventory-count/reports'),local,'part-used-report-create',null),false);
 const response=await handleRequest(request('/api/part-used-inventory-count/reports'),local),payload=await response.json();assert.equal(response.status,400);assert.equal(payload.error.code,'INVALID_REPORT_REQUEST');assert.equal(called,1);
});

test('localhost and browser-controlled URL, Origin, Host, and headers cannot self-authorize',()=>{
 const attempts=[
  request('/api/part-used-inventory-count/reports?MKITE_LOCAL_PRODUCTION_MUTATIONS=enabled'),
  new Request('http://localhost:8787/api/part-used-inventory-count/reports',{method:'POST',headers:{Origin:'http://localhost:5501','Content-Type':'application/json'},body:'{}'}),
  request('/api/part-used-inventory-count/reports'),request('/api/part-used-inventory-count/reports')
 ];
 attempts[2].headers.set('Host','127.0.0.1:8787');attempts[3].headers.set('X-MKITE-LOCAL-PRODUCTION-MUTATIONS','enabled');
 for(const attempt of attempts)assert.equal(shouldBlockProductionMutation(attempt,configured,'part-used-report-create',null),true);
});

test('local authorization has no effect in production runtime and production health shape is unchanged',async()=>{
 const production={...configured,WORKER_RUNTIME_ENVIRONMENT:'production',MKITE_LOCAL_PRODUCTION_MUTATIONS:'enabled'};
 assert.equal(localAuthorizedMutationAllowed(production),false);assert.equal(shouldBlockProductionMutation(productionRequest('/api/part-used-inventory-count/reports'),production,'part-used-report-create',null),true);
 const health=await handleRequest(new Request('https://api.example/api/health'),production),payload=await health.json();assert.deepEqual(payload,{ok:true,service:'mkite-secure-api'});
});

test('local test target permits only B044 mutations and cannot be activated by request headers',async()=>{
 let called=false;const binding={idFromName:name=>name,get:()=>({fetch:async()=>{called=true;return Response.json({ok:true,data:{phase:'operational'}});}})},local={...configured,FEISHU_DATA_ENVIRONMENT:'local-test',WORKER_RUNTIME_ENVIRONMENT:'development',B044_LOCAL_TEST_DATA:'enabled',B044_PUT_AWAY:binding};
 assert.equal((await handleRequest(request('/api/b044/put-away/create-picking-list'),local)).status,200);assert.equal(called,true);
 const other=await handleRequest(request('/api/receiving'),local);assert.equal(other.status,403);assert.equal((await other.json()).error.code,'LOCAL_PRODUCTION_MUTATION_BLOCKED');
 const headerRequest=request('/api/b044/put-away/create-picking-list');headerRequest.headers.set('X-B044-Local-Test-Data','enabled');
 const blocked=await handleRequest(headerRequest,configured);assert.equal(blocked.status,403);assert.equal((await blocked.json()).error.code,'LOCAL_PRODUCTION_MUTATION_BLOCKED');
});

test('production runtime cannot activate B044 local test data mode',async()=>{
 let called=false;const env={...configured,FEISHU_DATA_ENVIRONMENT:'local-test',WORKER_RUNTIME_ENVIRONMENT:'production',B044_LOCAL_TEST_DATA:'enabled',B044_PUT_AWAY:{idFromName:name=>name,get:()=>({fetch:async()=>{called=true;return Response.json({ok:true});}})}};
 const response=await handleRequest(productionRequest('/api/b044/put-away/create-picking-list'),env),payload=await response.json();
 assert.equal(response.status,403);assert.equal(payload.error.code,'LOCAL_PRODUCTION_MUTATION_BLOCKED');assert.equal(called,false);
});

test('controlled Operation News authorization is local-only, server-configured and route-scoped',()=>{
 const authorization='a'.repeat(64),local={...configured,OPERATION_NEWS_LOCAL_E2E:'enabled',OPERATION_NEWS_LOCAL_E2E_AUTHORIZATION:authorization},collection={name:'operation-news',action:'collection'},status={name:'operation-news',action:'status'};
 assert.equal(shouldBlockProductionMutation(request('/api/operation-news'),local,'operation-news',collection),false);
 const patch=new Request('http://127.0.0.1:8787/api/operation-news/NEWS-20261026-AAAAAA/status',{method:'PATCH',headers:{Origin:origin,'Content-Type':'application/json'},body:'{}'});assert.equal(shouldBlockProductionMutation(patch,local,'operation-news',status),false);
 assert.equal(shouldBlockProductionMutation(request('/api/receiving'),local,'receive','receive'),true);
 for(const unsafe of [{...local,OPERATION_NEWS_LOCAL_E2E:'disabled'},{...local,OPERATION_NEWS_LOCAL_E2E_AUTHORIZATION:''},{...local,OPERATION_NEWS_LOCAL_E2E_AUTHORIZATION:'wrong-authorization'},{...local,WORKER_RUNTIME_ENVIRONMENT:'production'}])assert.equal(shouldBlockProductionMutation(request('/api/operation-news'),unsafe,'operation-news',collection),true);
 const browser=request('/api/operation-news');browser.headers.set('X-Operation-News-Local-E2E','enabled');assert.equal(shouldBlockProductionMutation(browser,configured,'operation-news',collection),true);
});

test('controlled Download Centre E2E is explicit, development-only and registration-only',()=>{
 const authorization='a'.repeat(64),register={name:'download-center',action:'register'},detail={name:'download-center',action:'detail'},local={...configured,DOWNLOAD_CENTER_LOCAL_E2E:'enabled',OPERATION_NEWS_LOCAL_E2E_AUTHORIZATION:authorization};
 assert.equal(shouldBlockProductionMutation(request('/api/download-center/register'),local,'download-center',register),false);
 for(const unsafe of [{...local,DOWNLOAD_CENTER_LOCAL_E2E:''},{...local,OPERATION_NEWS_LOCAL_E2E_AUTHORIZATION:''},{...local,OPERATION_NEWS_LOCAL_E2E_AUTHORIZATION:'wrong'},{...local,WORKER_RUNTIME_ENVIRONMENT:'production'},{...local,FEISHU_DATA_ENVIRONMENT:'local-test'}])assert.equal(shouldBlockProductionMutation(request('/api/download-center/register'),unsafe,'download-center',register),true);
 assert.equal(shouldBlockProductionMutation(request('/api/download-center/anything'),local,'download-center',detail),true);
 for(const path of ['/api/receiving','/api/users/create','/api/operation-news','/api/b044/put-away/create-picking-list'])assert.equal(shouldBlockProductionMutation(request(path),local,path.includes('operation-news')?'operation-news':'unrelated',null),true,path);
 const browser=request('/api/download-center/register');browser.headers.set('X-Download-Center-Local-E2E','enabled');assert.equal(shouldBlockProductionMutation(browser,configured,'download-center',register),true);
});

test('mutation classification covers shared operational writers and retains explicit read-only POST routes',()=>{
 for(const route of ['b044-create','b044-cancel','b044-reconcile-execute','tineco-begin','receive','location-move','client-create','users-create','sops-create','part-used-report-create','operation-news','download-center','material-control'])assert.equal(isMutationRequest(route,{action:'check-in'},'POST'),true,route);
 assert.equal(isMutationRequest('operation-news',null,'PATCH'),true);
 for(const route of ['b044-prepare','b044-recover','b044-reconcile','b044-reconcile-diagnose','picking-search','inventory-lookup','tineco-inventory','users-list'])assert.equal(isMutationRequest(route,null,'POST'),false,route);
 assert.equal(isMutationRequest('projects',{action:null},'POST'),true);assert.equal(isMutationRequest('cases',{action:null},'POST'),true);assert.equal(isMutationRequest('projects',{action:null},'GET'),false);assert.equal(isMutationRequest('material-control',{action:'request-status'},'GET'),false);
});

test('guarded Material Control integration mode enables normal domain mutations without authorizing unrelated modules',()=>{const env={FEISHU_DATA_ENVIRONMENT:'production',WORKER_RUNTIME_ENVIRONMENT:'development',MATERIAL_CONTROL_LOCAL_AUTOMATION:'enabled'},actions=['materials','material','material-picture','production-actions','production-action','production-action-integration','production-action-recipe','production-action-automation','production-action-starting-begin','production-action-starting-resume','check-in','check-out','adjustment'];assert.equal(materialControlLocalIntegrationEnabled(env),true);for(const action of actions){const route={action,productionActionId:'PA-000001'};assert.equal(materialControlLocalIntegrationAllowed(env,route),true,action);assert.equal(shouldBlockProductionMutation(request('/api/material-control/test'),env,'material-control',route),false,action);}for(const action of ['controlled-real-test-authorize','controlled-real-test-process','production-automation-event','unknown'])assert.equal(materialControlLocalIntegrationAllowed(env,{action}),false,action);for(const route of ['receive','tineco-begin','b044-create','users-create','operation-news'])assert.equal(shouldBlockProductionMutation(request('/api/unrelated'),env,route,null),true,route);});

test('Material Control integration authorization requires the exact server-side development triple guard',()=>{const allowed={FEISHU_DATA_ENVIRONMENT:'production',WORKER_RUNTIME_ENVIRONMENT:'development',MATERIAL_CONTROL_LOCAL_AUTOMATION:'enabled'};for(const env of [{...allowed,MATERIAL_CONTROL_LOCAL_AUTOMATION:'disabled'},{...allowed,FEISHU_DATA_ENVIRONMENT:'local-test'},{...allowed,WORKER_RUNTIME_ENVIRONMENT:'production'},{...allowed,MATERIAL_CONTROL_LOCAL_AUTOMATION:undefined}]){assert.equal(materialControlLocalIntegrationEnabled(env),false);assert.equal(shouldBlockProductionMutation(request('/api/material-control/materials'),env,'material-control',{action:'materials'}),true);}const browser=request('/api/material-control/materials?MATERIAL_CONTROL_LOCAL_AUTOMATION=enabled');browser.headers.set('X-Material-Control-Local-Automation','enabled');assert.equal(shouldBlockProductionMutation(browser,{FEISHU_DATA_ENVIRONMENT:'production',WORKER_RUNTIME_ENVIRONMENT:'development'},'material-control',{action:'materials'}),true);});
