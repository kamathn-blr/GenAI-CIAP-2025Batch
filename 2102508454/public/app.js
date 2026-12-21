const $ = id => document.getElementById(id);
const state = { mode: "register", user: null, key: null, salt: null, records: [], chatMessages: [], activity: Date.now(), lockTimer: null };
const API = "/api";
const encoder = new TextEncoder();
const decoder = new TextDecoder();
function toast(message){ $("toast").textContent=message; $("toast").classList.remove("hidden"); setTimeout(()=>$("toast").classList.add("hidden"),3200); }
function b64(bytes){
  const data = new Uint8Array(bytes);
  let binary = "";
  for (let i = 0; i < data.length; i += 0x8000) binary += String.fromCharCode(...data.subarray(i, i + 0x8000));
  return btoa(binary);
}
function unb64(s){ return Uint8Array.from(atob(s),c=>c.charCodeAt(0)); }
function randomBytes(n){ return crypto.getRandomValues(new Uint8Array(n)); }
async function deriveKey(password,salt){
  const material=await crypto.subtle.importKey("raw",encoder.encode(password),"PBKDF2",false,["deriveKey"]);
  return crypto.subtle.deriveKey({name:"PBKDF2",salt,iterations:600000,hash:"SHA-256"},material,{name:"AES-GCM",length:256},false,["encrypt","decrypt"]);
}
async function encryptVault(){
  const iv=randomBytes(12), plain=encoder.encode(JSON.stringify(state.records));
  const cipher=await crypto.subtle.encrypt({name:"AES-GCM",iv},state.key,plain);
  return {version:1,salt:b64(state.salt),iv:b64(iv),ciphertext:b64(cipher)};
}
async function decryptVault(payload,master){
  const salt=unb64(payload.salt),iv=unb64(payload.iv);
  const key=await deriveKey(master,salt);
  const plain=await crypto.subtle.decrypt({name:"AES-GCM",iv},key,unb64(payload.ciphertext));
  const records=JSON.parse(decoder.decode(plain));
  if(!Array.isArray(records)) throw new Error("Invalid vault content.");
  return {key,salt,records};
}
async function request(path,options={}){
  const response=await fetch(API+path,{credentials:"same-origin",...options,headers:{"content-type":"application/json",...(options.headers||{})}});
  const data=await response.json().catch(()=>({}));
  if(!response.ok){
    const retryAfter=Number(response.headers.get("retry-after"));
    const retryMessage=retryAfter>0?`Try again in about ${Math.ceil(retryAfter/60)} minute(s).`:"Please wait a few minutes before trying again.";
    const error=new Error(response.status===429?`Temporary request limit reached. ${retryMessage}`:data.error||`Request failed (${response.status})`);
    error.status=response.status;
    throw error;
  }
  return data;
}
function showAuth(mode){state.mode=mode;$("authView").classList.remove("hidden");$("vaultView").classList.add("hidden");$("topActions").classList.add("hidden");$("showLogin").classList.toggle("active",mode==="login");$("showRegister").classList.toggle("active",mode==="register");$("masterWrap").classList.remove("hidden");$("masterPassword").autocomplete=mode==="login"?"current-password":"new-password";$("authSubmit").textContent=mode==="login"?"Sign in":"Create account";$("authTitle").textContent=mode==="login"?"Welcome back.":"Your passwords, protected.";$("authSubtitle").textContent=mode==="login"?"Sign in and unlock with your separate vault master password.":"Create an account and a separate vault master password.";$("authError").textContent="";}
function strength(p){
  if(!p)return 0;
  const pool=(/[a-z]/.test(p)?26:0)+(/[A-Z]/.test(p)?26:0)+(/\d/.test(p)?10:0)+(/[^A-Za-z0-9]/.test(p)?32:0);
  let estimate=p.length*Math.log2(Math.max(pool,1));
  if(p.length<12)estimate-=20;
  if(/(.)\1{3,}/.test(p))estimate-=20;
  if(/password|1234|abcd|qwerty/i.test(p))estimate=0;
  return Math.max(0,Math.min(5,Math.floor(estimate/20)));
}
function render(){
  const q=$("search").value.toLowerCase();
  const list=state.records.filter(x=>[x.site,x.url,x.username].join(" ").toLowerCase().includes(q));
  $("totalCount").textContent=state.records.length;
  $("strongCount").textContent=state.records.filter(x=>strength(x.password)>=4).length;
  $("weakCount").textContent=state.records.filter(x=>strength(x.password)<=2).length;
  $("entries").replaceChildren();
  if(!list.length){const d=document.createElement("div");d.className="empty";d.textContent=state.records.length?"No matching credentials.":"Your vault is empty. Add your first login."; $("entries").append(d);return;}
  list.sort((a,b)=>a.site.localeCompare(b.site)).forEach(x=>{
    const row=document.createElement("div");row.className="entry";
    const info=document.createElement("div"),title=document.createElement("b"),meta=document.createElement("small"),actions=document.createElement("div");
    title.textContent=x.site;meta.textContent=[x.username,x.url].filter(Boolean).join(" · ")||"No username or URL";info.append(title,meta);actions.className="entry-actions";
    actions.append(makeButton("Copy",()=>copyText(x.password)),makeButton("Edit",()=>openEntry(x.id)),makeButton("Delete",()=>deleteEntry(x.id)));
    row.append(info,actions);$("entries").append(row);
  });
}
function makeButton(text,fn){const b=document.createElement("button");b.className="btn ghost";b.textContent=text;b.addEventListener("click",fn);return b;}
async function saveVault(){
  const payload=await encryptVault();
  await request("/vault",{method:"PUT",body:JSON.stringify(payload)});
}
async function unlockAfterLogin(master){
  const data=await request("/vault");
  if(!data.vault){
    state.salt=randomBytes(16);state.key=await deriveKey(master,state.salt);state.records=[];await saveVault();
  }else{
    const result=await decryptVault(data.vault,master);state.key=result.key;state.salt=result.salt;state.records=result.records;
  }
  enterVault();
}
function enterVault(){
  $("authView").classList.add("hidden");$("vaultView").classList.remove("hidden");$("topActions").classList.remove("hidden");$("userLabel").textContent=state.user.email;render();touch();toast("Vault unlocked.");
}
async function handleAuth(e){
  e.preventDefault();$("authError").textContent="";
  $("authSubmit").disabled=true;
  $("authSubmit").textContent=state.mode==="login"?"Signing in…":"Creating account…";
  const email=$("email").value.trim(),password=$("accountPassword").value,master=$("masterPassword").value;
  try{
    if(state.mode==="register"){
      if(master.length<12)throw new Error("Vault master password must be at least 12 characters.");
      const data=await request("/auth/register",{method:"POST",body:JSON.stringify({email,password})});
      state.user=data.user;state.salt=randomBytes(16);state.key=await deriveKey(master,state.salt);state.records=[];await saveVault();enterVault();
    }else{
      const data=await request("/auth/login",{method:"POST",body:JSON.stringify({email,password})});state.user=data.user;
      try{await unlockAfterLogin(master);}catch{throw new Error("Could not unlock vault. Check your vault master password.");}
    }
    $("authForm").reset();
  }catch(err){$("authError").textContent=err.message;}
  finally{$("authSubmit").disabled=false;$("authSubmit").textContent=state.mode==="login"?"Sign in":"Create account";}
}
function openEntry(id){
  const x=state.records.find(r=>r.id===id);$("entryForm").reset();$("entryId").value=x?.id||"";$("modalTitle").textContent=x?"Edit login":"Add login";
  $("site").value=x?.site||"";$("siteUrl").value=x?.url||"";$("username").value=x?.username||"";$("password").value=x?.password||"";$("notes").value=x?.notes||"";$("strengthText").textContent="Strength: "+(x?"score "+strength(x.password)+"/5":"—");$("entryError").textContent="";$("entryModal").classList.remove("hidden");
}
async function handleEntry(e){
  e.preventDefault();const site=$("site").value.trim(),url=$("siteUrl").value.trim(),password=$("password").value;
  if(!site||!password)return;
  if(url){try{const u=new URL(url);if(!["http:","https:"].includes(u.protocol))throw 0;}catch{$("entryError").textContent="Enter a valid http or https URL.";return;}}
  const id=$("entryId").value||crypto.randomUUID(),item={id,site,url,username:$("username").value.trim(),password,notes:$("notes").value.trim(),updatedAt:new Date().toISOString()};
  const i=state.records.findIndex(x=>x.id===id);if(i<0)state.records.push(item);else state.records[i]=item;
  try{await saveVault();$("entryModal").classList.add("hidden");render();toast("Encrypted vault saved.");}catch(err){$("entryError").textContent=err.message;}
}
async function deleteEntry(id){
  const x=state.records.find(r=>r.id===id);if(!x||!confirm(`Delete credentials for ${x.site}?`))return;
  state.records=state.records.filter(r=>r.id!==id);try{await saveVault();render();toast("Credential deleted.");}catch(e){toast(e.message);}
}
async function copyText(text){try{await navigator.clipboard.writeText(text);toast("Copied. Clear your clipboard when finished.");}catch{toast("Clipboard unavailable. Use HTTPS or localhost.");}}
function generatePassword(){const chars="ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%^&*()-_=+";let out="";while(out.length<22){const a=randomBytes(32);for(const n of a){const max=256-(256%chars.length);if(n<max){out+=chars[n%chars.length];if(out.length===22)break;}}}return out;}
function lockVault(){state.key=null;state.salt=null;state.records=[];state.chatMessages=[];renderChat();$("vaultView").classList.add("hidden");$("topActions").classList.add("hidden");$("masterPassword").value="";showAuth("login");toast("Vault locked. Sign in to unlock.");}
function touch(){state.activity=Date.now();clearTimeout(state.lockTimer);state.lockTimer=setTimeout(()=>{if(state.key)lockVault();},5*60*1000);}
async function loadMe(){
  try{const data=await request("/auth/me");state.user=data.user;showAuth("login");$("email").value=data.user.email;}
  catch(error){
    showAuth(error.status===401?"register":"login");
    if(error.status!==401)$("authError").textContent=error.message;
  }
}
function showSecret(title,value){$("secretTitle").textContent=title;$("secretValue").value=value;$("secretModal").classList.remove("hidden");}
function renderChat(){
  const container=$("chatMessages");
  container.replaceChildren();
  if(!state.chatMessages.length){const empty=document.createElement("p");empty.className="chat-empty";empty.textContent="Ask about password safety, account protection, or how VaultGuard works.";container.append(empty);return;}
  for(const message of state.chatMessages){
    const bubble=document.createElement("p");bubble.className=`chat-message ${message.role}`;bubble.textContent=message.content;container.append(bubble);
  }
  container.scrollTop=container.scrollHeight;
}
async function sendChatMessage(e){
  e.preventDefault();
  const input=$("chatInput"),content=input.value.trim();
  if(!content)return;
  const messages=[...state.chatMessages.slice(-8),{role:"user",content}];
  $("chatSend").disabled=true;$("chatSend").textContent="Thinking…";
  renderChat();
  const pending=document.createElement("p");pending.className="chat-message user";pending.textContent=content;$("chatMessages").append(pending);
  const status=document.createElement("p");status.className="chat-message assistant";status.textContent="Gemini is thinking…";$("chatMessages").append(status);
  try{
    const data=await request("/integrations/ai/chat",{method:"POST",body:JSON.stringify({messages})});
    state.chatMessages=messages.concat({role:"assistant",content:data.reply});
    input.value="";renderChat();
  }catch(error){
    status.textContent=error.message;
    toast(error.message);
  }
  finally{$("chatSend").disabled=false;$("chatSend").textContent="Send message";}
}
async function createApiKey(){
  const name=prompt("Give this API key a name:");if(!name)return;
  try{const data=await request("/integrations/api-keys",{method:"POST",body:JSON.stringify({name,scopes:["vault:read"]})});showSecret("New API key",data.key);}catch(e){toast(e.message);}
}
async function createWebhook(){
  const url=prompt("Enter your HTTPS webhook receiver URL:");if(!url)return;
  try{const data=await request("/webhooks",{method:"POST",body:JSON.stringify({url,events:["vault.updated"]})});showSecret("Webhook signing secret",data.signingSecret);}catch(e){toast(e.message);}
}
async function getAiAdvice(){
  $("aiAdvice").textContent="Contacting Gemini…";
  try{const weak=state.records.filter(x=>strength(x.password)<=2).length;
    const normalized=state.records.map(x=>x.password);const reused=normalized.length-new Set(normalized).size;
    const data=await request("/integrations/ai/security-advice",{method:"POST",body:JSON.stringify({totalCredentials:state.records.length,weakCount:weak,reusedCount:reused})});
    $("aiAdvice").textContent=data.advice+"\n\n"+data.privacy;
  }catch(e){$("aiAdvice").textContent=e.message;}
}
function downloadBackup(){encryptVault().then(payload=>{const blob=new Blob([JSON.stringify({app:"VaultGuard",formatVersion:2,vault:payload},null,2)],{type:"application/json"});const a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download="vaultguard-encrypted-backup.json";a.click();URL.revokeObjectURL(a.href);});}
async function restoreBackup(file){
  try{const data=JSON.parse(await file.text());if(data.app!=="VaultGuard"||!data.vault?.ciphertext)throw new Error("Invalid VaultGuard backup.");
    const master=prompt("Enter the vault master password used for this backup:");if(master===null)return;
    const result=await decryptVault(data.vault,master);if(!confirm("Replace your current vault with this backup?"))return;
    state.key=result.key;state.salt=result.salt;state.records=result.records;await saveVault();render();toast("Backup restored.");
  }catch(e){toast("Restore failed: "+e.message);}
}
$("showLogin").onclick=()=>showAuth("login");$("showRegister").onclick=()=>showAuth("register");$("authForm").addEventListener("submit",handleAuth);
$("addBtn").onclick=()=>openEntry();$("entryForm").addEventListener("submit",handleEntry);$("closeModal").onclick=()=>$("entryModal").classList.add("hidden");
$("password").addEventListener("input",()=>{$("strengthText").textContent="Strength: "+strength($("password").value)+"/5 (local estimate)";});
$("togglePassword").onclick=()=>{const input=$("password"),visible=input.type==="password";input.type=visible?"text":"password";$("togglePassword").textContent=visible?"Hide":"Show";$("togglePassword").setAttribute("aria-pressed",String(visible));};
$("search").addEventListener("input",render);$("lockBtn").onclick=lockVault;
$("logoutBtn").onclick=async()=>{try{await request("/auth/logout",{method:"POST",body:"{}"});}finally{lockVault();state.user=null;showAuth("register");}};
$("generateBtn").onclick=()=>$("generated").value=generatePassword();$("copyGenerated").onclick=()=>$("generated").value?copyText($("generated").value):toast("Generate a password first.");
$("aiBtn").onclick=getAiAdvice;$("apiKeyBtn").onclick=createApiKey;$("webhookBtn").onclick=createWebhook;
$("chatForm").addEventListener("submit",sendChatMessage);
$("exportBtn").onclick=downloadBackup;$("importBtn").onclick=()=>$("backupFile").click();$("backupFile").onchange=e=>{if(e.target.files[0])restoreBackup(e.target.files[0]);e.target.value="";};
$("secretClose").onclick=()=>$("secretModal").classList.add("hidden");$("copySecret").onclick=()=>$("secretValue").value?copyText($("secretValue").value):null;
["click","keydown","mousemove","touchstart"].forEach(evt=>document.addEventListener(evt,()=>{if(state.key)touch();},{passive:true}));
loadMe();