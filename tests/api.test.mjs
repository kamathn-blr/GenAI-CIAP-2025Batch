import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createRequire} from "node:module";
import {dirname,resolve} from "node:path";
import test from "node:test";
import {fileURLToPath} from "node:url";
import ts from "typescript";

const require=createRequire(import.meta.url);
const moduleSystem=require("node:module");
const originalResolveFilename=moduleSystem._resolveFilename;
moduleSystem._resolveFilename=function(request,parent,isMain,options){
 if(typeof request==="string"&&request.startsWith("@/")){
  request=resolve(dirname(fileURLToPath(import.meta.url)),"..",`${request.slice(2)}.ts`);
 }
 return originalResolveFilename.call(this,request,parent,isMain,options);
};
require.extensions[".ts"]=(module,filename)=>{
 const source=readFileSync(filename,"utf8");
 const output=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText;
 module._compile(output,filename);
};

const {checkApiKeyValue}=require("../lib/auth-core.ts");
const {checkLocalRateLimit}=require("../lib/rate-limit.ts");
const {checkDistributedRateLimit}=require("../lib/distributed-rate-limit.ts");
const {readJsonBody}=require("../lib/http-json.ts");
const {validateGenerationRequest}=require("../lib/request-validation.ts");
const {generateStructuredTests,parseGeneratedTests}=require("../lib/gemini.ts");
const {isPublicAddress}=require("../lib/webhook-security.ts");
const {createWebhookSignature,verifyWebhookSignature}=require("../lib/webhook-signature.ts");
const {POST:generateApiPost}=require("../app/api/v1/generate-tests/route.ts");
const {POST:generateBrowserPost}=require("../app/api/generate/route.ts");
const {POST:webhookPost}=require("../app/api/v1/webhooks/test/route.ts");
const {GET:docsGet}=require("../app/api/docs/route.ts");
const {NextRequest}=require("next/server");

let requestIpCounter=1;
function nextRequestIp(){
 const octet=requestIpCounter%254+1;
 requestIpCounter++;
 return `198.51.100.${octet}`;
}

function apiRequest({apiKey,body="{}",clientIp=nextRequestIp()}={}){
 const headers={"content-type":"application/json","x-vercel-forwarded-for":clientIp};
 if(apiKey)headers["x-api-key"]=apiKey;
 return new NextRequest("http://localhost/api/v1/generate-tests",{method:"POST",headers,body});
}

function webhookRequest({apiKey,body="{}",clientIp=nextRequestIp()}={}){
 const headers={"content-type":"application/json","x-vercel-forwarded-for":clientIp};
 if(apiKey)headers["x-api-key"]=apiKey;
 return new NextRequest("http://localhost/api/v1/webhooks/test",{method:"POST",headers,body});
}

function browserRequest({body="{}",clientKey=nextRequestIp()}={}){
 return new NextRequest("http://localhost/api/generate",{
  method:"POST",
  headers:{"content-type":"application/json","x-vercel-forwarded-for":clientKey},
  body,
 });
}

test("OpenAPI documents the implemented endpoints and response codes",async()=>{
 const response=await docsGet();
 assert.equal(response.status,200);
 const document=await response.json();
 assert.ok(document.paths["/api/docs"]);
 assert.ok(document.paths["/api/generate"]);
 assert.ok(document.paths["/api/v1/generate-tests"]);
 assert.ok(document.paths["/api/v1/webhooks/test"]);
 assert.ok(document.paths["/api/generate"].post.responses["429"]);
 assert.ok(document.paths["/api/v1/generate-tests"].post.responses["429"]);
 assert.ok(document.paths["/api/v1/webhooks/test"].post.responses["429"]);
 assert.ok(document.components.schemas.GenerateTestsResponse.properties.tests);
 assert.ok(document.components.schemas.WebhookTestResponse);
});

test("Redis URL preflight logs safe reasons for each invalid configuration",async()=>{
 const previousNodeEnv=process.env.NODE_ENV;
 const previousUrl=process.env.UPSTASH_REDIS_REST_URL;
 const previousToken=process.env.UPSTASH_REDIS_REST_TOKEN;
 const previousFetch=globalThis.fetch;
 const previousConsoleError=console.error;
 const diagnosticLogs=[];
 process.env.NODE_ENV="production";
 process.env.UPSTASH_REDIS_REST_TOKEN="test-redis-token";
 globalThis.fetch=async()=>{throw new Error("Invalid URL must be rejected before fetch.");};
 console.error=(...args)=>diagnosticLogs.push(args);
 try{
  const request=new Request("http://localhost",{headers:{"x-vercel-forwarded-for":"203.0.113.30"}});
  const invalidCases=[
   {url:undefined,reason:"url_missing"},
   {url:"not-a-url",reason:"url_parse_failed"},
   {url:"https://test-redis.upstash.io /",reason:"url_whitespace_invalid"},
   {url:"http://test-redis.upstash.io",reason:"url_protocol_invalid"},
   {url:"https://test-redis.example.com",reason:"url_hostname_invalid"},
   {url:"https://user:url-secret@test-redis.upstash.io",reason:"url_credentials_embedded"},
  ];
  for(const invalidCase of invalidCases){
   if(invalidCase.url===undefined)delete process.env.UPSTASH_REDIS_REST_URL;
   else process.env.UPSTASH_REDIS_REST_URL=invalidCase.url;
   assert.deepEqual(await checkDistributedRateLimit(request,"dashboard"),{allowed:false,reason:"unavailable"});
  }
  const diagnostics=JSON.stringify(diagnosticLogs);
  for(const {reason} of invalidCases)assert.match(diagnostics,new RegExp(reason));
  assert.doesNotMatch(diagnostics,/test-redis\.upstash\.io|url-secret|test-redis-token/);
 }finally{
  globalThis.fetch=previousFetch;
  console.error=previousConsoleError;
  if(previousNodeEnv===undefined)delete process.env.NODE_ENV;
  else process.env.NODE_ENV=previousNodeEnv;
  if(previousUrl===undefined)delete process.env.UPSTASH_REDIS_REST_URL;
  else process.env.UPSTASH_REDIS_REST_URL=previousUrl;
  if(previousToken===undefined)delete process.env.UPSTASH_REDIS_REST_TOKEN;
  else process.env.UPSTASH_REDIS_REST_TOKEN=previousToken;
 }
});

