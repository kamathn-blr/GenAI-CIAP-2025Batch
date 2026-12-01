export type JsonBodyResult=
 |{ok:true;value:unknown}
 |{ok:false;status:400|413;error:string};

export async function readJsonBody(request:Request,maxBytes:number):Promise<JsonBodyResult>{
 const contentLength=request.headers.get("content-length");
 if(contentLength&&Number(contentLength)>maxBytes){
  return {ok:false,status:413,error:"Request body exceeds the allowed size."};
 }
 if(!request.body)return {ok:false,status:400,error:"Request body must contain valid JSON."};
 const reader=request.body.getReader();
 const chunks:Uint8Array[]=[];
 let totalBytes=0;
 try{
  while(true){
   const {done,value}=await reader.read();
   if(done)break;
   totalBytes+=value.byteLength;
   if(totalBytes>maxBytes){
    await reader.cancel();
    return {ok:false,status:413,error:"Request body exceeds the allowed size."};
   }
   chunks.push(value);
  }
 }catch{
  return {ok:false,status:400,error:"Request body could not be read."};
 }finally{
  reader.releaseLock();
 }
 const bytes=new Uint8Array(totalBytes);
 let offset=0;
 for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength;}
 try{return {ok:true,value:JSON.parse(new TextDecoder().decode(bytes))};}
 catch{return {ok:false,status:400,error:"Request body must contain valid JSON."};}
}