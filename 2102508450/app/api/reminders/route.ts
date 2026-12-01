import {NextRequest,NextResponse} from "next/server";
import {all,save,demoMode} from "@/lib/store";
import {z} from "zod";
import {dispatchWebhook} from "@/lib/webhooks";
const schema=z.object({id:z.string().optional(),title:z.string().min(1).max(180),description:z.string().max(2000).default(""),date:z.string(),time:z.string(),priority:z.enum(["Low","Normal","High","Urgent"]).default("Normal"),status:z.enum(["Upcoming","Completed"]).default("Upcoming"),channels:z.array(z.string()).default(["Web"]),category:z.string().default("Other")});
export async function GET(){try{return NextResponse.json({items:await all("reminders"),demoMode})}catch{return NextResponse.json({error:"Could not read reminders."},{status:503})}}
export async function POST(req:NextRequest){const parsed=schema.safeParse(await req.json().catch(()=>null));if(!parsed.success)return NextResponse.json({error:parsed.error.flatten()},{status:400});try{const item={...parsed.data,id:parsed.data.id||crypto.randomUUID(),createdAt:new Date().toISOString()};await save("reminders",item);await dispatchWebhook("reminder.created",item);return NextResponse.json({item,demoMode},{status:201})}catch{return NextResponse.json({error:"Could not save reminder."},{status:503})}}
