"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowLeft, ArrowRight, Bookmark, Check, CheckCircle2, ChefHat, ChevronDown, CircleHelp, Clock3, Compass, CookingPot, FileImage, Flame, History, House, ImagePlus, Leaf, Lightbulb, ListChecks, LoaderCircle, Menu, Mic, Moon, MoreHorizontal, Plus, Search, Send, Settings2, ShieldCheck, Sparkles, Sun, WandSparkles, X, Zap } from "lucide-react";

type Step = { title: string; detail: string; tip?: string };
type Guide = { title: string; summary: string; duration?: string; difficulty?: string; materials?: string[]; steps: Step[]; safety?: string[]; followUp?: string };
type SavedTask = { id: string; title: string; prompt: string; date: string; guide?: Guide };
const categories = [
  { name: "Cooking", detail: "Make something delicious", icon: CookingPot, tone: "peach" },
  { name: "DIY & repairs", detail: "Fix it with confidence", icon: Settings2, tone: "blue" },
  { name: "Home & cleaning", detail: "Make home feel better", icon: House, tone: "green" },
  { name: "Beauty & care", detail: "Your everyday routine", icon: Leaf, tone: "pink" },
];
const suggestions = ["What can I cook with eggs and rice?", "Help me remove a stain from my shirt", "How do I fix a dripping tap?"];

