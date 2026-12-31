import {test} from "node:test";
import assert from "node:assert/strict";
import {
 verifyQuote,validateAnalysis,rulesAnalysis,questionsFor,readiness,replySuggestions,
 makeBrief,classifyReplyAnswer,applyAcceptedReply,updatePointStatus,generateProjectPlan,formatPlanMarkdown,SAMPLE
} from "../lib/engine.mjs";

test("reject fabricated evidence",()=>{assert.equal(validateAnalysis("We need a site",[{category:"deadline",status:"confirmed",quote:"by Friday",text:"Friday"}]).find(p=>p.category==="deadline").status,"missing")});
test("normalize punctuation and whitespace only",()=>{assert.equal(verifyQuote("Need a  “site”","a \"site\""),true);assert.equal(verifyQuote("site","SITE"),false)});
test("vague deadline stays unclear",()=>{const p=rulesAnalysis("We need a website. Deliver it quickly.");assert.equal(p.find(x=>x.category==="deadline").status,"unclear");assert.ok(questionsFor(p).some(x=>x.category==="deadline"));assert.ok(readiness(p)<100)});
test("missing categories create questions",()=>{const p=validateAnalysis("hello",[]);assert.equal(p.length,6);assert.equal(questionsFor(p).length,6)});
test("reply suggests rather than overwrites",()=>{const p=rulesAnalysis("Need a website");const before=JSON.stringify(p);const s=replySuggestions([{id:"deadline",category:"deadline",text:"When?"}],{deadline:"Friday"},p);assert.equal(s[0].kind,"new");assert.equal(JSON.stringify(p),before)});

test("concrete reply updates requirement, brief in place, removes question, and increases readiness",()=>{
 const pts=rulesAnalysis(SAMPLE);
 const qs=questionsFor(pts);
 const brief=makeBrief(pts)+"\n\nCustom note: Keep coffee palette warm.";
 const beforeScore=readiness(pts);
 const beforeConfirmed=pts.filter(p=>p.status==="confirmed").length;

 const result=applyAcceptedReply(pts,qs,brief,{
  category:"deadline",
  question:"What exact date should the project be ready?",
  answer:"Please launch by May 15, 2027."
 },{replyKey:"r1:deadline"});

 assert.equal(result.nextStatus,"confirmed");
 assert.ok(result.readinessScore>beforeScore,"readiness must increase");
 assert.equal(result.points.filter(p=>p.status==="confirmed").length,beforeConfirmed+1);
 const updated=result.points.find(p=>p.category==="deadline");
 assert.equal(updated.status,"confirmed");
 assert.equal(updated.source,"client_reply");
 assert.ok(updated.replyKeys.includes("r1:deadline"));
 assert.equal(result.questions.some(q=>q.category==="deadline"),false,"confirmed question should be removed");
 assert.ok(result.brief.includes("Timeline: Please launch by May 15, 2027."));
 assert.ok(result.brief.includes("Custom note: Keep coffee palette warm."),"custom brief notes must be preserved");
});

test("vague reply stays unclear and generates Round 2 follow-up question",()=>{
 const pts=rulesAnalysis(SAMPLE);
 const qs=questionsFor(pts);
 const brief=makeBrief(pts);
 const beforeScore=readiness(pts);

 assert.equal(classifyReplyAnswer("deadline","Maybe soon, depends on the team").status,"unclear");
 assert.equal(classifyReplyAnswer("acceptance","ok").status,"unclear");

 const result=applyAcceptedReply(pts,qs,brief,{
  category:"deadline",
  question:"What exact date should the project be ready?",
  answer:"As soon as possible, we are flexible."
 },{replyKey:"r1:deadline"});

 assert.equal(result.nextStatus,"unclear");
 assert.equal(result.readinessScore,beforeScore,"vague reply must not inflate readiness");
 assert.ok(result.followUp,"follow-up question must be generated");
 assert.equal(result.followUp.round,2);
 assert.equal(result.questions.some(q=>q.category==="deadline"&&q.round===2),true);
});

test("all resolved replies reach 100% readiness and empty questions",()=>{
 let pts=validateAnalysis("Need a website",[]);
 let qs=questionsFor(pts);
 let brief=makeBrief(pts);
 const answers={
  deliverables:"Homepage, menu page, and contact page in responsive Figma + Next.js.",
  features:"Working contact form with email alerts and embedded store map.",
  content:"Client provides final copy and studio photos by May 1, 2027.",
  deadline:"Final launch ready by June 15, 2027.",
  responsibilities:"Alex approves designs within 48h; owner deploys to Vercel hosting.",
  acceptance:"Passes mobile responsiveness test, contact form delivery check, and client sign-off."
 };
 for(const [cat,ans] of Object.entries(answers)){
  const res=applyAcceptedReply(pts,qs,brief,{category:cat,question:"",answer:ans},{replyKey:`r1:${cat}`});
  pts=res.points;qs=res.questions;brief=res.brief;
 }
 assert.equal(readiness(pts),100);
 assert.equal(qs.length,0);
 const plan=generateProjectPlan({title:"Coffee site",client_name:"Roasters",points:pts,brief});
 assert.equal(plan.openBlockers.length,0);
 assert.equal(plan.phases.length,5);
 assert.ok(formatPlanMarkdown({title:"Coffee site",client_name:"Roasters"},plan).includes("# Project Plan — Coffee site"));
});

test("owner update changes requirement status and readiness",()=>{
 const pts=validateAnalysis("hello",[]);
 const qs=questionsFor(pts);
 const brief=makeBrief(pts);
 const res=updatePointStatus(pts,qs,brief,"deliverables","confirmed","Landing page + FAQ page");
 assert.ok(res.readinessScore>0);
 assert.equal(res.questions.some(q=>q.category==="deliverables"),false);
 assert.ok(res.brief.includes("Deliverables: Landing page + FAQ page"));
});

test("project plan flags open blockers when readiness is below 100%",()=>{
 const pts=rulesAnalysis(SAMPLE);
 const plan=generateProjectPlan({title:"Coffee brand website",client_name:"Sample",points:pts,brief:makeBrief(pts)});
 assert.ok(plan.openBlockers.length>0);
 assert.ok(plan.risks.length>0);
 assert.equal(plan.phases[0].status,"blocked");
});
