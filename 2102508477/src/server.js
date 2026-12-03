import logActivity from "./utils/logactivity.js";
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { lookup } from 'node:dns/promises';
import net from 'node:net';
import dotenv from 'dotenv';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import multer from 'multer';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import pdf from 'pdf-parse/lib/pdf-parse.js';
import { createClient } from '@supabase/supabase-js';

dotenv.config();
const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const app = express();
const PORT = process.env.PORT || 5000;
const JWT_SECRET = process.env.JWT_SECRET || (process.env.NODE_ENV !== 'production' ? 'local-development-secret-change-me' : '');
if (process.env.NODE_ENV === 'production' && (!JWT_SECRET || JWT_SECRET.length < 32)) throw new Error('Set a strong JWT_SECRET (at least 32 characters) in production.');
const allowedOrigins = (process.env.ALLOWED_ORIGINS || process.env.APP_URL || 'http://localhost:5000').split(',').map(x=>x.trim()).filter(Boolean);
app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
app.use(cors({origin(origin,cb){ if(!origin || allowedOrigins.includes(origin)) return cb(null,true); cb(new Error('Origin not allowed by CORS')); }}));
app.use(rateLimit({windowMs:15*60*1000,limit:300,standardHeaders:true,legacyHeaders:false}));
const authLimiter=rateLimit({windowMs:15*60*1000,limit:10,standardHeaders:true,legacyHeaders:false,message:{error:'Too many authentication attempts. Try again later.'}});
app.use('/api/auth/login',authLimiter); app.use('/api/auth/register',authLimiter); app.use('/api/ai/ask',rateLimit({windowMs:60*1000,limit:15,standardHeaders:true,legacyHeaders:false}));
app.use(express.json({ limit: '2mb' }));
app.use(express.static(path.join(root, 'public')));

const userSchema = new mongoose.Schema({ name:String, email:{type:String,unique:true}, passwordHash:String, apiKeyHash:String, apiKeyPrefix:String }, {timestamps:true});
const docSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },
  title: String,
  category: String,
  description: String,
  originalName: String,
  storedName: String,
  storagePath: String,
  mimeType: String,
  size: Number,
  expiryDate: Date,
  extractedText: String
}, { timestamps: true });
const hookSchema = new mongoose.Schema({ userId:mongoose.Schema.Types.ObjectId, url:String, events:[String], secret:String, active:{type:Boolean,default:true} }, {timestamps:true});
const User = mongoose.model('User', userSchema);
const Document = mongoose.model('Document', docSchema);
const Webhook = mongoose.model('Webhook', hookSchema);

// Local fallback makes the project runnable without MongoDB for a classroom demo.
const memory = { users:[], docs:[], hooks:[] };
const useDb = () => mongoose.connection.readyState === 1;
const id = () => crypto.randomBytes(12).toString('hex');
const findUserByEmail = async email => useDb() ? User.findOne({email}) : memory.users.find(x=>x.email===email);
const createUser = async data => useDb() ? User.create(data) : (memory.users.push({...data,_id:id()}), memory.users.at(-1));
const getDocs = async userId => useDb() ? Document.find({userId}).sort({createdAt:-1}) : memory.docs.filter(x=>x.userId===userId).sort((a,b)=>new Date(b.createdAt)-new Date(a.createdAt));
const findDoc = async (docId,userId) => useDb() ? Document.findOne({_id:docId,userId}) : memory.docs.find(x=>x._id===docId&&x.userId===userId);
const saveDoc = async data => useDb() ? Document.create(data) : (memory.docs.unshift({...data,_id:id(),createdAt:new Date()}),memory.docs[0]);
const removeDoc = async doc => useDb() ? Document.deleteOne({_id:doc._id}) : (memory.docs.splice(memory.docs.indexOf(doc),1),null);
const getHooks = async userId => useDb() ? Webhook.find({userId,active:true}) : memory.hooks.filter(x=>x.userId===userId&&x.active);
const saveHook = async data => useDb() ? Webhook.create(data) : (memory.hooks.push({...data,_id:id()}),memory.hooks.at(-1));

