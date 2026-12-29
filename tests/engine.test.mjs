import {test} from "node:test";
import assert from "node:assert/strict";
import {verifyQuote,validateAnalysis,rulesAnalysis,questionsFor,readiness,replySuggestions} from "../lib/engine.mjs";
test("reject fabricated evidence",()=>{assert.equal(validateAnalysis("We need a site",[{category:"deadline",status:"confirmed",quote:"by Friday",text:"Friday"}]).find(p=>p.category==="deadline").status,"missing")});
test("normalize punctuation and whitespace only",()=>{assert.equal(verifyQuote("Need a  “site”","a \"site\""),true);assert.equal(verifyQuote("site","SITE"),false)});
test("vague deadline stays unclear",()=>{const p=rulesAnalysis("We need a website. Deliver it quickly.");assert.equal(p.find(x=>x.category==="deadline").status,"unclear");assert.ok(questionsFor(p).some(x=>x.category==="deadline"));assert.ok(readiness(p)<100)});
test("missing categories create questions",()=>{const p=validateAnalysis("hello",[]);assert.equal(p.length,6);assert.equal(questionsFor(p).length,6)});
test("reply suggests rather than overwrites",()=>{const p=rulesAnalysis("Need a website");const before=JSON.stringify(p);const s=replySuggestions([{id:"deadline",category:"deadline",text:"When?"}],{deadline:"Friday"},p);assert.equal(s[0].kind,"new");assert.equal(JSON.stringify(p),before)});
