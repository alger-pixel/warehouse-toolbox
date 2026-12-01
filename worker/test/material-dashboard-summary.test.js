import test from 'node:test';
import assert from 'node:assert/strict';
import {inventorySeverity,materialDashboardSummary} from '../src/modules/material-control/material-dashboard-summary.js';
import {createMaterialControlService} from '../src/modules/material-control/material-control-service.js';
import {materialControlRouteFor} from '../src/modules/material-control/material-control-controller.js';

test('inventory severity implements every exact Minimum Stock boundary safely',()=>{
  const status=(current,minimum)=>inventorySeverity(current,minimum).stockSeverity,pressure=(current,minimum)=>inventorySeverity(current,minimum).stockPressure;
  assert.equal(status(100,35),'NORMAL');
  assert.equal(status(100,35.01),'WATCH');
  assert.equal(status(100,50),'WATCH');
  assert.equal(status(100,50.01),'LOW');
  assert.equal(status(100,75),'LOW');
  assert.equal(status(100,75.01),'CRITICAL');
  assert.equal(status(100,99.99),'CRITICAL');
  assert.equal(status(100,100),'MINIMUM REACHED');
  assert.equal(status(100,125),'MINIMUM REACHED');
  assert.equal(status(0,100),'OUT');
  assert.equal(status(-1,100),'OUT');
  assert.equal(status(10,null),'NOT SET');
  assert.equal(status(10,0),'NOT SET');
  assert.equal(status(10,'invalid'),'NOT SET');
  assert.equal(pressure(200,50),.25);
  assert.equal(pressure(100,50),.5);
  assert.equal(pressure(0,50),null);
});

test('dashboard summary retains the complete rolling 30 Toronto-date production-use window',()=>{
  const generatedAt=Date.parse('2026-11-30T05:30:00Z');
  const transactions=[
    {transactionId:'T1',actionDate:'2026-11-01T04:00:00Z',action:'CHECK OUT',actionType:'PRODUCTION USE',materialSku:'M1'},
    {transactionId:'T2',actionDate:'2026-11-29T15:00:00Z',action:'CHECK OUT',actionType:'PRODUCTION USE',productionActionId:'PA1',productionAction:'Build',clientId:'C1',materialSku:'M1',materialName:'One',quantity:2,unit:'PCS'},
    {transactionId:'T3',actionDate:'2026-11-30T05:10:00Z',action:'CHECK OUT',actionType:'PRODUCTION USE',productionActionId:'PA1',productionAction:'Build',clientId:'C1',materialSku:'M2',materialName:'Two',quantity:3,unit:'BOX'},
    {transactionId:'T4',actionDate:'2026-10-31T03:59:00Z',action:'CHECK OUT',actionType:'PRODUCTION USE',materialSku:'M1'},
    {transactionId:'T5',actionDate:'2026-11-30T12:00:00Z',action:'CHECK IN',actionType:'PRODUCTION USE',materialSku:'M1'},
    {transactionId:'T6',actionDate:'2026-11-30T13:00:00Z',action:'CHECK OUT',actionType:'DISPOSAL',materialSku:'M1'}
  ];
  const summary=materialDashboardSummary({transactions,materials:[{materialSku:'M1',displayName:'Display One'},{materialSku:'M2',displayName:'Display Two'}],generatedAt});
  assert.deepEqual(summary.recentProductionMaterialActivity.map(x=>x.transactionId),['T3','T2','T1']);
});

test('inventory board starts with every Material, combines active contexts once, and sorts by severity',()=>{
  const materials=[{materialSku:'M1',materialName:'One',displayName:'Display One',currentQuantity:40,minimumStock:100,unit:'PCS'},{materialSku:'M2',materialName:'Two',displayName:'Display Two',currentQuantity:0,minimumStock:10,unit:'PCS'},{materialSku:'M3',materialName:'Three',displayName:'Display Three',currentQuantity:8,minimumStock:null,unit:'BOX'}];
  const actions=[{productionActionId:'PA1',clientId:'A',productionName:'Alpha',status:'ACTIVE'},{productionActionId:'PA2',clientId:'B',productionName:'Beta',status:'ACTIVE'},{productionActionId:'PA3',clientId:'C',productionName:'Off',status:'INACTIVE'}];
  const recipes=[{productionActionId:'PA1',materialSku:'M1',status:'ACTIVE'},{productionActionId:'PA2',materialSku:'M1',status:'ACTIVE'},{productionActionId:'PA3',materialSku:'M1',status:'ACTIVE'},{productionActionId:'PA1',materialSku:'M1',status:'INACTIVE'}];
  const board=materialDashboardSummary({materials,actions,recipes}).inventoryBoard;
  assert.deepEqual(board.map(x=>[x.materialSku,x.clientId,x.productionName,x.currentQuantity,x.stockSeverity]),[['M2','','',0,'OUT'],['M1','A / B','Alpha / Beta',40,'MINIMUM REACHED'],['M3','','',8,'NOT SET']]);
  assert.deepEqual(board[1].productionActionIds,['PA1','PA2']);
});