function tokenFor(user){ return jwt.sign({id:String(user._id),email:user.email},JWT_SECRET,{expiresIn:'7d'}); }
async function authenticate(req,res,next){
  try { const token=(req.headers.authorization||'').replace(/^Bearer\s+/i,''); if(!token) return res.status(401).json({error:'Authentication required'}); req.user=jwt.verify(token,JWT_SECRET); next(); }
  catch { return res.status(401).json({error:'Invalid or expired token'}); }
}
async function apiKeyAuth(req,res,next){
  const key=req.headers['x-api-key']; if(!key) return res.status(401).json({error:'Missing X-API-Key header'});
  const users=useDb()?await User.find({apiKeyHash:{$exists:true}}):memory.users;
  const user=users.find(u=>u.apiKeyHash && bcrypt.compareSync(key,u.apiKeyHash));
  if(!user) return res.status(401).json({error:'Invalid API key'}); req.user={id:String(user._id),email:user.email}; next();
}
const upload = multer({dest:path.join(root,'uploads'),limits:{fileSize:10*1024*1024},fileFilter:(req,file,cb)=>{
  const allowed=['application/pdf','image/png','image/jpeg','image/webp','text/plain'];
  cb(allowed.includes(file.mimetype)?null:new Error('Only PDF, PNG, JPG, WEBP and TXT files are allowed'),allowed.includes(file.mimetype));
}});


function fileSignatureMatches(file){
 const b=fs.readFileSync(file.path); const type=file.mimetype;
 if(type==='application/pdf') return b.subarray(0,5).toString()==='%PDF-';
 if(type==='image/png') return b.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]));
 if(type==='image/jpeg') return b[0]===0xff&&b[1]===0xd8&&b[2]===0xff;
 if(type==='image/webp') return b.subarray(0,4).toString()==='RIFF'&&b.subarray(8,12).toString()==='WEBP';
 if(type==='text/plain') return !b.subarray(0,8192).includes(0);
 return false;
}
function isPrivateIp(ip){
 if(net.isIPv4(ip)){const [a,b]=ip.split('.').map(Number);return a===10||a===127||a===0||a===169&&b===254||a===172&&b>=16&&b<=31||a===192&&b===168||a>=224;}
 if(net.isIPv6(ip)){const v=ip.toLowerCase();return v==='::1'||v==='::'||v.startsWith('fc')||v.startsWith('fd')||v.startsWith('fe80')||v.startsWith('::ffff:127.');}
 return true;
}
async function safeWebhookUrl(value){
 const u=new URL(value); if(u.protocol!=='https:'||u.username||u.password) return false;
 if(['localhost','localhost.localdomain'].includes(u.hostname.toLowerCase())||u.hostname.endsWith('.local'))return false;
 const records=await lookup(u.hostname,{all:true});return records.length>0&&records.every(r=>!isPrivateIp(r.address));
}

async function notify(userId,event,payload){
  try { const hooks=await getHooks(userId); await Promise.all(hooks.filter(h=>h.events.includes(event)||h.events.includes('*')).map(async h=>{
    if(!await safeWebhookUrl(h.url)) return;
    const body=JSON.stringify({event,createdAt:new Date().toISOString(),data:payload});
    const signature=crypto.createHmac('sha256',h.secret).update(body).digest('hex');
    await fetch(h.url,{method:'POST',headers:{'Content-Type':'application/json','X-Document-Signature':signature},body,signal:AbortSignal.timeout(5000)}).catch(()=>{});
  })); } catch(e){ console.error('Webhook delivery:',e.message); }
}

app.get('/api/health',(req,res)=>res.json({status:'ok',database:useDb()?'mongodb':'local-demo',time:new Date().toISOString()}));
app.post('/api/auth/register',async(req,res)=>{
  try { const {name,email,password}=req.body||{}; if(!name||!email||!password||password.length<8) return res.status(400).json({error:'Name, email and password (at least 8 characters) are required'});
    if(await findUserByEmail(email.toLowerCase())) return res.status(409).json({error:'An account with this email already exists'});
    const user=await createUser({name,email:email.toLowerCase(),passwordHash:await bcrypt.hash(password,10)});
    await logActivity({
  userId: user._id,
  action: "REGISTER",
  description: "New account registered",
  req
});
    res.status(201).json({token:tokenFor(user),user:{id:user._id,name:user.name,email:user.email}});
  } catch(e){res.status(500).json({error:e.message});}
});
app.post('/api/auth/login',async(req,res)=>{
  const {email,password}=req.body||{}; const user=await findUserByEmail((email||'').toLowerCase());
  if(!user||!await bcrypt.compare(password||'',user.passwordHash)) return res.status(401).json({error:'Incorrect email or password'});
  await logActivity({
  userId: user._id,
  action: "LOGIN",
  description: "User logged in successfully",
  req
});
  res.json({token:tokenFor(user),user:{id:user._id,name:user.name,email:user.email}});
});
app.get('/api/auth/me',authenticate,async(req,res)=>{const u=useDb()?await User.findById(req.user.id):memory.users.find(x=>x._id===req.user.id);res.json({id:u._id,name:u.name,email:u.email});});

