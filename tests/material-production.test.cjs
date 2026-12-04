const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');

const root=path.resolve(__dirname,'..');
const source=fs.readFileSync(path.join(root,'js/material-production/material-production.js'),'utf8');
const css=fs.readFileSync(path.join(root,'css/material-production.css'),'utf8');
const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
const router=fs.readFileSync(path.join(root,'js/router.js'),'utf8');
const app=fs.readFileSync(path.join(root,'js/app.js'),'utf8');

function moduleApi(){
  const window={crypto:{randomUUID:()=> 'request-test-123'},confirm:()=>true,MkiteStorage:{get:()=>''},MkiteApiClient:{url:value=>value}};
  vm.runInNewContext(source,{window,document:{},Intl,Date,Math,Number,String,Set,Map,structuredClone});
  return window.MkiteMaterialProduction;
}

test('Material / Production is a first-class sidebar route with three separate destinations',()=>{
  assert.match(html,/data-route="material-production"[^>]*>[\s\S]*?Material \/ Production/);
  assert.ok(html.indexOf('data-route="projects"')<html.indexOf('data-route="material-production"'));
  assert.ok(html.indexOf('data-route="material-production"')<html.indexOf('data-route="in-house-tools"'));
  for(const route of ['material-production','material-production/check-in','material-production/check-out','material-production/maintenance'])assert.ok(router.includes(route),route);
  assert.match(app,/activeToolModule=window\.MkiteMaterialProduction/);
  assert.match(app,/activeToolModule\.render\(route\.view\)/);
  const landing=moduleApi().render('material-production');
  assert.equal((landing.match(/class="mp-action /g)||[]).length,3);
  for(const route of ['material-production/check-in','material-production/check-out','material-production/maintenance'])assert.ok(landing.includes(`data-route="${route}"`));
});

test('landing uses the approved background with theme overlays and responsive stacking',()=>{
  assert.match(css,/material-production-bg\.jpeg/);
  assert.match(css,/\.mp-landing::before/);
  assert.match(css,/\.mp-landing::after/);
  assert.match(css,/\[data-theme="dark"\]/);
  assert.match(css,/@media\(max-width:760px\)/);
  assert.match(css,/@media\(prefers-reduced-motion:reduce\)/);
});

test('checkout summary distinguishes complete, missing, and explicit zero costs',()=>{
  const {operationSummary,lineCost}=moduleApi()._test;
  assert.equal(lineCost(3,2.5),7.5);
  assert.deepEqual({...operationSummary([{material:{},quantity:3,unitPriceCad:2.5},{material:{},quantity:2,unitPriceCad:4.8},{material:{},quantity:1,unitPriceCad:5.2}])},{lines:3,totalQuantity:6,costComplete:true,totalCostCad:22.3,missingPrices:0});
  assert.deepEqual({...operationSummary([{material:{},quantity:2,unitPriceCad:0}])},{lines:1,totalQuantity:2,costComplete:true,totalCostCad:0,missingPrices:0});
  assert.deepEqual({...operationSummary([{material:{},quantity:2,unitPriceCad:null}])},{lines:1,totalQuantity:2,costComplete:false,totalCostCad:null,missingPrices:1});
});

test('checkout payload never sends the browser preview price',()=>{
  const {checkoutPayload}=moduleApi()._test;
  const payload=checkoutPayload({requestId:'request-1',actionType:'PRODUCTION USE',actionDate:'2026-11-23',referenceNote:'job',productionAction:{productionActionId:'PA-1'},lines:[{material:{materialSku:'MAT-1'},quantity:'3',unitPriceCad:999}]},'U-1');
  assert.deepEqual({...payload.materials[0]},{materialSku:'MAT-1',quantity:3});
  assert.equal('unitPriceCad' in payload.materials[0],false);
  assert.equal(payload.productionActionId,'PA-1');
});

test('Check In renders quantity-only rows and an operational summary without costing UI',()=>{
  const html=moduleApi().render('material-production/check-in');
  for(const text of ['MATERIAL *','UNIT','QUANTITY *','+ ADD MATERIAL','ACTION TYPE','LINES','TOTAL QUANTITY'])assert.ok(html.includes(text),text);
  for(const text of ['UNIT PRICE (CAD)','LINE COST','TOTAL COST (CAD)','COST INCOMPLETE'])assert.equal(html.includes(text),false,text);
  assert.equal(html.includes('transaction-specific unit prices'),false);
  assert.match(html,/mp-material-line is-checkin/);
});

test('Check In payload is quantity-only and retains the authoritative Operator USER ID',()=>{
  const {checkinPayload,quantitySummary}=moduleApi()._test;
  const payload=checkinPayload({requestId:'request-checkin',actionType:'PURCHASING',actionDate:'2026-11-24',purchaseFrom:'ULINE',referenceNote:'TEST',lines:[{material:{materialSku:'MAT-000001'},quantity:'50',unitPriceCad:999} ]},'U-0001');
  assert.equal(payload.actorUserId,'U-0001');
  assert.deepEqual({...payload.materials[0]},{materialSku:'MAT-000001',quantity:50});
  assert.equal('unitPriceCad' in payload.materials[0],false);
  assert.deepEqual({...quantitySummary([{material:{},quantity:50},{material:{},quantity:20}])},{lines:2,totalQuantity:70});
});

test('Check Out retains read-only master price, line cost, and total cost UI',()=>{
  const api=moduleApi(),html=api.render('material-production/check-out');
  for(const text of ['UNIT PRICE','MASTER','LINE COST','TOTAL COST (CAD)','COST INCOMPLETE'])assert.ok(html.includes(text),text);
  assert.equal(html.includes('CAD · MASTER PREVIEW'),false);
  assert.match(html,/class="mp-unit-price"><span>UNIT PRICE<\/span><small>MASTER<\/small><input readonly/);
  assert.equal(api._test.unitPricePreview(7),'$7.00');
  assert.equal(api._test.unitPricePreview(0),'$0.00');
  assert.equal(api._test.unitPricePreview(null),'');
  assert.equal(api._test.lineCost(3,7),21);
  assert.match(html,/mp-material-line is-checkout/);
  assert.match(css,/\.mp-unit-price\{min-width:0;white-space:normal\}/);
  assert.match(css,/\.mp-unit-price>small\{white-space:normal/);
  assert.match(css,/minmax\(118px,\.82fr\)/);
  assert.match(css,/@media\(max-width:760px\)[\s\S]*\.mp-unit-price\{white-space:normal\}/);
});

test('Material Control contains no deferred average-cost accounting model',()=>{
  assert.doesNotMatch(source,/average (?:unit )?(?:price|cost)|weighted average|fifo|lifo|cost layers?/i);
});

test('Production Action fuzzy search covers ID, client, and name',()=>{
  const items=[{productionActionId:'PA-2',clientId:'TINECO',productionName:'Holiday build'},{productionActionId:'PA-1',clientId:'MKS',productionName:'Mobility run'}];
  const fuzzy=moduleApi()._test.fuzzyActions;
  assert.equal(fuzzy(items,'mobility')[0].productionActionId,'PA-1');
  assert.equal(fuzzy(items,'tineco')[0].productionActionId,'PA-2');
  assert.equal(fuzzy(items,'PA-1')[0].clientId,'MKS');
});

test('recovery messaging truthfully separates prevalidation from post-write reconciliation',()=>{
  const copy=moduleApi()._test.recoveryCopy;
  assert.match(copy({status:'FAILED',mutationStarted:false}),/No inventory changes/);
  assert.match(copy({status:'REQUIRES_RECONCILIATION',mutationStarted:true}),/may already have been applied/);
  assert.doesNotMatch(copy({status:'REQUIRES_RECONCILIATION',mutationStarted:true}),/^No inventory changes/);
  assert.match(source,/material-production\.pending/);
  assert.match(source,/\/api\/material-control\/requests\//);
  assert.match(source,/MATERIAL_RECONCILIATION_REQUIRED/);
});

test('operation UI supports multi-material work, explicit selector commit, and inline production creation',()=>{
  for(const text of ['+ ADD MATERIAL','CANCEL','DONE','+ ADD NEW PRODUCTION','OPERATION SUMMARY','TOTAL COST (CAD)','PRICE NOT SET'])assert.ok(source.includes(text),text);
  assert.match(source,/draft\.lines\.length<50/);
  assert.match(source,/ArrowDown/);
  assert.match(source,/ArrowUp/);
  assert.match(source,/A Material may appear only once/);
});

test('maintenance keeps inventory protected and provides supported master-data actions',()=>{
  for(const text of ['NEW MATERIAL','EDIT MATERIAL','ADJUST INVENTORY','ADD PRODUCTION ACTION','ACTIVE','INACTIVE','REMOVE PICTURE'])assert.ok(source.includes(text),text);
  assert.match(source,/Inventory totals are protected and read-only/);
  assert.match(source,/STALE_MATERIAL_UPDATE/);
  assert.doesNotMatch(source,/DELETE PRODUCTION ACTION/);
  assert.match(source,/method:'DELETE'.*JSON\.stringify\(body\)/);
});

test('missing maintained price is not silently changed to zero',()=>{
  assert.match(source,/data\.unitPriceCad===''\?\{\}:\{unitPriceCad:Number\(data\.unitPriceCad\)\}/);
  assert.doesNotMatch(source,/data\.unitPriceCad===''\?0/);
});

test('Material frontend assets are loaded and source remains isolated from TINECO',()=>{
  assert.match(html,/css\/material-production\.css/);
  assert.match(html,/js\/material-production\/material-production\.js/);
  assert.doesNotMatch(source,/tineco/i);
});


test('dimension helpers convert both directions and build the canonical preview',()=>{
  const {dimensionState,displayNamePreview}=moduleApi()._test;
  assert.deepEqual(JSON.parse(JSON.stringify(dimensionState('IN',{length:'10',width:'2.5',height:'1'}))),{inputUnit:'IN',inches:['10','2.5','1'],centimeters:['25.4','6.35','2.54']});
  assert.deepEqual(JSON.parse(JSON.stringify(dimensionState('CM',{length:'25.4',width:'6.35',height:'2.54'}))),{inputUnit:'CM',inches:['10','2.5','1'],centimeters:['25.4','6.35','2.54']});
  assert.equal(displayNamePreview('Carton',['10','2.5','1']),'10*2.5*1 - Carton');
  assert.equal(displayNamePreview('Carton',['10','','1']),'Carton');
});

test('Material dialog displays IN and CM together with one source and a read-only preview',()=>{
  const dialog=moduleApi()._test.materialDialog({materialSku:'MAT-1',materialName:'Carton',displayName:'10*2.5*1 - Carton',materialCategory:'PACKAGING',unit:'PCS',sizeInputUnit:'CM',lengthIn:10,widthIn:2.5,heightIn:1,lengthCm:25.4,widthCm:6.35,heightCm:2.54,currentQuantity:0});
  assert.equal((dialog.match(/data-dimension-row=/g)||[]).length,2);
  assert.equal((dialog.match(/data-dimension-unit=/g)||[]).length,6);
  assert.match(dialog,/data-dimension-row="CM" aria-current="true"/);
  assert.match(dialog,/data-display-name-preview/);
  assert.match(dialog,/data-clear-size/);
  assert.doesNotMatch(dialog,/name="packingSize"/);
  assert.match(source,/includeDimensions\?\{dimensions:materialDimensionsPayload\(form\)\}:\{\}/);
  assert.match(source,/data-dimension-unit/);
  assert.match(source,/displayName\|\|line\.material\.materialName/);
});

test('dimension controls retain responsive and dark-theme parity',()=>{
  assert.match(css,/\.mp-dimensions/);
  assert.match(css,/\.mp-dimension-row\.is-source/);
  assert.match(css,/\.mp-display-preview/);
  assert.match(css,/@media\(max-width:760px\)[\s\S]*\.mp-dimension-row/);
});

test('Operator selection reuses the USER CLASS directory philosophy and retains structured IDs',()=>{
  const {eligibleOperators,activeOperatorById,operatorMatchesForPicker,operatorInitials,operatorPicker}=moduleApi()._test;
  const users=[
    {userId:'U-0001',displayName:'ALGER',status:'Active',warehouses:['MKS66'],isAdmin:true},
    {userId:'U-0002',displayName:'JUSTIN',status:'Disabled',warehouses:['MKS66']},
    {userId:'U-0003',displayName:'JACK CHEN',status:'Active',warehouses:['MKS66']}
  ];
  assert.deepEqual(JSON.parse(JSON.stringify(eligibleOperators(users,'alger'))).map(user=>user.userId),['U-0001']);
  assert.deepEqual(JSON.parse(JSON.stringify(eligibleOperators(users,'u-0003'))).map(user=>user.userId),['U-0003']);
  assert.deepEqual(JSON.parse(JSON.stringify(eligibleOperators(users,''))).map(user=>user.userId),['U-0001','U-0003']);
  assert.deepEqual(JSON.parse(JSON.stringify(operatorMatchesForPicker(users,'ALGER',{showAll:true}))).map(user=>user.userId),['U-0001','U-0003']);
  assert.deepEqual(JSON.parse(JSON.stringify(operatorMatchesForPicker(users,'jack'))).map(user=>user.userId),['U-0003']);
  assert.equal(activeOperatorById(users,'U-0003').displayName,'JACK CHEN');
  assert.equal(activeOperatorById(users,'U-0002'),null);
  assert.equal(operatorInitials('JACK CHEN','U-0003'),'JC');
  const html=operatorPicker();
  assert.match(html,/OPERATOR \*/);
  assert.match(html,/data-operator-search/);
  assert.match(html,/type="hidden" name="actorUserId" data-actor-user-id/);
  assert.doesNotMatch(html,/OPERATOR USER ID|placeholder="U-/);
});

test('every Material Control mutation surface uses the shared controlled Operator picker',()=>{
  assert.equal((source.match(/\$\{operatorPicker\(\)\}/g)||[]).length,7);
  assert.match(source,/api\('post','\/api\/users\/list',\{\}\)/);
  assert.match(source,/operatorLoad/);
  assert.match(source,/status==='Active'/);
  assert.match(source,/chooseOperator/);
  assert.match(source,/renderOperatorPicker\(picker,\{open:true,showAll:true\}\)/);
  assert.match(source,/data-select-operator/);
  assert.match(source,/is-selected/);
  assert.match(source,/SELECTED/);
  assert.match(source,/Select an Operator from USER CLASS/);
  assert.doesNotMatch(source,/OPERATOR USER ID|placeholder="U-0001"/);
  assert.doesNotMatch(source,/actor=q\('\[data-actor-user-id\]'\)\?\.value\.trim\(\)\|\|window\.MkiteStorage/);
});

test('Create Material progress is indeterminate while atomic work is unknown and determinate after real completions',()=>{
  const {progressPercent,submissionProgressModel}=moduleApi()._test;
  assert.equal(progressPercent(0,2),0);
  assert.equal(progressPercent(1,2),50);
  assert.equal(progressPercent(2,2),100);
  assert.equal(progressPercent(3,2),100);
  assert.equal(submissionProgressModel({completed:1,total:2,state:'PROCESSING'}).percent,50);
  assert.equal(submissionProgressModel({completed:1,total:2,state:'FAILED'}).percent,50);
  assert.equal(submissionProgressModel({completed:1,total:1,state:'SUCCESS'}).percent,100);
  assert.match(source,/create\?\(file\?2:1\)/);
  assert.match(source,/pendingPicture=\{materialSku,actorUserId:actor,file,created:create,completed,total/);
});

test('shared submission progress is checkpoint-based, accessible, clamped, and timer-free',()=>{
  const {submissionProgressModel,submissionProgressMarkup,recoveryProgressModel}=moduleApi()._test;
  assert.equal(submissionProgressModel({completed:-5,total:3}).percent,0);
  assert.equal(submissionProgressModel({completed:2,total:3}).percent,67);
  assert.equal(submissionProgressModel({completed:99,total:3}).percent,100);
  assert.equal(submissionProgressModel({completed:NaN,total:0}).percent,0);
  assert.equal(Number.isFinite(submissionProgressModel({completed:Infinity,total:Infinity}).percent),true);
  assert.match(submissionProgressMarkup(),/role="progressbar"/);
  assert.match(submissionProgressMarkup(),/aria-valuemin="0"[\s\S]*aria-valuemax="100"[\s\S]*aria-valuenow="0"/);
  const progressSource=source.slice(source.indexOf('const progressPercent='),source.indexOf('const createdMaterialSku='));
  assert.doesNotMatch(progressSource,/setInterval|setTimeout/);
  const recovery=recoveryProgressModel({status:'IN_PROGRESS',lines:[{balanceApplied:true,transactionApplied:true},{balanceApplied:true,transactionApplied:false}]},'check-in');
  assert.equal(recovery.percent,92);
  assert.match(recovery.detail,/3 of 4 authoritative line checkpoints/);
  assert.equal(recoveryProgressModel({status:'REQUIRES_RECONCILIATION',lines:[]},'check-out').state,'RECONCILIATION');
});

test('Check In and Check Out use real validation, dispatch, and authoritative completion checkpoints',()=>{
  for(const text of ['CHECKING IN MATERIALS','CHECKING OUT MATERIALS','VALIDATION COMPLETE','REQUEST SUBMITTED','CHECK IN COMPLETE','CHECK OUT COMPLETE'])assert.ok(source.includes(text),text);
  const dispatch=source.indexOf("const request=api('post',`/api/material-control/operations/${draft.kind}`");
  const submitted=source.indexOf("stage:'REQUEST SUBMITTED'",dispatch);
  assert.ok(dispatch>0&&submitted>dispatch);
  assert.match(source,/if\(errors\.length\)[\s\S]*return;\}submissionProgress/);
  assert.match(source,/if\(busy\)return/);
  assert.match(source,/draft\.requestId\|\|=uid\(\)/);
  assert.match(source,/material-production\.pending/);
});

test('Adjustment, Production Action, Material Edit, and pictures share checkpoint progress',()=>{
  assert.match(source,/checkpointMutation\(form,\{operation:'ADJUSTING INVENTORY'/);
  assert.match(source,/checkpointMutation\(form,\{operation:'SAVING PRODUCTION ACTION'/);
  assert.match(source,/operation:'SAVING MATERIAL',completed:1,total,stage:'VALIDATION COMPLETE'/);
  assert.match(source,/operation:'REMOVING MATERIAL PICTURE'/);
  assert.match(css,/\.mp-submission-progress/);
  assert.match(css,/\[data-theme="dark"\] \.mp-submission-progress/);
  assert.match(css,/@media\(max-width:760px\)/);
});

test('Operator picker supports picture fallback, keyboard, Escape, and outside-click behavior',()=>{
  for(const token of ['data-operator-picture','onImageError','ArrowDown','ArrowUp','Escape','onDocumentClick','closeOperatorPickers','is-selected'])assert.ok(source.includes(token),token);
  assert.match(css,/\.mp-operator-picker/);
  assert.match(css,/\.mp-operator-avatar/);
  assert.match(css,/\[data-theme="dark"\][\s\S]*\.mp-operator-control/);
});

test('Create Material extracts the authoritative SKU from both zero and positive opening-balance responses',()=>{
  const {createdMaterialSku}=moduleApi()._test;
  assert.equal(createdMaterialSku({material:{materialSku:'MAT-000001'}}),'MAT-000001');
  assert.equal(createdMaterialSku({status:'COMPLETED',materials:[{materialSku:'MAT-000002'}],transactions:[{transactionId:'MTX-1'}]}),'MAT-000002');
  assert.equal(createdMaterialSku({materialSku:'MAT-000003'}),'MAT-000003');
  assert.equal(createdMaterialSku({materials:[]}), '');
});

test('picture partial success preserves the created SKU and retries only the picture stage',()=>{
  assert.match(source,/pendingPicture=\{materialSku,actorUserId:actor,file,created:create,completed,total/);
  assert.match(source,/MATERIAL CREATED/);
  assert.match(source,/PICTURE UPLOAD FAILED/);
  assert.match(source,/data-retry-picture/);
  assert.match(source,/retryPictureUpload[\s\S]*materials\/\$\{encodeURIComponent\(pendingPicture\.materialSku\)\}\/picture/);
  const retryBody=source.slice(source.indexOf('async function retryPictureUpload'),source.indexOf('async function saveMaterial'));
  assert.doesNotMatch(retryBody,/['"]\/api\/material-control\/materials['"]/);
  assert.doesNotMatch(retryBody,/openingQuantity|Creating Material/);
  assert.match(retryBody,/completed,total/);
  assert.match(retryBody,/completed:total,total/);
  assert.match(source,/if\(partial\)loadMaintenance\(\)/);
});

test('picture failure cannot replay Material create or its Opening Balance transaction',()=>{
  assert.equal((source.match(/api\('post','\/api\/material-control\/materials',payload\)/g)||[]).length,1);
  assert.match(source,/materialSku=create\?createdMaterialSku\(saved\):selectedMaterial\.materialSku/);
  assert.match(source,/api\('post',`\/api\/material-control\/materials\/\$\{encodeURIComponent\(materialSku\)\}\/picture`/);
  assert.doesNotMatch(source,/encodeURIComponent\(data\.materialName\)|encodeURIComponent\(data\.displayName\)/);
  assert.match(source,/actorUserId:pendingPicture\.actorUserId/);
});

test('Production Action automation UI shows readiness while excluding Starting Point controls',()=>{
  const api=moduleApi()._test,item={productionActionId:'PA-000001',productionName:'TINECO TOB'},data={state:'READY_FOR_SYNC',configuration:{caseSensitive:true,awaitingMinutes:5},startingPoint:{status:'NOT_ESTABLISHED'}},markup=api.automationDialog(item,data,{items:[]});
  for(const text of ['AUTOMATIC MATERIAL CHECK OUT','CONFIGURATION','READY','AUTOMATION','OFF','PRODUCTION SOURCE','MATERIAL CONSUMPTION RECIPE','Production automation is currently disabled.','TURN ON PRODUCTION AUTOMATION'])assert.ok(markup.includes(text),text);
  assert.match(markup,/data-automation-toggle/);
  assert.match(markup,/data-inventory-confirm/);
  assert.match(markup,/data-activation-confirm-submit disabled/);
  for(const text of ['SYNC STARTING POINT','ESTABLISH STARTING POINT','SCANNED','BASELINED','PREVIEW — READ ONLY'])assert.ok(!markup.includes(text),text);
  assert.match(markup,/STARTING POINT[\s\S]*Not established[\s\S]*WAIT TIME[\s\S]*5 MIN/);
  assert.doesNotMatch(markup,/HISTORICAL INVENTORY RECONSTRUCTION/);
});

test('enabled valid automation renders Configuration READY and runtime ON independently',()=>{const api=moduleApi()._test,item={productionActionId:'PA-000005',productionName:'TINECO TOB'},ready=api.automationDialog(item,{state:'ON',configuration:{enabled:true},automation:{automationEnabled:true},startingPoint:{status:'ESTABLISHED'}},{items:[]}),invalid=api.automationDialog(item,{state:'CONFIGURATION_INCOMPLETE',configuration:{enabled:true},automation:{automationEnabled:true},startingPoint:{status:'ESTABLISHED'}},{items:[]});assert.match(ready,/CONFIGURATION[\s\S]*READY[\s\S]*AUTOMATION[\s\S]*ON/);assert.doesNotMatch(ready,/NEEDS ATTENTION/);assert.match(invalid,/CONFIGURATION[\s\S]*NEEDS ATTENTION[\s\S]*AUTOMATION[\s\S]*ON/);});

test('automation activation confirmation is compact, labeled, responsive, and transitions to real request progress',()=>{
  const api=moduleApi()._test,markup=api.automationDialog({productionActionId:'PA-000001',productionName:'TINECO TOB'},{state:'READY_FOR_SYNC',configuration:{},startingPoint:{}},{items:[{materialSku:'MAT-000002',usagePerProductionUnit:1,unitSnapshot:'PCS',status:'ACTIVE'}]});
  assert.match(markup,/mp-activation-confirm/);
  assert.match(markup,/Existing production quantities will not consume Material inventory/);
  assert.match(markup,/MAT-000002[\s\S]*1 PCS per production unit/);
  assert.match(markup,/mp-activation-ack[\s\S]*data-inventory-confirm[\s\S]*only relevant production changes after activation/);
  assert.match(markup,/mp-activation-actions[\s\S]*CANCEL[\s\S]*TURN ON AUTOMATION/);
  assert.match(css,/\.mp-activation-confirm\{[^}]*max-width:760px[^}]*overflow:hidden/);
  assert.match(css,/\.mp-activation-ack\{[^}]*grid-template-columns:auto minmax\(0,1fr\)/);
  assert.match(css,/@media\(max-width:420px\)[\s\S]*\.mp-activation-actions\{flex-direction:column/);
  assert.match(source,/activation:\{status:'ACTIVATING',stage:'VALIDATING_CONFIGURATION'/);
  assert.match(source,/const requestId=uid\(\)[\s\S]*requestId,actorUserId,inventoryConfirmed:true/);
  assert.doesNotMatch(source,/setInterval\([^)]*activation|setTimeout\([^)]*activation/i);
});

test('normal Production Action UI does not expose controlled real-Lark engineering actions',()=>{const api=moduleApi()._test,item={productionActionId:'PA-000001',productionName:'TINECO TOB'},data={state:'READY_FOR_SYNC',configuration:{},startingPoint:{status:'NOT_ESTABLISHED'},infrastructure:{controlledRealTestMode:true}},markup=api.automationDialog(item,data,{items:[]});for(const text of ['CONTROLLED REAL LARK TEST','CAPTURE SOURCE BOUNDARY','FIND NEW RECORD','AUTHORIZE ONE RECORD','CHECK / PROCESS WHEN DUE'])assert.ok(!markup.includes(text),text);assert.doesNotMatch(source,/data-controlled-(capture|find|authorize|process)/);assert.doesNotMatch(source,/localMutationAuthorized\s*=\s*true/);});

test('failed activation remains visible with a truthful safe reconciliation message',()=>{const api=moduleApi()._test,markup=api.automationDialog({productionActionId:'PA-000004',productionName:'26IN'},{state:'READY_FOR_SYNC',configuration:{},automation:{automationEnabled:false,activation:{status:'REQUIRES_RECONCILIATION',stage:'ATTENTION_REQUIRED',safeErrorCode:'STARTING_POINT_FINAL_COUNT_MISMATCH'}},startingPoint:{status:'REQUIRES_RECONCILIATION',safeErrorCode:'STARTING_POINT_FINAL_COUNT_MISMATCH'}},{items:[]});for(const text of ['ACTIVATION FAILED','ATTENTION REQUIRED','Historical starting-point data requires reconciliation.'])assert.ok(markup.includes(text),text);assert.doesNotMatch(markup,/AUTOMATION ON/);});

test('Maintenance remove confirmations identify the record, require an operator, and warn before deletion',()=>{const api=moduleApi()._test,material=api.removeDialog('material',{materialSku:'MAT-1',materialName:'Box',displayName:'10*10*10 - Box'}),action=api.removeDialog('action',{productionActionId:'PA-1',clientId:'TINECO',productionName:'TOB'});for(const text of ['Remove Material?','MAT-1','10*10*10 - Box','This permanently removes the Material master record.','REMOVE MATERIAL'])assert.ok(material.includes(text),text);for(const text of ['Remove Production Action?','PA-1','TINECO','TOB','This permanently removes the Production Action.','REMOVE PRODUCTION ACTION'])assert.ok(action.includes(text),text);assert.match(material,/data-operator-picker/);assert.match(action,/data-operator-picker/);assert.match(source,/data-remove-material/);assert.match(source,/data-remove-action/);assert.match(source,/data-dialog-close>CANCEL/);});

test('Maintenance removal is Worker-routed and refreshes only after success',()=>{assert.match(source,/api\('delete',kind==='material'/);assert.match(source,/await loadMaintenance\(\);form\.closest\('dialog'\)\.close\(\)/);assert.match(source,/catch\(error\)\{status\.textContent=error\.message;/);assert.doesNotMatch(source,/location\.reload/);});

test('maintenance tab indicator follows the selected tab state',()=>{const {maintenanceTabs}=moduleApi()._test,materials=maintenanceTabs('materials'),actions=maintenanceTabs('actions');assert.match(materials,/aria-selected="true" data-maintenance-tab="materials"/);assert.match(materials,/aria-selected="false" data-maintenance-tab="actions"/);assert.match(actions,/aria-selected="false" data-maintenance-tab="materials"/);assert.match(actions,/aria-selected="true" data-maintenance-tab="actions"/);assert.match(css,/\.mp-tabs button\[aria-selected="true"\][^{]*\{[^}]*border-color:var\(--mp-green\)/);assert.match(source,/selectMaintenanceTab\(target\.dataset\.maintenanceTab\)/);});

test('returning to Materials reloads authoritative maintenance data',()=>{assert.match(source,/if\(tab==='materials'\)[\s\S]*?await loadMaintenance\(\)/);assert.match(source,/Refreshing authoritative Materials/);assert.match(source,/api\('get','\/api\/material-control\/materials\?limit=200'\)/);});

test('Starting Point backend remains referenced for diagnostics but normal UI has no activation workflow',()=>{assert.match(source,/data\.startingPoint\?\.status/);assert.doesNotMatch(source,/data-starting-(preview|establish|resume|confirm)/);assert.doesNotMatch(source,/starting-point\/(?:resume|status|preview)/);});

test('recipe preview uses real quantity multiplication and authoritative material selection labels',()=>{
  const api=moduleApi()._test,preview=api.recipePreview(25,[{materialSku:'MAT-A',usagePerProductionUnit:1,status:'ACTIVE'},{materialSku:'MAT-B',usagePerProductionUnit:2,status:'ACTIVE'},{materialSku:'MAT-C',usagePerProductionUnit:3,status:'INACTIVE'}]);
  assert.deepEqual(JSON.parse(JSON.stringify(preview.map(x=>[x.materialSku,x.quantity]))),[['MAT-A',25],['MAT-B',50]]);
  assert.match(source,/displayName\|\|m\.materialName/);
  assert.match(source,/data-recipe-material/);
  assert.match(source,/data-recipe-unit/);
});

test('automation saves use Worker endpoints and truthful shared progress without operational activation',()=>{
  for(const path of ['/integration','/recipe','/match-preview'])assert.ok(source.includes(path),path);
  for(const stage of ['SAVING SOURCE CONFIGURATION','VERIFYING SAVED CONFIGURATION','SOURCE CONFIGURATION SAVED','SAVING MATERIAL RECIPE','AUTHORITATIVE RECIPE SAVED'])assert.ok(source.includes(stage),stage);
  assert.match(source,/Automation state was not changed/);
  assert.doesNotMatch(source,/api\([^)]*sync-start/);
});

test('Production Action table shows compact AUTO MATERIAL state while preserving identity fields',()=>{
  for(const text of ['AUTO MATERIAL','Production Action ID','Client ID','Production Name','Created By','AUTOMATION'])assert.ok(source.includes(text),text);
  assert.match(css,/\.mp-sync-state/);
  assert.match(css,/\[data-theme="dark"\] \.mp-auto-section/);
  assert.match(css,/@media\(max-width:760px\)[\s\S]*\.mp-recipe-row/);
});

test('automation readiness shows callback ownership and pending queue without exposing secrets',()=>{const markup=moduleApi()._test.automationDialog({productionActionId:'PA-1',productionName:'Test'},{configuration:{},startingPoint:{status:'ESTABLISHED'},infrastructure:{callbackOwner:'LOCAL DEVELOPMENT',readiness:{status:'READY'},pendingWaitCount:3,lastEvent:{sourceRecordId:'rec-safe'}}},{items:[]});for(const text of ['CALLBACK OWNER','LOCAL DEVELOPMENT','LOCAL READINESS','READY','PENDING WAITS','3','LATEST CALLBACK','RECEIVED'])assert.ok(markup.includes(text),text);for(const secret of ['FEISHU_EVENT_ENCRYPT_KEY','FEISHU_EVENT_VERIFICATION_TOKEN'])assert.ok(!markup.includes(secret));});

test('automation editor uses a viewport-scale modal with a dedicated scroll body',()=>{
  const markup=moduleApi()._test.automationDialog({productionActionId:'PA-1',productionName:'Test'},{configuration:{},startingPoint:{}},{items:[]});
  assert.match(markup,/mp-automation-editor/);
  assert.match(markup,/mp-automation-body/);
  assert.match(markup,/data-automation-body/);
  assert.match(source,/classList\.add\('mp-automation-dialog'\)/);
  assert.match(source,/classList\.remove\('mp-automation-dialog'\)/);
  assert.match(css,/\.mp-dialog\.mp-automation-dialog\{width:min\(1100px,calc\(100vw - 48px\)\)/);
  assert.match(css,/max-height:calc\(100dvh - 40px\)/);
  assert.match(css,/\.mp-automation-body\{[^}]*overflow-y:auto/);
  assert.match(css,/\.mp-automation-dialog \.mp-automation-editor>header\{[^}]*flex:0 0 auto/);
});

test('automation source and recipe controls shrink and wrap without horizontal clipping',()=>{
  assert.match(css,/\.mp-automation-dialog \.mp-auto-grid input[^}]*box-sizing:border-box/);
  assert.match(css,/\.mp-automation-dialog \.mp-auto-actions\{[^}]*flex-wrap:wrap/);
  assert.match(css,/@media\(max-width:900px\)[\s\S]*?mp-auto-grid\{grid-template-columns:1fr/);
  assert.match(css,/@media\(max-width:760px\)[\s\S]*\.mp-automation-dialog \.mp-recipe-row\{grid-template-columns:1fr/);
});

test('automation source uses Lark Hook Up and authoritative compatible selectors',()=>{const api=moduleApi()._test,data={state:'SYNC_OFF',configuration:{matchMode:'EXACT'},startingPoint:{status:'NOT_ESTABLISHED'},sourceDiscovery:{source:{baseId:'App',tableId:'tblA',tableName:'Production',recordCount:142},fields:[{id:'p',name:'【项目】',type:21,projectCompatible:true,quantityCompatible:false},{id:'q',name:'【数量】',type:2,projectCompatible:false,quantityCompatible:true}]}};const markup=api.automationDialog({productionActionId:'PA-1',productionName:'Test'},data,{items:[]});for(const text of ['LARK TABLE LINK','HOOK UP SUCCESSFUL','SELECT FIELDS & MATCHING','【项目】','【数量】','EXACT MATCH','SAVE SOURCE CONFIGURATION'])assert.ok(markup.includes(text),text);assert.ok(markup.includes('data-field-type="21"'));assert.ok(markup.includes('data-field-type="2"'));assert.doesNotMatch(markup,/Source Base<input|Source Table<input|Project Field<input/);});

test('saved automation configuration rehydrates authoritative names without the original URL',()=>{const data={state:'READY_FOR_SYNC',configuration:{sourceBaseId:'App',sourceTableId:'tblA',projectFieldId:'p',quantityFieldId:'q',matchMode:'CONTAINS',matchString:'Tineco TOB',caseSensitive:true,awaitingMinutes:5},startingPoint:{status:'NOT_ESTABLISHED'},infrastructure:{eventReceiver:'READY',eventSubscription:'OFF',reconciliationHandler:'READY',scheduledReconciliation:'OFF',serverGateEnabled:false},sourceDiscovery:{source:{baseId:'App',tableId:'tblA',tableName:'TORONTO - 项目产能记录',recordCount:142},fields:[{id:'p',name:'【项目】',type:21,projectCompatible:true},{id:'q',name:'【翻新成功数量-B级别】',type:2,quantityCompatible:true}]}};const markup=moduleApi()._test.automationDialog({productionActionId:'PA-000001',productionName:'TINECO TOB'},data,{items:[]});for(const text of ['CONNECTED SOURCE','SAVED CONFIGURATION','TORONTO - 项目产能记录','【项目】','【翻新成功数量-B级别】','Tineco TOB','5 MIN','AUTOMATION READINESS','CONFIGURATION','READY','AUTOMATION','OFF','STARTING POINT','Not established'])assert.ok(markup.includes(text),text);assert.match(markup,/data-hook-step hidden/);assert.match(markup,/value="p"[^>]* selected/);assert.match(markup,/value="q"[^>]* selected/);});

test('changed saved field contract shows invalid and never silently selects a lookalike',()=>{const data={configuration:{sourceBaseId:'App',sourceTableId:'tblA',projectFieldId:'old',quantityFieldId:'q'},startingPoint:{},sourceDiscovery:{source:{baseId:'App',tableId:'tblA',tableName:'Production'},fields:[{id:'new',name:'【项目】',type:21,projectCompatible:true},{id:'q',name:'Quantity',type:2,quantityCompatible:true}]}};const markup=moduleApi()._test.automationDialog({productionActionId:'PA-1',productionName:'Test'},data,{items:[]});assert.ok(markup.includes('CONFIGURATION INVALID'));assert.doesNotMatch(markup,/value="new"[^>]* selected/);});

test('source configuration progress is checkpoint-derived and requires authoritative readback',()=>{
  const api=moduleApi()._test;
  assert.deepEqual(JSON.parse(JSON.stringify(['READY','SAVING','VERIFYING','SUCCESS','FAILED'].map(phase=>{const model=api.operatorMutationProgress('source',phase);return[model.stage,model.percent,model.state];}))),[
    ['READY',0,'PROCESSING'],['SAVING SOURCE CONFIGURATION',35,'PROCESSING'],['VERIFYING SAVED CONFIGURATION',75,'PROCESSING'],['SOURCE CONFIGURATION SAVED',100,'SUCCESS'],['ATTENTION REQUIRED',75,'FAILED']
  ]);
  const expected={sourceBaseId:'App',sourceTableId:'tblA',projectFieldId:'p',quantityFieldId:'q',matchMode:'CONTAINS',matchString:'Tineco TOB',caseSensitive:true,awaitingMinutes:1};
  assert.equal(api.integrationConfigurationMatches(expected,{...expected}),true);
  assert.equal(api.integrationConfigurationMatches(expected,{...expected,awaitingMinutes:5}),false);
  assert.match(source,/await api\('put',[\s\S]*?updateOperatorMutationProgress\(host,'source','VERIFYING'[\s\S]*?await api\('get',[\s\S]*?integrationConfigurationMatches/);
  assert.doesNotMatch(source,/saveIntegration[\s\S]{0,1800}setTimeout/);
});

test('saved summary stays authoritative while source draft and mutation progress remain separate',()=>{
  const api=moduleApi()._test,base={state:'READY_FOR_SYNC',configuration:{sourceBaseId:'App',sourceTableId:'tblA',projectFieldId:'p',quantityFieldId:'q',matchMode:'CONTAINS',matchString:'Tineco TOB',caseSensitive:true,awaitingMinutes:5},sourceDiscovery:{source:{baseId:'App',tableId:'tblA',tableName:'Production'},fields:[{id:'p',name:'Project',projectCompatible:true},{id:'q',name:'Quantity',quantityCompatible:true}]},operatorMutations:{source:{phase:'VERIFYING',detail:'Reading back'}}};
  const before=api.automationDialog({productionActionId:'PA-1',productionName:'Test'},base,{items:[]});
  assert.match(before,/AWAITING TIME<\/dt><dd>5 MIN/);
  assert.match(before,/VERIFYING SAVED CONFIGURATION/);
  assert.match(before,/data-save-integration disabled/);
  const after=api.automationDialog({productionActionId:'PA-1',productionName:'Test'},{...base,configuration:{...base.configuration,awaitingMinutes:1},operatorMutations:{source:{phase:'SUCCESS',detail:'Verified'}}},{items:[]});
  assert.match(after,/AWAITING TIME<\/dt><dd>1 MIN/);
  assert.match(after,/SOURCE CONFIGURATION SAVED/);
});

test('automation OFF progress stays ON until authoritative verification succeeds',()=>{
  const api=moduleApi()._test;
  assert.deepEqual(JSON.parse(JSON.stringify(['SAVING','VERIFYING','SUCCESS','FAILED'].map(phase=>{const model=api.operatorMutationProgress('off',phase);return[model.stage,model.percent,model.state];}))),[
    ['TURNING OFF AUTOMATION',35,'PROCESSING'],['VERIFYING AUTOMATION OFF',75,'PROCESSING'],['AUTOMATION OFF',100,'SUCCESS'],['ATTENTION REQUIRED',75,'FAILED']
  ]);
  const verifying=api.automationDialog({productionActionId:'PA-1',productionName:'Test'},{configuration:{},automation:{automationEnabled:true},operatorMutations:{off:{phase:'VERIFYING',detail:'Readback'}}},{items:[]});
  assert.match(verifying,/aria-pressed="true" disabled/);
  assert.match(verifying,/>ON<\/button>/);
  assert.match(verifying,/VERIFYING AUTOMATION OFF/);
  assert.match(source,/await api\('delete',[\s\S]*?updateOperatorMutationProgress\(host,'off','VERIFYING'[\s\S]*?await api\('get',[\s\S]*?automationEnabled!==false/);
  assert.doesNotMatch(source,/deactivateAutomation[\s\S]{0,1800}setTimeout/);
  assert.match(source,/deactivateAutomation\(host\)[\s\S]*?if\(!actorUserId\)[\s\S]*?scrollIntoView[\s\S]*?focus\(\)[\s\S]*?window\.confirm/);
  assert.doesNotMatch(source,/confirmed\?\.checked&&user\.userId/);
});

test('terminal operator mutation failures replace active wording and remain retryable below 100%',()=>{
  const api=moduleApi()._test,sourceFailure=api.operatorMutationProgress('source','FAILED','Guard rejected the request.'),offFailure=api.operatorMutationProgress('off','FAILED','Readback failed.');
  assert.equal(sourceFailure.operation,'SOURCE CONFIGURATION SAVE FAILED');
  assert.equal(offFailure.operation,'AUTOMATION OFF FAILED');
  for(const model of [sourceFailure,offFailure]){assert.equal(model.stage,'ATTENTION REQUIRED');assert.equal(model.percent,75);assert.equal(model.state,'FAILED');assert.doesNotMatch(model.operation,/^SAVING|^TURNING/);}
  const markup=api.automationDialog({productionActionId:'PA-1',productionName:'Test'},{configuration:{},automation:{automationEnabled:true},operatorMutations:{off:{phase:'FAILED',detail:'Readback failed.'},source:{phase:'FAILED',detail:'Save failed.'}}},{items:[]});
  assert.match(markup,/SOURCE CONFIGURATION SAVE FAILED/);
  assert.match(markup,/AUTOMATION OFF FAILED/);
  assert.doesNotMatch(markup,/data-save-integration disabled/);
  assert.doesNotMatch(markup,/aria-pressed="true" disabled/);
});

test('Material lifecycle UI distinguishes operational status from stock status and preserves action order',()=>{
  const api=moduleApi()._test,active=api.lifecycleDialog({materialSku:'MAT-A',materialName:'Box',displayName:'10*10*10 - Box',currentQuantity:40,unit:'PCS',status:'ACTIVE'},'INACTIVE'),inactive=api.lifecycleDialog({materialSku:'MAT-A',materialName:'Box',currentQuantity:40,unit:'PCS',status:'INACTIVE'},'ACTIVE');
  for(const text of ['Deactivate Material?','MAT-A','10*10*10 - Box','40 PCS','DEACTIVATE MATERIAL','remain in historical records'])assert.ok(active.includes(text),text);
  for(const text of ['Reactivate Material?','REACTIVATE MATERIAL','available for operational use again'])assert.ok(inactive.includes(text),text);
  assert.match(source,/EDIT[\s\S]*ADJUST INVENTORY[\s\S]*DEACTIVATE[\s\S]*REMOVE/);
  assert.match(source,/ALL MATERIALS[\s\S]*ACTIVE[\s\S]*INACTIVE/);
  assert.match(source,/mp-lifecycle is-/);
  assert.match(css,/\.mp-lifecycle\.is-active/);
  assert.match(css,/\.mp-lifecycle\.is-inactive/);
});

test('new operations and recipe choices use ACTIVE Materials while Maintenance retains all lifecycle states',()=>{
  assert.match(source,/materials\?status=ACTIVE&limit=200/);
  assert.match(source,/materials\.filter\(m=>m\.status==='ACTIVE'\)\.map/);
  assert.match(source,/loadMaintenance[\s\S]*materials\?limit=200/);
  assert.match(source,/data-lifecycle-filter/);
  assert.match(source,/a\.status==='ACTIVE'\?0:1/);
});

test('Material lifecycle submission uses the authoritative Worker route and selected USER CLASS identity',()=>{
  assert.match(source,/api\/material-control\/materials\/\$\{encodeURIComponent\(sku\)\}\/lifecycle/);
  assert.match(source,/actorUserId:actor,status:targetStatus,expectedStatus/);
  assert.match(source,/Select an Operator from USER CLASS/);
  assert.doesNotMatch(source,/localStorage[^\n]*status|stockStatus\s*=\s*targetStatus/);
});
