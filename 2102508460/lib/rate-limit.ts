type RateLimitEntry={count:number;resetAt:number};

const entries=new Map<string,RateLimitEntry>();
const WINDOW_MS=60_000;
const MAX_KEYS=5_000;

export function checkLocalRateLimit(key:string,maxRequests:number,now=Date.now()){
 let entry=entries.get(key);
 if(!entry||entry.resetAt<=now){
  if(entries.size>=MAX_KEYS){
   for(const [storedKey,value] of entries){
    if(value.resetAt<=now)entries.delete(storedKey);
   }
   if(entries.size>=MAX_KEYS){
    const oldestKey=entries.keys().next().value;
    if(oldestKey!==undefined)entries.delete(oldestKey);
   }
  }
  entry={count:0,resetAt:now+WINDOW_MS};
  entries.set(key,entry);
 }
 if(entry.count>=maxRequests)return {allowed:false,retryAfterSeconds:Math.max(1,Math.ceil((entry.resetAt-now)/1000))};
 entry.count++;
 return {allowed:true,retryAfterSeconds:0};
}
