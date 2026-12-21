import {NextResponse} from "next/server";

const errorResponse={
 type:"object",
 required:["success","error"],
 properties:{
  success:{type:"boolean",enum:[false]},
  error:{type:"string"},
 },
};

const generatedTests={
 type:"object",
 required:[
  "success","language","framework","generated_test_code","test_case_count","normal_cases",
  "boundary_cases","edge_cases","invalid_input_cases","exception_cases","assumptions","tests","generatedAt",
 ],
 properties:{
  success:{type:"boolean",enum:[true]},
  language:{type:"string"},
  framework:{type:"string"},
  generated_test_code:{type:"string"},
  test_case_count:{type:"integer"},
  normal_cases:{type:"array",items:{type:"string"}},
  boundary_cases:{type:"array",items:{type:"string"}},
  edge_cases:{type:"array",items:{type:"string"}},
  invalid_input_cases:{type:"array",items:{type:"string"}},
  exception_cases:{type:"array",items:{type:"string"}},
  assumptions:{type:"array",items:{type:"string"}},
  tests:{type:"string"},
  generatedAt:{type:"string",format:"date-time"},
 },
};

const spec={
 openapi:"3.0.3",
 info:{title:"TestForge API",version:"1.0.0"},
 components:{
  securitySchemes:{ApiKeyAuth:{type:"apiKey",in:"header",name:"x-api-key"}},
  schemas:{
   ErrorResponse:errorResponse,
   GenerateTestsResponse:generatedTests,
   WebhookTestResponse:{
    type:"object",
    required:["success","eventId","deliveryStatus"],
    properties:{
     success:{type:"boolean",enum:[true]},
     eventId:{type:"string",format:"uuid"},
     deliveryStatus:{type:"integer"},
    },
   },
  },
 },
 paths:{
  "/api/docs":{
   get:{
    summary:"Get the OpenAPI specification",
    responses:{"200":{
     description:"OpenAPI 3.0.3 API document",
     content:{"application/json":{schema:{type:"object"}}},
    }},
   },
  },
  "/api/generate":{
   post:{
    summary:"Generate unit tests for the dashboard",
    requestBody:{
     required:true,
     content:{"application/json":{schema:{
      type:"object",
      required:["language","framework","sourceCode"],
      properties:{
       language:{type:"string",maxLength:40},
       framework:{type:"string",maxLength:80},
       sourceCode:{type:"string",maxLength:18000},
       instructions:{type:"string",maxLength:1500},
      },
     }}},
    },
    responses:{
     "200":{description:"Structured generated tests",content:{"application/json":{schema:{$ref:"#/components/schemas/GenerateTestsResponse"}}}},
     "400":{description:"Invalid JSON or request fields",content:{"application/json":{schema:{$ref:"#/components/schemas/ErrorResponse"}}}},
     "413":{description:"Request or source exceeds the configured limit",content:{"application/json":{schema:{$ref:"#/components/schemas/ErrorResponse"}}}},
     "429":{description:"Generation rate limit exceeded",headers:{"Retry-After":{schema:{type:"integer"}}},content:{"application/json":{schema:{$ref:"#/components/schemas/ErrorResponse"}}}},
     "500":{description:"Unexpected generation failure",content:{"application/json":{schema:{$ref:"#/components/schemas/ErrorResponse"}}}},
     "502":{description:"Gemini generation failed",content:{"application/json":{schema:{$ref:"#/components/schemas/ErrorResponse"}}}},
     "503":{description:"Gemini, rate-limit, or timeout configuration is unavailable",content:{"application/json":{schema:{$ref:"#/components/schemas/ErrorResponse"}}}},
     "504":{description:"Gemini request timed out",content:{"application/json":{schema:{$ref:"#/components/schemas/ErrorResponse"}}}},
    },
   },
  },
  "/api/v1/generate-tests":{
   post:{
    summary:"Generate unit tests from source code",
    security:[{ApiKeyAuth:[]}],
    requestBody:{
     required:true,
     content:{"application/json":{schema:{
      type:"object",
      required:["language","framework","sourceCode"],
      properties:{
       language:{type:"string",maxLength:40},
       framework:{type:"string",maxLength:80},
       sourceCode:{type:"string",maxLength:18000},
       instructions:{type:"string",maxLength:1500},
      },
     }}},
    },
    responses:{
     "200":{description:"Structured generated tests",content:{"application/json":{schema:{$ref:"#/components/schemas/GenerateTestsResponse"}}}},
     "400":{description:"Invalid JSON or request fields",content:{"application/json":{schema:{$ref:"#/components/schemas/ErrorResponse"}}}},
     "401":{description:"Missing or invalid API key",content:{"application/json":{schema:{$ref:"#/components/schemas/ErrorResponse"}}}},
     "413":{description:"Request or source exceeds the configured limit",content:{"application/json":{schema:{$ref:"#/components/schemas/ErrorResponse"}}}},
     "429":{description:"Generation rate limit exceeded",headers:{"Retry-After":{schema:{type:"integer"}}},content:{"application/json":{schema:{$ref:"#/components/schemas/ErrorResponse"}}}},
     "500":{description:"Unexpected generation failure",content:{"application/json":{schema:{$ref:"#/components/schemas/ErrorResponse"}}}},
     "502":{description:"Gemini generation failed",content:{"application/json":{schema:{$ref:"#/components/schemas/ErrorResponse"}}}},
     "503":{description:"API authentication, Gemini, rate-limit, or timeout configuration is unavailable",content:{"application/json":{schema:{$ref:"#/components/schemas/ErrorResponse"}}}},
     "504":{description:"Gemini request timed out",content:{"application/json":{schema:{$ref:"#/components/schemas/ErrorResponse"}}}},
    },
   },
  },
  "/api/v1/webhooks/test":{
   post:{
    summary:"Send a signed test webhook",
    security:[{ApiKeyAuth:[]}],
    requestBody:{
     required:true,
     content:{"application/json":{schema:{
      type:"object",
      required:["callbackUrl"],
      properties:{
       event:{type:"string",maxLength:100},
       callbackUrl:{type:"string",format:"uri",maxLength:2048},
       data:{type:"object"},
      },
     }}},
    },
    responses:{
     "200":{description:"Webhook delivered",content:{"application/json":{schema:{$ref:"#/components/schemas/WebhookTestResponse"}}}},
     "400":{description:"Invalid callback URL or event data",content:{"application/json":{schema:{$ref:"#/components/schemas/ErrorResponse"}}}},
     "401":{description:"Missing or invalid API key",content:{"application/json":{schema:{$ref:"#/components/schemas/ErrorResponse"}}}},
     "413":{description:"Request or payload exceeds the configured limit",content:{"application/json":{schema:{$ref:"#/components/schemas/ErrorResponse"}}}},
     "429":{description:"Webhook rate limit exceeded",headers:{"Retry-After":{schema:{type:"integer"}}},content:{"application/json":{schema:{$ref:"#/components/schemas/ErrorResponse"}}}},
     "500":{description:"Unexpected server failure"},
     "502":{description:"Callback delivery failed",content:{"application/json":{schema:{$ref:"#/components/schemas/ErrorResponse"}}}},
     "503":{description:"API authentication, webhook signing, timeout, or rate-limit configuration is unavailable",content:{"application/json":{schema:{$ref:"#/components/schemas/ErrorResponse"}}}},
    },
   },
  },
 },
};

export async function GET(){return NextResponse.json(spec);}
