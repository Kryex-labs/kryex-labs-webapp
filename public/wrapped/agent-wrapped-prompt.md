Make my Agent Wrapped 2026 card.

You are my coding agent on this computer. Agent Wrapped is a Spotify-Wrapped-style card of how I built with AI coding agents this year, made from the session history already on this computer. Follow these steps exactly.

1. Ask me these two quick questions in one message, then wait for my answer:
   a) "What name or handle should go on your card? (Say skip to use your git name.)"
   b) "Show your go-to prompt (your most repeated short prompt) on the card? yes / no"
2. Save the Python script at the end of this message, exactly as written, as `agent_wrapped.py` in a folder named `agent-wrapped` in my home directory. Do not edit the script.
3. Run it from that folder:
   `python3 agent_wrapped.py --name "NAME"`
   - On Windows use `python` (or `py`) instead of `python3`.
   - Add `--no-quote` if I said no to (b). If I said skip, leave out `--name`.
   - If writing to my home folder is blocked, add `--out` with a folder you can write to.
   - It needs only Python 3.8 or newer: no installs, no internet. Big histories can take a few minutes, so don't stop it early.
4. Don't change the design and don't invent, round or "fix" any number. The script counts everything and draws the card itself. If it fails, fix only how it is run (Python command, folder, permissions), never the script.
5. Show me the summary it printed. Then show me the card: `agent-wrapped-feed.png` (LinkedIn and Instagram posts) and `agent-wrapped-story.png` (Instagram and WhatsApp stories) in the output folder. If this app can display images or artifacts, show the PNG right here; otherwise open it for me. If it made `.html` files instead of `.png` (no Chrome or Edge installed), open the feed `.html` in my browser and tell me to take a screenshot.
6. If it says no history was found, show me which folders it checked and remind me to run this on the computer where I use my coding agent. Never make up a card.
7. Privacy: everything stays on this computer. Never upload my files or paste my conversation contents anywhere. The card shows only counts, plus my go-to prompt if I said yes.
8. Finish with a two-line caption I can post, ending with #AgentWrapped.

If you can't read files or run code here (for example a chat app with no access to my computer), say so and tell me to paste this same prompt into a coding agent on my computer: Kryex Code, Claude Code, Codex, Cursor, Gemini CLI or opencode. Don't make up numbers.

