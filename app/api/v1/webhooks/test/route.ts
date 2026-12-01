import {randomUUID} from "node:crypto";
import {request as httpsRequest} from "node:https";
import {isIP} from "node:net";
import {checkServerIdentity} from "node:tls";
import {NextRequest,NextResponse} from "next/server";
import {checkApiKey} from "@/lib/auth";
import {checkDistributedRateLimit,rateLimitResponse} from "@/lib/distributed-rate-limit";
import {readJsonBody} from "@/lib/http-json";
import {createWebhookSignature} from "@/lib/webhook-signature";
import {resolvePublicAddresses} from "@/lib/webhook-security";

export const runtime="nodejs";
export const maxDuration=15;

function isRecord(value:unknown):value is Record<string,unknown>{
 return typeof value==="object"&&value!==null&&!Array.isArray(value);
}

function waitForSignal<T>(promise:Promise<T>,signal:AbortSignal){
 return new Promise<T>((resolve,reject)=>{
  const onAbort=()=>reject(new Error("Webhook delivery timed out."));
  if(signal.aborted){onAbort();return;}
  signal.addEventListener("abort",onAbort,{once:true});
  void promise.then(
   value=>{signal.removeEventListener("abort",onAbort);resolve(value);},
   error=>{signal.removeEventListener("abort",onAbort);reject(error);},
  );
 });
}

async function deliverHttps(url:URL,body:string,signature:string,address:{address:string;family:number},signal:AbortSignal,timeoutMs:number){
 const host=url.hostname.replace(/^\[|\]$/g,"");
 return new Promise<number>((resolve,reject)=>{
  let settled=false;
  const finish=<T>(callback:(value:T)=>void,value:T)=>{if(!settled){settled=true;callback(value);}};
  const request=httpsRequest({
   hostname:address.address,
   family:address.family,
   port:443,
   path:`${url.pathname}${url.search}`,
   method:"POST",
   servername:isIP(host)?undefined:host,
   checkServerIdentity:(_hostname,certificate)=>checkServerIdentity(host,certificate),
   signal,
   headers:{host:url.host,"Content-Type":"application/json","x-testgen-signature":`sha256=${signature}`},
  },response=>{
   const status=response.statusCode||502;
   response.on("error",error=>finish(reject,error));
   response.on("end",()=>finish(resolve,status));
   response.resume();
  });
  request.setTimeout(timeoutMs,()=>request.destroy(new Error("Webhook delivery timed out.")));
  request.on("error",error=>finish(reject,error));
  request.end(body);
 });
}

export async function POST(req:NextRequest){
 const denied=checkApiKey(req);
 if(denied)return denied;
 const rateLimit=await checkDistributedRateLimit(req,"webhook");
 if(!rateLimit.allowed)return rateLimitResponse(rateLimit);
 const bodyResult=await readJsonBody(req,128_000);
 if(!bodyResult.ok)return NextResponse.json({success:false,error:bodyResult.error},{status:bodyResult.status});
 const body=bodyResult.value;
 if(!isRecord(body)||typeof body.callbackUrl!=="string"||body.callbackUrl.length>2048){
  return NextResponse.json({success:false,error:"callbackUrl must be a valid URL string."},{status:400});
 }
 if(body.event!==undefined&&(typeof body.event!=="string"||body.event.length>100)){
  return NextResponse.json({success:false,error:"event must be a string of at most 100 characters."},{status:400});
 }
 if(body.data!==undefined&&!isRecord(body.data)){
  return NextResponse.json({success:false,error:"data must be a JSON object."},{status:400});
 }
 let url:URL;
 try{url=new URL(body.callbackUrl);}
 catch{return NextResponse.json({success:false,error:"Invalid callback URL."},{status:400});}
 const host=url.hostname.replace(/^\[|\]$/g,"").toLowerCase();
 const localDevelopment=process.env.NODE_ENV!=="production"&&host==="localhost"&&url.protocol==="http:";
 if(url.username||url.password||(!localDevelopment&&url.protocol!=="https:")||(!localDevelopment&&url.port&&url.port!=="443")){
  return NextResponse.json({success:false,error:"Callback URL must use HTTPS on the standard port."},{status:400});
 }
 if(!localDevelopment&&(host==="localhost"||host.endsWith(".localhost")||host.endsWith(".local"))){
  return NextResponse.json({success:false,error:"Callback URL host is not allowed."},{status:400});
 }
 const secret=process.env.WEBHOOK_SIGNING_SECRET;
 if(!secret)return NextResponse.json({success:false,error:"Webhook signing is not configured."},{status:503});
 const timeoutValue=process.env.WEBHOOK_TIMEOUT_MS;
 const timeoutMs=timeoutValue===undefined?8000:Number(timeoutValue);
 if(!Number.isSafeInteger(timeoutMs)||timeoutMs<1||timeoutMs>10_000){
  return NextResponse.json({success:false,error:"Webhook timeout configuration must be an integer from 1 to 10000 milliseconds."},{status:503});
 }
 const payload={id:randomUUID(),event:typeof body.event==="string"?body.event:"test.event",createdAt:new Date().toISOString(),data:body.data??{}};
 const raw=JSON.stringify(payload);
 if(raw.length>100000)return NextResponse.json({success:false,error:"Webhook payload must not exceed 100000 characters."},{status:413});
 const signature=createWebhookSignature(raw,secret);
 const controller=new AbortController();
 const timeout=setTimeout(()=>controller.abort(),timeoutMs);
 try{
  let destination:{address:string;family:number}|undefined;
  if(!localDevelopment){
   try{destination=(await waitForSignal(resolvePublicAddresses(host),controller.signal))[0];}
   catch(error){
    if(controller.signal.aborted)throw error;
    return NextResponse.json({success:false,error:"Callback host must resolve only to public IP addresses."},{status:400});
   }
  }
  let status:number;
  if(localDevelopment){
   const response=await fetch(url,{method:"POST",redirect:"manual",headers:{"Content-Type":"application/json","x-testgen-signature":`sha256=${signature}`},body:raw,signal:controller.signal});
   status=response.status;
   await response.body?.cancel();
  }else{
   if(!destination)throw new Error("Webhook destination was not resolved.");
   status=await deliverHttps(url,raw,signature,destination,controller.signal,timeoutMs);
  }
  const delivered=status>=200&&status<300;
  return NextResponse.json({success:delivered,eventId:payload.id,deliveryStatus:status},{status:delivered?200:502});
 }catch{
  return NextResponse.json({success:false,error:controller.signal.aborted?"Webhook delivery timed out.":"Webhook delivery failed."},{status:502});
 }finally{
  clearTimeout(timeout);
 }
}
