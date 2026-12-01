import {createHash} from "node:crypto";
import {isIP} from "node:net";
import {Ratelimit} from "@upstash/ratelimit";
import {Redis} from "@upstash/redis";
import {NextResponse} from "next/server";
import {checkLocalRateLimit} from "@/lib/rate-limit";

export type RateLimitEndpoint="dashboard"|"api-generation"|"webhook";

type RateLimitPolicy={limit:number};
type RateLimitResult=
 |{allowed:true}
 |{allowed:false;reason:"limited";retryAfterSeconds:number}
 |{allowed:false;reason:"unavailable"};

const policies:Record<RateLimitEndpoint,RateLimitPolicy>={
 dashboard:{limit:10},
 "api-generation":{limit:30},
 webhook:{limit:20},
};

const redisTimeoutMs=1500;
const limiters=new Map<RateLimitEndpoint,Ratelimit>();
let redis:Redis|undefined;
let redisFingerprint="";
let warnedLocalFallback=false;
let warnedBackendFailure=false;
let warnedMissingClientIp=false;
const warnedPreflightReasons=new Set<string>();

type RedisUrlFailureReason=
 |"url_missing"
 |"url_whitespace_invalid"
 |"url_parse_failed"
 |"url_protocol_invalid"
 |"url_credentials_embedded"
 |"url_hostname_invalid";
type RedisUrlValidation=
 |{ok:true;url:string}
 |{ok:false;reason:RedisUrlFailureReason};

function getClientIdentity(request:Request){
 const forwarded=request.headers.get("x-vercel-forwarded-for")??request.headers.get("x-forwarded-for");
 const candidate=forwarded?.split(",")[0].trim();
 if(candidate&&isIP(candidate))return candidate;
 if(process.env.NODE_ENV!=="production")return "local-development";
 return null;
}

function getHttpStatus(error:unknown):number|"unknown"{
 if(!error||typeof error!=="object")return "unknown";
 const candidate=error as {status?:unknown;statusCode?:unknown;response?:{status?:unknown}};
 const status=candidate.status??candidate.statusCode??candidate.response?.status;
 return typeof status==="number"&&Number.isInteger(status)&&status>=100&&status<=599?status:"unknown";
}

function getErrorCategory(error:unknown){
 if(!(error instanceof Error))return "unknown";
 if(error.name==="TimeoutError"||error.name==="AbortError")return "redis_timeout";
 if(getHttpStatus(error)!=="unknown")return "redis_http_error";
 if(error.name==="UpstashError"){
  return /\b(unauthorized|authentication|invalid token|forbidden)\b/i.test(error.message)
   ?"redis_authentication_error"
   :"redis_error";
 }
 if(error.name==="TypeError")return "redis_network_error";
 return "redis_unexpected_error";
}

function logPreflightFailure(category:string,reason:string){
 const key=`${category}:${reason}`;
 if(warnedPreflightReasons.has(key))return;
 console.error("Rate limiting unavailable.",{category,reason,httpStatus:"not_sent"});
 warnedPreflightReasons.add(key);
}

function validateRedisRestUrl(value:string):RedisUrlValidation{
 const trimmed=value.trim();
 if(!trimmed)return {ok:false,reason:"url_missing"};
 if(/\s/.test(trimmed))return {ok:false,reason:"url_whitespace_invalid"};

 let parsedUrl:URL;
 try{parsedUrl=new URL(trimmed);}
 catch{return {ok:false,reason:"url_parse_failed"};}

 const hostname=parsedUrl.hostname.toLowerCase();
 const upstashSuffix=".upstash.io";
 const subdomains=hostname.slice(0,-upstashSuffix.length).split(".");
 if(parsedUrl.protocol!=="https:")return {ok:false,reason:"url_protocol_invalid"};
 if(parsedUrl.username||parsedUrl.password)return {ok:false,reason:"url_credentials_embedded"};
 if(
  !hostname.endsWith(upstashSuffix)||
  subdomains.some(label=>!label||!/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/.test(label))
 )return {ok:false,reason:"url_hostname_invalid"};

 return {ok:true,url:parsedUrl.toString().replace(/\/$/,"")};
}

