const http=require('node:http');

const HOST='127.0.0.1';
const PORT=8788;
const WORKER_HOST='127.0.0.1';
const WORKER_PORT=8787;
const CALLBACK_PATH='/api/material-control/production-automation/events/feishu';
const HOP_BY_HOP=new Set(['connection','keep-alive','proxy-authenticate','proxy-authorization','te','trailer','transfer-encoding','upgrade','host']);

function reply(response,status,payload){const body=JSON.stringify(payload);response.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Content-Length':Buffer.byteLength(body),'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});response.end(body);}

function createCallbackProxy(options={}){
  return http.createServer((request,response)=>{
    let pathname;try{pathname=new URL(request.url,'http://local').pathname;}catch{return reply(response,400,{ok:false,error:{code:'INVALID_REQUEST'}});}
    if(pathname!==CALLBACK_PATH)return reply(response,404,{ok:false,error:{code:'NOT_FOUND'}});
    if(request.method!=='POST')return reply(response,405,{ok:false,error:{code:'METHOD_NOT_ALLOWED'}});
    const startedAt=Date.now(),chunks=[];
    request.on('data',chunk=>chunks.push(chunk));
    request.on('end',()=>{
      const body=Buffer.concat(chunks),headers=Object.fromEntries(Object.entries(request.headers).filter(([name])=>!HOP_BY_HOP.has(name.toLowerCase()))),headerPresent=name=>Boolean(request.headers[name]);
      let envelope='INVALID_JSON';try{const parsed=JSON.parse(body.toString('utf8'));envelope=typeof parsed?.encrypt==='string'?'ENCRYPTED':parsed?.type==='url_verification'?'PLAINTEXT_CHALLENGE':'PLAINTEXT_EVENT';}catch{}
      const upstream=http.request({hostname:options.workerHost||WORKER_HOST,port:options.workerPort||WORKER_PORT,path:CALLBACK_PATH,method:'POST',headers},upstreamResponse=>{const responseChunks=[],forwarded=Object.fromEntries(Object.entries(upstreamResponse.headers).filter(([name])=>!HOP_BY_HOP.has(name.toLowerCase())));upstreamResponse.on('data',chunk=>responseChunks.push(chunk));upstreamResponse.on('end',()=>{const responseBody=Buffer.concat(responseChunks);let safeErrorCode=null,urlVerificationDetected=false;try{const payload=JSON.parse(responseBody.toString('utf8'));safeErrorCode=payload?.error?.code||null;urlVerificationDetected=upstreamResponse.statusCode===200&&typeof payload?.challenge==='string';}catch{}console.log(JSON.stringify({event:'feishu_callback_ingress',envelope,signatureHeaders:{timestamp:headerPresent('x-lark-request-timestamp'),nonce:headerPresent('x-lark-request-nonce'),signature:headerPresent('x-lark-signature')},urlVerificationDetected,status:upstreamResponse.statusCode||502,safeResultCode:urlVerificationDetected?'URL_VERIFICATION_ACCEPTED':safeErrorCode,durationMs:Date.now()-startedAt}));response.writeHead(upstreamResponse.statusCode||502,forwarded);response.end(responseBody);});});
      upstream.on('error',()=>reply(response,502,{ok:false,error:{code:'LOCAL_WORKER_UNAVAILABLE'}}));
      upstream.end(body);
    });
  });
}

function start(){const server=createCallbackProxy();server.on('error',error=>{console.error(`Callback ingress failed: ${error.message}`);process.exitCode=1;});server.listen(PORT,HOST,()=>console.log(`Callback-only ingress: http://${HOST}:${PORT}${CALLBACK_PATH}\nAll other paths return 404.`));for(const signal of ['SIGINT','SIGTERM'])process.on(signal,()=>server.close(()=>process.exit(0)));}

if(require.main===module)start();
module.exports={CALLBACK_PATH,HOST,PORT,createCallbackProxy};
