const CALLBACK_PATH='/api/material-control/production-automation/events/feishu';
const HOSTNAME=process.env.MATERIAL_AUTOMATION_INGRESS_HOSTNAME||'material-automation-dev.alger.page';

async function readJson(url,options){try{const response=await fetch(url,options),data=await response.json().catch(()=>null);return{ok:response.ok,status:response.status,data};}catch(error){return{ok:false,status:0,error:error.message};}}

async function readiness(){
  const [health,status,frontend,publicProbe]=await Promise.all([
    readJson('http://127.0.0.1:8787/api/health'),
    readJson('http://127.0.0.1:8787/api/material-control/production-automation/status'),
    fetch('http://127.0.0.1:5501/',{method:'HEAD'}).then(response=>({ok:response.ok,status:response.status})).catch(error=>({ok:false,status:0,error:error.message})),
    readJson(`https://${HOSTNAME}${CALLBACK_PATH}`,{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'})
  ]);
  const automation=status.data?.data||{},checks={workerHealthy:health.ok,frontendHealthy:frontend.ok,publicIngressReachable:publicProbe.status===401,unrelatedPathsClosed:false,callbackSecurityConfigured:Boolean(automation.eventSecurity?.encryptKeyConfigured&&automation.eventSecurity?.verificationTokenConfigured),materialAutomationMutationAuthorized:Boolean(health.data?.materialAutomationMutationAuthorized),sourceConfigured:automation.source?.baseId==='AeJYbOWokaZpNIsoQf9c994Knrb'&&automation.source?.tableId==='tblxkCpY50IuyIlw',startingPointEstablished:automation.startingPoint?.status==='ESTABLISHED',callbackOwnerVerified:automation.callbackOwner==='LOCAL DEVELOPMENT'};
  try{const unrelated=await fetch(`https://${HOSTNAME}/api/health`);checks.unrelatedPathsClosed=unrelated.status===404;}catch{}
  const ready=Object.values(checks).every(Boolean),report={ready,status:ready?'READY':'NOT READY',hostname:HOSTNAME,callbackUrl:`https://${HOSTNAME}${CALLBACK_PATH}`,checks,pendingWaitCount:automation.pendingWaitCount??null,lastCallbackAt:automation.lastEvent?.receivedAt||automation.callbackVerification?.verifiedAt||null,lastSourceRecordId:automation.lastEvent?.sourceRecordId||null,lastOutcome:automation.lastEvent?.businessProcessing||null};
  console.log(JSON.stringify(report,null,2));if(!ready)process.exitCode=1;return report;
}
if(require.main===module)readiness();
module.exports={readiness};