test("Redis URL validation accepts trimmed HTTPS Upstash URLs with a trailing slash",async()=>{
 const previousNodeEnv=process.env.NODE_ENV;
 const previousUrl=process.env.UPSTASH_REDIS_REST_URL;
 const previousToken=process.env.UPSTASH_REDIS_REST_TOKEN;
 const previousFetch=globalThis.fetch;
 process.env.NODE_ENV="production";
 process.env.UPSTASH_REDIS_REST_URL=" \nhttps://test-redis.upstash.io/\t ";
 process.env.UPSTASH_REDIS_REST_TOKEN="test-redis-token";
 let requestUrl="";
 globalThis.fetch=async(url,options)=>{
  requestUrl=String(url);
  const batch=JSON.parse(options.body);
  assert.equal(batch[0][0],"evalsha");
  return new Response(JSON.stringify([{result:[1,10]}]),{status:200});
 };
 try{
  const request=new Request("http://localhost",{headers:{"x-vercel-forwarded-for":"203.0.113.30"}});
  assert.deepEqual(await checkDistributedRateLimit(request,"dashboard"),{allowed:true});
  assert.equal(new URL(requestUrl).hostname,"test-redis.upstash.io");
  assert.equal(new URL(requestUrl).pathname,"/pipeline");
 }finally{
  globalThis.fetch=previousFetch;
  if(previousNodeEnv===undefined)delete process.env.NODE_ENV;
  else process.env.NODE_ENV=previousNodeEnv;
  if(previousUrl===undefined)delete process.env.UPSTASH_REDIS_REST_URL;
  else process.env.UPSTASH_REDIS_REST_URL=previousUrl;
  if(previousToken===undefined)delete process.env.UPSTASH_REDIS_REST_TOKEN;
  else process.env.UPSTASH_REDIS_REST_TOKEN=previousToken;
 }
});

test("Redis URL validation rejects non-HTTPS and non-Upstash endpoints without logging URL values",async()=>{
 const previousNodeEnv=process.env.NODE_ENV;
 const previousUrl=process.env.UPSTASH_REDIS_REST_URL;
 const previousToken=process.env.UPSTASH_REDIS_REST_TOKEN;
 const previousFetch=globalThis.fetch;
 const previousConsoleError=console.error;
 const diagnosticLogs=[];
 process.env.NODE_ENV="production";
 process.env.UPSTASH_REDIS_REST_TOKEN="test-redis-token";
 let requestCount=0;
 globalThis.fetch=async()=>{
  requestCount++;
  return new Response(JSON.stringify([{result:[1,10]}]),{status:200});
 };
 console.error=(...args)=>diagnosticLogs.push(args);
 try{
  const request=new Request("http://localhost",{headers:{"x-vercel-forwarded-for":"203.0.113.30"}});
  const invalidUrls=[
   "http://test-redis.upstash.io",
   "https://upstash.io",
   "https://test-redis.upstash.io.evil.example",
   "https://user:url-secret@test-redis.upstash.io",
  ];
  for(const url of invalidUrls){
   process.env.UPSTASH_REDIS_REST_URL=url;
   assert.deepEqual(await checkDistributedRateLimit(request,"dashboard"),{allowed:false,reason:"unavailable"});
  }
  assert.equal(requestCount,0);
  const diagnostics=JSON.stringify(diagnosticLogs);
  assert.doesNotMatch(diagnostics,/test-redis\.upstash\.io|url-secret|test-redis-token/);
 }finally{
  globalThis.fetch=previousFetch;
  console.error=previousConsoleError;
  if(previousNodeEnv===undefined)delete process.env.NODE_ENV;
  else process.env.NODE_ENV=previousNodeEnv;
  if(previousUrl===undefined)delete process.env.UPSTASH_REDIS_REST_URL;
  else process.env.UPSTASH_REDIS_REST_URL=previousUrl;
  if(previousToken===undefined)delete process.env.UPSTASH_REDIS_REST_TOKEN;
  else process.env.UPSTASH_REDIS_REST_TOKEN=previousToken;
 }
});

