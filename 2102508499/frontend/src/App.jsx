import React, { useState, useEffect, useMemo } from "react";
import {
  BookOpen, BrainCircuit, CalendarDays, CheckCircle2, Circle, Clock3, GraduationCap,
  LayoutDashboard, ListChecks, LogOut, Menu, MessageCircle, Plus, Send, Sparkles,
  Target, Trophy, X, Zap, KeyRound, Copy, RefreshCw, ChevronRight
} from "lucide-react";

const API = (import.meta.env.VITE_API_URL || "http://localhost:5001").replace(/\/$/, "");
const emptyForm = { subjects: "Machine Learning", topics: "Decision Tree, Random Forest, K-Means", examDate: "", dailyHours: 3, level: "beginner" };

function App() {
  const [token, setToken] = useState(localStorage.getItem("asm_token") || "");
  const [user, setUser] = useState(JSON.parse(localStorage.getItem("asm_user") || "null"));
  const [authMode, setAuthMode] = useState("login");
  const [auth, setAuth] = useState({ name: "", email: "", password: "" });
  const [page, setPage] = useState("dashboard");
  const [mobileNav, setMobileNav] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [plans, setPlans] = useState([]);
  const [activePlan, setActivePlan] = useState(null);
  const [progress, setProgress] = useState({ total: 0, completed: 0, pending: 0, completionPercent: 0 });
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState("");
  const [quiz, setQuiz] = useState(null);
  const [answers, setAnswers] = useState([]);
  const [quizResult, setQuizResult] = useState(null);
  const [quizForm, setQuizForm] = useState({ subject: "Machine Learning", topic: "Decision Tree", count: 5, difficulty: "medium" });
  const [question, setQuestion] = useState("");
  const [chat, setChat] = useState([]);
  const [apiKey, setApiKey] = useState("");
  const [showKey, setShowKey] = useState(false);

  const headers = useMemo(() => ({ "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) }), [token]);
  async function request(path, options = {}) {
    const response = await fetch(`${API}${path}`, { ...options, headers: { ...headers, ...(options.headers || {}) } });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || "Something went wrong");
    return data;
  }
  function flash(message) { setNotice(message); setTimeout(() => setNotice(""), 3500); }
  function logout() { localStorage.removeItem("asm_token"); localStorage.removeItem("asm_user"); setToken(""); setUser(null); setPlans([]); setActivePlan(null); }

  async function loadData() {
    try {
      const [p, stats] = await Promise.all([request("/api/plans"), request("/api/progress")]);
      setPlans(p.plans || []);
      setProgress(stats);
      if (!activePlan && p.plans?.length) setActivePlan(p.plans[0]);
      else if (activePlan) setActivePlan(p.plans?.find(x => x._id === activePlan._id) || p.plans?.[0] || null);
    } catch (e) { flash(e.message); }
  }
  useEffect(() => { if (token) loadData(); }, [token]);

  async function submitAuth(e) {
    e.preventDefault(); setLoading(true);
    try {
      const data = await request(`/api/auth/${authMode === "login" ? "login" : "register"}`, { method: "POST", body: JSON.stringify(auth) });
      setToken(data.token); setUser(data.user);
      localStorage.setItem("asm_token", data.token); localStorage.setItem("asm_user", JSON.stringify(data.user));
      flash("Welcome to your study space!");
    } catch (e) { flash(e.message); }
    finally { setLoading(false); }
  }

  async function generatePlan(e) {
    e.preventDefault(); setLoading(true);
    try {
      const data = await request("/api/plans/generate", { method: "POST", body: JSON.stringify({
        subjects: form.subjects.split(",").map(x => x.trim()).filter(Boolean),
        topics: form.topics.split(",").map(x => x.trim()).filter(Boolean),
        examDate: form.examDate, dailyHours: Number(form.dailyHours), level: form.level
      }) });
      setActivePlan(data.plan); setPlans(old => [data.plan, ...old]); setPage("planner");
      flash("Your personalised revision plan is ready.");
      await loadData();
    } catch (e) { flash(e.message); }
    finally { setLoading(false); }
  }

  async function toggleTask(task) {
    try {
      await request(`/api/tasks/${task._id}`, { method: "PUT", body: JSON.stringify({ status: task.status === "completed" ? "pending" : "completed" }) });
      await loadData();
    } catch (e) { flash(e.message); }
  }

  
async function generateQuiz(e) {
  e.preventDefault();

  setLoading(true);

  try {
    const data = await request("/api/quiz/generate", {
      method: "POST",
      body: JSON.stringify({
        subject: quizForm.subject.trim(),
        topic: quizForm.topic.trim(),
        numberOfQuestions: Number(quizForm.count),
        difficulty: quizForm.difficulty
      })
    });

    const questions = data.quiz?.questions;

    if (!Array.isArray(questions) || questions.length === 0) {
      throw new Error("No questions were returned.");
    }

    setQuiz(questions);
    setAnswers(Array(questions.length).fill(null));
    setQuizResult(null);
    setPage("quiz");

    flash(
      data.generationMode === "fallback"
        ? "Quiz created using offline questions."
        : "Your AI quiz is ready."
    );

  } catch (error) {
    flash(error.message || "Quiz generation failed.");
  } finally {
    setLoading(false);
  }
}


  async function submitQuiz() {
    try {
      const result = await request("/api/quiz/submit", { method: "POST", body: JSON.stringify({ questions: quiz, answers }) });
      setQuizResult(result);
    } catch (e) { flash(e.message); }
  }

  
async function askAssistant(e) {
  e.preventDefault();

  if (!question.trim() || loading) return;

  const q = question.trim();

  setQuestion("");

  setChat(old => [
    ...old,
    { role: "user", text: q }
  ]);

  setLoading(true);

  try {
    const data = await request("/api/assistant/ask", {
      method: "POST",
      body: JSON.stringify({
        question: q,
        subject: quizForm.subject
      })
    });

    setChat(old => [
      ...old,
      {
        role: "assistant",
        text: data.answer
      }
    ]);

  } catch (error) {
    setChat(old => [
      ...old,
      {
        role: "assistant",
        text: error.message ||
          "AI Tutor is temporarily unavailable. Please try again."
      }
    ]);

  } finally {
    setLoading(false);
  }
}


  async function createApiKey() {
    try { const data = await request("/api/integrations/api-key", { method: "POST" }); setApiKey(data.apiKey); setShowKey(true); }
    catch (e) { flash(e.message); }
  }

  if (!token) return <AuthScreen auth={auth} setAuth={setAuth} mode={authMode} setMode={setAuthMode} onSubmit={submitAuth} loading={loading} notice={notice} />;

  const tasks = activePlan?.tasks || [];
  const completed = tasks.filter(t => t.status === "completed").length;
  const percent = tasks.length ? Math.round(completed / tasks.length * 100) : 0;

  const nav = [
    ["dashboard", "Overview", LayoutDashboard], ["planner", "Study planner", CalendarDays],
    ["quiz", "Practice quiz", Target], ["assistant", "AI tutor", MessageCircle], ["integrations", "API & webhooks", KeyRound]
  ];

  return <div className="app-shell">
    <aside className={`sidebar ${mobileNav ? "sidebar-open" : ""}`}>
      <div className="brand"><div className="brand-icon"><BrainCircuit size={22}/></div><div><b>study<span>mate</span></b><small>YOUR PERSONAL AI COACH</small></div><button className="mobile-close" onClick={() => setMobileNav(false)}><X/></button></div>
      <div className="workspace-label">WORKSPACE</div>
      <nav>{nav.map(([id, label, Icon]) => <button key={id} className={`nav-item ${page === id ? "active" : ""}`} onClick={() => { setPage(id); setMobileNav(false); }}><Icon size={18}/>{label}{id === "planner" && tasks.length > 0 && <span className="nav-count">{tasks.length}</span>}</button>)}</nav>
      <div className="sidebar-bottom"><div className="upgrade-card"><div className="upgrade-spark"><Sparkles size={17}/></div><b>Small steps. Big results.</b><p>Your next focused session is one click away.</p><button onClick={() => setPage("planner")}>View my plan <ChevronRight size={15}/></button></div><div className="profile"><div className="avatar">{user?.name?.[0]?.toUpperCase() || "S"}</div><div className="profile-info"><b>{user?.name || "Student"}</b><small>{user?.email}</small></div><button title="Log out" onClick={logout}><LogOut size={17}/></button></div></div>
    </aside>
    {mobileNav && <div className="mobile-scrim" onClick={() => setMobileNav(false)} />}
    <main className="main">
      <header className="topbar"><button className="mobile-menu" onClick={() => setMobileNav(true)}><Menu/></button><div className="breadcrumb">Workspace <span>/</span> <b>{nav.find(n => n[0] === page)?.[1] || "Overview"}</b></div><div className="top-actions"><span className="today-pill"><span className="live-dot"/> Your learning space</span><div className="avatar small">{user?.name?.[0]?.toUpperCase() || "S"}</div></div></header>
      {notice && <div className="toast"><CheckCircle2 size={17}/>{notice}<button onClick={() => setNotice("")}><X size={15}/></button></div>}
      <div className="content">
        {page === "dashboard" && <Dashboard user={user} progress={progress} plans={plans} activePlan={activePlan} tasks={tasks} percent={percent} onNavigate={setPage} onToggle={toggleTask} />}
        {page === "planner" && <Planner form={form} setForm={setForm} onSubmit={generatePlan} loading={loading} plan={activePlan} onToggle={toggleTask} />}
        {page === "quiz" && <QuizPage form={quizForm} setForm={setQuizForm} onGenerate={generateQuiz} loading={loading} quiz={quiz} answers={answers} setAnswers={setAnswers} result={quizResult} onSubmit={submitQuiz} />}
        {page === "assistant" && <Assistant chat={chat} question={question} setQuestion={setQuestion} onSubmit={askAssistant} loading={loading}/>}
        {page === "integrations" && <Integrations onCreateKey={createApiKey} apiKey={apiKey} showKey={showKey} setShowKey={setShowKey}/>}
      </div>
      <footer className="footer">Made for focused learning <span>✦</span> AI StudyMate</footer>
    </main>
  </div>;
}

function AuthScreen({ auth, setAuth, mode, setMode, onSubmit, loading, notice }) {
  return <div className="auth-page"><div className="auth-art"><div className="auth-orbit orbit-one"/><div className="auth-orbit orbit-two"/><div className="auth-quote"><div className="brand-icon large"><BrainCircuit size={30}/></div><span className="eyebrow">YOUR PERSONAL AI STUDY COACH</span><h1>Make every<br/>study session <em>count.</em></h1><p>A calmer, smarter way to prepare for your exams. Your goals, your pace, your plan.</p><div className="auth-proof"><span><CheckCircle2 size={16}/> Personalised plans</span><span><CheckCircle2 size={16}/> Smart revision</span><span><CheckCircle2 size={16}/> AI practice</span></div></div><div className="floating-note note-one"><Sparkles size={16}/> Your plan, generated by AI</div><div className="floating-note note-two"><Trophy size={16}/> Progress feels good</div></div><div className="auth-panel"><form className="auth-form" onSubmit={onSubmit}><div className="form-logo"><GraduationCap size={25}/><span>study<b>mate</b></span></div><span className="eyebrow">WELCOME TO A BETTER STUDY ROUTINE</span><h2>{mode === "login" ? "Welcome back" : "Create your account"}</h2><p className="muted">{mode === "login" ? "Pick up where you left off." : "Let's build a study plan that works for you."}</p>{notice && <div className="inline-notice">{notice}</div>}{mode === "register" && <label>Your name<input required value={auth.name} onChange={e => setAuth({...auth, name:e.target.value})} placeholder="e.g. Alex Morgan"/></label>}<label>Email address<input required type="email" value={auth.email} onChange={e => setAuth({...auth, email:e.target.value})} placeholder="you@example.com"/></label><label>Password<input required minLength="6" type="password" value={auth.password} onChange={e => setAuth({...auth, password:e.target.value})} placeholder="At least 6 characters"/></label><button className="primary-btn full" disabled={loading}>{loading ? "Please wait..." : mode === "login" ? "Sign in to StudyMate" : "Create account"} <ChevronRight size={17}/></button><p className="switch-auth">{mode === "login" ? "New to StudyMate?" : "Already have an account?"} <button type="button" onClick={() => setMode(mode === "login" ? "register" : "login")}>{mode === "login" ? "Create an account" : "Sign in"}</button></p><div className="secure-note"><span/> Your learning data stays in your account</div></form></div></div>;
}

function Dashboard({ user, progress, plans, activePlan, tasks, percent, onNavigate, onToggle }) {
  const upcoming = tasks.filter(t => t.status !== "completed").slice(0, 4);
  return <><section className="welcome-row"><div><span className="eyebrow">THURSDAY, NOVEMBER 26, 2026</span><h1>Let's make today <em>count{user?.name ? `, ${user.name.split(" ")[0]}` : ""}.</em></h1><p className="muted">A little progress every day adds up to something big.</p></div><button className="primary-btn" onClick={() => onNavigate("planner")}><Plus size={17}/> Create study plan</button></section>
    <section className="hero-banner"><div className="hero-copy"><span className="hero-tag"><Sparkles size={14}/> YOUR PERSONAL STUDY SPACE</span><h2>Study smarter.<br/><em>Feel prepared.</em></h2><p>Turn your exam goals into a clear, achievable daily plan — powered by AI.</p><button className="hero-btn" onClick={() => onNavigate("planner")}>Build my study plan <ChevronRight size={17}/></button></div><div className="hero-graphic"><div className="graphic-glow"/><div className="graphic-card"><div className="graphic-card-head"><span>WEEKLY FOCUS</span><span className="graphic-check"><CheckCircle2 size={15}/></span></div><div className="graphic-big">04<span>/07</span></div><div className="graphic-label">sessions completed</div><div className="mini-bars">{[42,68,52,90,35,72,25].map((v,i)=><div key={i} className={`mini-bar ${i===3?"bar-active":""}`} style={{height:`${v}%`}}/>)}</div><div className="graphic-foot"><span>MON</span><span>WED</span><span>FRI</span><span>SUN</span></div></div><div className="float-star star-a">✦</div><div className="float-star star-b">✧</div></div></section>
    <section className="stats-grid"><Stat icon={ListChecks} label="Tasks completed" value={`${progress.completed}`} sub={`of ${progress.total} planned`} tone="purple"/><Stat icon={Clock3} label="Tasks remaining" value={`${progress.pending}`} sub="One step at a time" tone="blue"/><Stat icon={Target} label="Overall progress" value={`${progress.completionPercent}%`} sub="Keep your momentum" tone="green"/><Stat icon={BookOpen} label="Study plans" value={`${plans.length}`} sub="Your saved plans" tone="orange"/></section>
    <section className="dashboard-grid"><div className="panel task-panel"><div className="panel-heading"><div><span className="eyebrow">YOUR NEXT STEPS</span><h3>Up next</h3></div><button className="text-btn" onClick={() => onNavigate("planner")}>View all <ChevronRight size={15}/></button></div>{upcoming.length ? <div className="task-list">{upcoming.map((t,i)=><TaskRow key={t._id || i} task={t} onToggle={onToggle}/>)}</div> : <Empty text="No pending tasks yet. Generate a plan to get started."/>}</div><div className="panel progress-panel"><div className="panel-heading"><div><span className="eyebrow">THE BIG PICTURE</span><h3>Your progress</h3></div><span className="soft-icon"><Trophy size={18}/></span></div><div className="progress-ring" style={{"--progress":`${progress.completionPercent}%`}}><div><b>{progress.completionPercent}%</b><small>completed</small></div></div><p className="progress-caption">{progress.completed ? "Nice work — you're building consistency." : "Your journey starts with one completed task."}</p><button className="secondary-btn full" onClick={() => onNavigate("planner")}>Go to my planner <ChevronRight size={16}/></button></div></section>
    <section className="tip-banner"><div className="tip-icon"><Zap size={20}/></div><div><b>Study tip of the day</b><p>Try active recall: close your notes and explain what you just learned in your own words.</p></div><span className="tip-spark">✦</span></section>
  </>;
}

function Stat({ icon: Icon, label, value, sub, tone }) { return <div className="stat-card"><div className={`stat-icon ${tone}`}><Icon size={19}/></div><span>{label}</span><b>{value}</b><small>{sub}</small></div>; }
function Empty({ text }) { return <div className="empty-state"><div><BookOpen size={23}/></div><p>{text}</p></div>; }
function TaskRow({ task, onToggle }) { return <div className={`task-row ${task.status === "completed" ? "task-done" : ""}`}><button className="check-task" onClick={() => onToggle(task)}>{task.status === "completed" ? <CheckCircle2 size={20}/> : <Circle size={20}/>}</button><div className="task-info"><b>{task.topic || task.activity}</b><small>{task.subject} · {task.day || "Revision"} {task.durationMinutes ? `· ${task.durationMinutes} min` : ""}</small></div><span className={`status ${task.status}`}>{task.status}</span></div>; }

function Planner({ form, setForm, onSubmit, loading, plan, onToggle }) {
  return <><PageHeading eyebrow="PLAN WITH PURPOSE" title={<>Your study <em>planner.</em></>} subtitle="Tell us what you're preparing for. We'll turn it into a realistic revision roadmap."/><div className="planner-layout"><form className="panel planner-form" onSubmit={onSubmit}><div className="form-section-title"><span className="number-badge">01</span><div><b>Set your exam goals</b><small>Start with the details of your upcoming exam.</small></div></div><label>Subject(s)<input value={form.subjects} onChange={e=>setForm({...form,subjects:e.target.value})} placeholder="e.g. Machine Learning, DBMS" required/><small className="field-hint">Separate multiple subjects with commas.</small></label><label>Topics / chapters to cover<textarea rows="4" value={form.topics} onChange={e=>setForm({...form,topics:e.target.value})} placeholder="e.g. Decision Tree, Random Forest, K-Means" required/><small className="field-hint">List the topics you want to study.</small></label><div className="form-two"><label>Exam date<input type="date" value={form.examDate} min={new Date().toISOString().slice(0,10)} onChange={e=>setForm({...form,examDate:e.target.value})} required/></label><label>Hours available / day<select value={form.dailyHours} onChange={e=>setForm({...form,dailyHours:e.target.value})}>{[1,2,3,4,5,6,7,8].map(n=><option key={n} value={n}>{n} {n===1?"hour":"hours"}</option>)}</select></label></div><label>Current preparation level<select value={form.level} onChange={e=>setForm({...form,level:e.target.value})}><option value="beginner">Beginner — starting fresh</option><option value="intermediate">Intermediate — know the basics</option><option value="advanced">Advanced — need revision</option></select></label><button className="primary-btn full generate-btn" disabled={loading}><Sparkles size={17}/>{loading ? "Creating your plan..." : "Generate my AI study plan"}</button><p className="privacy-hint"><BrainCircuit size={14}/> Gemini AI will create a schedule based on your inputs.</p></form><div className="planner-side"><div className="side-note"><div className="side-note-icon"><CalendarDays size={20}/></div><h3>A plan that fits your life.</h3><p>Your schedule balances learning new concepts, practice, and revision — without overloading your day.</p><div className="side-check"><CheckCircle2 size={16}/> Personalised to your exam date</div><div className="side-check"><CheckCircle2 size={16}/> Built around your available time</div><div className="side-check"><CheckCircle2 size={16}/> Includes practice and revision</div></div><div className="side-quote"><span>“</span><p>You don't have to study everything today. Just the next thing.</p></div></div></div>
    {plan && <section className="panel generated-plan"><div className="panel-heading"><div><span className="eyebrow">YOUR AI-GENERATED ROADMAP</span><h3>{plan.title}</h3></div><span className="status completed">Saved</span></div>{plan.aiSummary && <p className="plan-summary">{plan.aiSummary}</p>}<div className="plan-task-list">{plan.tasks?.map((t,i)=><TaskRow key={t._id || i} task={t} onToggle={onToggle}/>)}</div></section>}
  </>;
}

function PageHeading({ eyebrow, title, subtitle }) { return <div className="page-heading"><span className="eyebrow">{eyebrow}</span><h1>{title}</h1><p className="muted">{subtitle}</p></div>; }

function QuizPage({ form, setForm, onGenerate, loading, quiz, answers, setAnswers, result, onSubmit }) {
  return <><PageHeading eyebrow="PRACTISE. RECALL. IMPROVE." title={<>Test what you <em>know.</em></>} subtitle="Generate a fresh set of AI-created questions and check your understanding."/><form className="panel quiz-config" onSubmit={onGenerate}><div className="quiz-config-title"><div className="soft-icon"><Target size={20}/></div><div><b>Build your practice quiz</b><small>Choose a topic and difficulty.</small></div></div><div className="form-two"><label>Subject<input value={form.subject} onChange={e=>setForm({...form,subject:e.target.value})} required/></label><label>Topic<input value={form.topic} onChange={e=>setForm({...form,topic:e.target.value})} required/></label><label>Number of questions<select value={form.count} onChange={e=>setForm({...form,count:Number(e.target.value)})}><option value="3">3 questions</option><option value="5">5 questions</option><option value="10">10 questions</option></select></label><label>Difficulty<select value={form.difficulty} onChange={e=>setForm({...form,difficulty:e.target.value})}><option value="easy">Easy</option><option value="medium">Medium</option><option value="hard">Hard</option></select></label></div><button className="primary-btn" disabled={loading}><Sparkles size={16}/>{loading ? "Generating questions..." : "Generate quiz"}</button></form>
    {quiz && <div className="quiz-list">{quiz.map((q,i)=><div className="panel question-card" key={i}><span className="eyebrow">QUESTION {String(i+1).padStart(2,"0")}</span><h3>{q.question}</h3><div className="option-list">{q.options.map((o,j)=><button disabled={!!result} key={j} className={`option ${answers[i]===j?"selected":""} ${result && j===q.correctIndex?"correct":""} ${result && answers[i]===j && j!==q.correctIndex?"incorrect":""}`} onClick={()=>setAnswers(old=>old.map((v,k)=>k===i?j:v))}><span>{String.fromCharCode(65+j)}</span>{o}{result && j===q.correctIndex && <CheckCircle2 size={17}/>}</button>)}</div>{result && <p className="explanation">{q.explanation}</p>}</div>)}{!result ? <button className="primary-btn" disabled={answers.some(a=>a===null)} onClick={onSubmit}>Submit answers <ChevronRight size={16}/></button> : <div className="panel result-card"><div className="result-score">{result.percentage}%</div><h3>{result.score} out of {result.total} correct</h3><p>{result.percentage>=80?"Excellent work. Keep it up!":result.percentage>=50?"Good effort. Review the explanations and try again.":"Keep practising. Every attempt helps you improve."}</p><button className="secondary-btn" onClick={()=>{setAnswers(Array(quiz.length).fill(null));}}>Review answers</button></div>}</div>}
  </>;
}

function Assistant({ chat, question, setQuestion, onSubmit, loading }) {
  return <><PageHeading eyebrow="YOUR ON-DEMAND STUDY BUDDY" title={<>Meet your AI <em>tutor.</em></>} subtitle="Ask for explanations, examples, quick revision notes or exam-focused tips."/><div className="panel chat-panel"><div className="chat-top"><div className="assistant-avatar"><BrainCircuit size={22}/></div><div><b>StudyMate AI</b><small><span className="live-dot"/> Ready to help you learn</small></div><span className="powered-pill"><Sparkles size={13}/> GEMINI POWERED</span></div><div className="chat-messages">{!chat.length && <div className="chat-welcome"><div className="chat-welcome-icon"><BrainCircuit size={28}/></div><h3>What are we learning today?</h3><p>I'm here to make tricky topics feel simple. Ask me anything.</p><div className="suggestions">{["Explain overfitting in simple words","Give me 5 exam tips for DBMS","What is the difference between classification and clustering?"].map(s=><button key={s} onClick={()=>setQuestion(s)}>{s}<ChevronRight size={14}/></button>)}</div></div>}{chat.map((m,i)=><div key={i} className={`chat-bubble ${m.role}`}>{m.role==="assistant"&&<BrainCircuit size={16}/>}<div>{m.text}</div></div>)}{loading&&<div className="typing">StudyMate is thinking<span>···</span></div>}</div><form className="chat-input" onSubmit={onSubmit}><input value={question} onChange={e=>setQuestion(e.target.value)} placeholder="Ask your study question..." /><button disabled={loading || !question.trim()}><Send size={18}/></button></form><p className="chat-disclaimer">AI can make mistakes. Verify important facts with your course material.</p></div></>;
}

function Integrations({ onCreateKey, apiKey, showKey, setShowKey }) {
  return <><PageHeading eyebrow="CONNECT AND EXTEND" title={<>Developer <em>integrations.</em></>} subtitle="Let other applications securely use selected StudyMate capabilities."/><div className="integration-grid"><div className="panel integration-card"><div className="integration-icon"><KeyRound size={22}/></div><span className="eyebrow">EXTERNAL API ACCESS</span><h3>API key authentication</h3><p>Create a personal API key to authenticate requests from external applications. Your key is stored as a hash on the server.</p><button className="primary-btn" onClick={onCreateKey}><Plus size={16}/> Generate API key</button>{showKey && <div className="key-box"><b>Your new API key</b><code>{apiKey}</code><button className="secondary-btn full" onClick={()=>navigator.clipboard.writeText(apiKey)}><Copy size={15}/> Copy key</button><small>Save this key now. It will not be displayed again if you leave this page.</small></div>}</div><div className="panel integration-card"><div className="integration-icon webhook"><RefreshCw size={22}/></div><span className="eyebrow">EVENT NOTIFICATIONS</span><h3>Outgoing webhooks</h3><p>Configure <code>WEBHOOK_URL</code> in your backend environment to receive JSON event notifications.</p><div className="event-row"><span className="event-dot"/><div><b>study_plan.generated</b><small>When an AI plan is created</small></div></div><div className="event-row"><span className="event-dot"/><div><b>task.completed</b><small>When a student completes a task</small></div></div><div className="code-preview">POST YOUR_WEBHOOK_URL<br/>Content-Type: application/json</div></div></div><div className="panel api-info"><div><span className="eyebrow">QUICK START</span><h3>Use the StudyMate public API</h3><p className="muted">Pass your key in the <code>x-api-key</code> request header. Full examples are included in API_DOCUMENTATION.md.</p></div><pre>{`curl -X GET ${API}/api/public/progress \\\n  -H "x-api-key: YOUR_API_KEY"`}</pre></div></>;
}

export default App;