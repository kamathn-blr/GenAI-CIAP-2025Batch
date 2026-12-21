import {timingSafeEqual} from "crypto";

export type ApiKeyFailure="not-configured"|"missing"|"invalid";

export function checkApiKeyValue(provided:string|null,expected:string|undefined):ApiKeyFailure|null{
 if(!expected)return "not-configured";
 if(!provided)return "missing";
 const providedBytes=Buffer.from(provided);
 const expectedBytes=Buffer.from(expected);
 if(providedBytes.length!==expectedBytes.length||!timingSafeEqual(providedBytes,expectedBytes))return "invalid";
 return null;
}