test("shared rate limiter uses atomic Redis scripts and returns denied decisions",async()=>{
 const previousNodeEnv=process.env.NODE_ENV;
 const previousUrl=process.env.UPSTASH_REDIS_REST_URL;
 const previousToken=process.env.UPSTASH_REDIS_REST_TOKEN;
 const previousFetch=globalThis.fetch;
 process.env.NODE_ENV="production";
 process.env.UPSTASH_REDIS_REST_URL="https://test-redis.upstash.io";
 process.env.UPSTASH_REDIS_REST_TOKEN="test-redis-token";
 let scriptCalls=0;
 const commands=[];
 globalThis.fetch=async(_url,options)=>{
  const batch=JSON.parse(options.body);
  commands.push(...batch);
  const [command]=batch;
  assert.equal(command[0],"evalsha");
  scriptCalls++;
  return new Response(JSON.stringify([{result:[scriptCalls<=10?10-scriptCalls:-1,10]}]),{status:200});
 };
 try{
  const request=new Request("http://localhost",{headers:{"x-vercel-forwarded-for":"203.0.113.31"}});
  for(let attempt=0;attempt<10;attempt++){
   assert.deepEqual(await checkDistributedRateLimit(request,"dashboard"),{allowed:true},JSON.stringify(commands));
  }
  const denied=await checkDistributedRateLimit(request,"dashboard");
  assert.equal(denied.allowed,false);
  if(!denied.allowed){
   assert.equal(denied.reason,"limited");
   assert.ok(denied.retryAfterSeconds>0);
  }
  assert.ok(commands.length>0);
  assert.ok(commands.every(command=>command[0]==="evalsha"));
  assert.ok(commands.every(command=>!JSON.stringify(command).includes("203.0.113.31")));
 }finally{
  globalThis.fetch=previousFetch;
  if(previousNodeEnv===undefined)delete process.env.NODE_ENV;
  else process.env.NODE_ENV=previousNodeEnv;
  if(previousUrl===undefined)delete process.env.UPSTASH_REDIS_REST_URL;
  else process.env.UPSTASH_REDIS_REST_URL=previousUrl;
  if(previousToken===undefined)delete process.env.UPSTASH_REDIS_REST_TOKEN;
  else process.env.UPSTASH_REDIS_REST_TOKEN=previousToken;
 }
});

test("shared rate limiter accepts Vercel's standard forwarded IP header",async()=>{
 const previousNodeEnv=process.env.NODE_ENV;
 const previousUrl=process.env.UPSTASH_REDIS_REST_URL;
 const previousToken=process.env.UPSTASH_REDIS_REST_TOKEN;
 const previousFetch=globalThis.fetch;
 process.env.NODE_ENV="production";
 process.env.UPSTASH_REDIS_REST_URL="https://test-redis.upstash.io";
 process.env.UPSTASH_REDIS_REST_TOKEN="test-redis-token";
 let requestCount=0;
 globalThis.fetch=async()=>{
  requestCount++;
  return new Response(JSON.stringify([{result:[1,10]}]),{status:200});
 };
 try{
  const request=new Request("http://localhost",{headers:{"x-forwarded-for":"203.0.113.33"}});
  assert.deepEqual(await checkDistributedRateLimit(request,"dashboard"),{allowed:true});
  assert.equal(requestCount,1);
 }finally{
  globalThis.fetch=previousFetch;
  if(previousNodeEnv===undefined)delete process.env.NODE_ENV;
  else process.env.NODE_ENV=previousNodeEnv;
  if(previousUrl===undefined)delete process.env.UPSTASH_REDIS_REST_URL;
  else process.env.UPSTASH_REDIS_REST_URL=previousUrl;
  if(previousToken===undefined)delete process.env.UPSTASH_REDIS_REST_TOKEN;
  else process.env.UPSTASH_REDIS_REST_TOKEN=previousToken;
 }
});

test("versioned generation uses the production Redis limit and returns Retry-After when exceeded",async()=>{
 const previousNodeEnv=process.env.NODE_ENV;
 const previousUrl=process.env.UPSTASH_REDIS_REST_URL;
 const previousToken=process.env.UPSTASH_REDIS_REST_TOKEN;
 const previousApiKey=process.env.TESTGEN_API_KEY;
 const previousFetch=globalThis.fetch;
 process.env.NODE_ENV="production";
 process.env.UPSTASH_REDIS_REST_URL="https://test-redis.upstash.io";
 process.env.UPSTASH_REDIS_REST_TOKEN="test-redis-token";
 process.env.TESTGEN_API_KEY="route-test-secret";
 let redisCalls=0;
 globalThis.fetch=async(_url,options)=>{
  const commands=JSON.parse(options.body);
  assert.equal(commands[0][0],"evalsha");
  redisCalls++;
  return new Response(JSON.stringify([{result:[redisCalls<=30?30-redisCalls:-1,Date.now()+60_000]}]),{status:200});
 };
 try{
  const clientIp="203.0.113.34";
  for(let attempt=0;attempt<30;attempt++){
   const response=await generateApiPost(apiRequest({apiKey:"route-test-secret",body:"{}",clientIp}));
   assert.equal(response.status,400);
  }
  const limited=await generateApiPost(apiRequest({apiKey:"route-test-secret",body:"{}",clientIp}));
  assert.equal(limited.status,429);
  assert.ok(Number(limited.headers.get("retry-after"))>0);
  assert.equal(redisCalls,31);
 }finally{
  globalThis.fetch=previousFetch;
  if(previousNodeEnv===undefined)delete process.env.NODE_ENV;
  else process.env.NODE_ENV=previousNodeEnv;
  if(previousUrl===undefined)delete process.env.UPSTASH_REDIS_REST_URL;
  else process.env.UPSTASH_REDIS_REST_URL=previousUrl;
  if(previousToken===undefined)delete process.env.UPSTASH_REDIS_REST_TOKEN;
  else process.env.UPSTASH_REDIS_REST_TOKEN=previousToken;
  if(previousApiKey===undefined)delete process.env.TESTGEN_API_KEY;
  else process.env.TESTGEN_API_KEY=previousApiKey;
 }
});

