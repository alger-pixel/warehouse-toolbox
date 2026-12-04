import {createStartingPointEstablishmentWorkflow} from './starting-point-establishment.js';
import {previewStartingPoint} from './production-automation-runtime.js';
import {SOURCE_CONTRACT,isHistoricalSourceExclusion,isSourceGloballyProcessed} from './production-result-automation.js';

export const MATERIAL_LOCAL_TEST_PA_ID='PA-LOCAL-M43B3';
export const MATERIAL_LOCAL_TEST_MATERIAL_ID='MAT-LOCAL-TEST-001';
export const isMaterialControlLocalTestMode=env=>env?.MATERIAL_CONTROL_LOCAL_TEST_DATA==='enabled'&&env?.FEISHU_DATA_ENVIRONMENT==='local-test'&&env?.WORKER_RUNTIME_ENVIRONMENT==='development';
const quantities=Object.freeze([...Array(6).fill(0),...Array(49).fill(31),5,...Array(88).fill(1)]);
const sourceRecords=()=>quantities.map((quantity,index)=>({record_id:`local-source-${String(index+1).padStart(3,'0')}`,created_time:1700000000000+index,last_modified_time:1700000000000+index,fields:{'【项目】':[{text:'Tineco TOB',text_arr:['Tineco TOB']}],'【翻新成功数量-B级别】':quantity}}));
const configuration=()=>({productionActionId:MATERIAL_LOCAL_TEST_PA_ID,sourceBaseId:SOURCE_CONTRACT.baseId,sourceTableId:SOURCE_CONTRACT.tableId,projectFieldId:SOURCE_CONTRACT.project.id,quantityFieldId:SOURCE_CONTRACT.quantity.id,matchString:'Tineco TOB',matchMode:'CONTAINS',caseSensitive:true,awaitingMinutes:5,recipe:[{materialSku:MATERIAL_LOCAL_TEST_MATERIAL_ID,usagePerProductionUnit:1,unitSnapshot:'PCS',status:'ACTIVE'}]});
const material=()=>({materialSku:MATERIAL_LOCAL_TEST_MATERIAL_ID,materialName:'LOCAL TEST MATERIAL',displayName:'10×10×10 - LOCAL TEST MATERIAL',materialCategory:'PRODUCTION SUPPLY',unit:'PCS',currentQuantity:140,minimumStock:50,stockStatus:'NORMAL',unitPriceCad:5.5,currentLocation:'LOCAL TEST ONLY',productionUsage:0,totalCheckIn:140,totalDisposal:0,netAdjustment:0,hasPicture:false});
const action=()=>({productionActionId:MATERIAL_LOCAL_TEST_PA_ID,clientId:'LOCAL-TEST',productionName:'LOCAL TEST — TINECO TOB',status:'ACTIVE',createdBy:'LOCAL TEST FIXTURE',automationState:'READY',automation:{enabled:false,status:'ACTIVE'}});
const integration=()=>({productionActionId:MATERIAL_LOCAL_TEST_PA_ID,configuration:{enabled:false,status:'ACTIVE',sourceBaseId:SOURCE_CONTRACT.baseId,sourceTableId:SOURCE_CONTRACT.tableId,projectFieldId:SOURCE_CONTRACT.project.id,quantityFieldId:SOURCE_CONTRACT.quantity.id,matchString:'Tineco TOB',matchMode:'CONTAINS',caseSensitive:true,awaitingMinutes:5},sourceContract:{project:SOURCE_CONTRACT.project,quantity:SOURCE_CONTRACT.quantity},recipeCount:1,operationalSyncAvailable:false,state:'READY_FOR_SYNC',startingPoint:{status:'NOT_ESTABLISHED',message:'LOCAL TEST fixture ready. Operational Sync remains OFF.'},localTest:true});

