import{parseBitableRecordChanged,normalizeSourceRecord,integrationMatches}from'./production-result-automation.js';

const text=value=>String(value??'').trim();
export const EVENT_TYPE='drive.file.bitable_record_changed_v1';
export const automationGateEnabled=env=>env?.PRODUCTION_RESULT_AUTOMATION_ENABLED==='enabled';
export const localAutomationEnabled=env=>env?.MATERIAL_CONTROL_LOCAL_AUTOMATION==='enabled'&&env?.FEISHU_DATA_ENVIRONMENT==='production'&&env?.WORKER_RUNTIME_ENVIRONMENT==='development';
export const automationRuntimeEnabled=env=>automationGateEnabled(env)||localAutomationEnabled(env);

const eventError=(code,message,status)=>Object.assign(Error(message),{code,status});
const hex=bytes=>[...new Uint8Array(bytes)].map(value=>value.toString(16).padStart(2,'0')).join('');
const equalText=(left,right)=>{const a=String(left||''),b=String(right||'');if(a.length!==b.length)return false;let difference=0;for(let index=0;index<a.length;index++)difference|=a.charCodeAt(index)^b.charCodeAt(index);return difference===0;};
const base64Bytes=value=>{try{return Uint8Array.from(atob(value),character=>character.charCodeAt(0));}catch{throw eventError('EVENT_DECRYPTION_FAILED','Feishu event decryption failed.',401);}};

export async function calculateFeishuEventSignature({timestamp,nonce,encryptKey,rawBody}){
  const content=new TextEncoder().encode(`${timestamp}${nonce}${encryptKey}${rawBody}`);
  return hex(await crypto.subtle.digest('SHA-256',content));
}

export async function decryptFeishuEvent(encrypted,encryptKey){
  const bytes=base64Bytes(encrypted);if(bytes.byteLength<=16||(bytes.byteLength-16)%16)throw eventError('EVENT_DECRYPTION_FAILED','Feishu event decryption failed.',401);
  try{const keyBytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(encryptKey)),key=await crypto.subtle.importKey('raw',keyBytes,{name:'AES-CBC'},false,['decrypt']),plain=await crypto.subtle.decrypt({name:'AES-CBC',iv:bytes.slice(0,16)},key,bytes.slice(16)),decoded=new TextDecoder('utf-8',{fatal:true}).decode(plain);return JSON.parse(decoded);}catch(error){if(error?.code==='EVENT_DECRYPTION_FAILED')throw error;throw eventError('EVENT_DECRYPTION_FAILED','Feishu event decryption failed.',401);}
}

export async function decodeFeishuEventRequest(rawBody,headers,env){
  let outer;try{outer=JSON.parse(rawBody||'{}');}catch{throw eventError('INVALID_JSON','Request body must be valid JSON.',400);}
  const encryptKey=text(env?.FEISHU_EVENT_ENCRYPT_KEY);
  if(encryptKey){
    if(!text(outer?.encrypt))throw eventError('EVENT_ENCRYPTED_PAYLOAD_REQUIRED','Encrypted Feishu event payload is required.',401);
    const timestamp=text(headers?.get?.('X-Lark-Request-Timestamp')),nonce=text(headers?.get?.('X-Lark-Request-Nonce')),signature=text(headers?.get?.('X-Lark-Signature')),headerCount=[timestamp,nonce,signature].filter(Boolean).length;
    if(headerCount===3){const expected=await calculateFeishuEventSignature({timestamp,nonce,encryptKey,rawBody});if(!equalText(signature.toLowerCase(),expected))throw eventError('EVENT_SIGNATURE_INVALID','Feishu event signature verification failed.',401);return verifyFeishuEventEnvelope(await decryptFeishuEvent(outer.encrypt,encryptKey),env);}
    if(headerCount)throw eventError('EVENT_SIGNATURE_REQUIRED','Feishu event signature is required.',401);
    const verified=verifyFeishuEventEnvelope(await decryptFeishuEvent(outer.encrypt,encryptKey),env);
    if(verified.challenge)return verified;
    throw eventError('EVENT_SIGNATURE_REQUIRED','Feishu event signature is required.',401);
  }
  if(env?.WORKER_RUNTIME_ENVIRONMENT==='production')throw eventError('EVENT_ENCRYPTION_NOT_CONFIGURED','Encrypted Feishu event security is not configured.',503);
  return verifyFeishuEventEnvelope(outer,env);
}

