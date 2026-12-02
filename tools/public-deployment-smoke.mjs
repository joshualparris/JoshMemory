// Independent, bounded public-deployment browser smoke checks. No authentication or writes.
// Output contains public project IDs, URL and coarse diagnostic codes, never page contents.
import {chromium} from 'playwright';
import {readFileSync,writeFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const data=JSON.parse(readFileSync('docs/project-registry.json','utf8'));
if(data.scope!=='public-safe'||!Array.isArray(data.projects))throw Error('Wrong registry partition');
const unique=new Map();
for(const p of data.projects){
 if(p.partition!=='public'||p.sensitive!==false||p.isPrivate!==false||p.visibility!=='PUBLIC')throw Error('Nonpublic record');
 if(!p.url)continue;
 const u=new URL(p.url);if(u.protocol!=='https:'||u.username||u.password||u.search||u.hash)throw Error('Unexpected URL');
 const key=u.href;if(!unique.has(key))unique.set(key,{url:key,ids:[],category:p.category});
 unique.get(key).ids.push(p.id);
}
const rows=[...unique.values()];
const shard=Number(process.env.SHARD||0),count=Number(process.env.SHARDS||1);
if(!Number.isInteger(shard)||!Number.isInteger(count)||shard<0||shard>=count||count>16)throw Error('Invalid shard');
const ids=process.env.ONLY_IDS?new Set(JSON.parse(process.env.ONLY_IDS)):null;
const eligible=ids?rows.filter(r=>r.ids.some(id=>ids.has(id))):rows;
const selected=eligible.filter((_,i)=>i%count===shard);
if(process.env.ISOLATED_TARGETS==='1'){
 const results=[];
 for(const row of selected){
  const child=spawnSync(process.execPath,[fileURLToPath(import.meta.url)],{env:{...process.env,ISOLATED_TARGETS:'0',SHARD:'0',SHARDS:'1',ONLY_IDS:JSON.stringify(row.ids)},timeout:85000,killSignal:'SIGKILL',maxBuffer:1024*1024,encoding:'utf8'});
  const line=child.stdout?.split('\n').find(l=>l.startsWith('SITE '));
  let record;
  try{record=JSON.parse(line.slice(5));if(record.url!==row.url)throw Error('mismatch');}
  catch{record={...row,desktop:{state:'RUNNER_REVIEW',reason:child.error?.code==='ETIMEDOUT'?'bounded-timeout':'no-complete-result'},mobile:{state:'NOT_RUN'}};}
  results.push(record);console.log('SITE '+JSON.stringify(record));
 }
 writeFileSync('deployment-smoke-results.json',JSON.stringify({registryGeneratedAt:data.generatedAt,total:rows.length,shard,count,results},null,2));
 console.log('SHARD_COMPLETE '+JSON.stringify({shard,checked:results.length,total:rows.length}));
 process.exit(0);
}
const browser=await chromium.launch({headless:true,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const results=[];
const pause=ms=>new Promise(r=>setTimeout(r,ms));
function errType(value){return /areHintsEnabled/i.test(value)?'missing-hints-bridge':/SyntaxError|Unexpected token|Unexpected identifier/i.test(value)?'syntax-error':/ReferenceError|is not defined/i.test(value)?'reference-error':/TypeError|Cannot read properties|not a function/i.test(value)?'type-error':/PythonError|Traceback|AttributeError/i.test(value)?'python-error':/ChunkLoadError|Loading chunk|dynamically imported module/i.test(value)?'chunk-load-error':'uncaught-error';}
async function visit(row,viewport){
 const context=await browser.newContext({viewport,locale:'en-AU',reducedMotion:'reduce',serviceWorkers:'block',acceptDownloads:false});
 // Never authenticate, submit forms or issue state-changing network methods.
 await context.route('**/*',route=>['GET','HEAD','OPTIONS'].includes(route.request().method())?route.continue():route.abort());
 await context.routeWebSocket('**/*',ws=>ws.close());
 const page=await context.newPage(),errors=new Set(),assets=new Set();
 page.setDefaultTimeout(6000);
 const origin=new URL(row.url).origin;
 page.on('pageerror',e=>errors.add(errType(e.message)));
 page.on('response',r=>{try{if(r.status()>=400&&new URL(r.url()).origin===origin&&['script','stylesheet','document'].includes(r.request().resourceType()))assets.add(r.request().resourceType()+':'+r.status());}catch{}});
 try{
  const response=await page.goto(row.url,{waitUntil:'domcontentloaded',timeout:18000});
  const http=response?.status()??0;
  if([401,403].includes(http)||/vercel\.com\/(?:login|sso)|accounts\.google\.com/i.test(page.url()))return {state:'PROTECTED',http};
  if(http>=400||!http)return {state:'HTTP_FAILURE',http};
  if(new URL(page.url()).origin!==origin)return {state:'REDIRECT_REVIEW',http};
  // Python/WASM games may need a little longer than normal static sites.
  const python=await page.locator('script[type="py"],script[type="mpy"],py-script').count();
  if(python)await page.waitForFunction(()=>window.game&&window.pyscript_ready===true||/Traceback \(most recent call last\)|PythonError/.test(document.body?.innerText||''),undefined,{timeout:12000}).catch(()=>{});
  else await pause(1800);
  const view=await page.evaluate(()=>{
   const visible=e=>{const s=getComputedStyle(e),b=e.getBoundingClientRect();return s.visibility!=='hidden'&&s.display!=='none'&&b.width>0&&b.height>0;};
   const body=document.body?.innerText||'';
   return {chars:body.trim().length,controls:[...document.querySelectorAll('button,input,select,a[href],[role="button"]')].filter(visible).length,canvas:[...document.querySelectorAll('canvas,iframe,video,svg')].filter(visible).length,
    traceback:/Traceback \(most recent call last\)|AttributeError: areHintsEnabled|PythonError/.test(body),fatal:/Application error: a client-side exception has occurred|Application error: a server-side exception has occurred|Internal Server Error|This deployment is paused|DEPLOYMENT_NOT_FOUND/.test(body),
    login:/^\s*(?:Sign in|Log in|Authentication required)\b/i.test(body)&&body.length<600,overflow:Math.max(0,document.documentElement.scrollWidth-document.documentElement.clientWidth)};
  });
  let state='SMOKE_OK';
  if(view.traceback||view.fatal)state='VISIBLE_CRASH';
  else if(view.login)state='PROTECTED_OR_LOGIN';
  else if(view.chars<12&&view.controls===0&&view.canvas===0)state='BLANK_REVIEW';
  else if(errors.size||assets.size)state='ERROR_REVIEW';
  else if(python&&!await page.evaluate(()=>Boolean(window.game&&window.pyscript_ready)))state='STARTUP_REVIEW';
  return {state,http,errors:[...errors],assets:[...assets],overflow:view.overflow};
 }catch(e){return {state:'NAVIGATION_REVIEW',reason:e.name==='TimeoutError'?'timeout':'navigation-error',errors:[...errors]};}
 finally{await context.close();}
}
try{
 for(const row of selected){
  // Each target gets a fresh browser context; check mobile and desktop on clean boots.
  const desktop=await visit(row,{width:1280,height:900});
  const mobile=desktop.state==='HTTP_FAILURE'||desktop.state==='PROTECTED'?{state:'NOT_RUN'}:await visit(row,{width:390,height:844});
  const result={...row,desktop,mobile};
  results.push(result);console.log('SITE '+JSON.stringify(result));
 }
}finally{await browser.close();writeFileSync('deployment-smoke-results.json',JSON.stringify({registryGeneratedAt:data.generatedAt,total:rows.length,shard,count,results},null,2));}
console.log('SHARD_COMPLETE '+JSON.stringify({shard,checked:results.length,total:rows.length}));
