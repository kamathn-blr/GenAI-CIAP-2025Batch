const $=s=>document.querySelector(s);let token=sessionStorage.getItem('pdm_token'),user=null,documents=[],mode='login';
const authHeaders=()=>({Authorization:`Bearer ${token}`});
async function request(url,options={}){const res=await fetch(url,{...options,headers:{...(options.headers||{}),...(token?authHeaders():{})}});const data=await res.json().catch(()=>({}));if(!res.ok)throw new Error(data.error||'Something went wrong');return data;}
function toast(msg){const t=$('#toast');t.textContent=msg;t.classList.add('show');setTimeout(()=>t.classList.remove('show'),2600)}
function setMode(next){mode=next;document.querySelectorAll('.tab').forEach(x=>x.classList.toggle('active',x.dataset.mode===mode));$('#nameField').classList.toggle('hidden',mode==='login');$('#authSubmit').innerHTML=mode==='login'?'Sign in <span>→</span>':'Create account <span>→</span>';$('#authError').textContent='';}
document.querySelectorAll('.tab').forEach(b=>b.onclick=()=>setMode(b.dataset.mode));
$('#authForm').onsubmit=async e=>{e.preventDefault();$('#authError').textContent='';const f=new FormData(e.target);try{const data=await fetch(`/api/auth/${mode==='login'?'login':'register'}`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(Object.fromEntries(f))}).then(async r=>{const d=await r.json();if(!r.ok)throw Error(d.error);return d});token=data.token;user=data.user;sessionStorage.setItem('pdm_token',token);await startApp();}catch(err){$('#authError').textContent=err.message;}};
async function startApp(){try{if(!user)user=await request('/api/auth/me');$('#authScreen').classList.add('hidden');$('#app').classList.remove('hidden');$('#userName').textContent=user.name;$('#userEmail').textContent=user.email;$('#avatar').textContent=user.name[0].toUpperCase();await loadDocs();}catch{logout();}}
function logout(){token=null;user=null;sessionStorage.removeItem('pdm_token');$('#app').classList.add('hidden');$('#authScreen').classList.remove('hidden');}
$('#logout').onclick=logout;
async function loadDocs(){documents=await request('/api/documents');renderDocs();}
function fmtSize(n){return n<1024*1024?`${Math.max(1,Math.round(n/1024))} KB`:`${(n/1024/1024).toFixed(1)} MB`;}
function dateText(d){return d?new Date(d).toLocaleDateString(undefined,{day:'numeric',month:'short',year:'numeric'}):'No expiry date';}
function fileSymbol(m){return m==='application/pdf'?'▧':m?.startsWith('image/')?'▧':'▤';}
function docCard(d){return `<article class="doc-card"><div class="doc-card-top"><div class="file-icon">${fileSymbol(d.mimeType)}</div><div class="doc-actions"><button title="Download" onclick="downloadDoc('${d.id}')">↓</button><button title="Delete" onclick="deleteDoc('${d.id}')">×</button></div></div><h4 title="${escapeHtml(d.title)}">${escapeHtml(d.title)}</h4><p>${escapeHtml(d.originalName||'Document')}</p><div class="doc-meta"><span class="tag">${escapeHtml(d.category||'Other')}</span><span>${fmtSize(d.size||0)}</span></div></article>`;}
function escapeHtml(s=''){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
function renderDocs(){const cats=new Set(documents.map(d=>d.category));$('#totalCount').textContent=documents.length;$('#categoryCount').textContent=cats.size;const soon=documents.filter(d=>d.expiryDate&&new Date(d.expiryDate)>new Date()&&new Date(d.expiryDate)<new Date(Date.now()+30*86400000)).length;$('#expiryCount').textContent=soon;$('#storageCount').textContent=fmtSize(documents.reduce((a,d)=>a+(d.size||0),0));$('#docCount').textContent=documents.length;$('#recentDocs').innerHTML=documents.slice(0,3).map(docCard).join('');$('#emptyRecent').classList.toggle('hidden',documents.length>0);$('#allDocs').innerHTML=filteredDocs().map(docCard).join('');$('#emptyDocs').classList.toggle('hidden',filteredDocs().length>0);$('#aiDocument').innerHTML='<option value="">Ask a general document question</option>'+documents.map(d=>`<option value="${d.id}">${escapeHtml(d.title)}</option>`).join('');}
function filteredDocs(){const q=($('#searchInput')?.value||'').toLowerCase(),c=$('#categoryFilter')?.value||'';return documents.filter(d=>(!c||d.category===c)&&(!q||`${d.title} ${d.category} ${d.originalName}`.toLowerCase().includes(q)));}
$('#searchInput').oninput=()=>{$('#allDocs').innerHTML=filteredDocs().map(docCard).join('');$('#emptyDocs').classList.toggle('hidden',filteredDocs().length>0);};$('#categoryFilter').onchange=()=>{$('#allDocs').innerHTML=filteredDocs().map(docCard).join('');$('#emptyDocs').classList.toggle('hidden',filteredDocs().length>0);};

window.downloadDoc = async id => {
  try {
    const res = await fetch(`/api/documents/${id}/download`, {
      headers: authHeaders()
    });

    const data = await res.json();

    if (!res.ok) {
      throw Error(data.error || 'Could not download file');
    }

    const a = document.createElement('a');
    a.href = data.downloadUrl;
    a.download = data.originalName || 'document';
    a.target = '_blank';

    document.body.appendChild(a);
    a.click();
    a.remove();

  } catch (e) {
    toast(e.message);
  }
};

window.deleteDoc=async id=>{if(!confirm('Delete this document permanently?'))return;try{await request(`/api/documents/${id}`,{method:'DELETE'});await loadDocs();toast('Document deleted');}catch(e){toast(e.message);}};
function openUpload(){$('#uploadModal').classList.remove('hidden');$('#uploadError').textContent='';}['#uploadTop','#bannerUpload','#emptyUpload','#uploadDocs'].forEach(s=>$(s).onclick=openUpload);$('#closeModal').onclick=()=>$('#uploadModal').classList.add('hidden');$('#uploadModal').onclick=e=>{if(e.target.id==='uploadModal')$('#uploadModal').classList.add('hidden')};$('#fileInput').onchange=e=>{$('#fileLabel').textContent=e.target.files[0]?.name||'Choose a file or drag it here';if(!$('#uploadForm').elements.title.value&&e.target.files[0])$('#uploadForm').elements.title.value=e.target.files[0].name.replace(/\.[^.]+$/,'');};
$('#uploadForm').onsubmit=async e=>{e.preventDefault();const b=$('#saveDocument');b.disabled=true;b.textContent='Uploading...';try{const fd=new FormData(e.target);await request('/api/documents',{method:'POST',body:fd});$('#uploadModal').classList.add('hidden');e.target.reset();$('#fileLabel').textContent='Choose a file or drag it here';await loadDocs();toast('Document added to your vault');}catch(err){$('#uploadError').textContent=err.message;}finally{b.disabled=false;b.innerHTML='Save document <span>→</span>';}};
document.querySelectorAll('.nav').forEach(b=>b.onclick=()=>showView(b.dataset.view));document.querySelectorAll('[data-goto]').forEach(b=>b.onclick=()=>showView(b.dataset.goto));function showView(v){document.querySelectorAll('.view').forEach(x=>x.classList.add('hidden'));$(`#${v}View`).classList.remove('hidden');document.querySelectorAll('.nav').forEach(x=>x.classList.toggle('active',x.dataset.view===v));const names={overview:['Overview','Good morning'],documents:['My documents','Your documents'],assistant:['AI assistant','Meet your document assistant'],developer:['API & webhooks','Connect your vault']};$('#pageName').textContent=names[v][0];$('#pageTitle').textContent=names[v][1];}
$('#askAi').onclick=async()=>{const question=$('#aiQuestion').value.trim();if(!question)return toast('Enter a question first');const b=$('#askAi');b.disabled=true;b.textContent='Thinking...';$('#aiResult').classList.remove('hidden');$('#aiResult').textContent='Groq is reviewing your request...';try{const d=await request('/api/ai/ask',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({question,documentId:$('#aiDocument').value||undefined})});$('#aiResult').textContent=d.answer;}catch(e){$('#aiResult').textContent=e.message;}finally{b.disabled=false;b.innerHTML='✧ Ask Groq <span>→</span>';}};
$('#generateKey').onclick=async()=>{if(!confirm('Generate a new API key? Any previous key will stop working.'))return;try{const d=await request('/api/keys',{method:'POST'});$('#keyResult').classList.remove('hidden');$('#keyResult').innerHTML=`<b>Your new API key</b><br><code>${escapeHtml(d.apiKey)}</code><br><button class="secondary" id="copyKey">Copy key</button><br><small>${d.note}</small>`;$('#copyKey').onclick=()=>navigator.clipboard.writeText(d.apiKey).then(()=>toast('API key copied'));}catch(e){toast(e.message);}};
$('#createHook').onclick=async()=>{const url=$('#hookUrl').value.trim();try{const d=await request('/api/v1/webhooks',{method:'POST',headers:{'Content-Type':'application/json','X-API-Key':await getKeyForHook()},body:JSON.stringify({url,events:['document.created','document.deleted']})});$('#hookResult').textContent=`Webhook registered. Signing secret: ${d.secret}`;}catch(e){$('#hookResult').textContent=e.message;}};
async function getKeyForHook(){// Ask for the API key only when registering a webhook.
 return prompt('Enter your Personal API key (generate one in this page first):')||'';}
if(token)startApp();
