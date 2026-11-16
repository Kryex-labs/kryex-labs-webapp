"use client";

import { useRef, useState } from "react";

/* The application form on a careers role page. Posts multipart/form-data to /api/careers-apply (honeypot + minimum
   fill time + rate limits + PDF check on the server). The task instead of a cover letter: use Kryex Code, publish a
   LinkedIn post about what they tried, then send it published (the link) or as a draft (the text) — their choice. */

const YEARS = ["1st year", "2nd year", "3rd year", "4th year", "5th year", "Postgraduate", "Graduated"];
const POST_MAX = 3000;
const POST_MIN = 200;
const RESUME_MAX = 2 * 1024 * 1024;
const POST_LINK_RE = /^https:\/\/(www\.)?linkedin\.com\/\S+$/i;
const PROFILE_RE = /^https:\/\/(www\.)?linkedin\.com\/in\/[^\s/?#]+\/?(\?\S*)?$/i;

type Props = { role: string; roleTitle: string };

export default function CareersApplyForm({ role, roleTitle }: Props) {
  const [f, setF] = useState({ name: "", email: "", phone: "", college: "", year: "", linkedin: "", postUrl: "", post: "", samples: "", why: "" });
  const [resume, setResume] = useState<File | null>(null);
  const [mode, setMode] = useState<"draft" | "link">("draft");
  const [honey, setHoney] = useState("");
  const [loadedAt] = useState(() => Date.now());
  const [state, setState] = useState<"idle" | "sending" | "done">("idle");
  const [err, setErr] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
    setF({ ...f, [k]: e.target.value });

  function pickResume(e: React.ChangeEvent<HTMLInputElement>) {
    setErr("");
    const file = e.target.files?.[0] || null;
    if (file && (file.size > RESUME_MAX || !/\.pdf$/i.test(file.name))) {
      setErr(file.size > RESUME_MAX ? "Your resume is over 2 MB — please export a smaller PDF." : "Please upload your resume as a PDF.");
      setResume(null);
      if (fileRef.current) fileRef.current.value = "";
      return;
    }
    setResume(file);
  }

  async function send() {
    setErr("");
    if (!f.name.trim() || !f.email.trim() || !f.college.trim() || !f.year) {
      setErr("Please fill in your name, email, college and year."); return;
    }
    if (!PROFILE_RE.test(f.linkedin.trim())) { setErr("Please add your LinkedIn profile link (https://www.linkedin.com/in/…)."); return; }
    if (!resume) { setErr("Please attach your resume (PDF, up to 2 MB)."); return; }
    const url = mode === "link" ? f.postUrl.trim() : "";
    const draft = mode === "draft" ? f.post.trim() : "";
    if (mode === "link" && !POST_LINK_RE.test(url)) { setErr("Please paste the link to your LinkedIn post (https://www.linkedin.com/…)."); return; }
    if (mode === "draft" && draft.length < POST_MIN) {
      setErr(`Your draft looks very short — write the post you'd really publish (at least ${POST_MIN} characters).`); return;
    }
    setState("sending");
    try {
      const body = new FormData();
      Object.entries({ ...f, postUrl: url, post: draft }).forEach(([k, v]) => body.append(k, v));
      body.append("role", role);
      body.append("website", honey);
      body.append("loadedAt", String(loadedAt));
      body.append("resume", resume, resume.name);
      const r = await fetch("/api/careers-apply", { method: "POST", body });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) { setState("idle"); setErr(j.error || "Something went wrong. Please try again."); return; }
      setState("done");
    } catch {
      setState("idle");
      setErr("Couldn't send your application — check your connection and try again.");
    }
  }

  if (state === "done") {
    return (
      <div className="careers-done" role="status">
        <span className="careers-done-check" aria-hidden="true">✓</span>
        <div>
          <b>Application sent.</b>
          <p>Thanks for applying for {roleTitle}. We read every application ourselves. A copy is on its way to your inbox.</p>
        </div>
      </div>
    );
  }

  return (
    <form className="careers-form" onSubmit={(e) => { e.preventDefault(); send(); }} noValidate>
      <div className="careers-row">
        <label>Full name<input value={f.name} onChange={set("name")} maxLength={100} autoComplete="name" required /></label>
        <label>Email<input type="email" value={f.email} onChange={set("email")} maxLength={254} autoComplete="email" required /></label>
      </div>
      <div className="careers-row">
        <label>Phone <em>(optional)</em><input type="tel" value={f.phone} onChange={set("phone")} maxLength={20} autoComplete="tel" /></label>
        <label>Year
          <select value={f.year} onChange={set("year")} required>
            <option value="">Choose…</option>
            {YEARS.map((y) => <option key={y} value={y}>{y}</option>)}
          </select>
        </label>
      </div>
      <label>College &amp; course<input value={f.college} onChange={set("college")} maxLength={160} placeholder="e.g. Christ University, BA Journalism" required /></label>
      <label>LinkedIn profile<input type="url" value={f.linkedin} onChange={set("linkedin")} maxLength={300} placeholder="https://www.linkedin.com/in/…" required /></label>

      <fieldset className="careers-post">
        <legend>Your LinkedIn post about Kryex Code</legend>
        <span className="careers-hint">Write a LinkedIn post about what you tried. Publish it or send it as a draft, your choice.</span>
        <div className="careers-seg" role="radiogroup" aria-label="How you're sending the post">
          <button type="button" role="radio" aria-checked={mode === "draft"} className={mode === "draft" ? "on" : ""} onClick={() => setMode("draft")}>Send the draft</button>
          <button type="button" role="radio" aria-checked={mode === "link"} className={mode === "link" ? "on" : ""} onClick={() => setMode("link")}>I published it</button>
        </div>
        {mode === "draft" ? (
          <label className="careers-sr-label">Your draft
            <textarea value={f.post} onChange={set("post")} maxLength={POST_MAX} rows={8} placeholder="Paste the post you'd publish…" />
            <span className={`careers-count${f.post.length > POST_MAX - 200 ? " near" : ""}`}>{f.post.length.toLocaleString()} / {POST_MAX.toLocaleString()}</span>
          </label>
        ) : (
          <label className="careers-sr-label">Link to your post
            <input type="url" value={f.postUrl} onChange={set("postUrl")} maxLength={500} placeholder="https://www.linkedin.com/posts/…" />
          </label>
        )}
      </fieldset>

      <label>Resume <em>(PDF, up to 2 MB)</em>
        <input ref={fileRef} className="careers-file" type="file" accept="application/pdf,.pdf" onChange={pickResume} required />
      </label>
      <label>Anything else you&apos;ve written <em>(optional — links to posts, a blog, a portfolio)</em>
        <textarea value={f.samples} onChange={set("samples")} maxLength={1000} rows={2} />
      </label>
      <label>Why this role? <em>(optional, a few lines)</em>
        <textarea value={f.why} onChange={set("why")} maxLength={800} rows={3} />
      </label>
      <input className="careers-hp" type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" value={honey} onChange={(e) => setHoney(e.target.value)} />
      {err && <p className="careers-err" role="alert">{err}</p>}
      <button className="btn btn-primary careers-submit" type="submit" disabled={state === "sending"}>
        {state === "sending" ? "Sending…" : "Send application"}
      </button>
      <p className="careers-privacy">We use what you send only to consider your application. Email support@kryexlabs.com any time and we&apos;ll delete it.</p>
    </form>
  );
}
