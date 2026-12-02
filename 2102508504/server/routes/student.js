import { Router } from 'express';
import mongoose from 'mongoose';
import { randomBytes } from 'node:crypto';
import { z } from 'zod';
import { Survey, Enrollment, SubmissionTracker, Response } from '../models/index.js';
import { requireRole } from '../middleware/auth.js';
import { asyncRoute } from '../lib/http.js';
import { audit } from '../services/account.js';
import { studentSurveys } from '../services/analytics.js';
import { analyzeSentiment } from '../services/sentiment.js';

const router=Router();
router.get('/surveys',requireRole('student'),asyncRoute(async(req,res)=>res.json(await studentSurveys(req.user))));
router.post('/surveys/:id/submit',requireRole('student'),asyncRoute(async(req,res)=>{
  const survey=await Survey.findOne({_id:req.params.id,status:'open',opensAt:{$lte:new Date()},closesAt:{$gte:new Date()}});if(!survey)return res.status(404).json({error:'Survey not found or no longer open.'});
  if(!await Enrollment.exists({student:req.user._id,course:survey.course}))return res.status(403).json({error:'You are not enrolled in this course.'});
  const schema=z.object({answers:z.array(z.object({questionId:z.string(),value:z.union([z.string().max(2000),z.number().min(1).max(5)])})).min(1).max(100)});const parsed=schema.safeParse(req.body);if(!parsed.success)return res.status(400).json({error:'Survey answers are invalid.'});
  const byId=new Map(survey.questions.map(q=>[String(q._id),q]));if(parsed.data.answers.length!==survey.questions.length||new Set(parsed.data.answers.map(a=>a.questionId)).size!==survey.questions.length)return res.status(400).json({error:'Please answer every survey question exactly once.'});
  for(const answer of parsed.data.answers){const q=byId.get(answer.questionId);if(!q)return res.status(400).json({error:'An answer references an unknown question.'});if(q.type==='rating'&&(typeof answer.value!=='number'||answer.value<1||answer.value>5))return res.status(400).json({error:'Rating answers must be between 1 and 5.'});if(q.type==='yes_no'&&!['Yes','No'].includes(answer.value))return res.status(400).json({error:'Choose Yes or No.'});if(q.type==='multiple_choice'&&!(q.options||[]).includes(answer.value))return res.status(400).json({error:'Choose one of the available options.'});if(q.type==='open_text'&&(typeof answer.value!=='string'||!answer.value.trim()))return res.status(400).json({error:'Open response answers cannot be blank.'});}
  const text=parsed.data.answers.filter(a=>byId.get(a.questionId).type==='open_text').map(a=>String(a.value)).join(' ');const sentiment=analyzeSentiment(text).sentiment;const topics=['clarity','materials','engagement','grading','pace','feedback'].filter(t=>new RegExp(t,'i').test(text));const session=await mongoose.startSession();
  try{await session.withTransaction(async()=>{await SubmissionTracker.create([{student:req.user._id,survey:survey._id}],{session});await Response.create([{survey:survey._id,answers:parsed.data.answers.map(a=>({questionId:a.questionId,value:a.value})),sentiment,topics}],{session});});}catch(error){if(error.code===11000)return res.status(409).json({error:'This survey has already been submitted.'});throw error;}finally{await session.endSession();}
  res.status(201).json({receipt:randomBytes(12).toString('hex'),message:'Your anonymous response was recorded.'});
}));
export default router;