test("rate limiting fails closed when Redis is missing or unavailable in production",async()=>{
 const previousNodeEnv=process.env.NODE_ENV;
 const previousUrl=process.env.UPSTASH_REDIS_REST_URL;
 const previousToken=process.env.UPSTASH_REDIS_REST_TOKEN;
 const previousApiKey=process.env.TESTGEN_API_KEY;
 const previousWebhookSecret=process.env.WEBHOOK_SIGNING_SECRET;
 const previousFetch=globalThis.fetch;
 const previousConsoleError=console.error;
 const diagnosticLogs=[];
 process.env.NODE_ENV="production";
 process.env.TESTGEN_API_KEY="route-test-secret";
 process.env.WEBHOOK_SIGNING_SECRET="webhook-route-secret";
 delete process.env.UPSTASH_REDIS_REST_URL;
 delete process.env.UPSTASH_REDIS_REST_TOKEN;
 try{
  const browserUnavailable=await generateBrowserPost(browserRequest({body:"{}"}));
  assert.equal(browserUnavailable.status,503);
  assert.deepEqual(await browserUnavailable.json(),{success:false,error:"Rate limiting is temporarily unavailable. Try again later."});
  const apiUnavailable=await generateApiPost(apiRequest({apiKey:"route-test-secret"}));
  assert.equal(apiUnavailable.status,503);
  assert.deepEqual(await apiUnavailable.json(),{success:false,error:"Rate limiting is temporarily unavailable. Try again later."});
  const webhookUnavailable=await webhookPost(webhookRequest({apiKey:"route-test-secret"}));
  assert.equal(webhookUnavailable.status,503);
  assert.deepEqual(await webhookUnavailable.json(),{success:false,error:"Rate limiting is temporarily unavailable. Try again later."});

  process.env.UPSTASH_REDIS_REST_URL="https://test-redis.upstash.io";
  process.env.UPSTASH_REDIS_REST_TOKEN="test-redis-token";
  globalThis.fetch=async()=>{throw Object.assign(new Error("test-redis-token"),{status:401});};
  console.error=(...args)=>diagnosticLogs.push(args);
  const unavailable=await checkDistributedRateLimit(
   new Request("http://localhost",{headers:{"x-vercel-forwarded-for":"203.0.113.32"}}),
   "dashboard",
  );
  assert.deepEqual(unavailable,{allowed:false,reason:"unavailable"});
  const diagnostics=JSON.stringify(diagnosticLogs);
  assert.match(diagnostics,/redis_http_error/);
  assert.match(diagnostics,/401/);
  assert.doesNotMatch(diagnostics,/test-redis-token/);
 }finally{
  globalThis.fetch=previousFetch;
  console.error=previousConsoleError;
  if(previousNodeEnv===undefined)delete process.env.NODE_ENV;
  else process.env.NODE_ENV=previousNodeEnv;
  if(previousUrl===undefined)delete process.env.UPSTASH_REDIS_REST_URL;
  else process.env.UPSTASH_REDIS_REST_URL=previousUrl;
  if(previousToken===undefined)delete process.env.UPSTASH_REDIS_REST_TOKEN;
  else process.env.UPSTASH_REDIS_REST_TOKEN=previousToken;
  if(previousApiKey===undefined)delete process.env.TESTGEN_API_KEY;
  else process.env.TESTGEN_API_KEY=previousApiKey;
  if(previousWebhookSecret===undefined)delete process.env.WEBHOOK_SIGNING_SECRET;
  else process.env.WEBHOOK_SIGNING_SECRET=previousWebhookSecret;
 }
});

test("dashboard generation returns validation and rate-limit status codes",async()=>{
 const malformed=await generateBrowserPost(browserRequest({body:"{"}));
 assert.equal(malformed.status,400);

 const oversized=await generateBrowserPost(browserRequest({
  body:JSON.stringify({language:"Python",framework:"pytest",sourceCode:"x".repeat(18001)}),
 }));
 assert.equal(oversized.status,413);

 const clientKey="203.0.113.25";
 for(let attempt=0;attempt<10;attempt++){
  const response=await generateBrowserPost(browserRequest({body:"{",clientKey}));
  assert.equal(response.status,400);
 }
 const limited=await generateBrowserPost(browserRequest({body:"{",clientKey}));
 assert.equal(limited.status,429);
 assert.ok(Number(limited.headers.get("retry-after"))>0);
});

test("versioned generation and webhook endpoints enforce their development limits",async()=>{
 const previousNodeEnv=process.env.NODE_ENV;
 const previousUrl=process.env.UPSTASH_REDIS_REST_URL;
 const previousToken=process.env.UPSTASH_REDIS_REST_TOKEN;
 const previousApiKey=process.env.TESTGEN_API_KEY;
 const previousWebhookSecret=process.env.WEBHOOK_SIGNING_SECRET;
 process.env.NODE_ENV="development";
 delete process.env.UPSTASH_REDIS_REST_URL;
 delete process.env.UPSTASH_REDIS_REST_TOKEN;
 process.env.TESTGEN_API_KEY="route-test-secret";
 process.env.WEBHOOK_SIGNING_SECRET="webhook-route-secret";
 try{
  const clientIp="203.0.113.40";
  for(let attempt=0;attempt<30;attempt++){
   assert.equal((await generateApiPost(apiRequest({apiKey:"route-test-secret",body:"{",clientIp}))).status,400);
  }
  const apiLimited=await generateApiPost(apiRequest({apiKey:"route-test-secret",body:"{",clientIp}));
  assert.equal(apiLimited.status,429);

  const webhookIp="203.0.113.41";
  for(let attempt=0;attempt<20;attempt++){
   assert.equal((await webhookPost(webhookRequest({apiKey:"route-test-secret",body:"{}",clientIp:webhookIp}))).status,400);
  }
  const webhookLimited=await webhookPost(webhookRequest({apiKey:"route-test-secret",body:"{}",clientIp:webhookIp}));
  assert.equal(webhookLimited.status,429);
  assert.ok(Number(webhookLimited.headers.get("retry-after"))>0);
 }finally{
  if(previousNodeEnv===undefined)delete process.env.NODE_ENV;
  else process.env.NODE_ENV=previousNodeEnv;
  if(previousUrl===undefined)delete process.env.UPSTASH_REDIS_REST_URL;
  else process.env.UPSTASH_REDIS_REST_URL=previousUrl;
  if(previousToken===undefined)delete process.env.UPSTASH_REDIS_REST_TOKEN;
  else process.env.UPSTASH_REDIS_REST_TOKEN=previousToken;
  if(previousApiKey===undefined)delete process.env.TESTGEN_API_KEY;
  else process.env.TESTGEN_API_KEY=previousApiKey;
  if(previousWebhookSecret===undefined)delete process.env.WEBHOOK_SIGNING_SECRET;
  else process.env.WEBHOOK_SIGNING_SECRET=previousWebhookSecret;
 }
});