```python
#!/usr/bin/env python3
# Agent Wrapped 2026: a Wrapped-style card of how you build with AI coding agents.
# 100% local: reads Kryex Code, Claude Code, Codex, Cursor, Gemini CLI and opencode history on
# this computer, counts things, and draws a card. No network calls. No installs. Python 3.8+.
import argparse, collections, datetime as dt, glob, html, json, os, pathlib, re, shutil, sqlite3, subprocess, sys, tempfile

HOME = os.path.expanduser("~")
try: sys.stdout.reconfigure(errors="replace")
except Exception: pass
ap = argparse.ArgumentParser(description="Make your Agent Wrapped card")
ap.add_argument("--name", default="", help="name or handle shown on the card")
ap.add_argument("--no-quote", action="store_true", help="hide your go-to prompt")
ap.add_argument("--all-time", action="store_true", help="use all history, not just this year")
ap.add_argument("--out", default=os.path.join(HOME, "agent-wrapped"), help="output folder")
ap.add_argument("--link", default="kryexlabs.com/wrapped", help="footer link")
A = ap.parse_args()
A.out = os.path.abspath(os.path.expanduser(A.out))  # the browser saves the PNG relative to its own folder otherwise
NOW = dt.datetime.now().astimezone()
START = dt.datetime(1970, 1, 2).astimezone() if A.all_time else NOW.replace(month=1, day=1, hour=0, minute=0, second=0, microsecond=0)

PROMPTS, BUCKETS, SESSIONS = [], collections.defaultdict(set), collections.defaultdict(set)
TOOLS, MODELS, CWDS, NOTES, SEEN = collections.Counter(), collections.Counter(), set(), set(), set()

def ts_of(v):
    if v in (None, ""): return None
    try:
        if isinstance(v, (int, float)) or (isinstance(v, str) and v.isdigit()):
            x = float(v); x = x / 1000 if x > 1e11 else x
            return dt.datetime.fromtimestamp(x, dt.timezone.utc).astimezone()
        s = re.sub(r"(\.\d{6})\d+", r"\1", str(v).replace("Z", "+00:00"))
        d = dt.datetime.fromisoformat(s)
        return (d if d.tzinfo else d.replace(tzinfo=dt.timezone.utc)).astimezone()
    except Exception:
        return None

def ok(t): return t is not None and START <= t <= NOW + dt.timedelta(days=1)
def activity(src, sess, t):
    if ok(t): BUCKETS[(src, sess)].add(int(t.timestamp() // 600))
def prompt(src, sess, t, text):
    text = (text or "").strip()
    if not text or not ok(t) or text.startswith(("<", "[Request interrupted", "This session is being continued", "Caveat:", "# AGENTS.md")): return
    PROMPTS.append((t, (src, sess), len(text.split()), text)); SESSIONS[src].add(sess); activity(src, sess, t)

TOOL_NAMES = {"bash": "Shell", "powershell": "Shell", "shell": "Shell", "exec_command": "Shell", "local_shell": "Shell", "local_shell_call": "Shell",
    "run_shell_command": "Shell", "run_terminal_cmd": "Shell", "read": "Read", "read_file": "Read", "read_many_files": "Read", "view": "Read",
    "edit": "Edit", "multiedit": "Edit", "write": "Edit", "write_file": "Edit", "replace": "Edit", "apply_patch": "Edit", "edit_file": "Edit",
    "search_replace": "Edit", "patch": "Edit", "notebookedit": "Edit", "grep": "Search", "glob": "Search", "search_file_content": "Search",
    "codebase_search": "Search", "grep_search": "Search", "file_search": "Search", "list_dir": "Search", "ls": "Search", "list_directory": "Search",
    "webfetch": "Web", "websearch": "Web", "web_fetch": "Web", "google_web_search": "Web", "web_search": "Web", "task": "Sub-agents",
    "agent": "Sub-agents", "todowrite": "Planning", "update_plan": "Planning", "todo_write": "Planning"}
def tool(name, t):
    if not ok(t): return
    n = str(name or "?"); k = n.lower()
    if k.startswith("mcp__"): k = "browser" if any(b in k for b in ("browser", "chrome", "playwright")) else "mcp tools"
    TOOLS[TOOL_NAMES.get(k, {"browser": "Browser", "mcp tools": "MCP tools"}.get(k, n[:1].upper() + n[1:18]))] += 1

def model(m, t):
    m = str(m or "").split("/")[-1].lower().strip()
    if not m or not ok(t) or m in ("<synthetic>", "default", "auto"): return
    m = re.sub(r"-\d{8}$", "", m)
    if m.startswith("claude-"):
        parts = m[7:].split("-"); fam = next((p for p in parts if p.isalpha()), "claude"); nums = [p for p in parts if p.isdigit()][:2]
        name = (fam.title() + " " + ".".join(nums)).strip()
    elif m.startswith("gpt-"):
        p = m.split("-"); name = "GPT-" + p[1] + "".join(" " + x.title() for x in p[2:])
    else:
        name = " ".join(w if any(c.isdigit() for c in w) else w.title() for w in re.split(r"[-_ ]+", m))
    MODELS[name] += 1

def text_of(c):
    if isinstance(c, str): return c
    if isinstance(c, list): return " ".join(x.get("text", "") for x in c if isinstance(x, dict) and isinstance(x.get("text"), str))
    return ""

def jsonl(path):
    raw = open(path, "rb").read()
    if path.endswith(".zst"):
        raw = unzstd(raw, path)
        if raw is None: return []
    return raw.decode("utf-8", "replace").splitlines()

def unzstd(raw, path):
    try:
        from compression import zstd  # Python 3.14+
        return zstd.decompress(raw)
    except Exception: pass
    try:
        import zstandard
        return zstandard.ZstdDecompressor().decompressobj().decompress(raw)
    except Exception: pass
    if shutil.which("zstd"):
        try: return subprocess.run(["zstd", "-dc", path], capture_output=True, timeout=60).stdout
        except Exception: pass
    NOTES.add("Some Codex sessions are compressed (.zst). Python 3.14+ or the zstd tool includes them.")
    return None

def open_ro(db):
    try:
        con = sqlite3.connect(pathlib.Path(db).resolve().as_uri() + "?mode=ro", uri=True); con.execute("select 1 from sqlite_master").fetchone(); return con
    except Exception:
        tmp = os.path.join(tempfile.mkdtemp(prefix="aw-"), "copy.db"); shutil.copy2(db, tmp); return sqlite3.connect(tmp)

def read_claude():
    base = os.path.join(os.environ.get("CLAUDE_CONFIG_DIR") or os.path.join(HOME, ".claude"), "projects")
    for path in glob.glob(os.path.join(glob.escape(base), "**", "*.jsonl"), recursive=True):
        sub = os.sep + "subagents" + os.sep in path or os.path.basename(path).startswith("agent-")
        for line in jsonl(path):
            if not line.startswith("{"): continue
            try: o = json.loads(line)
            except Exception: continue
            u = o.get("uuid")
            if u:
                if u in SEEN: continue
                SEEN.add(u)
            t, typ, msg = ts_of(o.get("timestamp")), o.get("type"), o.get("message") or {}
            side, sess = sub or o.get("isSidechain"), o.get("sessionId") or path
            if o.get("cwd"): CWDS.add(o["cwd"])
            if typ in ("user", "assistant") and not side: activity("Claude Code", sess, t)
            if typ == "user" and not side and not o.get("isMeta") and not o.get("isCompactSummary"):
                c = msg.get("content")
                if not (isinstance(c, list) and any(isinstance(x, dict) and x.get("type") == "tool_result" for x in c)):
                    prompt("Claude Code", sess, t, text_of(c))
            elif typ == "assistant":
                key = (msg.get("id"), o.get("requestId"))
                if key[0] and key not in SEEN:
                    SEEN.add(key); model(msg.get("model"), t)
                for c in msg.get("content") or [] if isinstance(msg.get("content"), list) else []:
                    if isinstance(c, dict) and c.get("type") == "tool_use": tool(c.get("name"), t)

CODEX_ITEMS = {"CommandExecution": "shell", "FileChange": "apply_patch", "McpToolCall": "mcp tools", "WebSearch": "web_search", "ImageView": "view"}
def read_codex():
    base = os.path.join(os.environ.get("CODEX_HOME") or os.path.join(HOME, ".codex"), "sessions")
    for path in glob.glob(os.path.join(glob.escape(base), "**", "*.jsonl*"), recursive=True):
        sess, last = path, None
        um, ev, ri, items, calls = [], [], [], [], []
        for line in jsonl(path):
            if not line.startswith("{"): continue
            try: o = json.loads(line)
            except Exception: continue
            t = ts_of(o.get("timestamp")) or last; last = t
            typ = o.get("type"); p = o.get("payload") if isinstance(o.get("payload"), dict) else o; pt = p.get("type")
            if typ in ("session_meta", "turn_context"):
                if p.get("cwd"): CWDS.add(p["cwd"])
                if typ == "turn_context": model(p.get("model"), t)
            elif typ == "event_msg":
                if pt == "item_completed":
                    it = p.get("item") or {}; k = it.get("type")
                    if k == "UserMessage": um.append((t, text_of(it.get("content"))))
                    elif k == "AgentMessage": activity("Codex", sess, t)
                    elif k in CODEX_ITEMS: items.append((CODEX_ITEMS[k], t))
                elif pt == "user_message": ev.append((t, p.get("message")))
                elif pt == "agent_message": activity("Codex", sess, t)
            elif pt == "message":
                if p.get("role") == "user": ri.append((t, text_of(p.get("content"))))
                elif p.get("role") == "assistant": activity("Codex", sess, t)
            elif pt in ("function_call", "custom_tool_call", "local_shell_call"):
                calls.append((p.get("name") or "shell", t))
        for t, x in um or ev or ri: prompt("Codex", sess, t, x)
        for n, t in items or calls: tool(n, t)

def read_gemini():
    for path in glob.glob(os.path.join(glob.escape(os.path.join(HOME, ".gemini", "tmp")), "*", "chats", "*.json")):
        try: d = json.load(open(path, encoding="utf-8"))
        except Exception: continue
        sess = str(d.get("sessionId") or path) if isinstance(d, dict) else path
        for m in (d.get("messages") or []) if isinstance(d, dict) else []:
            t = ts_of(m.get("timestamp"))
            if m.get("type") == "user": prompt("Gemini CLI", sess, t, text_of(m.get("content")))
            elif m.get("type") == "gemini":
                activity("Gemini CLI", sess, t); model(m.get("model"), t)
                for c in m.get("toolCalls") or []: tool(c.get("name"), t)

def read_cursor():
    for db in (os.path.join(os.environ.get("APPDATA", ""), "Cursor", "User", "globalStorage", "state.vscdb"),
               os.path.join(HOME, "Library", "Application Support", "Cursor", "User", "globalStorage", "state.vscdb"),
               os.path.join(HOME, ".config", "Cursor", "User", "globalStorage", "state.vscdb")):
        if not os.path.isfile(db): continue
        con, created = open_ro(db), {}
        for k, v in con.execute("select key, value from cursorDiskKV where key like 'composerData:%'"):
            try: d = json.loads(v)
            except Exception: continue
            created[k.split(":", 1)[1]] = ts_of(d.get("createdAt"))
            model((d.get("modelConfig") or {}).get("modelName"), created[k.split(":", 1)[1]])
        for k, v in con.execute("select key, value from cursorDiskKV where key like 'bubbleId:%'"):
            try: d = json.loads(v)
            except Exception: continue
            cid = k.split(":")[1] if k.count(":") >= 2 else "?"; t = ts_of(d.get("createdAt")) or created.get(cid)
            if d.get("type") == 1: prompt("Cursor", cid, t, d.get("text"))
            elif d.get("type") == 2:
                activity("Cursor", cid, t); model((d.get("modelInfo") or {}).get("modelName"), t)
                if (d.get("toolFormerData") or {}).get("name"): tool(d["toolFormerData"]["name"], t)

def read_opencode():
    db = os.path.join(os.environ.get("XDG_DATA_HOME") or os.path.join(HOME, ".local", "share"), "opencode", "opencode.db")
    if not os.path.isfile(db): return
    con = open_ro(db); parent, msgs, texts = {}, {}, collections.defaultdict(list)
    for sid, pid, dirn in con.execute("select id, parent_id, directory from session"):
        parent[sid] = pid
        if dirn: CWDS.add(dirn)
    for mid, sid, tc, data in con.execute("select id, session_id, time_created, data from message"):
        try: d = json.loads(data)
        except Exception: continue
        t = ts_of(tc); msgs[mid] = (d.get("role"), sid, t)
        if d.get("role") == "assistant":
            if not parent.get(sid): activity("opencode", sid, t)
            model(d.get("modelID") or (d.get("model") or {}).get("modelID"), t)
    for mid, tc, data in con.execute("select message_id, time_created, data from part"):
        try: d = json.loads(data)
        except Exception: continue
        m = msgs.get(mid)
        if not m: continue
        if d.get("type") == "text" and m[0] == "user" and not d.get("synthetic") and not parent.get(m[1]): texts[mid].append(d.get("text") or "")
        elif d.get("type") == "tool": tool(d.get("tool"), ts_of(tc) or m[2])
    for mid, parts in texts.items(): prompt("opencode", msgs[mid][1], msgs[mid][2], " ".join(parts))

def read_kryex():
    # Kryex Code keeps each session as an append-only event log (code_sessions/<account>/<id>.jsonl). Messages carry no
    # time of their own; each turn ends with a turn_meta event (end time + duration), so a turn's prompts and tool calls
    # are dated when that turn started / ended. Turns imported from another agent (_imported) are counted by that agent's
    # reader, and sessions started by another session (family.parent_id) are like sub-agents: activity, no prompts.
    seen = set()
    for base in (os.path.join(os.environ.get("APPDATA", ""), "Kryex", "code_sessions"),
                 os.path.join(HOME, "Library", "Application Support", "Kryex", "code_sessions")):
        if not os.path.isdir(base): continue
        for path in glob.glob(os.path.join(glob.escape(base), "*.jsonl")) + glob.glob(os.path.join(glob.escape(base), "*", "*.jsonl")):
            sess, child, last, said, acts, done = path, False, None, [], [], []
            def take(m):
                if not isinstance(m, dict) or m.get("_imported"): return
                if m.get("_id"):
                    if m["_id"] in seen: return
                    seen.add(m["_id"])
                c = m.get("content")
                if m.get("role") == "assistant":
                    acts.extend(x.get("name") for x in (c if isinstance(c, list) else []) if isinstance(x, dict) and x.get("type") == "tool_use")
                elif m.get("role") == "user" and not any(m.get(k) for k in ("_nudge", "_bg_resume_marker", "_compressed_marker", "_display_only")):
                    if not (isinstance(c, list) and any(isinstance(x, dict) and x.get("type") == "tool_result" for x in c)):
                        x = text_of(c).strip()  # older versions saved these relays as plain user turns
                        if not x.lower().startswith(("(screenshot(s) from", "[[kryex_", "reminder: you created a task plan")): said.append(x)
            def flush(t0, t1):
                if t0 is None: return
                done.extend((t0, x) for x in said); said.clear()
                for n in acts: tool(n, t1 or t0)
                acts.clear()
            for line in jsonl(path):
                if not line.startswith("{"): continue
                try: o = json.loads(line)
                except Exception: continue
                e, v = o.get("event"), o.get("value")
                if e == "msg": take(v)
                elif e in ("messages_replace", "messages_patch") and isinstance(v, list):
                    for m in v: take(m)
                elif e in ("state", "legacy_snapshot") and isinstance(v, dict):
                    if v.get("repo_path"): CWDS.add(v["repo_path"])
                    if isinstance(v.get("family"), dict) and v["family"].get("parent_id"): child = True
                    if e == "legacy_snapshot":
                        for m in v.get("display_messages") or v.get("messages") or []: take(m)
                        model(v.get("model_id"), ts_of(v.get("timestamp")))
                    last = ts_of(v.get("timestamp")) or last
                    if e == "legacy_snapshot": flush(last, last)
                elif e == "turn_meta" and isinstance(v, dict):
                    t1 = ts_of(v.get("ts"))
                    if t1 is None: continue
                    t0 = t1 - dt.timedelta(milliseconds=max(0, min(int(v.get("duration_ms") or 0), 12 * 3600 * 1000)))
                    flush(t0, t1); model(v.get("model_id"), t1); last = t1
                    t = t0
                    while t <= t1: activity("Kryex Code", sess, t); t += dt.timedelta(minutes=10)
                    activity("Kryex Code", sess, t1)
            if said or acts:
                try: end = last or dt.datetime.fromtimestamp(os.path.getmtime(path)).astimezone()
                except Exception: end = last
                flush(end, end)
            for t, x in done:
                if child: activity("Kryex Code", sess, t)
                else: prompt("Kryex Code", sess, t, x)

def git(args, cwd, timeout=20):
    try:
        r = subprocess.run(["git", "-C", cwd] + args, capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=timeout)
        return r.stdout if r.returncode == 0 else ""
    except Exception:
        return ""

def commits():
    if not shutil.which("git"): return 0
    roots = set()
    # Every folder, in a fixed order (a set's order changes from run to run, so a cut-off list gave a different
    # count each time). Each folder asks git for its own nearest repo, so nested repos are counted correctly.
    for c in sorted({os.path.normcase(os.path.abspath(x)) for x in CWDS}):
        if not os.path.isdir(c): continue
        top = git(["rev-parse", "--show-toplevel"], c, 10).strip()
        if top: roots.add(os.path.normcase(os.path.abspath(top))); continue
        for pat in ("*", os.path.join("*", "*")):  # sessions started in a parent folder of several repos
            for sub in glob.glob(os.path.join(glob.escape(c), pat)):
                if not any(x.startswith(".") or x == "node_modules" for x in sub[len(c):].split(os.sep)) and os.path.exists(os.path.join(sub, ".git")):
                    roots.add(os.path.normcase(os.path.abspath(sub)))
    name = git(["config", "--global", "user.name"], HOME).strip().lower()
    mails = {git(["config", "--global", "user.email"], HOME).strip().lower()} - {""}
    seen, repos = set(), {}
    for r in sorted(roots):  # worktrees of one repo share history: read each repo once
        cd = git(["rev-parse", "--git-common-dir"], r, 10).strip()
        repos.setdefault(os.path.normcase(os.path.abspath(os.path.join(r, cd))) if cd else r, r)
    for r in list(repos.values())[:80]:
        rn, rm = git(["config", "user.name"], r).strip().lower(), git(["config", "user.email"], r).strip().lower()
        for line in git(["log", "--all", "--since=" + START.strftime("%Y-%m-%d"), "--format=%H%x09%ae%x09%an"], r, 30).splitlines():
            h, ae, an = (line.split("\t") + ["", ""])[:3]
            if ae.lower() in mails | {rm} - {""} or an.lower() in {name, rn} - {""}: seen.add(h)
    return len(seen)

for reader in (read_kryex, read_claude, read_codex, read_gemini, read_cursor, read_opencode):
    try: reader()
    except Exception as e: NOTES.add(f"{reader.__name__[5:]}: skipped ({type(e).__name__})")
if not PROMPTS:
    print("No coding-agent history found for this period. Checked: Kryex Code's code_sessions, ~/.claude/projects, ~/.codex/sessions, ~/.gemini/tmp, Cursor's state.vscdb, opencode.db")
    sys.exit(2)

# ---------- numbers ----------
PROMPTS.sort(key=lambda p: p[0])
n_prompts, words = len(PROMPTS), sum(p[2] for p in PROMPTS)
days = sorted({p[0].date() for p in PROMPTS}); streak = best = 1
for a, b in zip(days, days[1:]):
    streak = streak + 1 if (b - a).days == 1 else 1; best = max(best, streak)
by_hour = collections.Counter(p[0].hour for p in PROMPTS); peak_h = max(by_hour, key=by_hour.get)
peak_w = max(range(24), key=lambda h: (sum(by_hour[(h + i) % 24] for i in range(3)), by_hour[h]))  # busiest 3 hours in a row
night = round(100 * sum(by_hour[h] for h in range(5)) / n_prompts)
per_bucket = collections.Counter(b for bs in BUCKETS.values() for b in bs)
hours = round(len(per_bucket) / 6)  # clock time with at least one agent session active
parallel = max(per_bucket.values()) if per_bucket else 1
longest = round(max((len(b) for b in BUCKETS.values()), default=0) / 6)
sessions = sum(len(s) for s in SESSIONS.values())
actions = sum(TOOLS.values())
avg_words = round(words / n_prompts)
n_commits = commits()
top_model = MODELS.most_common(1)[0][0] if MODELS else ""
used = [s for s, _ in sorted(((s, len(v)) for s, v in SESSIONS.items()), key=lambda x: -x[1])]
goto = None
if not A.no_quote:
    cnt, where = collections.Counter(), collections.defaultdict(set)
    for _, sess, w, txt in PROMPTS:
        k = re.sub(r"\s+", " ", txt.lower()).strip(" .!?")
        if 2 <= w <= 8 and len(k) <= 60 and not re.search(r"https?:|@|\d{3,}|[/\\{}=]", k):
            cnt[k] += 1; where[k].add(sess)
    good = [(c, k) for k, c in cnt.items() if c >= 3 and len(where[k]) >= 2]
    if good: goto = max(good)

def fmt(n): return f"{n / 1e6:.1f}M" if n >= 1e6 else f"{n / 1e3:.0f}K" if n >= 1e5 else f"{n / 1e3:.1f}K" if n >= 1e4 else f"{n:,}"
def hour(h): return f"{h % 12 or 12} {'AM' if h < 12 else 'PM'}"
def window(h):
    a, b = h % 24, (h + 3) % 24
    return f"{a % 12 or 12}–{hour(b)}" if (a < 12) == (b < 12) and a < b else f"{hour(a)}–{hour(b)}"

ARCH = [  # name, test, tagline, proof, palette (bg, accent, blob1, blob2, blob3)
    ("The Orchestrator", parallel >= 4, "You don't prompt. You run a team.", f"Peak: <b>{parallel} sessions at once</b>", ("#0A0A0F", "#FFC94D", "#5B4BFF", "#FF7A3D", "#FFB000")),
    ("The Shipper", n_commits >= 300, "Ideas in, commits out.", f"<b>{n_commits:,} commits</b> this year", ("#08110A", "#C6F432", "#2F9E44", "#7BD300", "#1F7A4C")),
    ("The Night Owl", night >= 30, "Your best work ships after midnight.", f"<b>{night}%</b> of prompts after midnight", ("#0B0A1F", "#A99BFF", "#3B2BFF", "#8A1F6B", "#1D4ED8")),
    ("The Marathoner", longest >= 8, "Long sessions. Deep focus.", f"Longest session: <b>{longest} hours</b>", ("#12090A", "#FF7A3D", "#FF5A1F", "#8A1F6B", "#FFB547")),
    ("The Novelist", avg_words >= 100, "Your prompts come with a backstory.", f"Average prompt: <b>{avg_words} words</b>", ("#0A0D24", "#FF5DA2", "#3B2BFF", "#FF3D8B", "#7A4BFF")),
    ("The Sprinter", avg_words <= 12 and n_prompts >= 100, "Few words. Big results.", f"Average prompt: <b>{avg_words} words</b>", ("#061312", "#3DF5C8", "#0FB59A", "#2B6BFF", "#3DF5C8")),
    ("The Builder", True, "Steady hands, real progress.", f"<b>{len(days)} days</b> building with agents", ("#0B0B0F", "#7DD3FC", "#2563EB", "#0EA5E9", "#6366F1")),
]
arch = next(a for a in ARCH if a[1])
name = (A.name or git(["config", "--global", "user.name"], HOME).strip() or "My year").strip()[:28]
hero = (f"{n_commits:,}", "commits shipped") if n_commits else (f"{sessions:,}", "agent sessions")
novels = f"≈ {words // 90000} novels" if words >= 180000 else f"≈ {max(1, words // 250):,} pages"
tiles = [(f"{n_prompts:,}", "prompts sent"), (f"{hours:,}", "hours with agents"), (fmt(actions), "agent actions"),
         (fmt(words), f"words · {novels}"), (window(peak_w), "peak hours"), (str(best), "day streak")]
first, last = PROMPTS[0][0], PROMPTS[-1][0]
span = f"{first:%b} – {last:%b %Y}" if first.year == last.year else f"{first:%b %Y} – {last:%b %Y}"
foot_left = (f"Mostly {top_model} · " if top_model else "") + span
src = " · ".join(used[:3]) + (f" +{len(used) - 3}" if len(used) > 3 else "")

# ---------- card ----------
E = html.escape
bg, acc, b1, b2, b3 = arch[4]
GRAIN = ("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='240' height='240'><filter id='n'><feTurbulence type='fractalNoise' "
         "baseFrequency='.9' numOctaves='3' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 1 0 0 0 0 1 0 0 0 0 1 0 0 0 .5 0'/></filter>"
         "<rect width='100%' height='100%' filter='url(%23n)'/></svg>")
name_px = 92 if len(name) <= 12 else max(54, int(92 * 12 / len(name)))
tile_html = "".join(f"<div class='tile'><div class='v{" s" if len(v) > 7 else ""}'>{E(v)}</div><div class='l'>{E(l)}</div></div>" for v, l in tiles)
quote = f"<div class='quote'>Go-to prompt: <b>“{E(goto[1])}”</b> ×{goto[0]}</div>" if goto else ""

def page(h):
    top = (h - 1350) // 2
    return f"""<!DOCTYPE html><html><head><meta charset="utf-8"><title>Agent Wrapped {last.year}</title><style>
*{{box-sizing:border-box;margin:0;padding:0}}
html,body{{width:1080px;height:{h}px;overflow:hidden;background:{bg}}}
body{{position:relative;color:#F7F4EE;font-family:-apple-system,BlinkMacSystemFont,"SF Pro Display","Segoe UI Variable Display","Segoe UI",Inter,Roboto,"Helvetica Neue",Arial,sans-serif;-webkit-font-smoothing:antialiased}}
.blob{{position:absolute;border-radius:50%;filter:blur(130px)}}
.grain{{position:absolute;inset:0;background-image:url("{GRAIN}");opacity:.09;mix-blend-mode:overlay}}
.card{{position:absolute;left:0;top:{top}px;width:1080px;height:1350px;padding:84px 84px 70px;display:flex;flex-direction:column}}
.row{{display:flex;justify-content:space-between;align-items:center}}
.k{{font-size:26px;font-weight:700;letter-spacing:.3em;color:{acc}}}
.src{{font-size:24px;color:rgba(247,244,238,.6)}}
.name{{font-size:{name_px}px;font-weight:800;letter-spacing:-.02em;line-height:1;margin-top:46px}}
.lab{{font-size:22px;font-weight:700;letter-spacing:.24em;color:rgba(247,244,238,.55);margin-top:48px}}
.arch{{font-size:96px;font-weight:800;letter-spacing:-.025em;line-height:1;color:{acc};margin-top:14px}}
.tag{{font-size:34px;margin-top:18px}}
.proof{{font-size:30px;color:rgba(247,244,238,.65);margin-top:10px}} .proof b{{color:#F7F4EE}}
.hero{{display:flex;align-items:baseline;gap:22px;margin-top:40px}}
.hero .v{{font-size:132px;font-weight:800;letter-spacing:-.03em;line-height:1}}
.hero .l{{font-size:38px;font-weight:600;color:rgba(247,244,238,.8)}}
.grid{{display:grid;grid-template-columns:repeat(3,1fr);gap:20px;margin-top:36px}}
.tile{{border-radius:24px;padding:24px 26px;background:rgba(255,255,255,.07);border:1.5px solid rgba(255,255,255,.13)}}
.tile .v{{font-size:58px;font-weight:800;letter-spacing:-.02em;line-height:1.05;height:61px;white-space:nowrap}} .tile .v.s{{font-size:40px;line-height:72px;letter-spacing:-.03em}}
.tile .l{{font-size:22px;color:rgba(247,244,238,.62);margin-top:8px}}
.quote{{font-size:28px;color:rgba(247,244,238,.65);margin-top:30px}} .quote b{{color:#F7F4EE;font-weight:600}}
.sp{{flex:1}}
.foot{{font-size:23px;color:rgba(247,244,238,.6)}} .foot b{{color:{acc};font-weight:700}}
</style></head><body>
<div class="blob" style="width:820px;height:820px;left:-300px;top:{top - 120}px;background:{b1};opacity:.55"></div>
<div class="blob" style="width:720px;height:720px;right:-300px;top:{top + 560}px;background:{b2};opacity:.45"></div>
<div class="blob" style="width:520px;height:520px;left:220px;top:{top + 1080}px;background:{b3};opacity:.3"></div>
<div class="grain"></div>
<div class="card">
 <div class="row"><div class="k">AGENT WRAPPED · {last.year}</div><div class="src">{E(src)}</div></div>
 <div class="name">{E(name)}</div>
 <div class="lab">YOUR ARCHETYPE</div>
 <div class="arch">{arch[0]}</div>
 <div class="tag">{arch[2]}</div>
 <div class="proof">{arch[3]}</div>
 <div class="hero"><div class="v">{hero[0]}</div><div class="l">{hero[1]}</div></div>
 <div class="grid">{tile_html}</div>
 {quote}
 <div class="sp"></div>
 <div class="row foot"><div>{E(foot_left)}</div><div>Make yours → <b>{E(A.link)}</b></div></div>
</div></body></html>"""

def browsers():
    c = []
    if os.name == "nt":
        for base in filter(None, (os.environ.get("PROGRAMFILES"), os.environ.get("PROGRAMFILES(X86)"), os.environ.get("LOCALAPPDATA"))):
            c += [os.path.join(base, p) for p in ("Google/Chrome/Application/chrome.exe", "Microsoft/Edge/Application/msedge.exe", "BraveSoftware/Brave-Browser/Application/brave.exe")]
    elif sys.platform == "darwin":
        c += [f"/Applications/{a}.app/Contents/MacOS/{a}" for a in ("Google Chrome", "Microsoft Edge", "Brave Browser", "Chromium")]
    c += [shutil.which(n) for n in ("google-chrome", "google-chrome-stable", "chromium", "chromium-browser", "microsoft-edge", "brave-browser")]
    return [p for p in c if p and os.path.exists(p)]

def shoot(src_html, png, h):
    for b in browsers():
        for mode in ("--headless=new", "--headless"):
            prof = tempfile.mkdtemp(prefix="aw-")
            try:
                subprocess.run([b, mode, "--disable-gpu", "--hide-scrollbars", "--force-device-scale-factor=1", "--user-data-dir=" + prof,
                                f"--window-size=1080,{h}", "--virtual-time-budget=2000", "--screenshot=" + png, pathlib.Path(src_html).resolve().as_uri()],
                               capture_output=True, timeout=90)
            except Exception: pass
            shutil.rmtree(prof, ignore_errors=True)
            if os.path.exists(png) and os.path.getsize(png) > 20000: return True
    return False

os.makedirs(A.out, exist_ok=True)
made = []
for kind, h in (("feed", 1350), ("story", 1920)):
    hp, png = os.path.join(A.out, f"agent-wrapped-{kind}.html"), os.path.join(A.out, f"agent-wrapped-{kind}.png")
    open(hp, "w", encoding="utf-8").write(page(h))
    if os.path.exists(png): os.remove(png)
    made.append(png if shoot(hp, png, h) else hp)
json.dump({"name": name, "archetype": arch[0], "commits": n_commits, "sessions": sessions, "prompts": n_prompts, "words": words, "hours": hours,
           "agent_actions": actions, "peak_hours": window(peak_w), "peak_hour": hour(peak_h), "after_midnight_pct": night, "day_streak": best, "sessions_at_once": parallel,
           "longest_session_hours": longest, "top_model": top_model, "tools": used, "top_actions": TOOLS.most_common(5),
           "go_to_prompt": goto, "from": str(first.date()), "to": str(last.date())},
          open(os.path.join(A.out, "agent-wrapped.json"), "w", encoding="utf-8"), indent=1, ensure_ascii=False)
print(f"AGENT WRAPPED {last.year} · {name} · {arch[0]}")
print(f"  history: {', '.join(f'{s} ({len(SESSIONS[s])} sessions)' for s in used)} · {span}")
print(f"  {hero[0]} {hero[1]} | {n_prompts:,} prompts | {hours:,} hours | {actions:,} agent actions | {words:,} words")
print(f"  peak hours {window(peak_w)} (top hour {hour(peak_h)}, {night}% after midnight) | {best}-day streak | {parallel} sessions at once | mostly {top_model or '?'}")
if goto: print(f"  go-to prompt: \"{goto[1]}\" x{goto[0]}  (hide it with --no-quote)")
for n in sorted(NOTES): print("  note:", n)
print("  card files:"); [print("   ", p) for p in made]
if any(p.endswith(".html") for p in made): print("  No PNG: " + ("Chrome/Edge/Brave couldn't save it." if browsers() else "no Chrome/Edge/Brave found.") + " Open the .html file and take a screenshot.")
```
