import {NextRequest,NextResponse} from "next/server";
import {checkApiKeyValue} from "@/lib/auth-core";

export function checkApiKey(req:NextRequest){
 const failure=checkApiKeyValue(req.headers.get("x-api-key"),process.env.TESTGEN_API_KEY);
 if(failure==="not-configured")return NextResponse.json({success:false,error:"API authentication is not configured."},{status:503});
 if(failure)return NextResponse.json({success:false,error:"Unauthorized. Provide a valid x-api-key header."},{status:401});
 return null;
}