test("accepts a valid API key",()=>{
 assert.equal(checkApiKeyValue("valid-secret","valid-secret"),null);
});

test("rejects a missing API key",()=>{
 assert.equal(checkApiKeyValue(null,"valid-secret"),"missing");
});

test("rejects an invalid API key",()=>{
 assert.equal(checkApiKeyValue("wrong-secret","valid-secret"),"invalid");
});

test("versioned API rejects a missing key and malformed request",async()=>{
 const previousKey=process.env.TESTGEN_API_KEY;
 process.env.TESTGEN_API_KEY="route-test-secret";
 try{
  const unauthorized=await generateApiPost(apiRequest());
  assert.equal(unauthorized.status,401);
  const invalid=await generateApiPost(apiRequest({apiKey:"route-test-secret",body:"{"}));
  assert.equal(invalid.status,400);
  const incomplete=await generateApiPost(apiRequest({apiKey:"route-test-secret",body:JSON.stringify({language:"Python"})}));
  assert.equal(incomplete.status,400);
 }finally{
  if(previousKey===undefined)delete process.env.TESTGEN_API_KEY;
  else process.env.TESTGEN_API_KEY=previousKey;
 }
});

test("generation routes return successful structured responses",async()=>{
 const previousApiKey=process.env.TESTGEN_API_KEY;
 const previousGeminiKey=process.env.GEMINI_API_KEY;
 const previousGeminiModel=process.env.GEMINI_MODEL;
 const previousFetch=globalThis.fetch;
 process.env.TESTGEN_API_KEY="route-test-secret";
 process.env.GEMINI_API_KEY="test-gemini-key";
 process.env.GEMINI_MODEL="gemini-3.5-flash-lite";
 globalThis.fetch=async(url,options)=>{
  assert.equal(new URL(url).pathname,"/v1beta/models/gemini-3.5-flash-lite:generateContent");
  assert.equal(options.headers["x-goog-api-key"],"test-gemini-key");
  assert.doesNotMatch(url,/test-gemini-key/);
  const requestBody=JSON.parse(options.body);
  assert.equal(requestBody.contents[0].role,"user");
  assert.equal(typeof requestBody.contents[0].parts[0].text,"string");
  assert.equal(requestBody.generationConfig.responseMimeType,"application/json");
  const prompt=requestBody.contents[0].parts[0].text;
  assert.match(prompt,/Cover each distinct scenario once/);
  assert.match(prompt,/clearly labeled sections/);
  assert.match(prompt,/pytest\.approx/);
  assert.match(prompt,/Avoid redundant exception tests/);
  assert.match(prompt,/stable, meaningful message/);
  assert.match(prompt,/Never guess a module filename/);
  return new Response(JSON.stringify({candidates:[{content:{parts:[{text:JSON.stringify({
   generated_test_code:"def test_add(): assert add(1, 2) == 3",
   test_case_count:1,
   normal_cases:["adds positive values"],
   boundary_cases:[],
   edge_cases:[],
   invalid_input_cases:[],
   exception_cases:[],
   assumptions:[],
  })}]}}]}),{status:200});
 };
 const body=JSON.stringify({language:"Python",framework:"pytest",sourceCode:"def add(a, b): return a + b"});
 try{
  const apiResponse=await generateApiPost(apiRequest({apiKey:"route-test-secret",body}));
  const browserResponse=await generateBrowserPost(browserRequest({body}));
  assert.equal(apiResponse.status,200);
  assert.equal(browserResponse.status,200);
  const result=await apiResponse.json();
  assert.equal(result.tests,result.generated_test_code);
  assert.equal(result.test_case_count,1);
  assert.ok(Number.isFinite(Date.parse(result.generatedAt)));
 }finally{
  globalThis.fetch=previousFetch;
  if(previousApiKey===undefined)delete process.env.TESTGEN_API_KEY;
  else process.env.TESTGEN_API_KEY=previousApiKey;
  if(previousGeminiKey===undefined)delete process.env.GEMINI_API_KEY;
  else process.env.GEMINI_API_KEY=previousGeminiKey;
  if(previousGeminiModel===undefined)delete process.env.GEMINI_MODEL;
  else process.env.GEMINI_MODEL=previousGeminiModel;
 }
});

test("generation routes return 503 when Gemini is not configured",async()=>{
 const previousApiKey=process.env.TESTGEN_API_KEY;
 const previousGeminiKey=process.env.GEMINI_API_KEY;
 const body=JSON.stringify({language:"Python",framework:"pytest",sourceCode:"def add(a, b): return a + b"});
 try{
  delete process.env.TESTGEN_API_KEY;
  const unconfiguredAuth=await generateApiPost(apiRequest({body:"{}"}));
  assert.equal(unconfiguredAuth.status,503);
  process.env.TESTGEN_API_KEY="route-test-secret";
  delete process.env.GEMINI_API_KEY;
  const apiResponse=await generateApiPost(apiRequest({apiKey:"route-test-secret",body}));
  const browserResponse=await generateBrowserPost(browserRequest({body}));
  assert.equal(apiResponse.status,503);
  assert.equal(browserResponse.status,503);
 }finally{
  if(previousApiKey===undefined)delete process.env.TESTGEN_API_KEY;
  else process.env.TESTGEN_API_KEY=previousApiKey;
  if(previousGeminiKey===undefined)delete process.env.GEMINI_API_KEY;
  else process.env.GEMINI_API_KEY=previousGeminiKey;
 }
});