export function verifyFeishuEventEnvelope(payload,env){
  if(payload?.encrypt)throw Object.assign(Error('Encrypted Feishu event callbacks are not configured.'),{code:'EVENT_ENCRYPTION_NOT_CONFIGURED',status:503});
  const expected=text(env?.FEISHU_EVENT_VERIFICATION_TOKEN),provided=text(payload?.token||payload?.header?.token);
  if(!expected)throw Object.assign(Error('Feishu event verification is not configured.'),{code:'EVENT_VERIFICATION_NOT_CONFIGURED',status:503});
  if(!provided||provided!==expected)throw Object.assign(Error('Feishu event verification failed.'),{code:'EVENT_VERIFICATION_FAILED',status:401});
  if(payload?.type==='url_verification'){const challenge=text(payload.challenge);if(!challenge)throw Object.assign(Error('Feishu challenge is missing.'),{code:'EVENT_CHALLENGE_INVALID',status:400});return{challenge};}
  const type=text(payload?.header?.event_type||payload?.type);if(type!==EVENT_TYPE)return{ignored:true,reason:'UNSUPPORTED_EVENT_TYPE'};
  return{event:payload.event||{},eventId:text(payload?.header?.event_id||payload?.event_id||payload?.uuid)};
}

export function startingPointState(dto,productionActionId,cutoverAt){return{sourceKey:[dto.sourceBaseId,dto.sourceTableId,dto.sourceRecordId].join('::'),sourceBaseId:dto.sourceBaseId,sourceTableId:dto.sourceTableId,sourceRecordId:dto.sourceRecordId,productionActionId,sourceProjectValue:dto.projectTexts.join(' | '),sourceQuantity:dto.productionQuantity,processedQuantity:dto.productionQuantity,pendingDelta:0,sourceCreatedTime:dto.createdTime,sourceModifiedTime:dto.modifiedTime,relevantFingerprint:dto.relevantFingerprint,status:'BASELINED',baselinedAt:cutoverAt,lastScanAt:cutoverAt};}

export async function previewStartingPoint({records,action,normalizeOptions}){let matched=0,valid=0,zero=0,invalid=0,blank=0;const examples=[];for(const record of records){const dto=await normalizeSourceRecord(record,normalizeOptions);if(!integrationMatches({automation:{...action,enabled:true,status:'ACTIVE'}},dto))continue;matched++;if(dto.quantityState==='VALID'||dto.quantityState==='ZERO'){valid++;if(dto.quantityState==='ZERO')zero++;}else{invalid++;if(dto.quantityState==='BLANK')blank++;}if(examples.length<3)examples.push({sourceRecordId:dto.sourceRecordId,projectTexts:dto.projectTexts.slice(0,3),productionQuantity:dto.productionQuantity,quantityState:dto.quantityState});}return{readOnly:true,recordsInspected:records.length,matchedRecords:matched,validQuantityRecords:valid,zeroQuantityRecords:zero,invalidQuantityRecords:invalid,blankQuantityRecords:blank,wouldEstablishStartingPoint:valid,inventoryCheckOut:0,ledgerWrites:0,examples};}

export function reconciliationWindow(previousWatermark,now,overlapMs=120000){const end=Number(now),start=Math.max(0,(Number(previousWatermark)||0)-overlapMs);return{start,end,nextWatermark:end,overlapMs};}
export async function reconcilePages({listPage,observe,previousWatermark=0,now=Date.now(),pageSize=500}){const window=reconciliationWindow(previousWatermark,now),seen=new Set(),results=[];let pageToken='';do{const page=await listPage({pageToken,pageSize,automaticFields:true});for(const row of page.items||[]){const id=text(row.record_id);if(!id||seen.has(id))continue;seen.add(id);results.push(await observe(id,{trigger:'RECONCILIATION',authoritativeRecord:row}));}pageToken=page.hasMore?page.pageToken:'';}while(pageToken);return{...window,recordsInspected:seen.size,results};}

export function parseAuthorizedEvent(payload,source){const parsed=parseBitableRecordChanged({...payload,event_id:payload.event_id||payload.uuid},{baseId:source.baseId,tableId:source.tableId});if(!parsed.accepted)return parsed;if(!parsed.records.length)return{...parsed,accepted:false,reason:'MISSING_RECORD_ID'};return parsed;}
