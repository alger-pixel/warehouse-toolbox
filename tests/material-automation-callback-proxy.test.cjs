const test=require('node:test');
const assert=require('node:assert/strict');
const http=require('node:http');
const {CALLBACK_PATH,createCallbackProxy}=require('../scripts/material-automation-callback-proxy.js');

const listen=server=>new Promise(resolve=>server.listen(0,'127.0.0.1',()=>resolve(server.address().port)));
const close=server=>new Promise(resolve=>server.close(resolve));

test('callback proxy exposes only the exact Feishu POST route and preserves body and signature headers',async()=>{let received;const worker=http.createServer((request,response)=>{let body='';request.on('data',chunk=>body+=chunk);request.on('end',()=>{received={method:request.method,url:request.url,body,signature:request.headers['x-lark-signature']};response.writeHead(200,{'Content-Type':'application/json'});response.end('{"ok":true}');});}),workerPort=await listen(worker),proxy=createCallbackProxy({workerPort}),proxyPort=await listen(proxy);try{const base=`http://127.0.0.1:${proxyPort}`,payload='{"encrypt":"cipher"}',accepted=await fetch(`${base}${CALLBACK_PATH}`,{method:'POST',headers:{'Content-Type':'application/json','X-Lark-Signature':'signature'},body:payload});assert.equal(accepted.status,200);assert.deepEqual(received,{method:'POST',url:CALLBACK_PATH,body:payload,signature:'signature'});for(const [path,method,status]of [['/api/health','GET',404],[CALLBACK_PATH,'GET',405],['/api/material-control/materials','POST',404]])assert.equal((await fetch(`${base}${path}`,{method})).status,status);}finally{await close(proxy);await close(worker);}});
