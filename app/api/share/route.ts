import {NextRequest,NextResponse} from "next/server";
import {randomBytes,createHash} from "node:crypto";
import {serverDb,configured} from "../../../lib/supabase";
export async function POST(req:NextRequest){
 if(!configured)return NextResponse.json({error:"Shared replies require a connected workspace."},{status:503});
 const auth=req.headers.get("authorization")?.replace(/^Bearer /i,"");if(!auth)return NextResponse.json({error:"Unauthorized"},{status:401});
 try{const db=serverDb(auth);const {data:{user}}=await db.auth.getUser(auth);if(!user)return NextResponse.json({error:"Unauthorized"},{status:401});
 const {projectId,sendEmail}=await req.json();const {data:p}=await db.from("br_projects").select("id,title,client_email,questions").eq("id",projectId).eq("owner_id",user.id).single();if(!p)return NextResponse.json({error:"Project not found"},{status:404});
 const questions=(p.questions||[]).filter((q:{selected:boolean;text:string})=>q.selected&&q.text.trim()).slice(0,20);if(!questions.length)return NextResponse.json({error:"Select questions first."},{status:400});
 const origin=process.env.APP_ORIGIN;if(!origin||(!origin.startsWith("https://")&&process.env.NODE_ENV==="production"))return NextResponse.json({error:"Set a trusted APP_ORIGIN."},{status:503});
 const token=randomBytes(32).toString("hex");const hash=createHash("sha256").update(token).digest("hex");
 const {error}=await db.from("br_reply_links").insert({project_id:p.id,token_hash:hash,questions,expires_at:new Date(Date.now()+14*86400000).toISOString()});if(error)throw error;
 const link=new URL("/reply/"+token,origin).toString();let emailSent=false;
 if(sendEmail===true&&process.env.RESEND_API_KEY&&process.env.RESEND_FROM_EMAIL&&p.client_email){try{const r=await fetch("https://api.resend.com/emails",{method:"POST",headers:{Authorization:"Bearer "+process.env.RESEND_API_KEY,"Content-Type":"application/json"},body:JSON.stringify({from:process.env.RESEND_FROM_EMAIL,to:[p.client_email],subject:"Clarification requested: "+p.title,text:"Please answer the approved project questions using this private link:\n"+link+"\nExpires in 14 days."}),signal:AbortSignal.timeout(10000)});emailSent=r.ok}catch{}}
 return NextResponse.json({link,emailSent},{headers:{"Cache-Control":"no-store"}});
 }catch{return NextResponse.json({error:"Could not create link. Please retry."},{status:500})}
}