export default function HomePage() {
  const [theme, setTheme] = useState("light");
  const [prompt, setPrompt] = useState("");
  const [busy, setBusy] = useState(false);
  const [guide, setGuide] = useState<Guide | null>(null);
  const [activeStep, setActiveStep] = useState(0);
  const [error, setError] = useState("");
  const [image, setImage] = useState("");
  const [imageName, setImageName] = useState("");
  const [saved, setSaved] = useState<SavedTask[]>([]);
  const [showHistory, setShowHistory] = useState(false);
  const [mobileMenu, setMobileMenu] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const promptRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const storedTheme = localStorage.getItem("sidra-theme");
    if (storedTheme === "dark" || storedTheme === "light") setTheme(storedTheme);
    try { setSaved(JSON.parse(localStorage.getItem("sidra-saved") || "[]")); } catch { setSaved([]); }
  }, []);
  useEffect(() => { document.documentElement.dataset.theme = theme; localStorage.setItem("sidra-theme", theme); }, [theme]);
  function updateSaved(next: SavedTask[]) { setSaved(next); localStorage.setItem("sidra-saved", JSON.stringify(next)); }
  function startPrompt(value: string) { setPrompt(value); setGuide(null); setError(""); setTimeout(() => promptRef.current?.focus(), 20); }
  async function chooseImage(file?: File) {
    if (!file) return;
    if (!file.type.startsWith("image/")) { setError("Please choose an image file."); return; }
    if (file.size > 4 * 1024 * 1024) { setError("Choose an image smaller than 4 MB."); return; }
    const reader = new FileReader();
    reader.onload = () => { setImage(String(reader.result || "")); setImageName(file.name); setError(""); };
    reader.readAsDataURL(file);
  }
  async function createGuide(event?: React.FormEvent) {
    event?.preventDefault();
    if (!prompt.trim() || busy) return;
    setBusy(true); setError(""); setGuide(null); setShowHistory(false);
    try {
      const response = await fetch("/api/guide", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ prompt: prompt.trim(), image: image || undefined }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to create your guide.");
      const result = data.guide as Guide;
      if (!result || !Array.isArray(result.steps) || !result.steps.length) throw new Error("The guide was incomplete. Please try a more specific request.");
      setGuide(result); setActiveStep(0);
    } catch (e) { setError(e instanceof Error ? e.message : "Something went wrong. Please try again."); }
    finally { setBusy(false); }
  }
  function saveGuide() {
    if (!guide) return;
    const task: SavedTask = { id: Date.now().toString(), title: guide.title, prompt, date: new Date().toISOString(), guide };
    updateSaved([task, ...saved.filter(s => s.title !== task.title)].slice(0, 30));
  }
  function openSaved(task: SavedTask) { setPrompt(task.prompt); setGuide(task.guide || null); setActiveStep(0); setShowHistory(false); setError(""); }
  function newTask() { setPrompt(""); setGuide(null); setError(""); setImage(""); setImageName(""); setShowHistory(false); }
  const progress = guide?.steps.length ? Math.round(((activeStep + 1) / guide.steps.length) * 100) : 0;

  return (
    <main className="app-shell">
      <aside className={"sidebar " + (mobileMenu ? "sidebar-open" : "")}>
        <a className="brand" href="#" onClick={newTask} aria-label="SIDRA BOLT home">
          <span className="brand-mark"><Zap size={22} fill="currentColor" strokeWidth={2.4} /></span>
          <span className="brand-name">sidra<span>bolt</span><small>YOUR EVERYDAY AI GUIDE</small></span>
        </a>
        <button className="new-task" onClick={newTask}><Plus size={17}/> New task <span>⌘ K</span></button>
        <div className="side-label">YOUR SPACE</div>
        <button className={"nav-item " + (!showHistory ? "nav-active" : "")} onClick={() => { setShowHistory(false); setMobileMenu(false); }}><Compass size={18}/> Explore</button>
        <button className={"nav-item " + (showHistory ? "nav-active" : "")} onClick={() => { setShowHistory(true); setGuide(null); setMobileMenu(false); }}><History size={18}/> Your history <span className="nav-count">{saved.length || ""}</span></button>
        <div className="side-label categories-label">EXPLORE BY CATEGORY</div>
        {categories.map((c) => { const Icon = c.icon; return <button className="nav-item category-nav" key={c.name} onClick={() => { startPrompt("Help me with " + c.name.toLowerCase() + ": "); setMobileMenu(false); }}><span className={"mini-category " + c.tone}><Icon size={15}/></span>{c.name}</button>; })}
        <div className="sidebar-spacer"/>
        <div className="sidebar-note"><span className="note-icon"><Sparkles size={16}/></span><strong>Small steps. Big wins.</strong><p>Whatever you're figuring out, you've got a guide.</p></div>
        <div className="profile-row"><div className="avatar">S</div><div className="profile-copy"><strong>Guest explorer</strong><span>Your personal space</span></div><MoreHorizontal size={19} className="muted-icon"/></div>
      </aside>

      <section className="main-panel">
        <header className="topbar">
          <button className="icon-button mobile-menu-button" aria-label="Open menu" onClick={() => setMobileMenu(!mobileMenu)}><Menu size={20}/></button>
          <div className="breadcrumb"><span>Workspace</span><span className="crumb-slash">/</span><strong>{showHistory ? "Your history" : guide ? "Your guide" : "Explore"}</strong></div>
          <div className="top-actions"><span className="status-pill"><span/> AI guide</span><button className="icon-button theme-toggle" aria-label="Toggle light or dark theme" onClick={() => setTheme(theme === "light" ? "dark" : "light")}>{theme === "light" ? <Moon size={18}/> : <Sun size={18}/>}</button><button className="help-button" onClick={() => startPrompt("What can SIDRA BOLT help me with?")}><CircleHelp size={17}/> Help</button></div>
        </header>

        <div className="content-wrap">
          {showHistory ? (
            <section className="history-view">
              <div className="eyebrow"><History size={15}/> YOUR PERSONAL LIBRARY</div>
              <h1>Your saved guides<span className="title-period">.</span></h1><p className="section-subtitle">Pick up where you left off, or revisit something that worked.</p>
              {saved.length ? <div className="history-grid">{saved.map(task => <button className="history-card" key={task.id} onClick={() => openSaved(task)}><div className="history-card-icon"><Bookmark size={19}/></div><span className="history-date">{new Date(task.date).toLocaleDateString()}</span><strong>{task.title}</strong><p>{task.prompt}</p><span className="history-open">Open guide <ArrowRight size={15}/></span></button>)}</div> : <div className="empty-state"><div className="empty-icon"><History size={26}/></div><h3>Your next good idea goes here.</h3><p>Save a guide after SIDRA helps you through a task. It will be waiting here when you need it.</p><button className="primary-button" onClick={newTask}>Start a task <ArrowRight size={16}/></button></div>}
            </section>
          ) : guide ? (
            <section className="guide-view">
              <button className="back-link" onClick={() => setGuide(null)}><ArrowLeft size={16}/> Back to your request</button>
              <div className="guide-heading"><div className="eyebrow"><Sparkles size={15}/> YOUR PERSONAL GUIDE</div><div className="guide-heading-actions"><button className="secondary-button" onClick={saveGuide}><Bookmark size={16}/> Save guide</button><button className="icon-button" aria-label="Close guide" onClick={() => setGuide(null)}><X size={18}/></button></div></div>
              <h1 className="guide-title">{guide.title}<span className="title-period">.</span></h1><p className="guide-summary">{guide.summary}</p>
              <div className="guide-meta"><span><Clock3 size={15}/>{guide.duration || "Flexible timing"}</span><span><ListChecks size={15}/>{guide.steps.length} steps</span><span><Sparkles size={15}/>{guide.difficulty || "Beginner friendly"}</span></div>
              {guide.materials?.length ? <div className="materials-card"><h3><CheckCircle2 size={17}/> Before you begin</h3><div className="materials-list">{guide.materials.map((m,i)=><span key={i}><Check size={14}/>{m}</span>)}</div></div> : null}
              <div className="step-layout"><div className="step-main"><div className="step-topline"><span>LET'S DO THIS</span><span>STEP {activeStep + 1} OF {guide.steps.length}</span></div><div className="progress-track"><div style={{width: progress + "%"}}/></div><div className="step-number">0{activeStep + 1}</div><h2>{guide.steps[activeStep].title}</h2><p className="step-detail">{guide.steps[activeStep].detail}</p>{guide.steps[activeStep].tip ? <div className="tip-box"><Lightbulb size={18}/><div><strong>A little tip</strong><p>{guide.steps[activeStep].tip}</p></div></div> : null}<div className="step-controls"><button className="secondary-button" disabled={activeStep === 0} onClick={() => setActiveStep(activeStep - 1)}><ArrowLeft size={16}/> Previous</button>{activeStep < guide.steps.length - 1 ? <button className="primary-button" onClick={() => setActiveStep(activeStep + 1)}>Next step <ArrowRight size={16}/></button> : <button className="primary-button" onClick={() => { saveGuide(); setGuide(null); setPrompt(""); setImage(""); setImageName(""); }}><CheckCircle2 size={17}/> Finish guide</button>}</div></div>
              <aside className="step-aside"><div className="aside-illustration"><div className="orbit orbit-one"/><div className="orbit orbit-two"/><div className="illustration-core"><WandSparkles size={30}/></div><span className="float-star star-a">✳</span><span className="float-star star-b">✦</span></div><h3>One step at a time.</h3><p>You don't have to figure it all out at once. Focus on the step in front of you.</p>{guide.safety?.length ? <div className="safety-note"><ShieldCheck size={17}/><div><strong>Keep it safe</strong>{guide.safety.map((s,i)=><p key={i}>{s}</p>)}</div></div> : null}<button className="ask-followup" onClick={() => startPrompt("I am following this guide: " + guide.title + ". I need help with step " + (activeStep + 1) + ": " + guide.steps[activeStep].title + ". ")}><MessageIcon/> Ask a follow-up question</button></aside></div>
            </section>
          ) : (
            <section className="home-view">
              <div className="hero-copy"><div className="eyebrow"><span className="eyebrow-spark"><Sparkles size={14}/></span> YOUR EVERYDAY AI COMPANION</div><h1>Life gets easier<br/>when you <span className="headline-accent">know how.</span></h1><p className="hero-subtitle">From little fixes to new skills, tell SIDRA what you're figuring out. We'll work through it together, one step at a time.</p></div>
              <form className="prompt-card" onSubmit={createGuide}>
                <div className="prompt-top"><span className="prompt-label"><span className="live-dot"/> WHAT CAN I HELP YOU WITH?</span><span className="prompt-counter">{prompt.length}/4000</span></div>
                <textarea ref={promptRef} value={prompt} maxLength={4000} onChange={e => setPrompt(e.target.value)} placeholder="I want to make something, fix something, learn something..." rows={3} aria-label="Describe what you need help with"/>
                {image ? <div className="attachment-chip"><FileImage size={15}/><span>{imageName}</span><button type="button" aria-label="Remove image" onClick={() => {setImage("");setImageName("");}}><X size={14}/></button></div> : null}
                <div className="prompt-footer"><div className="prompt-tools"><button type="button" className="tool-button" onClick={() => fileRef.current?.click()}><ImagePlus size={17}/> Add a photo</button><input ref={fileRef} type="file" accept="image/*" hidden onChange={e => chooseImage(e.target.files?.[0])}/><span className="tool-divider"/><button type="button" className="tool-button" onClick={() => setError("Voice input is not enabled in this MVP yet. You can type your request for now.")}><Mic size={17}/> Use voice</button></div><button type="submit" className="send-button" disabled={!prompt.trim() || busy}>{busy ? <LoaderCircle size={17} className="spin"/> : <><span>Guide me</span><ArrowRight size={17}/></>}</button></div>
              </form>
              {error ? <div className="error-banner" role="alert"><CircleHelp size={18}/><span>{error}</span><button onClick={() => setError("")} aria-label="Dismiss error"><X size={16}/></button></div> : null}
              <div className="suggestion-line"><span>NEED A LITTLE INSPIRATION?</span><span className="suggestion-line-right"><Flame size={14}/> POPULAR STARTS</span></div>
              <div className="suggestion-grid">{suggestions.map((s,i)=><button className="suggestion-card" key={s} onClick={() => startPrompt(s)}><span className={"suggestion-icon suggestion-" + i}>{i===0?<ChefHat size={19}/>:i===1?<Sparkles size={19}/>:<Settings2 size={19}/>}</span><span>{s}</span><ArrowRight size={16} className="suggestion-arrow"/></button>)}</div>
              <div className="categories-section"><div className="section-heading"><div><h2>A little help with <em>anything.</em></h2><p>Choose a starting point. We'll take it from there.</p></div><span className="section-count">04 AREAS</span></div><div className="category-grid">{categories.map((c,i)=>{const Icon=c.icon;return <button key={c.name} className="category-card" onClick={() => startPrompt("Help me with " + c.name.toLowerCase() + ". Ask me what you need to know first.")}><span className={"category-art " + c.tone}><Icon size={23}/><span className="art-spark">{i===0?"✳":i===1?"＋":i===2?"✦":"✳"}</span></span><span className="category-card-text"><strong>{c.name}</strong><small>{c.detail}</small></span><span className="category-arrow"><ArrowUpRightIcon/></span></button>})}</div></div>
              <div className="trust-strip"><span><ShieldCheck size={16}/> Thoughtful, safety-first guidance</span><span><Zap size={15}/> Made for real life</span><span><Leaf size={16}/> Your pace, your way</span></div>
            </section>
          )}
          <footer className="footer"><span>© 2026 SIDRA BOLT AI</span><span>Made for the things life throws your way <span className="footer-heart">✳</span></span><button onClick={() => startPrompt("What can SIDRA BOLT help me with?")}>How it works <ArrowRight size={13}/></button></footer>
        </div>
      </section>
      {mobileMenu ? <button className="mobile-overlay" aria-label="Close menu" onClick={() => setMobileMenu(false)}/> : null}
    </main>
  );
}
function ArrowUpRightIcon() { return <ArrowDown size={15} className="arrow-up-right"/>; }
function MessageIcon() { return <Send size={15}/>; }
