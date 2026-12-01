const finite=value=>value!==null&&value!==''&&Number.isFinite(Number(value));

export function inventorySeverity(currentQuantity,minimumStock){
  const current=Number(currentQuantity);
  if(!Number.isFinite(current))return{stockPressure:null,stockSeverity:'NOT SET'};
  if(current<=0)return{stockPressure:null,stockSeverity:'OUT'};
  if(!finite(minimumStock)||Number(minimumStock)<=0)return{stockPressure:null,stockSeverity:'NOT SET'};
  const minimum=Number(minimumStock),stockPressure=minimum/current;
  if(current<=minimum)return{stockPressure,stockSeverity:'MINIMUM REACHED'};
  return{stockPressure,stockSeverity:stockPressure>.75?'CRITICAL':stockPressure>.5?'LOW':stockPressure>.35?'WATCH':'NORMAL'};
}

export function operationalDateKey(value,timeZone='America/Toronto'){
  const date=value instanceof Date?value:new Date(value);
  if(Number.isNaN(date.getTime()))return'';
  const parts=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone,year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(date).map(part=>[part.type,part.value]));
  return`${parts.year}-${parts.month}-${parts.day}`;
}

const severityOrder=Object.freeze({OUT:0,'MINIMUM REACHED':1,CRITICAL:2,LOW:3,WATCH:4,NORMAL:5,'NOT SET':6});
const previousDateKey=value=>{const [year,month,day]=String(value).split('-').map(Number),date=new Date(Date.UTC(year,month-1,day)-86400000);return Number.isNaN(date.getTime())?'':date.toISOString().slice(0,10);};

export function materialDashboardSummary({transactions=[],actions=[],recipes=[],materials=[],generatedAt=Date.now(),timeZone='America/Toronto'}={}){
  const materialBySku=new Map(materials.map(item=>[item.materialSku,item]));
  const activeActions=new Map(actions.filter(item=>item.status==='ACTIVE').map(item=>[item.productionActionId,item]));
  const today=operationalDateKey(generatedAt,timeZone),allowedDates=new Set([today]);let dateKey=today;for(let offset=1;offset<30;offset++){dateKey=previousDateKey(dateKey);allowedDates.add(dateKey);}
  const recentProductionMaterialActivity=transactions
    .filter(item=>item.action==='CHECK OUT'&&item.actionType==='PRODUCTION USE'&&allowedDates.has(operationalDateKey(item.actionDate,timeZone)))
    .sort((a,b)=>Number(b.actionDate||0)-Number(a.actionDate||0)||String(b.actionDate||'').localeCompare(String(a.actionDate||'')))
    .map(item=>({transactionId:item.transactionId,operationId:item.operationId,actionDate:item.actionDate,clientId:item.clientId,productionActionId:item.productionActionId,productionName:item.productionAction,materialSku:item.materialSku,materialName:item.materialName,displayName:materialBySku.get(item.materialSku)?.displayName||item.materialName,quantity:item.quantity,unit:item.unit}));
  const contexts=new Map();
  for(const recipe of recipes.filter(item=>item.status==='ACTIVE')){const action=activeActions.get(recipe.productionActionId);if(!action||!materialBySku.has(recipe.materialSku))continue;const list=contexts.get(recipe.materialSku)||[];if(!list.some(item=>item.productionActionId===action.productionActionId))list.push(action);contexts.set(recipe.materialSku,list);}
  const inventoryBoard=materials.filter(material=>material.materialSku).map(material=>{
    const related=contexts.get(material.materialSku)||[],clients=[...new Set(related.map(item=>item.clientId).filter(Boolean))],productions=[...new Set(related.map(item=>item.productionName).filter(Boolean))],severity=inventorySeverity(material.currentQuantity,material.minimumStock);
    return{clientId:clients.join(' / '),productionActionIds:related.map(item=>item.productionActionId),productionName:productions.join(' / '),materialSku:material.materialSku,materialName:material.materialName,displayName:material.displayName,currentQuantity:material.currentQuantity,unit:material.unit,minimumStock:material.minimumStock,...severity};
  }).sort((a,b)=>(severityOrder[a.stockSeverity]??99)-(severityOrder[b.stockSeverity]??99)||(Number.isFinite(b.stockPressure)&&Number.isFinite(a.stockPressure)?b.stockPressure-a.stockPressure:0)||a.materialSku.localeCompare(b.materialSku)||a.displayName.localeCompare(b.displayName));
  return{generatedAt,recentProductionMaterialActivity,inventoryBoard};
}
