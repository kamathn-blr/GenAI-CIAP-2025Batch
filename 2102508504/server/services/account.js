import { createHash, randomBytes } from 'node:crypto';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import jwt from 'jsonwebtoken';
import { AuthToken, AuditLog } from '../models/index.js';
import { sendAccountLink } from './mailer.js';

const jwtSecret=process.env.JWT_SECRET||'local-development-only-change-me';
export const isProduction=process.env.NODE_ENV==='production';
export const emailSchema=z.string().email().max(254).transform(s=>s.toLowerCase().trim());
export const passwordSchema=z.string().min(12).max(72).refine(value=>Buffer.byteLength(value,'utf8')<=72);
export const loginLimiter=rateLimit({windowMs:15*60*1000,limit:8,standardHeaders:'draft-8',legacyHeaders:false,message:{error:'Too many attempts. Try again in 15 minutes.'}});
export const tokenHash=token=>createHash('sha256').update(token).digest('hex');
export const cookieOptions={httpOnly:true,secure:true,sameSite:'strict',path:'/',maxAge:2*60*60*1000};
export const issueSession=(res,user)=>res.cookie('campusvoice_session',jwt.sign({sub:user.id,ver:user.authVersion||0},jwtSecret,{expiresIn:'2h',issuer:'campusvoice',audience:'campusvoice-web'}),cookieOptions);
export const userView=user=>({id:user.id,email:user.email,name:user.name,role:user.role,active:user.active,mustResetPassword:user.mustResetPassword});
export const audit=async(req,action,entity,entityId='',metadata={})=>AuditLog.create({actor:req.user?._id,action,entity,entityId:String(entityId),metadata,ip:req.ip});
export async function createAccountLink(user,purpose){const token=randomBytes(32).toString('base64url');await AuthToken.deleteMany({user:user._id,purpose});await AuthToken.create({user:user._id,tokenHash:tokenHash(token),purpose,expiresAt:new Date(Date.now()+60*60*1000)});return sendAccountLink({to:user.email,name:user.name,token,purpose});}
