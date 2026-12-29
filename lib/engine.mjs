export const CHECKLIST = [
 {category:"deliverables",label:"Deliverables",question:"What specific pages, assets or deliverables are included?",pattern:/\b(website|landing page|app|dashboard|logo|report|pages?|design|deliverables?)\b/i},
 {category:"features",label:"Features",question:"Which features and functionality are must-haves?",pattern:/\b(login|checkout|booking|search|payment|form|integration|feature|cart|contact|analytics)\b/i},
 {category:"content",label:"Content & assets",question:"Who will supply final copy, images and brand assets?",pattern:/\b(copy|content|images|photos|assets|brand|text|logo)\b/i},
 {category:"deadline",label:"Timeline",question:"What exact date should the project be ready?",pattern:/\b(deadline|by |before |weeks?|days?|months?|asap|quickly|soon|urgent|launch)\b/i},
 {category:"responsibilities",label:"Responsibilities",question:"Who owns approvals, hosting, feedback and handover?",pattern:/\b(we will|you will|responsible|approve|approval|hosting|handover|provide|maintain)\b/i},
 {category:"acceptance",label:"Definition of done",question:"What measurable criteria will determine final acceptance?",pattern:/\b(acceptance|done|complete when|success|criteria|test|performance|responsive|mobile-friendly)\b/i}
];
export const SAMPLE = "We need a modern website for our boutique coffee brand. It should have a homepage, a menu page and a contact form. We want it done quickly. We will provide our logo but the other content isn't ready. Please make it mobile-friendly. It should feel premium and not be too expensive.";
const vague=/\b(quickly|soon|asap|modern|premium|affordable|simple|nice|flexible|cheap|maybe|approximately|not too expensive|not ready|tbd|around)\b/i;
export const normalize = (s) => String(s ?? "").normalize("NFKC").replace(/[“”]/g,'"').replace(/[‘’]/g,"'").replace(/\s+/g," ").trim();
export function verifyQuote(source,quote){const q=normalize(quote); return Boolean(q.length && normalize(source).includes(q));}
export function rulesAnalysis(source){
 const lines=String(source).split(/(?<=[.!?])\s+|\n+/).map(s=>s.trim()).filter(Boolean);
 return CHECKLIST.map(c=>{const evidence=lines.filter(line=>c.pattern.test(line));const quote=evidence[0] || "";const conflict=c.category==="deadline"&&evidence.length>1&&evidence.some(line=>/\b(no deadline|no rush|flexible)\b/i.test(line))&&evidence.some(line=>/\b(asap|urgent|by |before )\b/i.test(line));return {id:c.category,category:c.category,label:c.label,text:quote||"No explicit requirement found.",quote,conflict,secondaryQuote:conflict?evidence.find(line=>line!==quote)||"":"",status:quote?(vague.test(quote)||conflict?"unclear":"confirmed"):"missing"}});
}
export function validateAnalysis(source,points){
 const safe=Array.isArray(points)?points:[];
 return CHECKLIST.map(c=>{const p=safe.find(x=>x&&x.category===c.category); if(!p||p.status==="missing"||!verifyQuote(source,p.quote))return {id:c.category,category:c.category,label:c.label,status:"missing",quote:"",text:"To be confirmed — no verified evidence.",conflict:false,secondaryQuote:""};
 const conflict=Boolean(p.conflict&&verifyQuote(source,p.secondaryQuote)&&normalize(p.secondaryQuote)!==normalize(p.quote));
 return {id:c.category,category:c.category,label:c.label,status:p.status==="confirmed"&&!vague.test(p.quote)&&!conflict?"confirmed":"unclear",text:String(p.text||p.quote).slice(0,1500),quote:String(p.quote),conflict,secondaryQuote:conflict?String(p.secondaryQuote):""};});
}
export function questionsFor(points){return points.filter(p=>p.status!=="confirmed").map(p=>({id:p.category,category:p.category,text:CHECKLIST.find(c=>c.category===p.category)?.question||"Could you clarify this requirement?",selected:true,priority:p.conflict?1:p.status==="missing"?2:3})).sort((a,b)=>a.priority-b.priority);}
export function makeBrief(points){return points.map(p=>p.label+": "+(p.status==="confirmed"?p.text:"To be confirmed — "+(p.status==="unclear"?p.text:"awaiting client input"))).join("\n\n");}
export function readiness(points){return points.length?Math.round(100*points.filter(p=>p.status==="confirmed").length/points.length):0;}
export function replySuggestions(questions,answers,points){return questions.map(q=>{const answer=String(answers[q.id]||"").trim();const prior=points.find(p=>p.category===q.category);return {id:q.id,category:q.category,question:q.text,answer,previous:prior?.text||"",kind:prior?.status==="missing"?"new":"review",state:"pending"};}).filter(x=>x.answer);}