export function createMaterialControlLocalTestService(){
  const rows=sourceRecords();
  return{
    actor:async userId=>{if(userId!=='U-LOCAL-TEST')throw Object.assign(Error('Select the LOCAL TEST operator.'),{code:'INVALID_ACTOR',status:400});return{userId,displayName:'LOCAL TEST OPERATOR'};},
    listMaterials:async()=>({items:[material()],hasMore:false,pageToken:''}),
    listActions:async()=>({items:[action()],hasMore:false,pageToken:''}),
    material:async id=>({value:id===MATERIAL_LOCAL_TEST_MATERIAL_ID?material():null}),
    productionAction:async id=>({value:id===MATERIAL_LOCAL_TEST_PA_ID?action():null}),
    integration:async id=>{if(id!==MATERIAL_LOCAL_TEST_PA_ID)throw Error('LOCAL_TEST_ACTION_NOT_FOUND');return integration();},
    recipe:async()=>({productionActionId:MATERIAL_LOCAL_TEST_PA_ID,items:configuration().recipe}),
    startingPointPreview:async()=>{const result=await previewStartingPoint({records:rows,action:{enabled:true,status:'ACTIVE',matchString:'Tineco TOB',matchMode:'CONTAINS',caseSensitive:true}});return{...result,productionActionId:MATERIAL_LOCAL_TEST_PA_ID,source:{baseId:SOURCE_CONTRACT.baseId,tableId:SOURCE_CONTRACT.tableId,tableName:'LOCAL TEST — 144 SYNTHETIC RECORDS'},match:{mode:'CONTAINS',string:'Tineco TOB',caseSensitive:true},duplicateIdentityCount:0,startingPointEstablished:false,serverGateEnabled:false,localTest:true};},
    automationStatus:async()=>({serverGateEnabled:false,eventReceiver:'LOCAL TEST — DISABLED',eventSubscription:'CONFIGURED',reconciliationHandler:'LOCAL TEST — DISABLED',scheduledReconciliation:'OFF',cronActive:false,syncStartingPoint:'NOT ESTABLISHED',productionActions:{ready:1,on:0},liveActivationAvailable:false,localTest:true}),
    hookUpSource:async()=>({source:{baseId:SOURCE_CONTRACT.baseId,tableId:SOURCE_CONTRACT.tableId,tableName:'LOCAL TEST — 144 SYNTHETIC RECORDS',recordCount:144,viewId:''},fields:[{id:SOURCE_CONTRACT.project.id,name:SOURCE_CONTRACT.project.name,type:SOURCE_CONTRACT.project.type,projectCompatible:true,quantityCompatible:false},{id:SOURCE_CONTRACT.quantity.id,name:SOURCE_CONTRACT.quantity.name,type:SOURCE_CONTRACT.quantity.type,projectCompatible:false,quantityCompatible:true}],localTest:true}),
    history:async()=>({items:[],hasMore:false,pageToken:''})
  };
}

export function createMaterialControlLocalTestOverlay(authoritative){
  const local=createMaterialControlLocalTestService();
  const isLocal=id=>id===MATERIAL_LOCAL_TEST_PA_ID;
  return{
    ...authoritative,
    actor:userId=>userId==='U-LOCAL-TEST'?local.actor(userId):authoritative.actor(userId),
    listMaterials:query=>authoritative.listMaterials(query),
    async listActions(query){
      const result=await authoritative.listActions(query),items=[...(result.items||[])];
      if(!items.some(item=>isLocal(item.productionActionId)))items.push(action());
      return{...result,items};
    },
    material:id=>id===MATERIAL_LOCAL_TEST_MATERIAL_ID?local.material(id):authoritative.material(id),
    productionAction:id=>isLocal(id)?local.productionAction(id):authoritative.productionAction(id),
    integration:id=>isLocal(id)?local.integration(id):authoritative.integration(id),
    recipe:id=>isLocal(id)?local.recipe(id):authoritative.recipe(id),
    startingPointPreview:id=>isLocal(id)?local.startingPointPreview(id):authoritative.startingPointPreview(id),
    async automationStatus(){return{...(await authoritative.automationStatus()),localTest:true};},
    hookUpSource:input=>isLocal(input?.productionActionId)?local.hookUpSource(input):authoritative.hookUpSource(input)
  };
}

export function createMaterialStartingPointLocalWorkflow(storage){
  const rows=sourceRecords(),ledger={
    get:key=>storage.get(`material-local-ledger:${key}`),
    put:(key,value)=>storage.put(`material-local-ledger:${key}`,value),
    async putBoundary(entries){for(const entry of entries){const key=`material-local-ledger:${entry.key}`,saved=await storage.get(key);if(!isHistoricalSourceExclusion(saved)&&!isSourceGloballyProcessed(saved))await storage.put(key,entry.state);}return{written:entries.length};},
    async verifyBoundary(entries){let verified=0,historical=0,processed=0,unsafe=0;for(const entry of entries){const saved=await storage.get(`material-local-ledger:${entry.key}`);if(isHistoricalSourceExclusion(saved)){verified++;historical++;}else if(isSourceGloballyProcessed(saved)){verified++;processed++;}else unsafe++;}return{verified,historical,processed,unsafe};}
  };
  return createStartingPointEstablishmentWorkflow({storage,pageSize:40,loadConfiguration:async id=>{if(id!==MATERIAL_LOCAL_TEST_PA_ID)throw Error('LOCAL_TEST_ACTION_NOT_FOUND');return configuration();},listSourcePage:async({pageToken,pageSize})=>{const offset=Number(pageToken||0),items=rows.slice(offset,offset+pageSize),next=offset+items.length;return{items,hasMore:next<rows.length,pageToken:next<rows.length?String(next):''};},ledger});
}

export function materialLocalTestOperator(){return{userId:'U-LOCAL-TEST',displayName:'LOCAL TEST OPERATOR',status:'Active',isAdmin:true,warehouses:['LOCAL TEST'],hasUserPic:false,pictureUrl:''};}
