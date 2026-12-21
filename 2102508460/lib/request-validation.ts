export type GenerateTestsInput={
 language:string;
 framework:string;
 sourceCode:string;
 instructions:string;
};

export type ValidationResult=
 |{ok:true;value:GenerateTestsInput}
 |{ok:false;status:number;error:string};

export function validateGenerationRequest(input:unknown):ValidationResult{
 if(typeof input!=="object"||input===null||Array.isArray(input)){
  return {ok:false,status:400,error:"Request body must be a JSON object."};
 }
 const body=input as Record<string,unknown>;
 const language=typeof body.language==="string"?body.language.trim():"";
 const framework=typeof body.framework==="string"?body.framework.trim():"";
 const sourceCode=typeof body.sourceCode==="string"?body.sourceCode:"";
 const instructions=body.instructions===undefined?"":body.instructions;
 if(!language||!framework||!sourceCode.trim()){
  return {ok:false,status:400,error:"language, framework and sourceCode are required."};
 }
 if(language.length>40||framework.length>80){
  return {ok:false,status:400,error:"language or framework exceeds the allowed length."};
 }
 if(sourceCode.length>18000){
  return {ok:false,status:413,error:"sourceCode must not exceed 18000 characters."};
 }
 if(typeof instructions!=="string"){
  return {ok:false,status:400,error:"instructions must be a string."};
 }
 if(instructions.length>1500){
  return {ok:false,status:400,error:"instructions must not exceed 1500 characters."};
 }
 return {ok:true,value:{language,framework,sourceCode,instructions:instructions.trim()}};
}