async function listDocuments(req,res){ const docs=await getDocs(req.user.id); res.json(docs.map(d=>({id:d._id,title:d.title,category:d.category,description:d.description,originalName:d.originalName,mimeType:d.mimeType,size:d.size,expiryDate:d.expiryDate,createdAt:d.createdAt}))); }

async function createDocument(req, res) {
  if (!req.file) {
    return res.status(400).json({ error: 'Choose a file to upload' });
  }

  if (!fileSignatureMatches(req.file)) {
    fs.unlinkSync(req.file.path);
    return res.status(400).json({
      error: 'File contents do not match the claimed file type'
    });
  }

  let storagePath;
  let storageUploaded = false;
  let docSaved = false;

  try {
    // Extract text from uploaded files
    let extractedText = '';

    if (req.file.mimetype === 'text/plain') {
      extractedText = fs.readFileSync(req.file.path, 'utf8').slice(0, 50000);
    }

    if (req.file.mimetype === 'application/pdf') {
      try {
        const parsed = await pdf(fs.readFileSync(req.file.path));
        extractedText = (parsed.text || '').slice(0, 50000);
      } catch {}
    }

    // Generate a unique path for the Supabase file
    const safeName = path.basename(
      req.file.originalname.replace(/\\/g, '/')
    ).replace(/[^a-zA-Z0-9._-]/g, '_');

    storagePath = `${req.user.id}/${crypto.randomUUID()}-${safeName}`;

    // Upload file to private Supabase Storage bucket
    const fileBuffer = fs.readFileSync(req.file.path);

    const { error: uploadError } = await supabase.storage
      .from('documents')
      .upload(storagePath, fileBuffer, {
        contentType: req.file.mimetype,
        upsert: false
      });

    if (uploadError) {
      throw uploadError;
    }

    storageUploaded = true;

    // Save document information in MongoDB
    const doc = await saveDoc({
      userId: req.user.id,
      title: req.body.title || req.file.originalname,
      category: req.body.category || 'Other',
      description: req.body.description || '',
      originalName: req.file.originalname,
      storedName: req.file.filename,
      storagePath,
      mimeType: req.file.mimetype,
      size: req.file.size,
      expiryDate: req.body.expiryDate || null,
      extractedText
    });

    docSaved = true;

    const output = {
      id: doc._id,
      title: doc.title,
      category: doc.category,
      originalName: doc.originalName,
      mimeType: doc.mimeType,
      size: doc.size,
      expiryDate: doc.expiryDate,
      createdAt: doc.createdAt
    };

    await notify(req.user.id, 'document.created', output);

    return res.status(201).json(output);

  } catch (e) {
    // Remove uploaded file if MongoDB saving failed
    if (storageUploaded && !docSaved) {
      await supabase.storage
        .from('documents')
        .remove([storagePath]);
    }

    return res.status(500).json({ error: e.message });

  } finally {
    // Remove temporary local file
    if (fs.existsSync(req.file.path)) {
      fs.unlinkSync(req.file.path);
    }
  }
}


async function deleteDocument(req, res) {
  try {
    const doc = await findDoc(req.params.id, req.user.id);

    if (!doc) {
      return res.status(404).json({
        error: 'Document not found'
      });
    }

    // Delete the actual file from Supabase Storage
    if (doc.storagePath) {
      const { error } = await supabase.storage
        .from('documents')
        .remove([doc.storagePath]);

      if (error) {
        throw error;
      }
    }

    // Delete document metadata from MongoDB
    await removeDoc(doc);

    await notify(req.user.id, 'document.deleted', {
      id: doc._id,
      title: doc.title
    });

    return res.json({
      message: 'Document deleted successfully'
    });

  } catch (e) {
    return res.status(500).json({
      error: e.message
    });
  }
}


async function downloadDocument(req, res) {
  try {
    const doc = await findDoc(req.params.id, req.user.id);

    if (!doc) {
      return res.status(404).json({ error: 'Document not found' });
    }

    if (!doc.storagePath) {
      return res.status(404).json({
        error: 'This document has no Supabase storage file. Please upload it again.'
      });
    }

    const { data, error } = await supabase.storage
      .from('documents')
      .createSignedUrl(doc.storagePath, 60);

    if (error) {
      throw error;
    }

    return res.json({
      downloadUrl: data.signedUrl,
      originalName: doc.originalName
    });

  } catch (e) {
    return res.status(500).json({ error: e.message });
  }
}

app.get('/api/documents',authenticate,listDocuments); app.post('/api/documents',authenticate,upload.single('file'),createDocument); app.delete('/api/documents/:id',authenticate,deleteDocument); app.get('/api/documents/:id/download',authenticate,downloadDocument);