test("versioned API sanitizes Gemini upstream failures",async()=>{
 const previousKey=process.env.TESTGEN_API_KEY;
 const previousGeminiKey=process.env.GEMINI_API_KEY;
 const previousFetch=globalThis.fetch;
 process.env.TESTGEN_API_KEY="route-test-secret";
 process.env.GEMINI_API_KEY="server-only-secret";
 globalThis.fetch=async()=>new Response(JSON.stringify({error:{message:"private upstream diagnostic"}}),{status:500});
 try{
  const response=await generateApiPost(apiRequest({apiKey:"route-test-secret",body:JSON.stringify({language:"Python",framework:"pytest",sourceCode:"def add(a, b): return a + b"})}));
  assert.equal(response.status,502);
  const body=await response.json();
  assert.equal(body.success,false);
  assert.doesNotMatch(JSON.stringify(body),/private upstream diagnostic|server-only-secret/);
 }finally{
  globalThis.fetch=previousFetch;
  if(previousKey===undefined)delete process.env.TESTGEN_API_KEY;
  else process.env.TESTGEN_API_KEY=previousKey;
  if(previousGeminiKey===undefined)delete process.env.GEMINI_API_KEY;
  else process.env.GEMINI_API_KEY=previousGeminiKey;
 }
});

test("rate limits repeated development requests",()=>{
 const key=`rate-test-${Date.now()}`;
 for(let attempt=0;attempt<10;attempt++)assert.equal(checkLocalRateLimit(key,10,1000).allowed,true);
 assert.deepEqual(checkLocalRateLimit(key,10,1000),{allowed:false,retryAfterSeconds:60});
 assert.equal(checkLocalRateLimit(key,10,61000).allowed,true);
});

test("rejects invalid generation request bodies",()=>{
 assert.equal(validateGenerationRequest(null).status,400);
 assert.equal(validateGenerationRequest({language:"Python",framework:"pytest",sourceCode:" "}).status,400);
 assert.equal(validateGenerationRequest({language:"Python",framework:"pytest",sourceCode:"x".repeat(18001)}).status,413);
});

test("derives test count from validated category arrays",()=>{
 const parsed=parseGeneratedTests(JSON.stringify({
  generated_test_code:"def test_add(): pass",
  test_case_count:99,
  normal_cases:["adds positive values"],
  boundary_cases:[],
  edge_cases:["handles zero"],
  invalid_input_cases:[],
  exception_cases:[],
  assumptions:[],
 }),"def add(a, b): return a + b");
 assert.equal(parsed.test_case_count,2);
});

