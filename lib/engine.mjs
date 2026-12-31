export const CHECKLIST = [
 {category:"deliverables",label:"Deliverables",question:"What specific pages, assets or deliverables are included?",pattern:/\b(website|landing page|app|dashboard|logo|report|pages?|design|deliverables?)\b/i},
 {category:"features",label:"Features",question:"Which features and functionality are must-haves?",pattern:/\b(login|checkout|booking|search|payment|form|integration|feature|cart|contact|analytics|admin|roles?|blog|careers?)\b/i},
 {category:"content",label:"Content & assets",question:"Who will supply final copy, images and brand assets?",pattern:/\b(copy|content|images|photos|assets|brand|text|logo)\b/i},
 {category:"deadline",label:"Timeline",question:"What exact date should the project be ready?",pattern:/\b(deadline|by |before |weeks?|days?|months?|asap|quickly|soon|urgent|launch)\b/i},
 {category:"responsibilities",label:"Responsibilities",question:"Who owns approvals, hosting, feedback and handover?",pattern:/\b(we will|you will|responsible|approve|approval|hosting|handover|provide|maintain)\b/i},
 {category:"acceptance",label:"Definition of done",question:"What measurable criteria will determine final acceptance?",pattern:/\b(acceptance|done|complete when|success|criteria|test|performance|responsive|mobile-friendly)\b/i}
];

export const SAMPLE = "We need a modern website for our boutique coffee brand. It should have a homepage, a menu page and a contact form. We want it done quickly. We will provide our logo but the other content isn't ready. Please make it mobile-friendly. It should feel premium and not be too expensive.";

export const MAX_QUESTIONS = 20;

const vague=/\b(quickly|soon|asap|modern|premium|affordable|simple|nice|flexible|cheap|maybe|approximately|not too expensive|not ready|tbd|around|etc\.?|n all|and all|and so on|all standard|standard pages|usual pages|basic pages)\b/i;

