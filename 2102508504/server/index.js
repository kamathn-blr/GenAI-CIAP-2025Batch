import 'dotenv/config';
import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import mongoose from 'mongoose';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import xss from 'xss';
import { z } from 'zod';
import { studentSurveys } from './services/analytics.js';
import { User, Department, Course, Enrollment, Survey, Response, SubmissionTracker, AuditLog } from './models/index.js';
import { requireAuth, requireRole } from './middleware/auth.js';
import { toCsv } from './services/csv.js';
import { aggregateAnalytics } from './services/analytics.js';
import { audit } from './services/account.js';
import authRouter from './routes/auth.js';
import studentRouter from './routes/student.js';
import facultyRouter from './routes/faculty.js';
import adminRouter from './routes/admin.js';

const root=dirname(fileURLToPath(import.meta.url));
export const app=express();
const prod=process.env.NODE_ENV==='production';
if(prod&&(!process.env.JWT_SECRET||process.env.JWT_SECRET.length<32))throw new Error('JWT_SECRET (32+ characters) is required in production.');
if(prod&&/^(replace|change|example|your-)/i.test(process.env.JWT_SECRET||''))throw new Error('Replace the sample JWT_SECRET before production startup.');
if(prod){try{const origin=new URL(process.env.APP_ORIGIN);if(origin.protocol!=='https:'||origin.origin!==process.env.APP_ORIGIN)throw new Error()}catch{throw new Error('APP_ORIGIN must be the exact HTTPS origin of this application in production.')}}
if(prod&&(!process.env.SMTP_HOST||!process.env.MAIL_FROM))throw new Error('SMTP_HOST and MAIL_FROM are required in production for activation and reset links.');
app.disable('x-powered-by');app.set('trust proxy',Number(process.env.TRUST_PROXY||0));
app.use(helmet({contentSecurityPolicy:{directives:{defaultSrc:["'self'"],styleSrc:["'self'","'unsafe-inline'",'https://fonts.googleapis.com'],fontSrc:["'self'",'https://fonts.gstatic.com','data:'],scriptSrc:["'self'"],imgSrc:["'self'",'data:'],connectSrc:["'self'"],objectSrc:["'none'"],frameAncestors:["'none'"]}}}));
if(process.env.APP_ORIGIN)app.use(cors({origin:process.env.APP_ORIGIN,credentials:true}));
app.use(express.json({limit:'1mb',strict:true}));app.use(express.text({type:'text/csv',limit:'2mb'}));app.use(cookieParser());
app.use((req,res,next)=>{const clean=value=>{if(typeof value==='string')return xss(value,{whiteList:{},stripIgnoreTag:true,stripIgnoreTagBody:['script','style']});if(Array.isArray(value))return value.map(clean);if(value&&typeof value==='object'){for(const key of Object.keys(value))value[key]=clean(value[key]);}return value;};if(req.body!==undefined)req.body=clean(req.body);next();});
app.use('/api',(req,res,next)=>{res.set('Cache-Control','no-store');next()});
const asyncRoute=fn=>(req,res,next)=>Promise.resolve(fn(req,res,next)).catch(next);

app.get('/api/health',(req,res)=>res.json({status:'ok'}));
app.get('/api/health/ready',(req,res)=>{if(mongoose.connection.readyState!==1)return res.status(503).json({status:'not_ready',database:'disconnected'});return res.json({status:'ready',database:'connected'});});
app.use('/api/auth',authRouter);
app.use('/api',requireAuth);
app.get('/api/overview',asyncRoute(async(req,res)=>{
  const {role,_id}=req.user;
  if(role==='student')return res.json(await studentSurveys(req.user));
  if(role==='hod'&&!req.user.department)return res.status(403).json({error:'HOD account must be assigned to a department.'});
  const filter=role==='faculty'?{faculty:_id}:role==='hod'?{department:req.user.department}:{};
  const courses=await Course.find(filter).populate('department','name').populate('faculty','name');
  const courseIds=courses.map(c=>c._id);const surveys=await Survey.find({course:{$in:courseIds}}).populate('course','code name').sort({closesAt:-1});
  const result=[];
  for(const survey of surveys){const course=courses.find(c=>c._id.equals(survey.course._id));const enrolled=await Enrollment.countDocuments({course:course._id});const responseCount=await SubmissionTracker.countDocuments({survey:survey._id});const responses=await Response.find({survey:survey._id});const ratings=responses.flatMap(r=>r.answers.map(a=>Number(a.value)).filter(n=>n>=1&&n<=5));result.push({survey:{id:survey.id,title:survey.title,status:survey.status,closesAt:survey.closesAt},course:{id:course.id,code:course.code,name:course.name,faculty:course.faculty?.name,department:course.department?.name},responseCount,enrolled,responseRate:enrolled?Math.round(responseCount/enrolled*100):0,averageRating:ratings.length?+(ratings.reduce((a,b)=>a+b,0)/ratings.length).toFixed(2):null,commentsVisible:responseCount>=5});}
  return res.json({role,courses:result,lowRatingAlerts:result.filter(x=>x.averageRating!==null&&x.averageRating<3),metrics:{courseCount:courses.length,responseCount:result.reduce((n,x)=>n+x.responseCount,0)}});
}));

app.use('/api/student',studentRouter);

app.use('/api/faculty',facultyRouter);

app.use('/api/admin',adminRouter);
app.get('/api/analytics/export.csv',requireRole('admin','hod'),asyncRoute(async(req,res)=>{const items=await aggregateAnalytics(req.user);await audit(req,'export_csv','Analytics');res.type('text/csv').attachment('campusvoice-analytics.csv').send(toCsv(items));}));
app.use('/api', (req,res)=>res.status(404).json({error:'Not found'}));
app.use(express.static(join(root,'../public'),{index:false,fallthrough:true,maxAge:prod?'1h':0}));
app.get('*path',(req,res)=>res.sendFile(join(root,'../public/index.html')));
app.use((err,req,res,next)=>{if(err instanceof z.ZodError)return res.status(400).json({error:'Request validation failed',details:err.issues.map(i=>({path:i.path.join('.'),message:i.message}))});if(err.type==='entity.too.large')return res.status(413).json({error:'Request body is too large.'});if(err instanceof SyntaxError&&'body'in err)return res.status(400).json({error:'Malformed JSON request.'});if(err.code===11000)return res.status(409).json({error:'A record with this identifier already exists.'});if(err.name==='CastError')return res.status(400).json({error:'Invalid identifier.'});if(prod)console.error('Request failed',err.name,err.code||'');else console.error(err);res.status(500).json({error:prod?'Something went wrong':'Request failed'});});

export async function start(){if(!process.env.MONGODB_URI)throw new Error('MONGODB_URI is required. Configure MongoDB before starting the application.');await mongoose.connect(process.env.MONGODB_URI);await Promise.all(Object.values(mongoose.models).map(m=>m.init()));const port=Number(process.env.PORT||3000);const server=app.listen(port,'0.0.0.0',()=>console.log(`CampusVoice listening on ${port}`));const shutdown=()=>{server.close(()=>mongoose.disconnect().finally(()=>process.exit(0)));setTimeout(()=>process.exit(1),10000).unref()};process.once('SIGTERM',shutdown);process.once('SIGINT',shutdown);return server;}
if(process.argv[1]&&fileURLToPath(import.meta.url)===process.argv[1])start().catch(err=>{console.error('CampusVoice startup failed:',err.name);process.exit(1);});
