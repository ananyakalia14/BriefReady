"use client";
import {useEffect,useMemo,useState} from "react";
import {useRouter} from "next/navigation";
import type {Session} from "@supabase/supabase-js";
import {
 ArrowLeft,ArrowUpRight,ArrowRight,CheckCircle2,ChevronRight,ClipboardList,Copy,FileText,FolderOpen,
 LayoutDashboard,LogOut,Mail,MessageCircle,Plus,RefreshCw,Settings,ShieldCheck,
 AlertCircle,Check,Menu,X,Trash2,Pencil,ListChecks,SearchCheck
} from "lucide-react";
import {browserDb,configured} from "../../lib/supabase";
import type {Project,Point,PointStatus,Question,AnswerRow,ProjectPlan,MessageRecord} from "../../lib/types";
import {
 SAMPLE,rulesAnalysis,questionsFor,makeBrief,readiness,replySuggestions,
 applyAcceptedReply,updatePointStatus,generateProjectPlan,categoryLabel,
 syncPlanBlockersToQuestions,reauditPoints
} from "../../lib/engine.mjs";
import PlanView from "./PlanView";
import EmailSettings from "./EmailSettings";
import InboxView from "./InboxView";
import { DitheringBackground } from "@/components/ui/dithering-background";
import LiquidGlassExpandableSidebar, { type GlassNavGroup, type GlassNavItem } from "@/components/ui/liquid-glass-expandable-sidebar";
import WorkspaceOverview from "@/components/ui/workspace-overview";
import ProjectsView from "@/components/ui/projects-view";

const demoKey="briefready-demo-v1";
const planStorageKey=(id:string)=>`briefready-plan-${id}`;
const rejectedStorageKey=(id:string)=>`briefready-rejected-${id}`;
const manualRepliesKey=(id:string)=>`briefready-manual-replies-${id}`;
const initial={title:"",client_name:"",client_email:"",original:""};

type ReplySuggestion={
 id:string;
 category:string;
 label:string;
 question:string;
 answer:string;
 previous:string;
 kind:string;
 previewStatus:PointStatus;
 assessmentReason:string;
 followUpQuestion:string;
};

function Brand(){
 return <div className="brand"><img src="/mark.svg" alt=""/><span>Brief<span>Ready</span><small>CLARIFY · ALIGN · DELIVER</small></span></div>;
}
function Status({status}:{status:string}){
 return <span className={"status "+status}><span className="dot"/>{status}</span>;
}

function readJson<T>(key:string,fallback:T):T{
 try{
  const raw=localStorage.getItem(key);
  return raw?JSON.parse(raw) as T:fallback;
 }catch{
  return fallback;
 }
}

