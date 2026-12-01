const PROJECT_FIELD_TYPES=new Set([1,3,11,13,15,18,20,21]);
const clean=value=>String(value??'').trim();

export function parseLarkTableUrl(value){
  let url;try{url=new URL(clean(value));}catch{throw Object.assign(Error('INVALID LARK TABLE LINK'),{code:'INVALID_LARK_TABLE_LINK'});}
  const host=url.hostname.toLowerCase(),allowed=host==='feishu.cn'||host.endsWith('.feishu.cn')||host==='larksuite.com'||host.endsWith('.larksuite.com');
  if(url.protocol!=='https:'||!allowed)throw Object.assign(Error('INVALID LARK TABLE LINK'),{code:'INVALID_LARK_TABLE_LINK'});
  const match=url.pathname.match(/^\/base\/([A-Za-z0-9_-]+)\/?$/),appToken=match?.[1]||'',tableId=clean(url.searchParams.get('table')),viewId=clean(url.searchParams.get('view'));
  if(!appToken)throw Object.assign(Error('Base token is missing from the Lark table link.'),{code:'BASE_TOKEN_NOT_FOUND'});
  if(!/^tbl[A-Za-z0-9_-]+$/.test(tableId))throw Object.assign(Error('TABLE ID NOT FOUND'),{code:'TABLE_ID_NOT_FOUND'});
  if(viewId&&!/^vew[A-Za-z0-9_-]+$/.test(viewId))throw Object.assign(Error('INVALID LARK TABLE LINK'),{code:'INVALID_LARK_TABLE_LINK'});
  return{appToken,tableId,viewId};
}

export function sourceFieldDto(field){const type=Number(field?.type);return{id:clean(field?.field_id||field?.id),name:clean(field?.field_name||field?.name),type,projectCompatible:PROJECT_FIELD_TYPES.has(type),quantityCompatible:type===2};}
export function validateSelectedSourceFields(fields,{projectFieldId,quantityFieldId}){const normalized=(fields||[]).map(sourceFieldDto),project=normalized.find(field=>field.id===projectFieldId),quantity=normalized.find(field=>field.id===quantityFieldId);if(!project||!project.projectCompatible)throw Object.assign(Error('The selected Project Field is missing or incompatible.'),{code:'SOURCE_PROJECT_FIELD_INVALID'});if(!quantity||!quantity.quantityCompatible)throw Object.assign(Error('The selected Production Quantity Field must be numeric.'),{code:'SOURCE_QUANTITY_FIELD_INVALID'});return{project,quantity,fields:normalized};}