const missingAnswer=/^(no idea|don'?t know|do not know|idk|not sure yet|haven'?t decided|have not decided|haven'?t thought|not decided|nothing yet|none yet|none|no|n\/a|na|tbd|tba|unknown|later|will tell later|not known|-+|\.+|\?+)$/i;
const missingPhrase=/\b(don'?t know|do not know|no idea|haven'?t decided|have not decided|not decided yet|haven'?t thought about it|not finalized at all|nothing ready)\b/i;

const replyVague=/\b(quickly|soon|asap|maybe|approximately|not too expensive|not ready|tbd|tba|around|not sure|unsure|idk|later|we'?ll see|depends|up to you|whatever|possibly|roughly|pending|figure out|some ?time|flexible|still deciding|open to|probably|might|i think|etc\.?|and so on|n all|and all|& all|all standard|standard pages|usual pages|normal pages|basic pages|things like|stuff like|something like|like that|you know|as usual|and stuff|and things|similar pages)\b/i;

const concreteDeadline=/\b(\d{4}-\d{2}-\d{2}|\d{1,2}[/-]\d{1,2}(?:[/-]\d{2,4})?|jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?|q[1-4]\b|\d+\s*(?:days?|weeks?|months?)|end of (?:the )?(?:week|month|quarter|year)|next (?:monday|tuesday|wednesday|thursday|friday|saturday|sunday|week|month)|this (?:monday|tuesday|wednesday|thursday|friday|saturday|sunday)|by (?:monday|tuesday|wednesday|thursday|friday|saturday|sunday))\b/i;

const concreteAssetKeyword=/\b(logo|copy|text|images?|photos?|photography|videos?|brand(?:ing| guide| book| assets)?|fonts?|colors?|colours?|icons?|content is ready|all assets|no assets|stock photos|placeholders?|deck|pdf|brochure|write copy|provide copy)\b/i;

const trivialAnswer=/^(yes|no|ok|okay|sure|fine|yep|nope|done|same|good|great|n\/a|na|none|-+|\.+|\?+|tomorrow|today|soon|later)$/i;

const roleMention=/\b(role[\s-]?based|roles? and permissions|admin panel|admin dashboard|user roles?)\b/i;
const roleDetail=/\b(super\s?admin|editor|viewer|author|moderator|manager|contributor|hr|recruiter|read[\s-]?only|can edit|can delete|can publish|can manage|permissions?:)\b/i;

export const normalize = (s) => String(s ?? "").normalize("NFKC").replace(/[“”]/g,'"').replace(/[‘’]/g,"'").replace(/\s+/g," ").trim();

export function verifyQuote(source,quote){
 const q=normalize(quote);
 return Boolean(q.length && normalize(source).includes(q));
}

export function categoryLabel(category){
 return CHECKLIST.find(c=>c.category===category)?.label || category;
}

export function inferCategory(text){
 const s=String(text||"");
 if(/\b(hosting|domain|server|deployment|deploy|ssl|approv|owner|handover|maintain|maintenance|responsib|feedback|contact person|stakeholder)\b/i.test(s))return "responsibilities";
 if(/\b(content|copy|photo|image|video|logo|brand|asset|text|media)\b/i.test(s))return "content";
 if(/\b(deadline|date|timeline|schedule|launch|week|month|milestone|delivery date|ready by)\b/i.test(s))return "deadline";
 if(/\b(accept|criteria|done|uat|test|performance|lighthouse|responsive|sign[\s-]?off|qa|wcag|accessibility)\b/i.test(s))return "acceptance";
 if(/\b(role|permission|admin|cms|analytics|integration|auth|login|payment|checkout|api|stack|tech|technology|feature|blog|career|form|search|notification)\b/i.test(s))return "features";
 return "deliverables";
}

export function rulesAnalysis(source){
 const lines=String(source).split(/(?<=[.!?])\s+|\n+/).map(s=>s.trim()).filter(Boolean);
 return CHECKLIST.map(c=>{
  const evidence=lines.filter(line=>c.pattern.test(line));
  const quote=evidence[0] || "";
  const conflict=c.category==="deadline"&&evidence.length>1&&evidence.some(line=>/\b(no deadline|no rush|flexible)\b/i.test(line))&&evidence.some(line=>/\b(asap|urgent|by |before )\b/i.test(line));
  return {id:c.category,category:c.category,label:c.label,text:quote||"No explicit requirement found.",quote,conflict,secondaryQuote:conflict?evidence.find(line=>line!==quote)||"":"",status:quote?(vague.test(quote)||conflict?"unclear":"confirmed"):"missing",source:"original"};
 });
}

export function validateAnalysis(source,points){
 const safe=Array.isArray(points)?points:[];
 return CHECKLIST.map(c=>{
  const p=safe.find(x=>x&&x.category===c.category);
  if(!p||p.status==="missing"||!verifyQuote(source,p.quote))
   return {id:c.category,category:c.category,label:c.label,status:"missing",quote:"",text:"To be confirmed — no verified evidence.",conflict:false,secondaryQuote:"",source:"original"};
  const conflict=Boolean(p.conflict&&verifyQuote(source,p.secondaryQuote)&&normalize(p.secondaryQuote)!==normalize(p.quote));
  return {id:c.category,category:c.category,label:c.label,status:p.status==="confirmed"&&!vague.test(p.quote)&&!conflict?"confirmed":"unclear",text:String(p.text||p.quote).slice(0,1500),quote:String(p.quote),conflict,secondaryQuote:conflict?String(p.secondaryQuote):"",source:"original"};
 });
}

export function questionsFor(points){
 return points
  .filter(p=>p.status!=="confirmed")
  .map(p=>({
   id:p.category,
   category:p.category,
   text:CHECKLIST.find(c=>c.category===p.category)?.question||"Could you clarify this requirement?",
   selected:true,
   priority:p.conflict?1:p.status==="missing"?2:3,
   round:1,
   origin:"checklist"
  }))
  .sort((a,b)=>a.priority-b.priority);
}

export function makeBrief(points){
 return points.map(p=>p.label+": "+(p.status==="confirmed"?p.text:"To be confirmed — "+(p.status==="unclear"?p.text:"awaiting client input"))).join("\n\n");
}

export function readiness(points){
 return points.length?Math.round(100*points.filter(p=>p.status==="confirmed").length/points.length):0;
}

export function buildFollowUpQuestion(category,answer,reason=""){
 const clean=normalize(answer);
 const snippet=clean.length>70?clean.slice(0,67)+"...":clean;
 const prefix=snippet?`Regarding "${snippet}" — `:"";

 if(roleMention.test(clean)&&!roleDetail.test(clean)){
  return `${prefix}which exact user roles are needed for the admin panel, and what permissions should each role have (e.g., edit, publish, delete, manage users)?`;
 }
 if(/\b(etc\.?|n all|and all|and so on|all standard|standard pages)\b/i.test(clean)){
  return `${prefix}please list every exact page/module included in scope (no "etc." or "standard pages") so we can lock deliverables accurately.`;
 }
 if(category==="content" && /content|asset/i.test(reason||category) && !concreteAssetKeyword.test(clean)){
  return `${prefix}which specific assets will you provide (copy, logo, photos, videos, brand guidelines), and in what final format?`;
 }

 switch(category){
  case "deadline":
   return `${prefix}what exact calendar date or target week should we lock in for final delivery and launch?`;
  case "deliverables":
   return `${prefix}can you list each exact page, screen, or final file included in scope so nothing is missed?`;
  case "features":
   return `${prefix}which specific features are must-haves for launch, and what details/integrations does each need (e.g., CMS, roles, analytics, forms)?`;
  case "content":
   return `${prefix}who specifically will provide the remaining copy, photos, logo, and brand assets, and by what exact date?`;
  case "responsibilities":
   return `${prefix}who owns reviews, approvals, hosting/domain setup, and ongoing maintenance after handover?`;
  case "acceptance":
   return `${prefix}what concrete, measurable checks (e.g., mobile testing, form delivery, sign-off list) define final acceptance?`;
  default:
   return `${prefix}could you provide specific, concrete details so we can mark this requirement confirmed?`;
 }
}

export function classifyReplyAnswer(category,answer){
 const text=normalize(answer);
 if(!text){
  return {status:"missing",reason:"No answer provided.",followUpQuestion:buildFollowUpQuestion(category,"")};
 }
 if(missingAnswer.test(text)||missingPhrase.test(text)){
  return {status:"missing",reason:"Answer indicates the requirement is still undecided or missing.",followUpQuestion:buildFollowUpQuestion(category,text)};
 }
 if(trivialAnswer.test(text)||text.length<4){
  return {status:"unclear",reason:"Answer is too brief to verify the requirement.",followUpQuestion:buildFollowUpQuestion(category,text)};
 }
 const vagueMatch=text.match(replyVague);
 if(vagueMatch){
  const reason=`Uses open-ended or vague phrasing ("${vagueMatch[0]}").`;
  return {status:"unclear",reason,followUpQuestion:buildFollowUpQuestion(category,text,reason)};
 }
 if(roleMention.test(text)&&!roleDetail.test(text)){
  const reason="Mentions admin/role-based access without defining the specific roles and permissions.";
  return {status:"unclear",reason,followUpQuestion:buildFollowUpQuestion(category,text,reason)};
 }
 if(category==="deadline"){
  if(!concreteDeadline.test(text)){
   const reason="No specific date or timeframe detected.";
   return {status:"unclear",reason,followUpQuestion:buildFollowUpQuestion(category,text,reason)};
  }
  return {status:"confirmed",reason:"Concrete timeline provided by client.",followUpQuestion:""};
 }
 if(category==="content"){
  if(/\b(not ready|waiting|still writing|don'?t have|haven'?t decided|someone|tbd)\b/i.test(text)){
   const reason="Content readiness or owner is still unresolved.";
   return {status:"unclear",reason,followUpQuestion:buildFollowUpQuestion(category,text,reason)};
  }
  if(!concreteAssetKeyword.test(text)){
   const reason="Does not specify which assets (copy, logo, photos, brand guide) will be supplied.";
   return {status:"unclear",reason,followUpQuestion:buildFollowUpQuestion(category,text,reason)};
  }
 }
 if(category==="responsibilities"){
  if(/\b(we can discuss|figure it out|either|someone|both of us maybe)\b/i.test(text)){
   const reason="Ownership is not clearly assigned yet.";
   return {status:"unclear",reason,followUpQuestion:buildFollowUpQuestion(category,text,reason)};
  }
 }
 const words=text.split(/\s+/).filter(Boolean);
 if(words.length<2 && text.length<10){
  const reason="More detail is needed to confirm scope.";
  return {status:"unclear",reason,followUpQuestion:buildFollowUpQuestion(category,text,reason)};
 }
 return {status:"confirmed",reason:"Clear, actionable answer provided by client.",followUpQuestion:""};
}

export function replySuggestions(questions,answers,points){
 return questions.map(q=>{
  const answer=String(answers[q.id]||"").trim();
  const prior=points.find(p=>p.category===q.category);
  const assessment=classifyReplyAnswer(q.category,answer);
  return {
   id:q.id,
   category:q.category,
   label:categoryLabel(q.category),
   question:q.text,
   answer,
   previous:prior?.text||"",
   kind:prior?.status==="missing"?"new":"review",
   state:"pending",
   previewStatus:assessment.status,
   assessmentReason:assessment.reason,
   followUpQuestion:assessment.followUpQuestion
  };
 }).filter(x=>x.answer);
}

function updateBriefSection(brief,label,status,text){
 const lineValue=status==="confirmed"?text:`To be confirmed — ${text}`;
 const newSection=`${label}: ${lineValue}`;
 const current=String(brief||"").trim();
 if(!current)return newSection;
 const escaped=label.replace(/[.*+?^${}()|[\]\\]/g,"\\$&");
 const sectionRegex=new RegExp(`(^|\\n\\n)${escaped}:\\s*[\\s\\S]*?(?=\\n\\n[A-Z][A-Za-z &/]+:\\s|$)`,"i");
 if(sectionRegex.test(current)){
  return current.replace(sectionRegex,(_match,lead)=>`${lead}${newSection}`);
 }
 return `${current}\n\n${newSection}`;
}

export function mergeRequirementText(prior,answer,nextStatus){
 const cleanAnswer=normalize(answer);
 if(!prior || prior.status==="missing" || /^No explicit requirement found\.?$/i.test(prior.text) || /^To be confirmed/i.test(prior.text)){
  return cleanAnswer;
 }
 const priorClean=normalize(prior.text);
 if(priorClean.toLowerCase().includes(cleanAnswer.toLowerCase()))return priorClean;
 if(nextStatus==="confirmed" && (prior.category==="deadline" || prior.category==="acceptance")){
  return cleanAnswer;
 }
 return `${priorClean} — Client update: ${cleanAnswer}`.slice(0,1500);
}

export function applyAcceptedReply(points,questions,brief,suggestion,options={}){
 const safePoints=Array.isArray(points)?points:[];
 const safeQuestions=Array.isArray(questions)?questions:[];
 const category=suggestion.category;
 const label=categoryLabel(category);
 const answer=String(suggestion.answer||"").trim();
 const assessment=classifyReplyAnswer(category,answer);

 // Respect forceStatus if explicitly chosen by owner; otherwise keep the stricter of AI and deterministic checks
 let nextStatus;
 if(options.forceStatus){
  nextStatus=options.forceStatus;
 }else if(options.verifiedStatus){
  const rank={missing:0,unclear:1,confirmed:2};
  nextStatus=rank[assessment.status]<rank[options.verifiedStatus]?assessment.status:options.verifiedStatus;
 }else{
  nextStatus=assessment.status;
 }

 const now=options.at || new Date().toISOString();
 const replyKey=options.replyKey || "";
 const prior=safePoints.find(p=>p.category===category);
 const nextText=String(options.verifiedText || mergeRequirementText(prior,answer,nextStatus)).slice(0,1500);

 // Identify which specific question was answered so other questions in the same category aren't wiped out
 const targetQuestionId=suggestion.id;
 const otherCategoryQuestions=safeQuestions.filter(q=>
  q.category===category &&
  (targetQuestionId ? q.id!==targetQuestionId : false)
 );

 const effectivePointStatus=(nextStatus==="confirmed" && otherCategoryQuestions.length>0)?"unclear":nextStatus;
 const resolvedConflict=effectivePointStatus==="confirmed"?false:Boolean(prior?.conflict);

 let matched=false;
 const nextPoints=safePoints.map(p=>{
  if(p.category!==category)return p;
  matched=true;
  const history=[
   ...(Array.isArray(p.history)?p.history:[]),
   {text:p.text,quote:p.quote,status:p.status,source:p.source||"original",at:now}
  ].slice(-10);
  const replyKeys=replyKey?Array.from(new Set([...(Array.isArray(p.replyKeys)?p.replyKeys:[]),replyKey])):p.replyKeys;
  return {
   ...p,
   status:effectivePointStatus,
   text:nextText,
   quote:answer,
   conflict:resolvedConflict,
   secondaryQuote:resolvedConflict?p.secondaryQuote:"",
   source:"client_reply",
   previousText:p.text,
   previousQuote:p.quote,
   updatedAt:now,
   ...(replyKeys?{replyKeys}:{}),
   history
  };
 });

 if(!matched){
  nextPoints.push({
   id:category,
   category,
   label,
   status:effectivePointStatus,
   text:nextText,
   quote:answer,
   conflict:false,
   secondaryQuote:"",
   source:"client_reply",
   previousText:"",
   previousQuote:"",
   updatedAt:now,
   ...(replyKey?{replyKeys:[replyKey]}:{}),
   history:[]
  });
 }

 const priorQuestion=safeQuestions.find(q=>targetQuestionId?q.id===targetQuestionId:q.category===category);
 const nextRound=(Number(priorQuestion?.round)||1)+1;
 let followUp=null;
 let nextQuestions;

 if(nextStatus==="confirmed"){
  // Remove only the answered question (or category question when no specific id is matched)
  nextQuestions=safeQuestions.filter(q=>targetQuestionId?q.id!==targetQuestionId:q.category!==category);
 }else{
  const reason=options.reason || assessment.reason || "Client reply still needs more specific detail.";
  const followUpText=String(options.followUpQuestion || assessment.followUpQuestion || buildFollowUpQuestion(category,answer,reason)).trim();
  const baseId=targetQuestionId?targetQuestionId.replace(/-r\d+$/,""):category;
  followUp={
   id:`${baseId}-r${nextRound}`,
   category,
   text:followUpText.slice(0,1000),
   selected:true,
   priority:nextStatus==="missing"?1:prior?.conflict?1:2,
   round:nextRound,
   reason,
   parentAnswer:answer.slice(0,300),
   origin:"follow_up"
  };
  const remaining=safeQuestions.filter(q=>targetQuestionId?q.id!==targetQuestionId:q.category!==category);
  nextQuestions=[followUp,...remaining];
 }

 // Ensure every still-unresolved category has at least one question queued
 for(const pt of nextPoints){
  if(pt.status!=="confirmed" && !nextQuestions.some(q=>q.category===pt.category)){
   nextQuestions.push({
    id:pt.category,
    category:pt.category,
    text:CHECKLIST.find(c=>c.category===pt.category)?.question || "Could you clarify this requirement?",
    selected:true,
    priority:pt.conflict?1:pt.status==="missing"?2:3,
    round:1,
    origin:"checklist"
   });
  }
 }
 nextQuestions=nextQuestions.sort((a,b)=>a.priority-b.priority).slice(0,MAX_QUESTIONS);

 const nextBrief=updateBriefSection(brief,label,effectivePointStatus,nextText);
 const readinessScore=readiness(nextPoints);

 return {
  points:nextPoints,
  questions:nextQuestions,
  brief:nextBrief,
  readinessScore,
  nextStatus:effectivePointStatus,
  answerStatus:nextStatus,
  remainingInCategory:otherCategoryQuestions.length,
  followUp,
  reason:options.reason || assessment.reason
 };
}

export function reauditPoints(points,questions,brief,options={}){
 const safePoints=Array.isArray(points)?points:[];
 let curPoints=safePoints.map(p=>({...p}));
 let curQuestions=Array.isArray(questions)?[...questions]:[];
 let curBrief=String(brief||"");
 const flagged=[];
 const now=options.at || new Date().toISOString();

 for(let i=0;i<curPoints.length;i++){
  const p=curPoints[i];
  if(p.status!=="confirmed")continue;
  const checkText=p.quote||p.text||"";
  const assessment=classifyReplyAnswer(p.category,checkText);
  if(assessment.status==="confirmed")continue;

  flagged.push({category:p.category,label:p.label,from:"confirmed",to:assessment.status,reason:assessment.reason});
  curPoints[i]={
   ...p,
   status:assessment.status,
   previousText:p.text,
   updatedAt:now,
   history:[
    ...(Array.isArray(p.history)?p.history:[]),
    {text:p.text,quote:p.quote,status:p.status,source:p.source||"original",at:now}
   ].slice(-10)
  };
  curBrief=updateBriefSection(curBrief,categoryLabel(p.category),assessment.status,p.text);

  const priorQ=curQuestions.find(q=>q.category===p.category);
  const nextRound=(Number(priorQ?.round)||1)+1;
  const followUp={
   id:`${p.category}-r${nextRound}`,
   category:p.category,
   text:assessment.followUpQuestion.slice(0,1000),
   selected:true,
   priority:assessment.status==="missing"?1:2,
   round:nextRound,
   reason:assessment.reason,
   parentAnswer:checkText.slice(0,300),
   origin:"follow_up"
  };
  curQuestions=[followUp,...curQuestions.filter(q=>q.category!==p.category)];
 }

 curQuestions=curQuestions.sort((a,b)=>a.priority-b.priority).slice(0,MAX_QUESTIONS);
 return {
  points:curPoints,
  questions:curQuestions,
  brief:curBrief,
  readinessScore:readiness(curPoints),
  flagged
 };
}

export function updatePointStatus(points,questions,brief,category,nextStatus,nextText,options={}){
 const safePoints=Array.isArray(points)?points:[];
 const safeQuestions=Array.isArray(questions)?questions:[];
 const label=categoryLabel(category);
 const now=options.at || new Date().toISOString();
 const cleanText=String(nextText||"").trim().slice(0,1500);

 const nextPoints=safePoints.map(p=>{
  if(p.category!==category)return p;
  const text=cleanText||p.text;
  const history=[
   ...(Array.isArray(p.history)?p.history:[]),
   {text:p.text,quote:p.quote,status:p.status,source:p.source||"original",at:now}
  ].slice(-10);
  return {
   ...p,
   status:nextStatus,
   text,
   quote:options.quote!==undefined?String(options.quote):p.quote,
   conflict:nextStatus==="confirmed"?false:p.conflict,
   secondaryQuote:nextStatus==="confirmed"?"":p.secondaryQuote,
   source:"owner_update",
   previousText:p.text,
   updatedAt:now,
   history
  };
 });

 let nextQuestions=safeQuestions.filter(q=>q.category!==category);
 if(nextStatus!=="confirmed"){
  const pt=nextPoints.find(p=>p.category===category);
  const priorQ=safeQuestions.find(q=>q.category===category);
  nextQuestions=[
   {
    id:priorQ?.id||category,
    category,
    text:priorQ?.text || (nextStatus==="unclear"?buildFollowUpQuestion(category,cleanText):CHECKLIST.find(c=>c.category===category)?.question||"Could you clarify this requirement?"),
    selected:true,
    priority:pt?.conflict?1:nextStatus==="missing"?2:3,
    round:priorQ?.round||1,
    origin:priorQ?.origin||"checklist"
   },
   ...nextQuestions
  ].sort((a,b)=>a.priority-b.priority).slice(0,MAX_QUESTIONS);
 }

 const updatedPt=nextPoints.find(p=>p.category===category);
 const nextBrief=updatedPt?updateBriefSection(brief,label,nextStatus,updatedPt.text):brief;
 return {
  points:nextPoints,
  questions:nextQuestions,
  brief:nextBrief,
  readinessScore:readiness(nextPoints)
 };
}

export function blockerToQuestion(blockerText,categoryHint){
 const raw=normalize(blockerText).replace(/[.]+$/,"");
 const category=categoryHint && CHECKLIST.some(c=>c.category===categoryHint)?categoryHint:inferCategory(raw);
 if(!raw)return {category,text:CHECKLIST.find(c=>c.category===category)?.question||"Could you clarify this requirement?",reason:"Open plan blocker"};
 if(raw.endsWith("?"))return {category,text:raw.slice(0,1000),reason:"Open plan blocker"};

 if(/hosting|domain|server/i.test(raw)){
  return {category:"responsibilities",text:"Could you share your exact hosting setup — do you already have a domain, hosting provider, and server environment in mind?",reason:raw};
 }
 if(/roles?|permissions?|admin panel/i.test(raw)){
  return {category:"features",text:"Which exact user roles are needed for the admin panel, and what permissions should each role have?",reason:raw};
 }
 if(/tech(?:nology)? stack|third[\s-]?party|integrations?|cms|analytics/i.test(raw)){
  return {category:"features",text:"Do you have a preferred technology stack or any third-party integrations (such as CMS, analytics, email, or payments)?",reason:raw};
 }
 if(/content and assets|not yet provided content|assets/i.test(raw)){
  return {category:"content",text:"Which specific content and assets (final copy, logo, photos, brand guidelines) will you provide, and by what exact date?",reason:raw};
 }
 const stripped=raw
  .replace(/^(no clear definition of|no confirmation of|no exact|missing|unclear|client has not yet provided|client has not confirmed|lack of)\s+/i,"")
  .replace(/;.*$/,"")
  .trim();
 const text=stripped
  ?`Could you clarify ${stripped.charAt(0).toLowerCase()+stripped.slice(1)}?`
  :`Could you clarify: ${raw}?`;
 return {category,text:text.slice(0,1000),reason:raw};
}

const stopWords=new Set(["the","and","for","with","that","this","from","have","will","your","what","which","could","please","you","are","not","yet","exact","clear","need","needed","into","about","share","clarify","confirm","defined","confirmation","definition","without","cannot","proceed","specify","specific","details","include","included","project","client"]);

function tokenSet(text){
 return new Set(
  normalize(text)
   .toLowerCase()
   .replace(/[^a-z0-9\s]/g," ")
   .split(/\s+/)
   .filter(w=>w.length>=3&&!stopWords.has(w))
 );
}

function isSimilarQuestion(a,b){
 const ta=tokenSet(a);
 const tb=tokenSet(b);
 if(!ta.size||!tb.size)return normalize(a).toLowerCase()===normalize(b).toLowerCase();
 let overlap=0;
 for(const w of ta)if(tb.has(w))overlap++;
 const ratio=overlap/Math.min(ta.size,tb.size);
 return ratio>=0.6;
}

export function syncPlanBlockersToQuestions(existingQuestions,plan,points=[]){
 const current=Array.isArray(existingQuestions)?existingQuestions.map(q=>({...q})):[];
 const candidates=[];

 if(Array.isArray(plan?.suggestedQuestions)){
  for(const sq of plan.suggestedQuestions){
   const text=normalize(sq?.question||"");
   if(!text)continue;
   const category=CHECKLIST.some(c=>c.category===sq?.category)?sq.category:inferCategory(text);
   candidates.push({category,text:text.endsWith("?")?text:text+"?",reason:normalize(sq?.reason||"Flagged during project planning")});
  }
 }

 if(Array.isArray(plan?.openBlockers)){
  for(const b of plan.openBlockers){
   if(!b||typeof b!=="string")continue;
   candidates.push(blockerToQuestion(b));
  }
 }

 const maxRound=current.reduce((m,q)=>Math.max(m,Number(q.round)||1),1);
 const usedIds=new Set(current.map(q=>q.id));
 const addedQuestions=[];
 let seq=1;

 for(const cand of candidates){
  if(current.length>=MAX_QUESTIONS)break;
  const dup=current.some(q=>isSimilarQuestion(q.text,cand.text)||(q.reason&&cand.reason&&isSimilarQuestion(q.reason,cand.reason)));
  if(dup)continue;

  let id=`pb-${cand.category}-${seq++}`;
  while(usedIds.has(id))id=`pb-${cand.category}-${seq++}`;
  usedIds.add(id);

  const q={
   id,
   category:cand.category,
   text:cand.text.slice(0,1000),
   selected:true,
   priority:1,
   round:maxRound+(addedQuestions.length===0&&current.length>0?1:0),
   reason:cand.reason.slice(0,300),
   origin:"plan_blocker"
  };
  current.push(q);
  addedQuestions.push(q);
 }

 // Also ensure any point still missing/unclear has at least one question if room allows
 for(const pt of Array.isArray(points)?points:[]){
  if(current.length>=MAX_QUESTIONS)break;
  if(pt.status!=="confirmed" && !current.some(q=>q.category===pt.category)){
   const q={
    id:usedIds.has(pt.category)?`${pt.category}-open`:pt.category,
    category:pt.category,
    text:CHECKLIST.find(c=>c.category===pt.category)?.question||"Could you clarify this requirement?",
    selected:true,
    priority:pt.conflict?1:pt.status==="missing"?2:3,
    round:1,
    origin:"checklist"
   };
   usedIds.add(q.id);
   current.push(q);
   addedQuestions.push(q);
  }
 }

 const sorted=current.sort((a,b)=>a.priority-b.priority).slice(0,MAX_QUESTIONS);
 return {
  questions:sorted,
  addedQuestions,
  addedCount:addedQuestions.length
 };
}

function extractItemsFromText(text){
 const clean=normalize(text)
  .replace(/^(we need|should have|it should have|include|includes|must have|client update:|deliverables?:|features?:)\s*/i,"")
  .replace(/[.!?]+$/,"");
 if(!clean || /^no explicit requirement found/i.test(clean) || /^to be confirmed/i.test(clean))return [];
 const parts=clean
  .split(/,|;|\n|— Client update:|\band\b|\bwith\b/i)
  .map(s=>s.trim().replace(/^(a |an |the |also |plus )/i,"").trim())
  .filter(s=>s.length>=3 && s.length<=72 && !/^(we want|please|it should|not ready)/i.test(s));
 const unique=[];
 for(const p of parts){
  if(!unique.some(u=>u.toLowerCase()===p.toLowerCase()))unique.push(p[0].toUpperCase()+p.slice(1));
 }
 return unique.slice(0,6);
}

export function generateProjectPlan(project){
 const points=Array.isArray(project?.points)?project.points:[];
 const byCat=Object.fromEntries(points.map(p=>[p.category,p]));
 const score=readiness(points);
 const openPoints=points.filter(p=>p.status!=="confirmed");
 const confirmedPoints=points.filter(p=>p.status==="confirmed");
 const now=new Date().toISOString();

 const deliverableItems=extractItemsFromText(byCat.deliverables?.text||"");
 const featureItems=extractItemsFromText(byCat.features?.text||"");
 const contentPt=byCat.content;
 const deadlinePt=byCat.deadline;
 const respPt=byCat.responsibilities;
 const acceptPt=byCat.acceptance;

 const timelineNote=deadlinePt?.status==="confirmed"
  ?`Target delivery: ${deadlinePt.text}`
  :deadlinePt?.status==="unclear"
   ?`Timeline needs exact date (currently: "${deadlinePt.text}")`
   :"Timeline unconfirmed — confirm target launch date before scheduling milestones.";

 const openBlockers=openPoints.map(p=>`${p.label} (${p.status}): ${p.status==="missing"?"Awaiting client input.":p.text}`);
 const suggestedQuestions=openPoints.map(p=>({
  category:p.category,
  question:buildFollowUpQuestion(p.category,p.quote||""),
  reason:`${p.label} is ${p.status}`
 }));

 const discoveryTasks=openPoints.length
  ?openPoints.map(p=>({
    id:`p1-${p.category}`,
    title:`Clarify ${p.label.toLowerCase()}${p.status==="unclear"?" (refine vague scope)":" (collect initial input)"}`,
    category:p.category,
    completed:false,
    note:CHECKLIST.find(c=>c.category===p.category)?.question
   }))
  :[{
    id:"p1-kickoff",
    title:"Hold kickoff walkthrough and sign off confirmed brief",
    category:"deliverables",
    completed:false,
    note:"All 6 checklist areas have confirmed evidence."
   }];
 if(openPoints.length>0){
  discoveryTasks.push({
   id:"p1-signoff",
   title:"Lock final scope baseline and approve project brief",
   category:"deliverables",
   completed:false,
   note:"Move to execution once all blockers are confirmed."
  });
 }

 const contentTasks=[
  {
   id:"p2-inventory",
   title:"Confirm asset inventory (logo, brand guide, copy, images)",
   category:"content",
   completed:contentPt?.status==="confirmed",
   note:contentPt?.text||"Clarify who provides each asset."
  },
  {
   id:"p2-ia",
   title:"Define site/product structure and user flows",
   category:"deliverables",
   completed:false,
   note:deliverableItems.length?`Covering: ${deliverableItems.join(", ")}`:"Finalize page/screen list first."
  },
  {
   id:"p2-wireframe",
   title:"Create low-fidelity wireframes and gather client feedback",
   category:"responsibilities",
   completed:false,
   note:respPt?.status==="confirmed"?`Approvals: ${respPt.text}`:"Assign single approver for design feedback."
  }
 ];

 const buildTasks=[];
 deliverableItems.slice(0,3).forEach((item,i)=>{
  buildTasks.push({
   id:`p3-del-${i}`,
   title:`Design & build: ${item}`,
   category:"deliverables",
   completed:false
  });
 });
 featureItems.slice(0,4).forEach((item,i)=>{
  buildTasks.push({
   id:`p3-feat-${i}`,
   title:`Implement feature: ${item}`,
   category:"features",
   completed:false
  });
 });
 if(!buildTasks.length){
  buildTasks.push(
   {id:"p3-ui",title:"Design visual system and core layouts",category:"deliverables",completed:false},
   {id:"p3-core",title:"Build confirmed deliverables and must-have features",category:"features",completed:false}
  );
 }

 const qaTasks=[
  {
   id:"p4-criteria",
   title:acceptPt?.status==="confirmed"?`Verify acceptance criteria: ${acceptPt.text.slice(0,90)}`:"Define and verify measurable acceptance criteria",
   category:"acceptance",
   completed:false
  },
  {
   id:"p4-resp",
   title:"Test responsive layouts, forms, edge cases, and performance",
   category:"acceptance",
   completed:false
  },
  {
   id:"p4-uat",
   title:"Run client review (UAT) and close final revision list",
   category:"responsibilities",
   completed:false
  }
 ];

 const launchTasks=[
  {
   id:"p5-host",
   title:"Configure production hosting, domain, SSL, and environment",
   category:"responsibilities",
   completed:false,
   note:respPt?.status==="confirmed"?respPt.text:"Confirm hosting & domain ownership."
  },
  {
   id:"p5-deploy",
   title:"Deploy to production and run post-launch smoke checks",
   category:"deadline",
   completed:false,
   note:timelineNote
  },
  {
   id:"p5-handover",
   title:"Deliver credentials, documentation, and close out project",
   category:"responsibilities",
   completed:false
  }
 ];

 const phases=[
  {
   id:"phase-1",
   name:"1. Alignment & Discovery",
   duration:openPoints.length?"2–5 days":"1–2 days",
   goal:openPoints.length?"Resolve remaining missing or unclear requirements before committing build hours.":"Confirm kickoff alignment and lock the verified brief.",
   owner:"Project owner & client",
   status:openPoints.length?"blocked":"ready",
   tasks:discoveryTasks,
   exitCriteria:"All 6 requirement areas confirmed and brief signed off."
  },
  {
   id:"phase-2",
   name:"2. Content & Architecture",
   duration:"3–5 days",
   goal:"Gather brand/content assets and approve structure before visual build.",
   owner:contentPt?.status==="confirmed"?"Shared (per brief)":"Client (assets) & Owner (IA)",
   status:contentPt?.status==="confirmed" && byCat.deliverables?.status==="confirmed"?"ready":"blocked",
   tasks:contentTasks,
   exitCriteria:"Final copy/assets received and wireframes approved."
  },
  {
   id:"phase-3",
   name:"3. Design & Build",
   duration:featureItems.length>=3?"2–3 weeks":"1–2 weeks",
   goal:"Deliver the agreed pages, assets, and core functionality iteratively.",
   owner:"Project owner",
   status:byCat.deliverables?.status==="confirmed" && byCat.features?.status==="confirmed"?"ready":"upcoming",
   tasks:buildTasks,
   exitCriteria:"All must-have deliverables and features running in staging."
  },
  {
   id:"phase-4",
   name:"4. QA & Acceptance",
   duration:"2–4 days",
   goal:"Validate quality against agreed definition of done and resolve defects.",
   owner:"Project owner & client approver",
   status:acceptPt?.status==="confirmed"?"upcoming":"blocked",
   tasks:qaTasks,
   exitCriteria:"All acceptance checks pass with written client sign-off."
  },
  {
   id:"phase-5",
   name:"5. Launch & Handover",
   duration:"1–2 days",
   goal:"Ship to production cleanly and transfer access and documentation.",
   owner:"Project owner & client",
   status:"upcoming",
   tasks:launchTasks,
   exitCriteria:"Live deployment verified and handover assets delivered."
  }
 ];

 const deliverables=CHECKLIST.map(c=>{
  const p=byCat[c.category];
  return {
   category:c.category,
   label:c.label,
   status:p?.status||"missing",
   detail:p?.text||"Awaiting client input."
  };
 });

 const risks=openPoints.map(p=>({
  category:p.category,
  level:p.status==="missing"||p.conflict?"high":"medium",
  issue:`${p.label} is ${p.conflict?"conflicting":p.status}: ${p.status==="missing"?"no confirmed requirement yet.":p.text}`,
  mitigation:buildFollowUpQuestion(p.category,p.quote||"")
 }));

 const summary=score===100
  ?`Ready for kickoff: all 6 requirement areas for "${project?.title||"this project"}" are confirmed. Execute Phases 1–5 with the agreed scope and acceptance criteria.`
  :`Working plan at ${score}% readiness (${confirmedPoints.length}/6 confirmed, ${openPoints.length} open). Resolve open blockers in Phase 1 before locking final delivery dates and build estimates.`;

 return {
  summary,
  readinessAtGeneration:score,
  generatedAt:now,
  mode:"Structured plan · grounded in brief",
  timelineNote,
  openBlockers,
  suggestedQuestions,
  phases,
  deliverables,
  risks
 };
}

export function formatPlanMarkdown(project,plan){
 const lines=[
  `# Project Plan — ${project?.title||"Project"}`,
  ``,
  `**Client:** ${project?.client_name||"Client"}`,
  `**Readiness at generation:** ${plan.readinessAtGeneration}%`,
  `**Plan source:** ${plan.mode}`,
  `**Timeline:** ${plan.timelineNote}`,
  ``,
  `## Summary`,
  plan.summary,
  ``
 ];
 if(plan.openBlockers?.length){
  lines.push(`## Open blockers before kickoff`);
  for(const b of plan.openBlockers)lines.push(`- ${b}`);
  lines.push(``);
 }
 lines.push(`## Deliverables & Requirements`);
 for(const d of plan.deliverables||[]){
  lines.push(`- **${d.label}** (\`${d.status}\`): ${d.detail}`);
 }
 lines.push(``);
 lines.push(`## Execution Roadmap`);
 for(const ph of plan.phases||[]){
  lines.push(`### ${ph.name} (${ph.duration}) — ${ph.status.toUpperCase()}`);
  lines.push(`*Owner:* ${ph.owner}`);
  lines.push(``);
  lines.push(ph.goal);
  lines.push(``);
  for(const t of ph.tasks||[]){
   lines.push(`- [${t.completed?"x":" "}] ${t.title}${t.note?` — _${t.note}_`:""}`);
  }
  lines.push(`- **Exit criteria:** ${ph.exitCriteria}`);
  lines.push(``);
 }
 if(plan.risks?.length){
  lines.push(`## Risks & Mitigations`);
  for(const r of plan.risks){
   lines.push(`- **[${r.level.toUpperCase()}] ${categoryLabel(r.category)}:** ${r.issue} → _${r.mitigation}_`);
  }
 }
 return lines.join("\n");
}