// Groq API integration. The API key stays on the server, never in browser code.
app.post('/api/ai/ask',authenticate,async(req,res)=>{
  if(!process.env.GROQ_API_KEY)return res.status(503).json({error:'AI is not configured yet. Add GROQ_API_KEY to your .env file.'});
  const {question,documentId}=req.body||{}; if(!question)return res.status(400).json({error:'Question is required'});
  let context=''; if(documentId){const doc=await findDoc(documentId,req.user.id);if(!doc)return res.status(404).json({error:'Document not found'});context=`Document title: ${doc.title}\nCategory: ${doc.category}\nDescription: ${doc.description}\nExtracted text: ${doc.extractedText||'No readable text was extracted. The file may be an image or scanned PDF.'}`;}
  try {
    const model=process.env.GROQ_MODEL||'openai/gpt-oss-20b';
    const response=await fetch('https://api.groq.com/openai/v1/chat/completions',{
      method:'POST',
      headers:{'Content-Type':'application/json','Authorization':`Bearer ${process.env.GROQ_API_KEY}`},
      body:JSON.stringify({model,messages:[
        {role:'system',content:'You are a helpful personal document assistant. Answer clearly and do not invent details.'},
        {role:'user',content:`${context}\nUser question: ${question}`}
      ],temperature:0.2,max_completion_tokens:1024}),
      signal:AbortSignal.timeout(30000)
    });
    const data=await response.json();
    if(!response.ok)return res.status(response.status).json({error:data.error?.message||'Groq request failed'});
    res.json({answer:data.choices?.[0]?.message?.content||'No answer returned'});
  }catch(e){res.status(502).json({error:'Could not reach Groq: '+e.message});}
});

// Users can create a personal API key for third-party integrations.
app.post('/api/keys',authenticate,async(req,res)=>{const raw='pdm_'+crypto.randomBytes(24).toString('hex');if(useDb())await User.updateOne({_id:req.user.id},{$set:{apiKeyHash:await bcrypt.hash(raw,10),apiKeyPrefix:raw.slice(0,10)}});else{const u=memory.users.find(x=>x._id===req.user.id);u.apiKeyHash=await bcrypt.hash(raw,10);u.apiKeyPrefix=raw.slice(0,10);}res.status(201).json({apiKey:raw,note:'Copy this key now. It will not be shown again.'});});
app.get('/api/v1/documents',apiKeyAuth,listDocuments);
app.post('/api/v1/webhooks',apiKeyAuth,async(req,res)=>{const {url,events=['document.created','document.deleted']}=req.body||{};try{if(!await safeWebhookUrl(url))throw new Error();}catch{return res.status(400).json({error:'Webhook must use HTTPS and resolve only to public IP addresses'});}const hook=await saveHook({userId:req.user.id,url,events,secret:crypto.randomBytes(24).toString('hex'),active:true});res.status(201).json({id:hook._id,url:hook.url,events:hook.events,secret:hook.secret});});
app.get('/api/docs', (req,res)=>res.json({openapi:'3.0.3',info:{title:'Personal Document Manager API',version:'1.0.0'},servers:[{url:process.env.APP_URL||`http://localhost:${PORT}`}],components:{securitySchemes:{BearerAuth:{type:'http',scheme:'bearer'},ApiKey:{type:'apiKey',in:'header',name:'X-API-Key'}}},paths:{'/api/v1/documents':{get:{summary:'List documents using API key',security:[{ApiKey:[]}],responses:{'200':{description:'Document list'},'401':{description:'Invalid API key'}}}},'/api/v1/webhooks':{post:{summary:'Register a webhook',security:[{ApiKey:[]}],responses:{'201':{description:'Webhook created'}}}},'/api/documents':{post:{summary:'Upload a document (JWT bearer token)',security:[{BearerAuth:[]}],responses:{'201':{description:'Document created'}}}},'/api/ai/ask':{post:{summary:'Ask Groq about a document',security:[{BearerAuth:[]}],responses:{'200':{description:'AI answer'},'503':{description:'AI not configured'}}}}}}));
app.get('/api/docs-page',(req,res)=>res.sendFile(path.join(root,'public','docs.html')));
app.use((err,req,res,next)=>{console.error(err);res.status(err instanceof multer.MulterError?400:500).json({error:err.message||'Server error'});});

if(process.env.MONGODB_URI){try{await mongoose.connect(process.env.MONGODB_URI);console.log('MongoDB connected');}catch(e){console.error('MongoDB connection failed; using local demo mode:',e.message);}}
app.listen(PORT,()=>console.log(`Personal Document Manager running at http://localhost:${PORT}`));
