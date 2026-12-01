import {createHmac,timingSafeEqual} from "node:crypto";

export function createWebhookSignature(payload:string,secret:string){
 return createHmac("sha256",secret).update(payload).digest("hex");
}

export function verifyWebhookSignature(payload:string,secret:string,signature:string){
 if(!/^(?:sha256=)?[a-fA-F0-9]{64}$/.test(signature))return false;
 const expected=Buffer.from(createWebhookSignature(payload,secret),"hex");
 const received=Buffer.from(signature.replace(/^sha256=/,""),"hex");
 return received.length===expected.length&&timingSafeEqual(received,expected);
}