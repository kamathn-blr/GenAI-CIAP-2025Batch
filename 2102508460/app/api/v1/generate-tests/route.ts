import {NextRequest,NextResponse} from "next/server";
import {checkApiKey} from "@/lib/auth";
import {checkDistributedRateLimit,rateLimitResponse} from "@/lib/distributed-rate-limit";
import {generateStructuredTests,GeminiGenerationError} from "@/lib/gemini";
import {readJsonBody} from "@/lib/http-json";
import {validateGenerationRequest} from "@/lib/request-validation";

export const maxDuration=30;

export async function POST(req:NextRequest){
 const denied=checkApiKey(req);if(denied)return denied;
 const rateLimit=await checkDistributedRateLimit(req,"api-generation");
 if(!rateLimit.allowed)return rateLimitResponse(rateLimit);
 const body=await readJsonBody(req,96_000);
 if(!body.ok)return NextResponse.json({success:false,error:body.error},{status:body.status});
 const validation=validateGenerationRequest(body.value);
 if(!validation.ok)return NextResponse.json({success:false,error:validation.error},{status:validation.status});
 const {language,framework,sourceCode,instructions}=validation.value;
 try{
  const generated=await generateStructuredTests(sourceCode,language,framework,instructions);
  return NextResponse.json({success:true,language,framework,...generated,tests:generated.generated_test_code,generatedAt:new Date().toISOString()});
 }catch(error){
  const status=error instanceof GeminiGenerationError?error.statusCode:500;
  const message=error instanceof GeminiGenerationError&&(status===503||status===504)?error.message:"Test generation failed. Please try again.";
  return NextResponse.json({success:false,error:message},{status});
 }
}