function getRedisClient(url:string,token:string){
 const fingerprint=createHash("sha256").update(url).update("\0").update(token).digest("hex");
 if(!redis||redisFingerprint!==fingerprint){
  redis=new Redis({
   url,
   token,
   retry:false,
   cache:"no-store",
   signal:()=>AbortSignal.timeout(redisTimeoutMs),
   enableTelemetry:false,
  });
  redisFingerprint=fingerprint;
  limiters.clear();
 }
 return redis;
}

function getLimiter(endpoint:RateLimitEndpoint,url:string,token:string){
 let limiter=limiters.get(endpoint);
 if(!limiter){
  limiter=new Ratelimit({
   redis:getRedisClient(url,token),
   limiter:Ratelimit.slidingWindow(policies[endpoint].limit,"1 m"),
   prefix:"testforge:rate-limit:v1",
   ephemeralCache:false,
   timeout:0,
   analytics:false,
   enableTelemetry:false,
  });
  limiters.set(endpoint,limiter);
 }
 return limiter;
}

export async function checkDistributedRateLimit(request:Request,endpoint:RateLimitEndpoint):Promise<RateLimitResult>{
 const configuredUrl=process.env.UPSTASH_REDIS_REST_URL;
 const token=process.env.UPSTASH_REDIS_REST_TOKEN;
 const hasPartialConfiguration=Boolean(configuredUrl)!==Boolean(token);

 if(!configuredUrl||!token){
  if(hasPartialConfiguration||process.env.NODE_ENV==="production"){
   logPreflightFailure(
    "redis_configuration_missing",
    !configuredUrl?"url_missing":"token_missing",
   );
   return {allowed:false,reason:"unavailable"};
  }
  if(!warnedLocalFallback){
   console.warn("Upstash Redis is not configured; using process-local limits for non-production development only.");
   warnedLocalFallback=true;
  }
  const identity=getClientIdentity(request);
  if(!identity)return {allowed:false,reason:"unavailable"};
  const identityHash=createHash("sha256").update(identity).digest("hex");
  const result=checkLocalRateLimit(`${endpoint}:${identityHash}`,policies[endpoint].limit);
  return result.allowed?{allowed:true}:{allowed:false,reason:"limited",retryAfterSeconds:result.retryAfterSeconds};
 }

 const validation=validateRedisRestUrl(configuredUrl);
 if(!validation.ok){
  logPreflightFailure("redis_url_invalid",validation.reason);
  return {allowed:false,reason:"unavailable"};
 }
 const url=validation.url;

 const identity=getClientIdentity(request);
 if(!identity){
  if(!warnedMissingClientIp){
   console.error("Rate limiting unavailable.",{category:"client_ip_missing_or_invalid",httpStatus:"not_sent"});
   warnedMissingClientIp=true;
  }
  return {allowed:false,reason:"unavailable"};
 }
 const identityHash=createHash("sha256").update(identity).digest("hex");

 try{
  const result=await getLimiter(endpoint,url,token).limit(`${endpoint}:${identityHash}`);
  if(result.success)return {allowed:true};
  return {
   allowed:false,
   reason:"limited",
   retryAfterSeconds:Math.max(1,Math.ceil((result.reset-Date.now())/1000)),
  };
 }catch(error){
  if(!warnedBackendFailure){
   console.error("Rate limiting unavailable.",{
    category:getErrorCategory(error),
    httpStatus:getHttpStatus(error),
   });
   warnedBackendFailure=true;
  }
  return {allowed:false,reason:"unavailable"};
 }
}

export function rateLimitResponse(result:Exclude<RateLimitResult,{allowed:true}>){
 if(result.reason==="limited"){
  return NextResponse.json(
   {success:false,error:"Rate limit exceeded. Try again shortly."},
   {status:429,headers:{"Retry-After":String(result.retryAfterSeconds)}},
  );
 }
 return NextResponse.json(
  {success:false,error:"Rate limiting is temporarily unavailable. Try again later."},
  {status:503},
 );
}
