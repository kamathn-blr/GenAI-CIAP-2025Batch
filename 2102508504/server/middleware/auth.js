import jwt from 'jsonwebtoken';
import { User } from '../models/index.js';
const jwtSecret=process.env.JWT_SECRET||'local-development-only-change-me';

export async function requireAuth(req,res,next){
  try{
    const token=req.cookies?.campusvoice_session;
    if(!token) return res.status(401).json({error:'Authentication required'});
    const payload=jwt.verify(token,jwtSecret,{issuer:'campusvoice',audience:'campusvoice-web'});
    const user=await User.findById(payload.sub).select('email name role department active mustResetPassword authVersion');
    if(!user?.active||user.authVersion!==payload.ver) return res.status(401).json({error:'Account is inactive'});
    req.user=user; next();
  }catch{return res.status(401).json({error:'Session expired or invalid'});}
}
export function requireRole(...roles){return (req,res,next)=>roles.includes(req.user?.role)?next():res.status(403).json({error:'You do not have access to this resource'});}
