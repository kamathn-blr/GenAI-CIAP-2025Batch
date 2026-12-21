import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { requireAuth } from '../middleware/auth.js';
import { User, AuthToken, AuditLog, Department } from '../models/index.js';
import { asyncRoute } from '../lib/http.js';
import { audit, createAccountLink, emailSchema, issueSession, isProduction, loginLimiter, passwordSchema, tokenHash, userView } from '../services/account.js';

const router=Router();
router.get('/departments',asyncRoute(async(req,res)=>res.json(await Department.find().select('name code').sort({name:1}).lean())));
router.post('/signup',loginLimiter,asyncRoute(async(req,res)=>{
  const parsed=z.object({name:z.string().trim().min(2).max(120),email:emailSchema,role:z.enum(['student','faculty']),department:z.string().min(1),password:passwordSchema}).safeParse(req.body);
  if(!parsed.success)return res.status(400).json({error:'Enter your name, institutional email, department, and a password with at least 12 characters.'});
  const department=await Department.findById(parsed.data.department);
  if(!department)return res.status(400).json({error:'Choose a valid department.'});
  if(await User.exists({email:parsed.data.email}))return res.status(409).json({error:'An account already exists for this email. Sign in or reset your password.'});
  const user=await User.create({name:parsed.data.name,email:parsed.data.email,role:parsed.data.role,department:department._id,passwordHash:await bcrypt.hash(parsed.data.password,12),active:false,mustResetPassword:false});
  try{const link=await createAccountLink(user,'activation');await AuditLog.create({actor:user._id,action:'self_signup',entity:'User',entityId:user.id,metadata:{role:user.role}});return res.status(201).json({message:'Your account is created. Verify your email with the activation link to sign in.',...(!isProduction&&link.previewUrl?{previewLink:link.previewUrl}:{})});}
  catch(error){await User.deleteOne({_id:user._id});throw error;}
}));
router.post('/login',loginLimiter,asyncRoute(async(req,res)=>{
  const parsed=z.object({email:emailSchema,password:z.string().min(1).max(200)}).safeParse(req.body);if(!parsed.success)return res.status(400).json({error:'Enter a valid email and password.'});
  const user=await User.findOne({email:parsed.data.email}).select('+passwordHash');
  if(!user?.active||!user.passwordHash||!await bcrypt.compare(parsed.data.password,user.passwordHash))return res.status(401).json({error:'Email or password is incorrect.'});
  issueSession(res,user);await AuditLog.create({actor:user._id,action:'login',entity:'User',entityId:user.id,ip:req.ip});res.json({user:userView(user),destination:user.role==='student'?'/student/surveys':user.role==='faculty'?'/faculty/dashboard':'/admin/overview'});
}));
router.post('/logout',requireAuth,asyncRoute(async(req,res)=>{await User.updateOne({_id:req.user._id},{$inc:{authVersion:1}});res.clearCookie('campusvoice_session',{path:'/',secure:true,httpOnly:true,sameSite:'strict'});await audit(req,'logout','User',req.user.id);res.status(204).end();}));
router.get('/me',requireAuth,(req,res)=>res.json({user:userView(req.user)}));
router.post('/activate',loginLimiter,asyncRoute(async(req,res)=>{
  const parsed=z.object({token:z.string().min(30),password:passwordSchema}).safeParse(req.body);if(!parsed.success)return res.status(400).json({error:'Use a valid activation link and a password with 12–72 UTF-8 bytes.'});
  const token=await AuthToken.findOneAndDelete({tokenHash:tokenHash(parsed.data.token),purpose:'activation',expiresAt:{$gt:new Date()}}).populate('user');if(!token||!token.user||token.user.active)return res.status(400).json({error:'This activation link is invalid or expired.'});
  token.user.passwordHash=await bcrypt.hash(parsed.data.password,12);token.user.active=true;token.user.mustResetPassword=false;await token.user.save();await AuditLog.create({actor:token.user._id,action:'account_activated',entity:'User',entityId:token.user.id,ip:req.ip});issueSession(res,token.user);res.json({user:userView(token.user),destination:token.user.role==='student'?'/student/surveys':token.user.role==='faculty'?'/faculty/dashboard':'/admin/overview'});
}));
router.post('/password-reset/request',loginLimiter,asyncRoute(async(req,res)=>{
  const parsed=z.object({email:emailSchema}).safeParse(req.body);if(!parsed.success)return res.status(400).json({error:'Enter a valid email address.'});
  const user=await User.findOne({email:parsed.data.email,active:true});let link;if(user)link=await createAccountLink(user,'password_reset');res.json({message:'If that account exists, a password reset link has been sent.',...(!isProduction&&link?.previewUrl?{previewLink:link.previewUrl}:{})});
}));
router.post('/password-reset/complete',loginLimiter,asyncRoute(async(req,res)=>{
  const parsed=z.object({token:z.string().min(30),password:passwordSchema}).safeParse(req.body);if(!parsed.success)return res.status(400).json({error:'Use a valid reset link and a password with 12–72 UTF-8 bytes.'});
  const token=await AuthToken.findOneAndDelete({tokenHash:tokenHash(parsed.data.token),purpose:'password_reset',expiresAt:{$gt:new Date()}}).populate('user');if(!token||!token.user)return res.status(400).json({error:'This reset link is invalid or expired.'});
  token.user.passwordHash=await bcrypt.hash(parsed.data.password,12);token.user.mustResetPassword=false;token.user.authVersion=(token.user.authVersion||0)+1;await token.user.save();await AuthToken.deleteMany({user:token.user._id,purpose:'password_reset'});await AuditLog.create({actor:token.user._id,action:'password_reset',entity:'User',entityId:token.user.id,ip:req.ip});res.json({message:'Password updated. Please sign in.'});
}));
export default router;
