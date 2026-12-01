import {NextResponse} from "next/server";import {all} from "@/lib/store";
export async function GET(){const tokens=await all<{id:string}>("settings:google");return NextResponse.json({configured:!!(process.env.GOOGLE_CLIENT_ID&&process.env.GOOGLE_CLIENT_SECRET&&process.env.GOOGLE_REDIRECT_URI),connected:tokens.length>0})}