export default function WorkspaceApp(){
 const router=useRouter();
 const [session,setSession]=useState<Session|null>(null);
 const [ready,setReady]=useState(false);
 const [authorized,setAuthorized]=useState(false);
 const [isDemo,setIsDemo]=useState(false);
 const [ditherHover,setDitherHover]=useState(false);
 const [email,setEmail]=useState("");
 const [password,setPassword]=useState("");
 const [authMode,setAuthMode]=useState<"signin"|"signup">("signin");
 const [authBusy,setAuthBusy]=useState(false);
 const [projects,setProjects]=useState<Project[]>([]);
 const [project,setProject]=useState<Project|null>(null);
 const [form,setForm]=useState(initial);
 const [view,setView]=useState<"home"|"projects"|"new"|"review"|"inbox"|"settings">("home");
 const [tab,setTab]=useState("review");
 const [busy,setBusy]=useState(false);
 const [notice,setNotice]=useState("");
 const [error,setError]=useState("");
 const [link,setLink]=useState("");
 const [serverReplies,setServerReplies]=useState<AnswerRow[]>([]);
 const [manualReplies,setManualReplies]=useState<AnswerRow[]>([]);
 const [mobile,setMobile]=useState(false);
 const [rejected,setRejected]=useState<Record<string,boolean>>({});
 const [plan,setPlan]=useState<ProjectPlan|null>(null);
 const [showManualForm,setShowManualForm]=useState(false);
 const [manualAnswers,setManualAnswers]=useState<Record<string,string>>({});
 const [editingPoint,setEditingPoint]=useState<{category:string;status:PointStatus;text:string}|null>(null);
 const [lastOutcome,setLastOutcome]=useState<{message:string;kind:"confirmed"|"unclear"|"missing"}|null>(null);
 const [linkedConvId,setLinkedConvId]=useState<string|null>(null);
 const [linkedMessages,setLinkedMessages]=useState<MessageRecord[]>([]);
 const [syncingMail,setSyncingMail]=useState(false);
 const [emailReplyCat,setEmailReplyCat]=useState<Record<string,string>>({});

 const token=session?.access_token;

 useEffect(()=>{
  let entered=false;
  let demoMode=false;
  try{
   entered=sessionStorage.getItem("briefready-entered")==="1";
   demoMode=sessionStorage.getItem("briefready-demo-mode")==="1";
  }catch{}

  if(demoMode||!browserDb){
   if(!entered&&!demoMode){
    router.replace("/login");
    return;
   }
   setIsDemo(true);
   setProjects(readJson<Project[]>(demoKey,[]));
   setAuthorized(true);
   setReady(true);
   return;
  }

  browserDb.auth.getSession().then(({data})=>{
   setSession(data.session);
   if(!data.session){
    router.replace("/login");
    return;
   }
   setIsDemo(false);
   setAuthorized(true);
   setReady(true);
  });
  const {data}=browserDb.auth.onAuthStateChange((_event,s)=>{
   setSession(s);
   if(!s){
    let stillDemo=false;
    try{stillDemo=sessionStorage.getItem("briefready-demo-mode")==="1"}catch{}
    if(!stillDemo){
     setAuthorized(false);
     router.replace("/login");
    }
   }else{
    setIsDemo(false);
    setAuthorized(true);
   }
  });
  return ()=>data.subscription.unsubscribe();
 },[router]);

 // Handle return from Google OAuth callback (?gmail=pending|cancelled|failed|...)
 useEffect(()=>{
  if(!token||typeof window==="undefined")return;
  const url=new URL(window.location.href);
  const gmailStatus=url.searchParams.get("gmail");
  if(!gmailStatus)return;
  url.searchParams.delete("gmail");
  window.history.replaceState({},"",url.pathname+url.search+url.hash);
  if(gmailStatus==="pending"){
   setView("settings");
   fetch("/api/integrations/gmail/finalize",{
    method:"POST",
    credentials:"same-origin",
    headers:{Authorization:"Bearer "+token}
   }).then(async r=>{
    const j=await r.json();
    if(!r.ok)throw new Error(j.error||"Could not finish Gmail connection.");
    setNotice("Gmail connected successfully!");
   }).catch(e=>setError(e instanceof Error?e.message:"Gmail connection failed."));
  }else if(gmailStatus==="cancelled"){
   setView("settings");
   setError("Gmail connection was cancelled.");
  }else if(gmailStatus==="no_refresh_token"){
   setView("settings");
   setError("Google did not return a refresh token. Remove BriefReady access in your Google Account and reconnect.");
  }else{
   setView("settings");
   setError("Gmail connection could not be completed. Please retry.");
  }
 },[token]);

 useEffect(()=>{
  if(isDemo)return;
  if(session&&browserDb){
   browserDb.from("br_projects").select("*").order("updated_at",{ascending:false}).then(({data,error:e})=>{
    if(e)setError(e.message);
    else setProjects(data as Project[]);
   });
  }else if(configured){
   setProjects([]);
   setProject(null);
   setView("home");
  }
 },[session?.user.id,isDemo]);

 // Combined replies (server-submitted private links + manually logged offline replies)
 const replies=useMemo(()=>{
  const merged=[...serverReplies,...manualReplies];
  return merged.sort((a,b)=>new Date(b.used_at).getTime()-new Date(a.used_at).getTime());
 },[serverReplies,manualReplies]);

 // Derive persistently accepted reply keys from project.points[*].replyKeys
 const acceptedKeys=useMemo(()=>{
  const set=new Set<string>();
  for(const pt of project?.points||[]){
   for(const k of pt.replyKeys||[])set.add(k);
  }
  return set;
 },[project?.points]);

 const pendingReplyCount=useMemo(()=>{
  if(!project)return 0;
  let count=0;
  for(const r of replies){
   const sugs=replySuggestions(r.questions,r.answers,project.points) as ReplySuggestion[];
   for(const s of sugs){
    const key=r.id+":"+s.id;
    if(!acceptedKeys.has(key)&&!rejected[key])count++;
   }
  }
  return count;
 },[replies,project,acceptedKeys,rejected]);

 function loadProjectExtras(id:string){
  setPlan(readJson<ProjectPlan|null>(planStorageKey(id),null));
  setRejected(readJson<Record<string,boolean>>(rejectedStorageKey(id),{}));
  setManualReplies(readJson<AnswerRow[]>(manualRepliesKey(id),[]));
 }

 function savePlanLocal(id:string,next:ProjectPlan){
  setPlan(next);
  try{localStorage.setItem(planStorageKey(id),JSON.stringify(next))}catch{}
 }

 function saveRejectedLocal(id:string,next:Record<string,boolean>){
  setRejected(next);
  try{localStorage.setItem(rejectedStorageKey(id),JSON.stringify(next))}catch{}
 }

 function saveManualRepliesLocal(id:string,next:AnswerRow[]){
  setManualReplies(next);
  try{localStorage.setItem(manualRepliesKey(id),JSON.stringify(next))}catch{}
 }

 function updateList(p:Project){
  setProjects(prev=>{
   const list=[p,...prev.filter(x=>x.id!==p.id)];
   if(!configured||isDemo)localStorage.setItem(demoKey,JSON.stringify(list));
   return list;
  });
  setProject(p);
 }

 async function save(p:Project,existing:boolean){
  if(!browserDb||isDemo){
   const saved={...p,version:p.version+(existing?1:0),updated_at:new Date().toISOString()};
   updateList(saved);
   return saved;
  }
  if(!session)throw new Error("Sign in required.");
  const fields={title:p.title,client_name:p.client_name,client_email:p.client_email,original:p.original,points:p.points,questions:p.questions,brief:p.brief,mode:p.mode};
  const result=existing
   ?await browserDb.from("br_projects").update({...fields,version:p.version+1}).eq("id",p.id).eq("version",p.version).select().maybeSingle()
   :await browserDb.from("br_projects").insert({...fields,owner_id:session.user.id}).select().single();
  if(result.error||!result.data)throw new Error("Save failed or conflicting edit. Reload your project.");
  const saved=result.data as Project;
  updateList(saved);
  return saved;
 }

 async function authenticate(signup:boolean){
  setAuthBusy(true);
  setError("");
  setNotice("");
  try{
   if(!browserDb)return;
   const cleanEmail=email.trim();
   if(!cleanEmail||!cleanEmail.includes("@"))throw new Error("Enter a valid email address.");
   if(password.length<6)throw new Error("Password must be at least 6 characters.");
   const result=signup
    ?await browserDb.auth.signUp({email:cleanEmail,password})
    :await browserDb.auth.signInWithPassword({email:cleanEmail,password});
   if(result.error)throw result.error;
   if(signup&&!result.data.session){
    setNotice("Account created! Check your email to confirm your address, then sign in.");
    setAuthMode("signin");
   }
  }catch(e){
   setError(e instanceof Error?e.message:"Authentication failed.");
  }finally{
   setAuthBusy(false);
  }
 }

 function open(p:Project){
  setProject(p);
  setForm({title:p.title,client_name:p.client_name,client_email:p.client_email,original:p.original});
  setView(p.points.length?"review":"new");
  setTab("review");
  setNotice("");
  setError("");
  setLink("");
  setLastOutcome(null);
  setEditingPoint(null);
  setShowManualForm(false);
  setManualAnswers({});
  setServerReplies([]);
  setLinkedConvId(null);
  setLinkedMessages([]);
  loadProjectExtras(p.id);
  void loadReplies(p.id);
  void loadLinkedConversation(p.id);
 }

 async function loadLinkedConversation(projectId:string){
  if(!token)return;
  try{
   const res=await fetch("/api/conversations",{headers:{Authorization:"Bearer "+token},cache:"no-store"});
   if(!res.ok)return;
   const data=await res.json();
   const match=(data.conversations||[]).find((c:{project_id?:string|null;id:string})=>c.project_id===projectId);
   if(!match){setLinkedConvId(null);setLinkedMessages([]);return}
   setLinkedConvId(match.id);
   const detailRes=await fetch("/api/conversations/"+encodeURIComponent(match.id),{headers:{Authorization:"Bearer "+token},cache:"no-store"});
   if(detailRes.ok){
    const detail=await detailRes.json();
    setLinkedMessages((detail.messages||[]) as MessageRecord[]);
   }
  }catch{
   // Non-blocking if email tables are not initialized yet
  }
 }

 async function promoteConversationToProject(payload:{
  conversationId:string;
  title:string;
  client_name:string;
  client_email:string;
  original:string;
 }){
  setBusy(true);
  setError("");
  setNotice("");
  try{
   const created=await save({
    id:crypto.randomUUID(),
    title:payload.title.trim()||"Client request",
    client_name:payload.client_name,
    client_email:payload.client_email,
    original:payload.original,
    points:[],
    questions:[],
    brief:"",
    version:1,
    updated_at:new Date().toISOString(),
    mode:"draft"
   },false);

   let result:{points:Point[];questions:Question[];brief:string;mode:string};
   if(configured&&token){
    try{
     const r=await fetch("/api/analyze",{
      method:"POST",
      headers:{"Content-Type":"application/json",Authorization:"Bearer "+token},
      body:JSON.stringify({source:created.original})
     });
     const j=await r.json();
     if(!r.ok)throw new Error(j.error||"AI analysis unavailable");
     result=j;
    }catch{
     const points=rulesAnalysis(created.original) as Point[];
     result={points,questions:questionsFor(points) as Question[],brief:makeBrief(points),mode:"Rules preview · not AI"};
    }
   }else{
    const points=rulesAnalysis(created.original) as Point[];
    result={points,questions:questionsFor(points) as Question[],brief:makeBrief(points),mode:"Rules preview · not AI"};
   }

   const saved=await save({...created,...result},true);
   if(token){
    await fetch("/api/conversations/"+encodeURIComponent(payload.conversationId),{
     method:"PATCH",
     headers:{"Content-Type":"application/json",Authorization:"Bearer "+token},
     body:JSON.stringify({project_id:saved.id,status:"in_progress"})
    });
   }
   loadProjectExtras(saved.id);
   setForm({title:saved.title,client_name:saved.client_name,client_email:saved.client_email,original:saved.original});
   setView("review");
   setTab("questions");
   setLinkedConvId(payload.conversationId);
   void loadLinkedConversation(saved.id);
   void loadReplies(saved.id);
   setNotice("Moved email into Projects & analyzed! Review and send your clarification questions right here.");
  }finally{
   setBusy(false);
  }
 }

 async function ensureLinkedConversation(p:Project):Promise<string|null>{
  if(linkedConvId)return linkedConvId;
  if(!token||!p.client_email)return null;
  let clientId:string|null=null;
  const cListRes=await fetch("/api/clients",{headers:{Authorization:"Bearer "+token},cache:"no-store"});
  if(cListRes.ok){
   const cList=await cListRes.json();
   const existing=(cList.clients||[]).find((c:{email:string;id:string})=>c.email.toLowerCase()===p.client_email.toLowerCase());
   if(existing)clientId=existing.id;
  }
  if(!clientId){
   const cRes=await fetch("/api/clients",{
    method:"POST",
    headers:{"Content-Type":"application/json",Authorization:"Bearer "+token},
    body:JSON.stringify({name:p.client_name||p.client_email.split("@")[0],email:p.client_email})
   });
   if(cRes.ok){
    const cData=await cRes.json();
    clientId=cData.client?.id||null;
   }
  }
  if(!clientId)return null;
  const convRes=await fetch("/api/conversations",{
   method:"POST",
   headers:{"Content-Type":"application/json",Authorization:"Bearer "+token},
   body:JSON.stringify({client_id:clientId,project_id:p.id,subject:p.title})
  });
  if(!convRes.ok)return null;
  const convData=await convRes.json();
  const newId=convData.conversation?.id||null;
  if(newId)setLinkedConvId(newId);
  return newId;
 }

 async function sendQuestionsViaGmail(){
  if(!project||!token){
   setError("Sign in to send questions via your connected Gmail.");
   return;
  }
  if(!project.client_email){
   setError("Add a client email to this project before sending via Gmail.");
   return;
  }
  const selected=project.questions.filter(q=>q.selected&&q.text.trim());
  if(!selected.length){
   setError("Select at least one question first.");
   return;
  }
  setBusy(true);
  setError("");
  try{
   const saved=await save(project,true);
   const convId=await ensureLinkedConversation(saved);
   if(!convId)throw new Error("Could not link a client email conversation.");

   // Also generate a private one-time /reply/[token] link so client can respond either by email or form
   let replyLinkUrl=link;
   if(!replyLinkUrl){
    try{
     const shareRes=await fetch("/api/share",{
      method:"POST",
      headers:{"Content-Type":"application/json",Authorization:"Bearer "+token},
      body:JSON.stringify({projectId:saved.id,sendEmail:false})
     });
     if(shareRes.ok){
      const sj=await shareRes.json();
      if(sj.link){replyLinkUrl=sj.link;setLink(sj.link)}
     }
    }catch{}
   }

   const greeting=saved.client_name?.trim()||"there";
   const bodyLines=[
    `Hi ${greeting},`,
    ``,
    `Thanks for reaching out regarding "${saved.title}". To align on every detail before we get started, could you please clarify the questions below?`,
    ``,
    ...selected.map((q,i)=>`${i+1}. ${q.text}`),
    ``,
    ...(replyLinkUrl?[`You can answer via this private one-time link: ${replyLinkUrl}`,`Or simply reply directly to this email — your reply will appear right inside the project.`]:[`Simply reply directly to this email — your reply will appear right inside the project.`]),
    ``,
    `Best regards`
   ];

   const sendRes=await fetch("/api/communications/send",{
    method:"POST",
    headers:{"Content-Type":"application/json",Authorization:"Bearer "+token},
    body:JSON.stringify({
     conversation_id:convId,
     subject:`Re: ${saved.title}`,
     body_text:bodyLines.join("\n"),
     idempotency_key:`proj-q:${saved.id}:v${saved.version}:${Date.now()}`
    })
   });
   const sendData=await sendRes.json();
   if(!sendRes.ok)throw new Error(sendData.error||"Could not send email via Gmail.");
   setNotice("Questionnaire sent from your connected Gmail! Replies will appear under Client replies.");
   await loadLinkedConversation(saved.id);
  }catch(e){
   setError(e instanceof Error?e.message:"Gmail send failed.");
  }finally{
   setBusy(false);
  }
 }

 async function syncLinkedProjectEmail(){
  if(!project||!token)return;
  setSyncingMail(true);
  setError("");
  try{
   const res=await fetch("/api/integrations/gmail/sync",{
    method:"POST",
    headers:{"Content-Type":"application/json",Authorization:"Bearer "+token},
    body:JSON.stringify({maxResults:15})
   });
   const data=await res.json();
   if(!res.ok)throw new Error(data.error||"Gmail sync failed.");
   await loadLinkedConversation(project.id);
   await loadReplies(project.id);
   setNotice(data.importedCount>0?`Synced ${data.importedCount} new email(s) from Gmail.`:"Email thread is up to date.");
  }catch(e){
   setError(e instanceof Error?e.message:"Gmail sync failed.");
  }finally{
   setSyncingMail(false);
  }
 }

 function create(){
  setProject(null);
  setForm(initial);
  setView("new");
  setError("");
  setNotice("");
  setLink("");
  setLastOutcome(null);
  setEditingPoint(null);
  setPlan(null);
  setServerReplies([]);
  setManualReplies([]);
  setMobile(false);
 }

 async function analyze(local=false){
  setBusy(true);
  setError("");
  setNotice("");
  try{
   let p=project;
   if(!p){
    if(!form.title.trim()||form.original.trim().length<10)throw new Error("Add a project name and a client request (at least 10 characters).");
    p=await save({id:crypto.randomUUID(),...form,title:form.title.trim(),points:[],questions:[],brief:"",version:1,updated_at:new Date().toISOString(),mode:"draft"},false);
   }
   let result:{points:Point[];questions:Question[];brief:string;mode:string};
   if(!configured||isDemo||local){
    const points=rulesAnalysis(p.original) as Point[];
    result={points,questions:questionsFor(points) as Question[],brief:makeBrief(points),mode:"Rules preview · not AI"};
   }else{
    const r=await fetch("/api/analyze",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+token},body:JSON.stringify({source:p.original})});
    const j=await r.json();
    if(!r.ok)throw new Error(j.error);
    result=j;
   }
   const saved=await save({...p,...result},true);
   loadProjectExtras(saved.id);
   setView("review");
   setTab("review");
   setNotice("Analysis ready. Review the evidence before approving questions.");
  }catch(e){
   setError(e instanceof Error?e.message:"Analysis failed. Retry.");
  }finally{
   setBusy(false);
  }
 }

 async function persist(){
  if(!project)return;
  setBusy(true);
  setError("");
  try{
   await save(project,true);
   setNotice("Changes saved.");
  }catch(e){
   setError((e as Error).message);
  }finally{
   setBusy(false);
  }
 }

 async function share(sendEmail:boolean){
  if(!project||!token){
   setError("Sign into a connected workspace to create private client links. You can copy questions or log a manual reply below.");
   return;
  }
  setBusy(true);
  setError("");
  try{
   const p=await save(project,true);
   const res=await fetch("/api/share",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+token},body:JSON.stringify({projectId:p.id,sendEmail})});
   const j=await res.json();
   if(!res.ok)throw new Error(j.error);
   setLink(j.link);
   setNotice(j.emailSent?"Email sent. Client reply link created.":sendEmail?"Email was not sent. Copy or share the private link instead.":"Private reply link created.");
  }catch(e){
   setError((e as Error).message);
  }finally{
   setBusy(false);
  }
 }

 async function copy(s:string){
  try{await navigator.clipboard.writeText(s);setNotice("Copied to clipboard.")}
  catch{setError("Clipboard unavailable.")}
 }

 async function loadReplies(id:string){
  if(!browserDb||isDemo)return;
  const {data,error:e}=await browserDb.from("br_reply_links").select("id,project_id,questions,answers,used_at").eq("project_id",id).not("used_at","is",null);
  if(e)setError("Unable to load replies.");
  else setServerReplies((data||[]) as AnswerRow[]);
 }

 async function remove(p:Project){
  if(!confirm("Delete this project and all its reply links?"))return;
  try{
   if(browserDb&&!isDemo){const {error:e}=await browserDb.from("br_projects").delete().eq("id",p.id);if(e)throw e}
   const list=projects.filter(x=>x.id!==p.id);
   setProjects(list);
   if(!configured||isDemo)localStorage.setItem(demoKey,JSON.stringify(list));
   try{
    localStorage.removeItem(planStorageKey(p.id));
    localStorage.removeItem(rejectedStorageKey(p.id));
    localStorage.removeItem(manualRepliesKey(p.id));
   }catch{}
   setProject(null);
   setView("home");
   setNotice("Project deleted.");
  }catch{
   setError("Deletion failed.");
  }
 }

 async function acceptReply(replyId:string,s:ReplySuggestion,forceStatus?:"confirmed"|"unclear"|"missing",customReplyKey?:string){
  if(!project)return;
  setBusy(true);
  setError("");
  setLastOutcome(null);
  const oldScore=readiness(project.points);
  const replyKey=customReplyKey||(replyId+":"+s.id);
  try{
   let aiOptions:{verifiedStatus?:PointStatus;verifiedText?:string;followUpQuestion?:string;reason?:string}={};
   // Try optional Groq AI reply evaluation when connected and user didn't explicitly force status
   if(configured&&token&&!isDemo&&!forceStatus){
    try{
     const res=await fetch("/api/evaluate-reply",{
      method:"POST",
      headers:{"Content-Type":"application/json",Authorization:"Bearer "+token},
      body:JSON.stringify({category:s.category,question:s.question,answer:s.answer,previousText:s.previous})
     });
     if(res.ok){
      const j=await res.json();
      aiOptions={verifiedStatus:j.status,verifiedText:j.text,followUpQuestion:j.followUpQuestion,reason:j.reason};
     }
    }catch{
     // Gracefully fall back to local deterministic classification
    }
   }

   const applied=applyAcceptedReply(
    project.points,
    project.questions,
    project.brief,
    s,
    {...aiOptions,forceStatus,replyKey}
   );

   const updated:Project={
    ...project,
    points:applied.points as Point[],
    questions:applied.questions as Question[],
    brief:applied.brief
   };
   await save(updated,true);

   if(rejected[replyKey]){
    const nextRej={...rejected};
    delete nextRej[replyKey];
    saveRejectedLocal(project.id,nextRej);
   }

   const delta=applied.readinessScore-oldScore;
   const deltaText=delta>0?`Readiness increased ${oldScore}% → ${applied.readinessScore}% (+${delta}%).`:delta<0?`Readiness adjusted ${oldScore}% → ${applied.readinessScore}%.`:`Readiness is ${applied.readinessScore}%.`;
   if(applied.nextStatus==="confirmed"){
    const msg=`${s.label} updated to Confirmed. Brief and requirements synced. ${deltaText}`+(applied.readinessScore===100?" All areas confirmed — ready to generate your plan!":"");
    setNotice(msg);
    setLastOutcome({message:msg,kind:"confirmed"});
   }else if(applied.answerStatus==="confirmed"&&applied.remainingInCategory>0){
    const msg=`Answer recorded for ${s.label}. ${applied.remainingInCategory} other open question(s) remain in this area before it can be marked Confirmed.`;
    setNotice(msg);
    setLastOutcome({message:msg,kind:"unclear"});
   }else{
    const statusLabel=applied.nextStatus==="missing"?"Missing":"Unclear";
    const roundLabel=applied.followUp?.round?`Round ${applied.followUp.round} `:"";
    const msg=`${s.label} marked ${statusLabel} (${applied.reason}) Added a ${roundLabel}follow-up question to Clarification questions. ${deltaText}`;
    setNotice(msg);
    setLastOutcome({message:msg,kind:applied.nextStatus==="missing"?"missing":"unclear"});
   }
  }catch(e){
   setError(e instanceof Error?e.message:"Could not apply reply.");
  }finally{
   setBusy(false);
  }
 }

 async function acceptAllPending(){
  if(!project)return;
  setBusy(true);
  setError("");
  const oldScore=readiness(project.points);
  let curPoints=project.points;
  let curQuestions=project.questions;
  let curBrief=project.brief;
  let confirmedAdded=0;
  let followUpsAdded=0;
  try{
   for(const r of replies){
    const sugs=replySuggestions(r.questions,r.answers,curPoints) as ReplySuggestion[];
    for(const s of sugs){
     const key=r.id+":"+s.id;
     if(acceptedKeys.has(key)||rejected[key])continue;
     const applied=applyAcceptedReply(curPoints,curQuestions,curBrief,s,{replyKey:key});
     curPoints=applied.points as Point[];
     curQuestions=applied.questions as Question[];
     curBrief=applied.brief;
     if(applied.nextStatus==="confirmed")confirmedAdded++;
     else followUpsAdded++;
    }
   }
   if(!confirmedAdded&&!followUpsAdded){
    setNotice("No pending replies to apply.");
    return;
   }
   const updated:Project={...project,points:curPoints,questions:curQuestions,brief:curBrief};
   await save(updated,true);
   const newScore=readiness(curPoints);
   const msg=`Applied ${confirmedAdded+followUpsAdded} replies: ${confirmedAdded} confirmed, ${followUpsAdded} marked unclear with follow-up questions. Readiness ${oldScore}% → ${newScore}%.`;
   setNotice(msg);
   setLastOutcome({message:msg,kind:confirmedAdded>0?"confirmed":"unclear"});
  }catch(e){
   setError(e instanceof Error?e.message:"Failed to apply replies.");
  }finally{
   setBusy(false);
  }
 }

 function rejectReply(replyKey:string){
  if(!project)return;
  saveRejectedLocal(project.id,{...rejected,[replyKey]:true});
  setNotice("Reply marked rejected.");
 }

 async function savePointEdit(){
  if(!project||!editingPoint)return;
  setBusy(true);
  setError("");
  const oldScore=readiness(project.points);
  try{
   const applied=updatePointStatus(
    project.points,
    project.questions,
    project.brief,
    editingPoint.category,
    editingPoint.status,
    editingPoint.text
   );
   await save({...project,points:applied.points as Point[],questions:applied.questions as Question[],brief:applied.brief},true);
   setEditingPoint(null);
   setNotice(`${categoryLabel(editingPoint.category)} updated to ${editingPoint.status}. Readiness ${oldScore}% → ${applied.readinessScore}%.`);
  }catch(e){
   setError(e instanceof Error?e.message:"Could not update requirement.");
  }finally{
   setBusy(false);
  }
 }

 function logManualReply(){
  if(!project)return;
  const activeQuestions=project.questions.filter(q=>manualAnswers[q.id]?.trim());
  if(!activeQuestions.length){
   setError("Enter at least one answer before logging the reply.");
   return;
  }
  const answers:Record<string,string>={};
  for(const q of activeQuestions)answers[q.id]=manualAnswers[q.id].trim();
  const row:AnswerRow={
   id:"manual-"+crypto.randomUUID(),
   project_id:project.id,
   questions:activeQuestions,
   answers,
   used_at:new Date().toISOString(),
   manual:true
  };
  saveManualRepliesLocal(project.id,[row,...manualReplies]);
  setManualAnswers({});
  setShowManualForm(false);
  setError("");
  setNotice("Client reply logged. Review and accept each answer below to update requirements and readiness.");
 }

 async function reauditCurrent(){
  if(!project)return;
  setBusy(true);
  setError("");
  try{
   const oldScore=readiness(project.points);
   const audit=reauditPoints(project.points,project.questions,project.brief);
   if(!audit.flagged.length){
    setNotice("Clarity check passed — all currently confirmed requirements look specific and complete.");
    return;
   }
   await save({...project,points:audit.points as Point[],questions:audit.questions as Question[],brief:audit.brief},true);
   const labels=audit.flagged.map((f:{label:string;to:string})=>`${f.label} (${f.to})`).join(", ");
   setNotice(`Clarity re-audit flagged ${audit.flagged.length} vague area(s): ${labels}. Readiness ${oldScore}% → ${audit.readinessScore}%. Follow-up questions were added automatically.`);
   setTab("questions");
  }catch(e){
   setError(e instanceof Error?e.message:"Re-audit failed.");
  }finally{
   setBusy(false);
  }
 }

 async function syncBlockersNow(){
  if(!project||!plan)return;
  setBusy(true);
  setError("");
  try{
   const synced=syncPlanBlockersToQuestions(project.questions,plan,project.points);
   if(synced.addedCount>0){
    await save({...project,questions:synced.questions as Question[]},true);
    setNotice(`Added ${synced.addedCount} blocker question(s) to Clarification questions. Review and send a new client link.`);
   }else{
    setNotice("All open plan blockers are already in Clarification questions.");
   }
   setTab("questions");
  }catch(e){
   setError(e instanceof Error?e.message:"Could not sync blocker questions.");
  }finally{
   setBusy(false);
  }
 }

 async function generatePlan(useLocal=false){
  if(!project)return;
  setBusy(true);
  setError("");
  try{
   let generated:ProjectPlan|null=null;
   if(configured&&token&&!isDemo&&!useLocal){
    try{
     const res=await fetch("/api/plan",{
      method:"POST",
      headers:{"Content-Type":"application/json",Authorization:"Bearer "+token},
      body:JSON.stringify({
       title:project.title,
       client_name:project.client_name,
       points:project.points,
       brief:project.brief
      })
     });
     if(res.ok){
      const j=await res.json();
      if(j.plan)generated=j.plan as ProjectPlan;
     }
    }catch{
     // Fall back cleanly to structured local plan generator
    }
   }
   if(!generated){
    generated=generateProjectPlan(project) as ProjectPlan;
   }
   savePlanLocal(project.id,generated);

   // Automatically push any new open plan blockers into Clarification questions and save
   const synced=syncPlanBlockersToQuestions(project.questions,generated,project.points);
   if(synced.addedCount>0){
    await save({...project,questions:synced.questions as Question[]},true);
    setNotice(`Project plan generated! ${synced.addedCount} blocker question(s) were automatically added to Clarification questions.`);
   }else{
    setNotice("Project plan generated from your latest requirements.");
   }
   setTab("plan");
  }catch(e){
   setError(e instanceof Error?e.message:"Could not generate plan.");
  }finally{
   setBusy(false);
  }
 }

 function togglePlanTask(phaseId:string,taskId:string){
  if(!project||!plan)return;
  const next:ProjectPlan={
   ...plan,
   phases:plan.phases.map(ph=>ph.id!==phaseId?ph:{
    ...ph,
    tasks:ph.tasks.map(t=>t.id===taskId?{...t,completed:!t.completed}:t)
   })
  };
  savePlanLocal(project.id,next);
 }

 const score=readiness(project?.points||[]);
 const counts=["confirmed","unclear","missing"].map(x=>project?.points.filter(p=>p.status===x).length||0);

 const sidebarGroups:GlassNavGroup[]=useMemo(()=>[
  {
   label:"Workspace",
   items:[
    {id:"new",label:"New project",href:"#new",icon:<Plus/>},
    {id:"home",label:"Overview",href:"#home",icon:<LayoutDashboard/>},
    {
     id:"projects",
     label:"My projects",
     href:"#projects",
     icon:<FolderOpen/>,
     children:projects.map(p=>({id:"project:"+p.id,label:p.title,href:"#project-"+p.id,icon:<FileText/>}))
    },
    {id:"inbox",label:"Inbox",href:"#inbox",icon:<Mail/>},
   ]
  },
  {
   label:"More",
   items:[
    {id:"settings",label:"Settings",href:"#settings",icon:<Settings/>},
    {id:"signout",label:"Sign out",href:"#signout",icon:<LogOut/>},
   ]
  }
 ],[projects]);

 if(!ready||!authorized)return <div className="auth"><Brand/><p>Opening your workspace…</p></div>;
 if(!configured&&!isDemo&&process.env.NODE_ENV==="production")return <div className="auth"><div className="authcard"><Brand/><h1>Workspace setup</h1><p>BriefReady is awaiting secure database configuration.</p></div></div>;
 if(configured&&!isDemo&&!session)return (
  <div className="auth">
   <form className="authcard" onSubmit={e=>{e.preventDefault();void authenticate(authMode==="signup")}}>
    <Brand/>
    <h1>{authMode==="signup"?"Create your workspace.":"Welcome to BriefReady."}</h1>
    <p>{authMode==="signup"?"Sign up to start analyzing client requests in your own private workspace.":"Turn messy requests into projects everyone understands."}</p>
    <div className="auth-tabs" role="tablist" aria-label="Authentication mode">
     <button type="button" role="tab" aria-selected={authMode==="signin"} className={authMode==="signin"?"active":""} onClick={()=>{setAuthMode("signin");setError("");setNotice("")}}>Sign in</button>
     <button type="button" role="tab" aria-selected={authMode==="signup"} className={authMode==="signup"?"active":""} onClick={()=>{setAuthMode("signup");setError("");setNotice("")}}>Sign up</button>
    </div>
    <label>Email<input type="email" autoComplete="email" required value={email} onChange={e=>setEmail(e.target.value)} placeholder="you@example.com"/></label>
    <label>Password<input type="password" autoComplete={authMode==="signup"?"new-password":"current-password"} required minLength={6} value={password} onChange={e=>setPassword(e.target.value)} placeholder="At least 6 characters"/></label>
    {error&&<p className="error" role="alert">{error}</p>}
    {notice&&<p className="notice" role="status">{notice}</p>}
    <button type="submit" className="primary full" disabled={authBusy||!email.trim()||password.length<6}>
     {authBusy?(authMode==="signup"?"Creating account…":"Signing in…"):(authMode==="signup"?"Create account":"Sign in")} <ArrowRight size={17}/>
    </button>
    <p className="small muted auth-foot"><ShieldCheck size={14}/> Every account has a private, owner-scoped workspace protected by row-level security.</p>
   </form>
  </div>
 );

 const sidebarActiveId=view==="home"?"home":view==="projects"?"projects":view==="new"?"new":view==="inbox"?"inbox":view==="settings"?"settings":view==="review"&&project?"project:"+project.id:"projects";

 function handleSidebarNavigate(item:GlassNavItem,event:React.MouseEvent<HTMLAnchorElement>){
  event.preventDefault();
  setMobile(false);
  if(item.id==="new"){create();return}
  if(item.id==="home"){setView("home");return}
  if(item.id==="inbox"){setView("inbox");return}
  if(item.id==="settings"||item.id==="profile"){setView("settings");return}
  if(item.id==="projects"){setView("projects");return}
  if(item.id==="signout"){
   try{
    sessionStorage.removeItem("briefready-entered");
    sessionStorage.removeItem("briefready-demo-mode");
   }catch{}
   setIsDemo(false);
   if(browserDb&&!isDemo){void browserDb.auth.signOut().then(()=>router.push("/login"))}
   else router.push("/login");
   return;
  }
  if(item.id.startsWith("project:")){
   const pid=item.id.slice("project:".length);
   const found=projects.find(p=>p.id===pid);
   if(found)open(found);
  }
 }

 return <div className="shell shell--dither">
  <DitheringBackground speed={ditherHover?0.45:0.2} opacity={0.22} colorFront="#6358ed"/>
  <div className={mobile?"gn-sidebar-dock open":"gn-sidebar-dock"}>
   <LiquidGlassExpandableSidebar
    groups={sidebarGroups}
    activeId={sidebarActiveId}
    brand="BriefReady"
    brandDetail="CLARIFY · ALIGN · DELIVER"
    brandIcon={<img src="/mark.svg" alt=""/>}
    account={{
     id:"profile",
     name:isDemo?"Demo workspace":(session?.user.email?.split("@")[0]||"Demo workspace"),
     detail:isDemo?"Local preview":(configured?"Connected":"Local preview"),
     initials:isDemo?"BR":(session?.user.email?.slice(0,2).toUpperCase()||"BR"),
     href:"#settings"
    }}
    defaultExpanded={true}
    theme="light"
    accent="#6358ed"
    selectionLight={1}
    glass={{blur:20,opacity:0.14,edge:1,distortion:24,saturation:1.75,tint:"#f5f3ff"}}
    onNavigate={handleSidebarNavigate}
   />
  </div>
  {mobile&&<button type="button" className="gn-mobile-backdrop" aria-label="Close navigation" onClick={()=>setMobile(false)}/>}

  <main onMouseEnter={()=>setDitherHover(true)} onMouseLeave={()=>setDitherHover(false)}>
   <button className="iconbtn mobileonly gn-mobile-menu-fab" aria-label="Open menu" onClick={()=>setMobile(!mobile)}>{mobile?<X/>:<Menu/>}</button>

   <div className="content">
    {error&&<div className="error" role="alert"><AlertCircle size={18}/>{error}<button onClick={()=>setError("")} aria-label="Dismiss error"><X size={15}/></button></div>}
    {notice&&<div className="notice" role="status"><CheckCircle2 size={18}/>{notice}<button onClick={()=>setNotice("")} aria-label="Dismiss notice"><X size={15}/></button></div>}

    {view==="home"&&(
     <WorkspaceOverview
      projects={projects}
      onCreate={create}
      onTrySample={()=>{
       create();
       setForm({title:"Coffee brand website",client_name:"Sample client",client_email:"",original:SAMPLE});
      }}
      onOpenProject={open}
     />
    )}

    {view==="projects"&&(
     <ProjectsView
      projects={projects}
      onCreate={create}
      onTrySample={()=>{
       create();
       setForm({title:"Coffee brand website",client_name:"Sample client",client_email:"",original:SAMPLE});
      }}
      onOpenProject={open}
      onDeleteProject={remove}
     />
    )}

    {view==="new"&&<>
     <button className="back" onClick={()=>setView("home")}>← Overview</button>
     <div className="heading"><div><h1>New project brief</h1><p>Capture what the client actually said before interpreting it.</p></div></div>
     <div className="inputlayout">
      <section className="panel">
       <div className="paneltitle"><span className="projecticon"><FileText size={21}/></span><div><h2>Client request</h2><p>Original text is preserved as evidence.</p></div></div>
       <label>Project name<input maxLength={160} disabled={!!project} value={form.title} onChange={e=>setForm({...form,title:e.target.value})} placeholder="e.g. Coffee brand website"/></label>
       <div className="two">
        <label>Client name<input disabled={!!project} value={form.client_name} onChange={e=>setForm({...form,client_name:e.target.value})} placeholder="Optional"/></label>
        <label>Client email<input type="email" disabled={!!project} value={form.client_email} onChange={e=>setForm({...form,client_email:e.target.value})} placeholder="Optional"/></label>
       </div>
       <label>Paste the original request<textarea rows={9} maxLength={12000} disabled={!!project} value={form.original} onChange={e=>setForm({...form,original:e.target.value})} placeholder="Paste an email, message or project request here…"/></label>
       <div className="formfoot"><span>{form.original.length.toLocaleString()} / 12,000 characters</span></div>
       <button className="primary full" disabled={busy||!form.title.trim()||form.original.trim().length<10} onClick={()=>analyze()}><SearchCheck size={19}/>{busy?"Analyzing…":"Analyze request"}<ArrowRight size={18}/></button>
       {configured&&<button className="secondary full" disabled={busy||!form.title.trim()||form.original.trim().length<10} onClick={()=>analyze(true)}>Use clearly labelled rules preview</button>}
      </section>
      <aside className="panel guide">
       <h3>What we’ll look for</h3>
       {["Deliverables & scope","Required features","Content and assets","Timeline","Responsibilities","Acceptance criteria"].map(s=><div key={s}><CheckCircle2 size={18}/>{s}</div>)}
       <div className="guide-note"><ShieldCheck size={22}/><b>Evidence, not assumptions.</b><p>Unverified claims are marked missing. You remain in control of the final brief and execution plan.</p></div>
      </aside>
     </div>
    </>}

    {view==="review"&&project&&<>
     <div className="heading">
      <div><div className="eyebrow">PROJECT REVIEW</div><h1>{project.title}</h1><p>{project.client_name||"Client"} · {project.mode}</p></div>
      <div className="actions" style={{marginTop:0}}>
       <button className="primary" disabled={busy} onClick={()=>{if(plan){setTab("plan")}else{void generatePlan(false)}}}><ListChecks size={16}/> {plan?"View project plan":"Generate plan"}</button>
       <button className="secondary" onClick={()=>remove(project)}><Trash2 size={16}/> Delete</button>
      </div>
     </div>

     <section className="readiness">
      <div className="ring" style={{background:"conic-gradient(#10B981 "+score+"%, #EDE9FE 0)"}}><div><b>{score}%</b><span>confirmed</span></div></div>
      <div className="readtext">
       <h2>Project readiness</h2>
       <p>{score===100?"All checklist areas have confirmed evidence. Generate or execute your project plan!":pendingReplyCount>0?`${pendingReplyCount} pending client ${pendingReplyCount===1?"reply":"replies"} ready to review and apply.`:"Resolve the open items before kickoff."}</p>
       {score===100
        ?<button className="textbtn" style={{marginTop:8}} onClick={()=>{if(plan)setTab("plan");else void generatePlan(false)}}>{plan?"Open project plan →":"Generate execution plan →"}</button>
        :pendingReplyCount>0
         ?<button className="textbtn" style={{marginTop:8}} onClick={()=>setTab("replies")}>Review client replies →</button>
         :null
       }
      </div>
      <div className="counts">{["Confirmed","Unclear","Missing"].map((label,i)=><div key={label}><Status status={label.toLowerCase()}/><b>{counts[i]}</b></div>)}</div>
     </section>

     <nav className="tabs">
      {[
       {id:"review",label:"Evidence review",badge:0},
       {id:"brief",label:"Editable brief",badge:0},
       {id:"questions",label:"Clarification questions",badge:project.questions.length},
       {id:"replies",label:"Client replies",badge:pendingReplyCount},
       {id:"plan",label:"Project plan",badge:0}
      ].map(t=>(
       <button key={t.id} className={tab===t.id?"selected":""} onClick={()=>{setTab(t.id);if(t.id==="replies")void loadReplies(project.id)}}>
        {t.label}
        {t.badge>0&&<span className={"tab-badge"+(t.id==="replies"?" tab-badge--alert":"")}>{t.badge}</span>}
       </button>
      ))}
     </nav>

     {tab==="review"&&<div className="reviewgrid">
      <section className="panel source">
       <div className="paneltitle"><FileText size={19}/><h2>Original request</h2></div>
       <div className="sourcebody">{project.original}</div>
       <p className="muted small" style={{marginTop:10}}><ShieldCheck size={15}/> Immutable source text</p>
      </section>
      <section className="evidence">
       <div className="sectionhead" style={{marginTop:0}}>
        <h2>Requirements & deliverables</h2>
        <div className="actions" style={{marginTop:0}}>
         <span className="small muted">{project.points.length} checklist items</span>
         <button className="secondary" disabled={busy} onClick={reauditCurrent} title="Re-check confirmed requirements for vague phrasing and queue follow-up questions">
          <ShieldCheck size={14}/> Re-check clarity
         </button>
        </div>
       </div>
       {project.points.map(p=>{
        const isEditing=editingPoint?.category===p.category;
        return <article className="point" key={p.id}>
         <div className="pointtop">
          <div className="pointtop__left">
           <h3>{p.label}</h3>
           {p.source==="client_reply"&&<span className="source-tag">From client reply</span>}
           {p.source==="owner_update"&&<span className="source-tag source-tag--owner">Owner updated</span>}
          </div>
          <div className="pointtop__right">
           <Status status={p.status}/>
           <button className="iconbtn" title="Edit requirement" aria-label={"Edit "+p.label} onClick={()=>setEditingPoint(isEditing?null:{category:p.category,status:p.status,text:p.text})}><Pencil size={14}/></button>
          </div>
         </div>
         {isEditing?(
          <div className="point-edit">
           <div className="point-edit__statuses">
            {(["confirmed","unclear","missing"] as PointStatus[]).map(st=>(
             <button key={st} type="button" className={"status-pick "+(editingPoint.status===st?"active "+st:"")} onClick={()=>setEditingPoint({...editingPoint,status:st})}>{st}</button>
            ))}
           </div>
           <textarea rows={3} value={editingPoint.text} onChange={e=>setEditingPoint({...editingPoint,text:e.target.value})}/>
           <div className="actions" style={{marginTop:8}}>
            <button className="primary" disabled={busy} onClick={savePointEdit}>Save update</button>
            <button className="secondary" onClick={()=>setEditingPoint(null)}>Cancel</button>
           </div>
          </div>
         ):(
          <>
           <p>{p.text}</p>
           {p.quote&&<blockquote>“{p.quote}”<span><ShieldCheck size={13}/> {p.source==="client_reply"?"Verified client reply quote":"Matched in source"}</span></blockquote>}
           {p.previousText&&p.previousText!==p.text&&<p className="small muted prev-note">Previously: {p.previousText}</p>}
           {p.conflict&&<div className="error" style={{marginTop:10,marginBottom:0}}>Conflict: “{p.secondaryQuote}”</div>}
          </>
         )}
        </article>;
       })}
      </section>
     </div>}

     {tab==="brief"&&<section className="panel">
      <div className="sectionhead" style={{marginTop:0}}>
       <h2>Project brief</h2>
       <div className="actions" style={{marginTop:0}}>
        <button className="secondary" onClick={()=>{setProject({...project,brief:makeBrief(project.points)});setNotice("Brief synced from current requirements. Click Save brief to keep.")}}><RefreshCw size={15}/> Sync from requirements</button>
        <button className="secondary" onClick={()=>copy(project.brief)}><Copy size={16}/> Copy brief</button>
       </div>
      </div>
      <p className="muted">Accepting client replies updates each matching section automatically without wiping your custom notes.</p>
      <textarea rows={16} value={project.brief} onChange={e=>setProject({...project,brief:e.target.value})}/>
      <button className="primary" onClick={persist} disabled={busy}>Save brief <Check size={17}/></button>
     </section>}

     {tab==="questions"&&<section className="panel">
      <div className="sectionhead" style={{marginTop:0}}>
       <div><h2>Questions to clarify</h2><p className="muted">Edit and approve the questions you want to send. Follow-up rounds appear here automatically when a client reply is still unclear.</p></div>
       <button className="secondary" onClick={()=>copy(project.questions.filter(q=>q.selected).map((q,i)=>(i+1)+". "+q.text).join("\n"))}><Copy size={16}/> Copy</button>
      </div>
      {project.questions.length===0
       ?<div className="empty" style={{padding:28}}>
        <CheckCircle2 size={30} color="#10b981"/>
        <h3>All checklist areas are confirmed!</h3>
        <p>No open clarification questions remain. You’re ready to build your execution plan.</p>
        <button className="primary" onClick={()=>{if(plan)setTab("plan");else void generatePlan(false)}}><ListChecks size={16}/> {plan?"View project plan":"Generate project plan"}</button>
       </div>
       :project.questions.map((q,i)=>(
        <div className="question" key={q.id}>
         <input type="checkbox" aria-label={"Approve question "+(i+1)} checked={q.selected} onChange={e=>setProject({...project,questions:project.questions.map(x=>x.id===q.id?{...x,selected:e.target.checked}:x)})}/>
         <div>
          <div className="question__meta">
           <span className="small muted">{categoryLabel(q.category)} · Priority {q.priority}</span>
           {q.origin==="plan_blocker"&&<span className="plan-origin-badge">From plan blocker</span>}
           {(q.round||1)>1&&q.origin!=="plan_blocker"&&<span className="round-badge">Round {q.round} follow-up</span>}
           <button className="iconbtn" style={{marginLeft:"auto",padding:2}} title="Remove question" aria-label={"Remove question "+(i+1)} onClick={()=>setProject({...project,questions:project.questions.filter(x=>x.id!==q.id)})}><X size={14}/></button>
          </div>
          {q.reason&&<p className="question__reason">{q.reason}</p>}
          <textarea rows={2} maxLength={1000} value={q.text} onChange={e=>setProject({...project,questions:project.questions.map(x=>x.id===q.id?{...x,text:e.target.value}:x)})}/>
         </div>
        </div>
       ))
      }
      {project.questions.length>0&&<div className="actions">
       <button className="secondary" disabled={busy} onClick={persist}>Save questions</button>
       <button className="primary" disabled={busy||!project.questions.some(q=>q.selected)} onClick={()=>void sendQuestionsViaGmail()}><Mail size={17}/> Send via Gmail</button>
       <button className="secondary" disabled={busy||!project.questions.some(q=>q.selected)} onClick={()=>share(false)}><ShieldCheck size={17}/> Approve & create link</button>
       <button className="secondary" disabled={busy||!project.client_email} onClick={()=>share(true)}><Mail size={17}/> Email via Resend</button>
      </div>}
      {link&&<div className="sharebox">
       <b>Private client reply link · expires in 14 days</b>
       <input readOnly value={link}/>
       <div className="actions">
        <button className="secondary" onClick={()=>copy(link)}><Copy size={16}/> Copy link</button>
        <a className="secondary" href={"https://wa.me/?text="+encodeURIComponent("Please clarify our project: "+link)} target="_blank" rel="noreferrer"><MessageCircle size={16}/> WhatsApp</a>
        <a className="secondary" href={"mailto:"+encodeURIComponent(project.client_email)+"?subject="+encodeURIComponent("Project clarification")+"&body="+encodeURIComponent(link)}><Mail size={16}/> Email manually</a>
       </div>
      </div>}
     </section>}

     {tab==="replies"&&<section className="panel">
      <div className="sectionhead" style={{marginTop:0}}>
       <div>
        <h2>Client replies</h2>
        <p className="muted small">Accepting an answer updates Requirements, Brief, Readiness %, and queues follow-up questions if anything is still unclear.</p>
       </div>
       <div className="actions" style={{marginTop:0}}>
        {pendingReplyCount>1&&<button className="primary" disabled={busy} onClick={acceptAllPending}><CheckCircle2 size={15}/> Accept all ({pendingReplyCount})</button>}
        {linkedConvId&&<button className="secondary" disabled={syncingMail} onClick={()=>void syncLinkedProjectEmail()}><RefreshCw size={15}/> {syncingMail?"Syncing Gmail…":"Sync Gmail replies"}</button>}
        <button className="secondary" onClick={()=>setShowManualForm(!showManualForm)}><Plus size={15}/> Log reply manually</button>
        <button className="secondary" onClick={()=>{void loadReplies(project.id);void loadLinkedConversation(project.id)}}><RefreshCw size={15}/> Refresh</button>
       </div>
      </div>

      {lastOutcome&&(
       <div className={lastOutcome.kind==="confirmed"?"outcome-banner outcome-banner--confirmed":"outcome-banner outcome-banner--unclear"}>
        {lastOutcome.kind==="confirmed"?<CheckCircle2 size={17}/>:<AlertCircle size={17}/>}
        <span>{lastOutcome.message}</span>
        {lastOutcome.kind!=="confirmed"&&<button className="primary" onClick={()=>setTab("questions")}>Open new questions & create link →</button>}
        {score===100&&<button className="primary" onClick={()=>{if(plan)setTab("plan");else void generatePlan(false)}}>Generate plan →</button>}
       </div>
      )}

      {!lastOutcome&&pendingReplyCount===0&&project.questions.length>0&&replies.length>0&&(
       <div className="outcome-banner outcome-banner--unclear">
        <AlertCircle size={17}/>
        <span>{project.questions.length} open clarification question(s) are ready for the next client round.</span>
        <button className="primary" onClick={()=>setTab("questions")}>Open questions & send link →</button>
       </div>
      )}

      {showManualForm&&(
       <div className="manual-reply">
        <div className="sectionhead" style={{marginTop:0}}>
         <h3>Log a reply received offline (email, WhatsApp, or call)</h3>
         <button className="iconbtn" aria-label="Close manual reply form" onClick={()=>setShowManualForm(false)}><X size={16}/></button>
        </div>
        {project.questions.length===0
         ?<p className="muted small">All questions are already confirmed. You can edit any requirement directly in Evidence review.</p>
         :<>
          {project.questions.map((q,i)=>(
           <label key={q.id} style={{marginBottom:12}}>
            <span className="small muted">{categoryLabel(q.category)}{(q.round||1)>1?` · Round ${q.round}`:""}</span>
            <div style={{fontWeight:600,marginTop:2}}>{i+1}. {q.text}</div>
            <textarea rows={2} maxLength={3000} value={manualAnswers[q.id]||""} onChange={e=>setManualAnswers({...manualAnswers,[q.id]:e.target.value})} placeholder="Paste the client's answer here…"/>
           </label>
          ))}
          <div className="actions">
           <button className="primary" onClick={logManualReply}>Record reply for review</button>
           <button className="secondary" onClick={()=>setShowManualForm(false)}>Cancel</button>
          </div>
         </>
        }
       </div>
      )}

      {linkedMessages.length>0&&(
       <div className="replyset" style={{marginBottom:18}}>
        <div className="sectionhead" style={{marginTop:0}}>
         <h3>Linked Gmail thread ({linkedMessages.length} message{linkedMessages.length===1?"":"s"})</h3>
         <button className="textbtn" onClick={()=>setView("inbox")}>Open in Inbox →</button>
        </div>
        {linkedMessages.filter(m=>m.direction==="inbound").map(m=>{
         const msgKey="email:"+m.id;
         const isAccepted=acceptedKeys.has(msgKey);
         const selectedCat=emailReplyCat[m.id]||project.points.find(p=>p.status!=="confirmed")?.category||"deliverables";
         return <article className={"point"+(isAccepted?" point--accepted":"")} key={msgKey}>
          <div className="pointtop">
           <div className="pointtop__left">
            <b>{m.sender_email}</b>
            <span className={"status "+(isAccepted?"confirmed":"unclear")}>{isAccepted?"Applied to project":"Email reply"}</span>
           </div>
           <small className="muted">{new Date(m.created_at).toLocaleString()}</small>
          </div>
          <blockquote style={{whiteSpace:"pre-wrap"}}>{m.body_text||"(No plain-text body)"}</blockquote>
          {!isAccepted&&(
           <div className="actions" style={{alignItems:"center"}}>
            <select
             className="select-input select-compact"
             value={selectedCat}
             onChange={e=>setEmailReplyCat({...emailReplyCat,[m.id]:e.target.value})}
            >
             {project.points.map(pt=><option key={pt.category} value={pt.category}>{pt.label} ({pt.status})</option>)}
            </select>
            <button
             className="primary"
             disabled={busy||!m.body_text.trim()}
             onClick={()=>void acceptReply("email", {
              id:project.questions.find(q=>q.category===selectedCat)?.id||selectedCat,
              category:selectedCat,
              label:categoryLabel(selectedCat),
              question:`Email reply from ${m.sender_email}`,
              answer:m.body_text.trim().slice(0,1500),
              previous:project.points.find(p=>p.category===selectedCat)?.text||"",
              kind:"review",
              previewStatus:"unclear",
              assessmentReason:"",
              followUpQuestion:""
             },undefined,msgKey)}
            >
             Apply to {categoryLabel(selectedCat)}
            </button>
           </div>
          )}
         </article>;
        })}
       </div>
      )}

      {replies.length===0&&linkedMessages.filter(m=>m.direction==="inbound").length===0
       ?<div className="empty"><MessageCircle size={30}/><h3>No client replies yet</h3><p>Send a private reply link from Clarification questions, or click “Log reply manually” to record answers received via email or chat.</p></div>
       :replies.map(r=>(
        <div className="replyset" key={r.id}>
         <p className="muted small" style={{marginBottom:8}}>Received {new Date(r.used_at).toLocaleString()}{r.manual?" · Logged manually":""}</p>
         {(replySuggestions(r.questions,r.answers,project.points) as ReplySuggestion[]).map(s=>{
          const key=r.id+":"+s.id;
          const isAccepted=acceptedKeys.has(key);
          const isRejected=Boolean(rejected[key]);
          const done=isAccepted||isRejected;
          return <article className={"point"+(isAccepted?" point--accepted":"")} key={key}>
           <div className="pointtop">
            <div className="pointtop__left">
             <h3>{s.label}</h3>
             <span className={"status "+(isAccepted?"confirmed":isRejected?"missing":"unclear")}>
              {isAccepted?"Accepted & synced":isRejected?"Rejected":s.kind==="new"?"New scope":"Clarification"}
             </span>
            </div>
            {!done&&(
             <span className={"preview-pill "+(s.previewStatus==="confirmed"?"preview-pill--confirmed":s.previewStatus==="missing"?"preview-pill--missing":"preview-pill--unclear")}>
              {s.previewStatus==="confirmed"?"→ Will confirm requirement":s.previewStatus==="missing"?"→ Missing — needs follow-up":"→ Unclear — needs follow-up"}
             </span>
            )}
           </div>
           <p><b>Q:</b> {s.question}</p>
           <blockquote>“{s.answer}”</blockquote>
           <p className="small muted" style={{marginTop:8}}><b>Previous:</b> {s.previous}</p>
           {!done&&(
            <p className="small assessment-note">
             {s.previewStatus==="confirmed"
              ?<><b>Check:</b> {s.assessmentReason}</>
              :<><b>Why follow up:</b> {s.assessmentReason} Suggested next question: <i>“{s.followUpQuestion}”</i></>
             }
            </p>
           )}
           <div className="actions">
            {isAccepted?(
             <span className="small" style={{color:"#087c5b",fontWeight:700,display:"inline-flex",alignItems:"center",gap:5}}><CheckCircle2 size={15}/> Applied to requirements, brief & readiness</span>
            ):isRejected?(
             <span className="small muted">Rejected</span>
            ):(
             <>
              <button className="primary" disabled={busy} onClick={()=>acceptReply(r.id,s)}>
               {busy?"Applying…":s.previewStatus==="confirmed"?"Accept & mark confirmed":s.previewStatus==="missing"?"Mark missing & add follow-up":"Mark unclear & add follow-up"}
              </button>
              {s.previewStatus==="confirmed"&&(
               <>
                <button className="secondary" disabled={busy} onClick={()=>acceptReply(r.id,s,"unclear")}>Mark unclear (follow up)</button>
                <button className="secondary" disabled={busy} onClick={()=>acceptReply(r.id,s,"missing")}>Mark missing</button>
               </>
              )}
              <button className="secondary" disabled={busy} onClick={()=>rejectReply(key)}>Reject</button>
             </>
            )}
           </div>
          </article>;
         })}
        </div>
       ))
      }

      {replies.length>0&&(
       <div className="actions" style={{marginTop:18,justifyContent:"space-between"}}>
        <button className="secondary" onClick={()=>setTab("review")}>View updated requirements →</button>
        <button className="primary" onClick={()=>{if(plan)setTab("plan");else void generatePlan(false)}}><ListChecks size={16}/> {plan?"Open project plan":"Generate project plan"}</button>
       </div>
      )}
     </section>}

     {tab==="plan"&&(
      <PlanView
       project={project}
       plan={plan}
       busy={busy}
       onGenerate={generatePlan}
       onSyncBlockers={syncBlockersNow}
       onToggleTask={togglePlanTask}
       onCopy={copy}
       onGoToQuestions={()=>setTab("questions")}
      />
     )}
    </>}

    {view==="inbox"&&(
     <InboxView
      token={token}
      projects={projects}
      onNotice={setNotice}
      onError={setError}
      onGoSettings={()=>setView("settings")}
      onPromoteToProject={promoteConversationToProject}
      onOpenProject={id=>{const found=projects.find(x=>x.id===id);if(found)open(found);else setError("Project not found in workspace.")}}
     />
    )}

    {view==="settings"&&<>
     <div className="heading"><div><h1>Workspace settings</h1><p>Control integrations and review your privacy status.</p></div></div>
     <section className="panel">
      <h2>Connections</h2>
      <div className="settingrow"><div><b>Database & authentication</b><p>{configured?"Supabase configured":"Local demo — data remains in this browser"}</p></div><span className="status confirmed">{configured?"Configured":"Demo"}</span></div>
      <div className="settingrow"><div><b>Cloud model</b><p>Configure a separate Groq Free plan API key on the server. Powers requirement extraction, reply evaluation, and plan generation with automatic deterministic fallback.</p></div></div>
     </section>
     <EmailSettings token={token} onNotice={setNotice} onError={setError}/>
    </>}
   </div>
  </main>
 </div>;
}
