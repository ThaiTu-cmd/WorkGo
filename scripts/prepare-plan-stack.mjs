import fs from 'node:fs';
import path from 'node:path';
const root=process.cwd(),dir=path.join(root,'.superpowers/plan-check');fs.mkdirSync(dir,{recursive:true});
const env={DB_USERNAME:'postgres',DB_PASSWORD:'plan-check-db-password',JWT_SIGNER_KEY:'plan-check-jwt-signing-key-at-least-sixty-four-characters-for-integration-2026',INTERNAL_API_KEY:'plan-check-internal-key-2026',ADMIN_BOOTSTRAP_ENABLED:'true',ADMIN_BOOTSTRAP_USERNAME:'plan_super',ADMIN_BOOTSTRAP_PASSWORD:'Plan-check-password-27!',JOB_PROPOSAL_ACCEPT_ENABLED:'true',TRUST_DECISION_EXECUTION_ENABLED:'true',PAYOUT_MERCHANT:'plan-check',PAYOUT_VERIFICATION_SECRET:'plan-check-bank-verification-key-at-least-32-characters',MOCK_PAYMENT_ENABLED:'true'};
function expand(value){return value.replace(/(?<!\$)\$\{([A-Z0-9_]+)(?::[-?]([^{}]*))?\}/g,(_,key,fallback)=>env[key]??fallback??'');}
function resolve(value){if(typeof value==='string')return expand(value);if(Array.isArray(value))return value.map(resolve);if(value&&typeof value==='object')return Object.fromEntries(Object.entries(value).map(([k,v])=>[k,resolve(v)]));return value;}
if(process.argv.includes('--prepare')){const raw=expand(fs.readFileSync('docker-compose.yml','utf8'));if(raw.includes('${'))throw new Error('Unresolved interpolation');fs.writeFileSync(path.join(dir,'source.yml'),raw);process.exit(0);}
const model=JSON.parse(fs.readFileSync(path.join(dir,'resolved.json'),'utf8'));
const stack=resolve(model);stack.name='workgo-plan-check';delete stack['x-app-env'];delete stack['x-app'];delete stack.web;delete stack.services.web;
for(const [name,volume] of Object.entries(stack.volumes))volume.name='wg-plan-check-'+name;
for(const [name,network] of Object.entries(stack.networks??{}))network.name='wg-plan-check-'+name;
for(const [name,service] of Object.entries(stack.services)){
 service.container_name='wg-plan-check-'+name;service.restart='no';service.ports=[];
 if(service.build){delete service.build;service.image='workgo-'+name+':latest';service.volumes??=[];service.volumes.push({type:'bind',source:path.join(root,name,'target',name+'-0.0.1-SNAPSHOT.jar').replaceAll('\\','/'),target:'/app/app.jar',read_only:true,bind:{create_host_path:false}});}
 if(name==='api-gateway')service.ports=['127.0.0.1:39188:8888'];
 if(service.environment&&(name.endsWith('-service')||name==='api-gateway')){Object.assign(service.environment,env,{JAVA_TOOL_OPTIONS:'-Xms32m -Xmx192m -XX:+UseSerialGC -XX:ActiveProcessorCount=2 -XX:ReservedCodeCacheSize=64m -XX:MaxDirectMemorySize=64m',SPRING_DATASOURCE_HIKARI_MINIMUM_IDLE:'1',SPRING_DATASOURCE_HIKARI_MAXIMUM_POOL_SIZE:'4'});service.mem_limit='384m';}
 if(name.startsWith('postgres-')){service.mem_limit='192m';service.command=['postgres','-c','shared_buffers=32MB','-c','max_connections=40'];}
 if(service.healthcheck){service.healthcheck.interval='5s';service.healthcheck.retries=60;}
}
fs.writeFileSync(path.join(dir,'compose.yml'),JSON.stringify(stack,null,2));fs.writeFileSync(path.join(dir,'test-env.json'),JSON.stringify(env,null,2));console.log(Object.keys(stack.services).join(', '));
