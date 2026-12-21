import 'dotenv/config';
import mongoose from 'mongoose';
import { User,AuthToken } from './models/index.js';
import { sendAccountLink } from './services/mailer.js';
import { randomBytes,createHash } from 'node:crypto';
if(!process.env.MONGODB_URI||!process.env.ADMIN_EMAIL||!process.env.ADMIN_NAME)throw new Error('Set MONGODB_URI, ADMIN_EMAIL, and ADMIN_NAME first.');
await mongoose.connect(process.env.MONGODB_URI);
const email=process.env.ADMIN_EMAIL.trim().toLowerCase();let user=await User.findOne({email});if(!user)user=await User.create({email,name:process.env.ADMIN_NAME,role:'admin',active:false});
if(user.role!=='admin')throw new Error('ADMIN_EMAIL belongs to a non-admin account.');
if(user.active){console.log('This admin account is already active.');await mongoose.disconnect();process.exit(0);}
const token=randomBytes(32).toString('base64url');await AuthToken.deleteMany({user:user._id,purpose:'activation'});await AuthToken.create({user:user._id,tokenHash:createHash('sha256').update(token).digest('hex'),purpose:'activation',expiresAt:new Date(Date.now()+3600000)});
const result=await sendAccountLink({to:user.email,name:user.name,token,purpose:'activation'});if(result.previewUrl)console.log(`Development activation link: ${result.previewUrl}`);else console.log('Admin activation email sent.');
await mongoose.disconnect();