test('inventory board sorts urgency then greatest valid pressure then stable Material identity',()=>{
  const materials=[['OUT',0,50],['REACHED',40,50],['CRIT-HIGH',51,50],['CRIT-LOW',60,50],['LOW',75,50],['WATCH',100,50],['NORMAL',200,50],['UNSET',20,null]].map(([materialSku,currentQuantity,minimumStock])=>({materialSku,materialName:materialSku,displayName:materialSku,currentQuantity,minimumStock,unit:'PCS'}));
  const board=materialDashboardSummary({materials}).inventoryBoard;
  assert.deepEqual(board.map(item=>item.materialSku),['OUT','REACHED','CRIT-HIGH','CRIT-LOW','LOW','WATCH','NORMAL','UNSET']);
});

test('dashboard endpoint is GET-only and service performs bounded read-only batch access',async()=>{
  assert.deepEqual(materialControlRouteFor('/api/material-control/dashboard-summary'),{name:'material-control',action:'dashboard-summary',methods:['GET'],mutation:false,readOnly:true});
  const calls=[],records={
    async searchRecords(input){calls.push({kind:'search',...input});if(input.tableId==='tx')return{items:[{fields:{'TRANSACTION ID':'T1','OPERATION ID':'O1',ACTION:'CHECK OUT','ACTION TYPE':'PRODUCTION USE','ACTION DATE':3,'CLIENT ID':'C1','PRODUCTION ACTION ID':'PA1','PRODUCTION ACTION':'Build','MATERIAL SKU':'M1','MATERIAL NAME':'One',QUANTITY:2,UNIT:'PCS'}}],hasMore:false,pageToken:''};if(input.tableId==='materials')return{items:[{fields:{'MATERIAL SKU':'M1','MATERIAL NAME':'One','DISPLAY NAME':'Display One','CURRENT QUANTITY':40,'MINIMUM STOCK':100,UNIT:'PCS'}}],hasMore:false,pageToken:''};return{items:[{fields:{'PRODUCTION ACTION ID':'PA1','CLIENT ID':'C1','PRODUCTION NAME':'Build',STATUS:'ACTIVE'}}],hasMore:false,pageToken:''};},
    async listRecords(input){calls.push({kind:'list',...input});return[{fields:{'RECIPE LINE ID':'R1','PRODUCTION ACTION ID':'PA1','MATERIAL SKU':'M1','USAGE PER PRODUCTION UNIT':1,'UNIT SNAPSHOT':'PCS',STATUS:'ACTIVE','SORT ORDER':1}}];},
    async createRecord(){assert.fail('dashboard must not create records');},async updateRecord(){assert.fail('dashboard must not update records');}
  };
  const service=createMaterialControlService({appToken:'base',materialClassTableId:'materials',materialTransactionTableId:'tx',productionActionTableId:'actions',productionMaterialRecipeTableId:'recipes',userTableId:'users'},records,{}, {now:()=>123});
  const result=await service.dashboardSummary();
  assert.equal(result.generatedAt,123);assert.equal(result.recentProductionMaterialActivity.length,1);assert.equal(result.inventoryBoard.length,1);
  assert.deepEqual(calls.map(x=>[x.kind,x.tableId]),[['search','tx'],['search','materials'],['search','actions'],['list','recipes']]);
  assert.equal(calls[0].pageSize,200);assert.equal(calls[1].pageSize,200);assert.equal(calls[2].pageSize,200);assert.deepEqual(calls[0].sort,[{field_name:'ACTION DATE',desc:true}]);
  assert.deepEqual(calls[0].filter.conditions.map(x=>[x.field_name,x.value[0]]),[['ACTION','CHECK OUT'],['ACTION TYPE','PRODUCTION USE']]);
});
