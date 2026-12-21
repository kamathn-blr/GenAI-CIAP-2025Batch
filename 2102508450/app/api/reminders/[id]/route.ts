import {NextRequest,NextResponse} from "next/server";
import {all,save,remove} from "@/lib/store";
import {dispatchWebhook} from "@/lib/webhooks";
export async function PATCH(req:NextRequest,{params}:{params:{id:string}}){const items=await all<Record<string,unknown>&{id:string}>("reminders"),old=items.find(x=>x.id===params.id);if(!old)return NextResponse.json({error:"Reminder not found."},{status:404});const item={...old,...await req.json(),id:old.id};await save("reminders",item);await dispatchWebhook("reminder.updated",item);return NextResponse.json({item})}
export async function DELETE(_req:NextRequest,{params}:{params:{id:string}}){const item=(await all<Record<string,unknown>&{id:string}>("reminders")).find(x=>x.id===params.id);if(item)await dispatchWebhook("reminder.deleted",item);await remove("reminders",params.id);return NextResponse.json({ok:true})}