test("cleans malformed Python fragments while preserving valid tests",()=>{
 const generatedCode=[
  "def:",
  "",
  "pass",
  "",
  "import pytest",
  "from module_under_test import calculate_discount",
  "",
  "def test_empty():",
  "    pass",
  "",
  "def test_missing_body():",
  "",
  "def test_discount_calculation():",
  "    assert calculate_discount(100, 0.1) == 90",
  "    pass",
  "",
  "def test_invalid_discount_raises():",
  "    with pytest.raises(ValueError):",
  "        calculate_discount(-1, 0.1)",
 ].join("\n");
 const parsed=parseGeneratedTests(JSON.stringify({
  generated_test_code:generatedCode,
  test_case_count:2,
  normal_cases:["calculates a discount"],
  boundary_cases:[],
  edge_cases:[],
  invalid_input_cases:["rejects a negative amount"],
  exception_cases:[],
  assumptions:[],
 }),"def calculate_discount(amount, rate): return amount * (1 - rate)","Python");
 assert.doesNotMatch(parsed.generated_test_code,/\bdef\s*:/);
 assert.doesNotMatch(parsed.generated_test_code,/def test_empty|def test_missing_body/);
 assert.doesNotMatch(parsed.generated_test_code,/^\s*pass\s*$/m);
 assert.match(parsed.generated_test_code,/assert calculate_discount\(100, 0\.1\) == 90/);
 assert.match(parsed.generated_test_code,/with pytest\.raises\(ValueError\):/);
 assert.match(parsed.generated_test_code,/calculate_discount\(-1, 0\.1\)/);
 assert.match(parsed.generated_test_code,/^# Replace "module_under_test".*$/m);
 assert.match(parsed.generated_test_code,/^from module_under_test import calculate_discount$/m);
});

test("does not apply Python cleanup to other languages",()=>{
 const generatedCode="def:";
 const parsed=parseGeneratedTests(JSON.stringify({
  generated_test_code:generatedCode,
  test_case_count:0,
  normal_cases:[],
  boundary_cases:[],
  edge_cases:[],
  invalid_input_cases:[],
  exception_cases:[],
  assumptions:[],
 }),"source","JavaScript");
 assert.equal(parsed.generated_test_code,generatedCode);
});

test("rejects Python output that remains syntactically invalid after cleanup",()=>{
 const generatedCode="def test_broken(:\n    assert True";
 assert.throws(()=>parseGeneratedTests(JSON.stringify({
  generated_test_code:generatedCode,
  test_case_count:1,
  normal_cases:["example"],
  boundary_cases:[],
  edge_cases:[],
  invalid_input_cases:[],
  exception_cases:[],
  assumptions:[],
 }),"source","Python"),/Python test code with invalid syntax/);
});

test("rejects malformed Gemini structured output",()=>{
 assert.throws(()=>parseGeneratedTests("not JSON","def add(a, b): return a + b"),/malformed structured output/);
});

test("rejects private and accepts public webhook destination addresses",()=>{
 assert.equal(isPublicAddress("127.0.0.1"),false);
 assert.equal(isPublicAddress("10.0.0.1"),false);
 assert.equal(isPublicAddress("::1"),false);
 assert.equal(isPublicAddress("::ffff:192.168.1.1"),false);
 assert.equal(isPublicAddress("8.8.8.8"),true);
 assert.equal(isPublicAddress("2001:4860:4860::8888"),true);
});

test("creates and verifies webhook HMAC signatures",()=>{
 const payload="{\"event\":\"test.event\"}";
 const signature=createWebhookSignature(payload,"webhook-test-secret");
 assert.match(signature,/^[a-f0-9]{64}$/);
 assert.equal(verifyWebhookSignature(payload,"webhook-test-secret",signature),true);
 assert.equal(verifyWebhookSignature(payload,"webhook-test-secret",`${signature}z`),false);
 assert.equal(verifyWebhookSignature(`${payload} `,"webhook-test-secret",signature),false);
 assert.equal(verifyWebhookSignature(payload,"wrong-secret",signature),false);
});

test("hides Gemini error details when the API fails",async()=>{
 const previousKey=process.env.GEMINI_API_KEY;
 const previousFetch=globalThis.fetch;
 process.env.GEMINI_API_KEY="server-only-secret";
 globalThis.fetch=async()=>new Response(JSON.stringify({error:{message:"private upstream diagnostic"}}),{status:500});
 try{
  await assert.rejects(generateStructuredTests("def add(a, b): return a + b","Python","pytest"),error=>{
   assert.equal(error.statusCode,502);
   assert.doesNotMatch(error.message,/private upstream diagnostic|server-only-secret/);
   return true;
  });
 }finally{
  globalThis.fetch=previousFetch;
  if(previousKey===undefined)delete process.env.GEMINI_API_KEY;
  else process.env.GEMINI_API_KEY=previousKey;
 }
});

test("classifies Gemini authentication, model, and quota errors without reading error bodies",async()=>{
 const previousKey=process.env.GEMINI_API_KEY;
 const previousModel=process.env.GEMINI_MODEL;
 const previousFetch=globalThis.fetch;
 process.env.GEMINI_API_KEY="server-only-secret";
 process.env.GEMINI_MODEL="gemini-3.5-flash-lite";
 const expectedErrors=[
  {status:401,message:"Gemini authentication failed. Verify the server API key configuration."},
  {status:403,message:"Gemini authentication failed. Verify the server API key configuration."},
  {status:404,message:"Configured Gemini model is unavailable. Verify GEMINI_MODEL."},
  {status:429,message:"Gemini quota or rate limit exceeded. Please try again later."},
 ];
 try{
  for(const {status,message} of expectedErrors){
   globalThis.fetch=async()=>({
    ok:false,
    status,
    json:async()=>{throw new Error("Error response body should not be read.");},
   });
   await assert.rejects(
    generateStructuredTests("def add(a, b): return a + b","Python","pytest"),
    error=>{
     assert.equal(error.statusCode,503);
     assert.equal(error.message,message);
     assert.doesNotMatch(error.message,/server-only-secret|private upstream diagnostic/);
     return true;
    },
   );
  }
 }finally{
  globalThis.fetch=previousFetch;
  if(previousKey===undefined)delete process.env.GEMINI_API_KEY;
  else process.env.GEMINI_API_KEY=previousKey;
  if(previousModel===undefined)delete process.env.GEMINI_MODEL;
  else process.env.GEMINI_MODEL=previousModel;
 }
});

test("Gemini timeout aborts the upstream request and returns a sanitized 504",async()=>{
 const previousApiKey=process.env.TESTGEN_API_KEY;
 const previousGeminiKey=process.env.GEMINI_API_KEY;
 const previousTimeout=process.env.GEMINI_TIMEOUT_MS;
 const previousFetch=globalThis.fetch;
 process.env.TESTGEN_API_KEY="route-test-secret";
 process.env.GEMINI_API_KEY="server-only-secret";
 process.env.GEMINI_TIMEOUT_MS="20";
 let aborted=false;
 globalThis.fetch=async(_url,options)=>new Promise((_resolve,reject)=>{
  options.signal.addEventListener("abort",()=>{
   aborted=true;
   reject(new Error("aborted"));
  },{once:true});
 });
 try{
  const response=await generateApiPost(apiRequest({
   apiKey:"route-test-secret",
   body:JSON.stringify({language:"Python",framework:"pytest",sourceCode:"def add(a, b): return a + b"}),
  }));
  assert.equal(response.status,504);
  const body=await response.json();
  assert.equal(body.error,"Gemini request timed out. Please try again.");
  assert.doesNotMatch(JSON.stringify(body),/server-only-secret/);
  assert.equal(aborted,true);
 }finally{
  globalThis.fetch=previousFetch;
  if(previousApiKey===undefined)delete process.env.TESTGEN_API_KEY;
  else process.env.TESTGEN_API_KEY=previousApiKey;
  if(previousGeminiKey===undefined)delete process.env.GEMINI_API_KEY;
  else process.env.GEMINI_API_KEY=previousGeminiKey;
  if(previousTimeout===undefined)delete process.env.GEMINI_TIMEOUT_MS;
  else process.env.GEMINI_TIMEOUT_MS=previousTimeout;
 }
});

test("webhook route authenticates and requires a signing secret",async()=>{
 const previousApiKey=process.env.TESTGEN_API_KEY;
 const previousSecret=process.env.WEBHOOK_SIGNING_SECRET;
 process.env.TESTGEN_API_KEY="route-test-secret";
 delete process.env.WEBHOOK_SIGNING_SECRET;
 try{
  assert.equal((await webhookPost(webhookRequest())).status,401);
  const missingSecret=await webhookPost(webhookRequest({apiKey:"route-test-secret",body:JSON.stringify({callbackUrl:"https://example.com/hook"})}));
  assert.equal(missingSecret.status,503);
 }finally{
  if(previousApiKey===undefined)delete process.env.TESTGEN_API_KEY;
  else process.env.TESTGEN_API_KEY=previousApiKey;
  if(previousSecret===undefined)delete process.env.WEBHOOK_SIGNING_SECRET;
  else process.env.WEBHOOK_SIGNING_SECRET=previousSecret;
 }
});

test("webhook delivery timeout aborts the request and reports 502",async()=>{
 const previousApiKey=process.env.TESTGEN_API_KEY;
 const previousSecret=process.env.WEBHOOK_SIGNING_SECRET;
 const previousTimeout=process.env.WEBHOOK_TIMEOUT_MS;
 const previousNodeEnv=process.env.NODE_ENV;
 const previousFetch=globalThis.fetch;
 process.env.TESTGEN_API_KEY="route-test-secret";
 process.env.WEBHOOK_SIGNING_SECRET="webhook-route-secret";
 process.env.WEBHOOK_TIMEOUT_MS="20";
 process.env.NODE_ENV="development";
 let aborted=false;
 globalThis.fetch=async(_url,options)=>new Promise((_resolve,reject)=>{
  options.signal.addEventListener("abort",()=>{
   aborted=true;
   reject(new Error("aborted"));
  },{once:true});
 });
 try{
  const response=await webhookPost(webhookRequest({
   apiKey:"route-test-secret",
   body:JSON.stringify({callbackUrl:"http://localhost:3001/hook"}),
  }));
  assert.equal(response.status,502);
  const body=await response.json();
  assert.equal(body.error,"Webhook delivery timed out.");
  assert.equal(aborted,true);
 }finally{
  globalThis.fetch=previousFetch;
  if(previousApiKey===undefined)delete process.env.TESTGEN_API_KEY;
  else process.env.TESTGEN_API_KEY=previousApiKey;
  if(previousSecret===undefined)delete process.env.WEBHOOK_SIGNING_SECRET;
  else process.env.WEBHOOK_SIGNING_SECRET=previousSecret;
  if(previousTimeout===undefined)delete process.env.WEBHOOK_TIMEOUT_MS;
  else process.env.WEBHOOK_TIMEOUT_MS=previousTimeout;
  if(previousNodeEnv===undefined)delete process.env.NODE_ENV;
  else process.env.NODE_ENV=previousNodeEnv;
 }
});

test("webhook route signs delivered payloads and blocks loopback callbacks",async()=>{
 const previousApiKey=process.env.TESTGEN_API_KEY;
 const previousSecret=process.env.WEBHOOK_SIGNING_SECRET;
 const previousFetch=globalThis.fetch;
 const previousNodeEnv=process.env.NODE_ENV;
 process.env.TESTGEN_API_KEY="route-test-secret";
 process.env.WEBHOOK_SIGNING_SECRET="webhook-route-secret";
 process.env.NODE_ENV="development";
 let deliveredBody="";
 let deliveredSignature="";
 globalThis.fetch=async(_url,options)=>{
  deliveredBody=options.body;
  deliveredSignature=options.headers["x-testgen-signature"];
  return new Response(null,{status:204});
 };
 try{
  const response=await webhookPost(webhookRequest({apiKey:"route-test-secret",body:JSON.stringify({callbackUrl:"http://localhost:3001/hook",data:{ok:true}})}));
  assert.equal(response.status,200);
  assert.equal(verifyWebhookSignature(deliveredBody,"webhook-route-secret",deliveredSignature),true);
  globalThis.fetch=async()=>new Response(null,{status:500});
  const failedDelivery=await webhookPost(webhookRequest({apiKey:"route-test-secret",body:JSON.stringify({callbackUrl:"http://localhost:3001/hook"})}));
  assert.equal(failedDelivery.status,502);
  const blocked=await webhookPost(webhookRequest({apiKey:"route-test-secret",body:JSON.stringify({callbackUrl:"https://127.0.0.1/hook"})}));
    assert.equal(blocked.status,400);
 }finally{
  globalThis.fetch=previousFetch;
  if(previousApiKey===undefined)delete process.env.TESTGEN_API_KEY;
  else process.env.TESTGEN_API_KEY=previousApiKey;
  if(previousSecret===undefined)delete process.env.WEBHOOK_SIGNING_SECRET;
  else process.env.WEBHOOK_SIGNING_SECRET=previousSecret;
  if(previousNodeEnv===undefined)delete process.env.NODE_ENV;
  else process.env.NODE_ENV=previousNodeEnv;
 }
});

test("enforces JSON byte limits and rejects malformed JSON",async()=>{
 const tooLarge=await readJsonBody(new Request("http://localhost",{method:"POST",body:"x".repeat(32)}),16);
 assert.deepEqual(tooLarge,{ok:false,status:413,error:"Request body exceeds the allowed size."});
 const malformed=await readJsonBody(new Request("http://localhost",{method:"POST",body:"{"}),64);
 assert.equal(malformed.ok,false);
 if(!malformed.ok)assert.equal(malformed.status,400);
 const valid=await readJsonBody(new Request("http://localhost",{method:"POST",body:"{\"ok\":true}"}),64);
 assert.deepEqual(valid,{ok:true,value:{ok:true}});
});