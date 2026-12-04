const{spawn}=require('node:child_process');
const path=require('node:path');
const home=process.env.HOME;
const tunnelConfig=path.join(home,'.cloudflared','mkite-material-automation.yml');
const commands=[
  ['Worker','npm',['run','worker:dev']],
  ['Frontend','npm',['run','frontend:dev']],
  ['Callback ingress','npm',['run','material-automation:ingress']],
  ['Cloudflare tunnel','cloudflared',['tunnel','--config',tunnelConfig,'run','mkite-material-automation-local']]
];
const children=[];let stopping=false;
function stop(code=0){if(stopping)return;stopping=true;for(const child of [...children].reverse())if(!child.killed)child.kill('SIGTERM');setTimeout(()=>process.exit(code),800).unref();}
for(const[name,command,args]of commands){const child=spawn(command,args,{cwd:process.cwd(),stdio:'inherit',env:process.env});children.push(child);child.on('error',error=>{console.error(`${name} failed to start: ${error.message}`);stop(1);});child.on('exit',(code,signal)=>{if(!stopping){console.error(`${name} stopped (${signal||`exit ${code}`}). Stopping the complete local callback session.`);stop(code||1);}});}
for(const signal of['SIGINT','SIGTERM'])process.on(signal,()=>stop(0));
