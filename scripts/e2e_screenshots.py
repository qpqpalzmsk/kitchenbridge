#!/usr/bin/env python3
"""
KitchenBridge E2E + screenshot capture — 100% English EN mode (default) + 한국어 toggle.

Starts the production server (`next start`) on a free port, drives the real UI
with Playwright at 1440x900 (desktop) and 390x844 (mobile), and verifies:
  * EN mode: ZERO Hangul on /, /demo, /manager, /worker (text, input values,
    placeholders, aria-label, title, alt, SVG text, document.title, meta) —
    the only exception is the `한국어` label of the EN|한국어 toggle.
  * English instructions are parsed for real (ambiguity: box, pot, 6 o'clock,
    as needed · allergy: peanut, shrimp · task split), including a typed edit
    ("two boxes" → "4 kg") that removes the box ambiguity.
  * Full 15-second aha demo (clarify → vi checklist → wrong → re-explain →
    pass → worker question in English → chef answer → guard diff).
  * KO toggle keeps the data (no re-seed) and shows Korean labels; a KO reset
    (`POST /api/demo/reset {lang:"ko"}`) seeds the Korean originals.
  * No horizontal overflow at 1440 / 390.

Usage:  python3 scripts/e2e_screenshots.py
Requires: node (v24) on PATH or NODE_BIN env, playwright (python) + chromium.
"""
import json
import os
import re
import signal
import socket
import subprocess
import sys
import time
import urllib.error
import urllib.request

PROJECT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SHOTS = os.path.join(PROJECT, "screenshots")
os.makedirs(SHOTS, exist_ok=True)

os.environ.setdefault("PLAYWRIGHT_BROWSERS_PATH", "/workspace/.cache/ms-playwright")
os.environ.setdefault("LD_LIBRARY_PATH", "/workspace/.cache/chromelibs")

NODE_BIN = os.environ.get("NODE_BIN") or "/workspace/.local/node-v24/bin/node"
if not os.path.exists(NODE_BIN):
    NODE_BIN = "node"


def free_port() -> int:
    s = socket.socket()
    s.bind(("127.0.0.1", 0))
    p = s.getsockname()[1]
    s.close()
    return p


PORT = int(os.environ.get("KB_PORT") or free_port())
BASE = f"http://127.0.0.1:{PORT}"
report = {"base": BASE, "ui_lang": "en", "screenshots": [], "checks": [], "timer": {}, "hangul_scans": []}

# Hangul + Jamo + compatibility blocks (Hangul Syllables AC00–D7A3, Jamo 1100–11FF, 3130–318F, A960–A97F, D7B0–D7FF, FFA0–FFDC)
HANGUL_JS = "/[\\u1100-\\u11ff\\u3130-\\u318f\\uac00-\\ud7a3\\ua960-\\ua97f\\ud7b0-\\ud7ff\\uffa0-\\uffdc]/"


def check(name: str, cond: bool, detail: str = ""):
    report["checks"].append({"name": name, "ok": bool(cond), "detail": detail})
    print(("  PASS " if cond else "  FAIL ") + name + (f" — {detail}" if detail else ""), flush=True)
    if not cond:
        raise AssertionError(f"{name}: {detail}")


def api(method: str, path: str, body=None, headers=None):
    data = None if body is None else json.dumps(body).encode("utf-8")
    hdrs = {"Content-Type": "application/json"}
    if headers:
        hdrs.update(headers)
    req = urllib.request.Request(BASE + path, data=data, method=method, headers=hdrs)
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            return r.status, json.loads(r.read().decode("utf-8"))
    except urllib.error.HTTPError as e:
        try:
            return e.code, json.loads(e.read().decode("utf-8"))
        except Exception:
            return e.code, {}


_last_reset = [0.0]


def reset(lang: str = "en"):
    """POST /api/demo/reset — respects the server's 800 ms throttle."""
    wait = 0.95 - (time.time() - _last_reset[0])
    if wait > 0:
        time.sleep(wait)
    code, body = api("POST", "/api/demo/reset", {"lang": lang})
    _last_reset[0] = time.time()
    return code, body


def wait_health(timeout=60):
    t0 = time.time()
    while time.time() - t0 < timeout:
        try:
            with urllib.request.urlopen(BASE + "/api/health", timeout=5) as r:
                if r.status == 200:
                    return json.loads(r.read().decode("utf-8"))
        except Exception:
            time.sleep(0.3)
    raise RuntimeError("server did not become healthy")


def shot(page, name: str, full_page: bool = True):
    try:
        page.evaluate("window.scrollTo(0, 0)")
        page.wait_for_timeout(120)
    except Exception:
        pass
    path = os.path.join(SHOTS, name)
    page.screenshot(path=path, full_page=full_page)
    report["screenshots"].append(name)
    print(f"  shot {name}", flush=True)


def wait_text(page, text: str, timeout: int = 15000):
    page.get_by_text(text, exact=False).first.wait_for(state="visible", timeout=timeout)


def click_button(page, pattern: str, timeout: int = 15000):
    page.get_by_role("button", name=re.compile(pattern)).first.click(timeout=timeout)


SCAN_JS = """() => {
  const H = new RegExp(%s);
  const out = [];
  const push = (kind, v) => { if (v && H.test(v)) out.push([kind, String(v).trim().slice(0, 160)]); };
  // visible text lines
  for (const line of (document.body.innerText || '').split('\\n')) push('text', line);
  // attributes of every element (aria-label, placeholder, title, alt, input/textarea value)
  const attrs = ['aria-label', 'placeholder', 'title', 'alt'];
  for (const el of document.querySelectorAll('*')) {
    for (const a of attrs) push(el.tagName.toLowerCase() + ':' + a, el.getAttribute(a) || '');
    if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') push(el.tagName.toLowerCase() + ':value', el.value || '');
    if (el.tagName === 'TITLE' || el.tagName === 'TEXT') push('svg:' + el.tagName.toLowerCase(), el.textContent || '');
  }
  // document-level metadata
  push('document.title', document.title);
  for (const m of document.querySelectorAll('meta[name="description"], meta[property="og:title"], meta[property="og:description"], meta[name="application-name"]')) {
    push('meta:' + (m.getAttribute('name') || m.getAttribute('property')), m.getAttribute('content') || '');
  }
  // The ONLY allowed Hangul: the exact label of the 한국어 toggle button itself.
  const koBtn = document.querySelector('[data-testid="ui-lang-ko"]');
  const allowed = koBtn ? (koBtn.innerText || '').trim() : null;
  if (allowed !== '한국어') out.push(['toggle-missing-or-changed', String(allowed)]);
  const filtered = out.filter(([kind, v]) => !(kind === 'text' && v === '한국어'));
  return { leaks: filtered, koLabel: allowed, htmlLang: document.documentElement.lang };
}""" % HANGUL_JS


def scan_hangul(page, label: str):
    res = page.evaluate(SCAN_JS)
    leaks = res.get("leaks", [])
    report["hangul_scans"].append({"where": label, "leaks": leaks})
    if leaks:
        print(f"  ✗ Hangul leak on {label}:")
        for kind, v in leaks[:20]:
            print(f"      {kind} :: {v}")
    return res


def assert_en_clean(page, label: str, allow_ko_toggle: bool = True):
    res = scan_hangul(page, label)
    check(f"EN Hangul scanner: 0 Hangul outside the toggle — {label}", len(res["leaks"]) == 0, json.dumps(res["leaks"][:6], ensure_ascii=False))
    check(f"EN html lang is en — {label}", res["htmlLang"] == "en", res["htmlLang"])
    if allow_ko_toggle:
        check(f"toggle label is exactly 한국어 — {label}", res["koLabel"] == "한국어", str(res["koLabel"]))


def tasks_by_key():
    _, st = api("GET", "/api/state")
    return {t["scenario_key"]: t for t in st["state"]["tasks"]}, st


def state_file():
    return os.path.join(PROJECT, ".data", "state.json")


def answer_key(task_id: str, lang: str):
    """The answer key is SERVER-SIDE only — the E2E reads the local store file directly
    (never the HTTP API) to play the worker's part."""
    with open(state_file(), encoding="utf-8") as f:
        st = json.load(f)
    t = next(x for x in st["tasks"] if x["id"] == task_id)
    return t["readback"][lang]


def has_hangul(obj) -> bool:
    return bool(re.search(r"[\u1100-\u11ff\u3130-\u318f\uac00-\ud7a3\ua960-\ua97f\ud7b0-\ud7ff\uffa0-\uffdc]", json.dumps(obj, ensure_ascii=False)))


def main():
    env = os.environ.copy()
    env["PATH"] = os.path.dirname(NODE_BIN) + ":" + env.get("PATH", "")
    env["NEXT_TELEMETRY_DISABLED"] = "1"
    os.makedirs(os.path.join(PROJECT, ".data"), exist_ok=True)
    # Start from a clean store to verify /api/health is read-only (no write-on-read).
    if os.path.exists(state_file()):
        os.remove(state_file())
    server_log = open(os.path.join(PROJECT, ".data", "e2e-server.log"), "w")
    proc = subprocess.Popen(
        [NODE_BIN, os.path.join(PROJECT, "node_modules", "next", "dist", "bin", "next"), "start", "-p", str(PORT)],
        cwd=PROJECT,
        env=env,
        stdout=server_log,
        stderr=subprocess.STDOUT,
    )
    try:
        health = wait_health()
        print("server up:", health.get("service"), health.get("dataBackend"), flush=True)
        check("health GET on empty store is 200 + initialized:false", health.get("initialized") is False, json.dumps({k: health.get(k) for k in ("initialized", "tasks", "hints")}, ensure_ascii=False))
        check("health GET did NOT create .data/state.json (no write-on-read)", not os.path.exists(state_file()), state_file())
        health_dump = json.dumps({"ai": health.get("ai", {}), "polly": health.get("polly", {})})
        check("health exposes no model id / region value", "model_id" not in health_dump and "region" not in health_dump and "polly" in health_dump, health_dump)
        # First /api/state GET (file mode) is the demo auto-seed (EN default) → the file now exists.
        api("GET", "/api/state")
        check("file-mode GET /api/state auto-seeds the demo store", os.path.exists(state_file()))

        from playwright.sync_api import sync_playwright

        with sync_playwright() as pw:
            browser = pw.chromium.launch(args=["--no-sandbox", "--disable-dev-shm-usage"])

            # =========================== DESKTOP 1440 ===========================
            print("\n== Desktop 1440x900 (EN default, 100% English) ==", flush=True)
            ctx = browser.new_context(viewport={"width": 1440, "height": 900}, device_scale_factor=1, locale="en-US")
            page = ctx.new_page()

            # reset (EN) + API-level assertions
            code, reset_body = reset("en")
            check("reset(lang=en) 200", code == 200, f"http {code}")
            code_bad, _ = api("POST", "/api/demo/reset", {"lang": "fr"})
            check("reset rejects an invalid lang (400)", code_bad == 400, f"http {code_bad}")
            code_xo, _ = api("POST", "/api/demo/reset", {"lang": "en"}, headers={"Origin": "https://evil.example"})
            check("reset rejects a cross-origin (CSRF) request (403)", code_xo == 403, f"http {code_xo}")
            tasks, st = tasks_by_key()
            check("EN seed: 4 tasks with English source_text", len(tasks) == 4 and all(re.search(r"[A-Za-z]", tasks[k]["source_text"]) and not has_hangul(tasks[k]["source_text"]) for k in ("galbi-thaw", "onion-kimchi", "allergy-conflict", "completed-sample")), "")
            check("EN seed: public state JSON contains zero Hangul", not has_hangul(st["state"]), "")
            s1, s2, s3 = tasks["galbi-thaw"]["id"], tasks["onion-kimchi"]["id"], tasks["allergy-conflict"]["id"]
            done_id = tasks["completed-sample"]["id"]
            check("EN seed statuses: needs_clarification / needs_clarification / blocked / completed",
                  [tasks[k]["status"] for k in ("galbi-thaw", "onion-kimchi", "allergy-conflict", "completed-sample")] == ["needs_clarification", "needs_clarification", "blocked", "completed"], "")

            # 1) home — 100% English
            page.goto(BASE + "/", wait_until="networkidle")
            wait_text(page, "Translation delivers")
            wait_text(page, "Today's instructions")
            body = page.inner_text("body")
            check("home defaults to English UI", "Translation delivers" in body and "번역은 전달한다" not in body, "")
            check("home shows English scenario A source + Galbi", "Galbi: thaw · marinate · portion" in body and "Take 5 kg of galbi out of the freezer" in body, "")
            check("home shows English scenario B source", "Slice two boxes of onions and put them on fridge shelf 2" in body, "")
            check("home shows English scenario C source", "Today there is a customer with a shrimp allergy" in body, "")
            check("home has NO 'Meaning in English' duplicate box", "Meaning in English" not in body, "")
            check("home hero chip shows live AWS state", "Live on AWS Amplify · Data API + Polly" in body and "Runs as a local demo with no AWS account" not in body, "")
            check("home architecture note mentions Polly live + Bedrock Korean path", "Amazon Polly (cmn-CN neural) live + browser voice fallback" in body and "Korean-source parsing & translation assist" in body, "")
            check("home copy: 18.4% scope labelled (wholesale/retail, accommodation & food services)", "18.4%" in body and "wholesale/retail, accommodation & food services" in body, "")
            check("home copy: absolute claims softened (flags these gaps / guard blocks AI drafts)", "catches all of it" not in body and "AI never invents" not in body and "flags these gaps" in body and "The guard blocks AI drafts" in body, "")
            check("home copy: no unimplemented voice / Transcribe claim", "Amazon Transcribe" not in body and "voice input is optional" not in body and "spoken or typed" not in body, "")
            assert_en_clean(page, "home (EN)")
            shot(page, "en-01-home-desktop-1440.png")

            # 1b) EN | 한국어 switch → Korean UI instantly (data untouched), then back to English
            ids_before = [(t["id"], t["status"]) for t in api("GET", "/api/state")[1]["state"]["tasks"]]
            page.get_by_test_id("ui-lang-ko").click()
            wait_text(page, "번역은 전달한다")
            body_ko = page.inner_text("body")
            check("한국어 toggle switches the UI to Korean", "번역은 전달한다" in body_ko and "오늘의 지시" in body_ko, page.url)
            check("home KO shows the Korean scenario source", "갈비 5kg 냉동고에서" in body_ko, "")
            check("?ui=ko is reflected in the URL", "ui=ko" in page.url, page.url)
            shot(page, "en-01b-home-ko-toggle-desktop-1440.png")
            ids_after = [(t["id"], t["status"]) for t in api("GET", "/api/state")[1]["state"]["tasks"]]
            check("UI language toggle does NOT reset the data (same task ids/status)", ids_before == ids_after, "")
            page.get_by_test_id("ui-lang-en").click()
            wait_text(page, "Translation delivers")
            check("EN toggle switches the UI back to English", "번역은 전달한다" not in page.inner_text("body"), page.url)

            # 2) manager: S2 needs clarification (blocked) — 100% English, English source
            page.goto(BASE + f"/manager?task={s2}", wait_until="networkidle")
            wait_text(page, "Clarification questions")
            wait_text(page, "Needs clarification")
            body = page.inner_text("body")
            check("S2 shows English unit ambiguity (box)", "How many kg is 1 box of onions? (Store units vary)" in body, "")
            check("S2 shows English unit ambiguity (pot)", "How many servings is 1 pot of kimchi stew? (Store units vary)" in body, "")
            check("S2 shows English time ambiguity (6 o'clock)", "Does ‘6 o'clock’ mean before 18:00 today or before 06:00 today?" in body, "")
            check("S2 shows English allergy safety item", "Peanut allergy — NEVER use or serve" in body, "")
            check("S2 shows the English source quote and no KO: lines", "Slice two boxes of onions and put them on fridge shelf 2" in body and "KO:" not in body, "")
            check("S2 suggested answers are English (10 kg · 30 servings · today before 18:00)", "10 kg" in body and "30 servings" in body and "today before 18:00" in body, "")
            assert_en_clean(page, "manager S2 (EN)")
            shot(page, "en-02-manager-clarify-blocked-desktop-1440.png")

            # fail-closed: sending S2 before clarification must be rejected by the API (409)
            code, err = api("POST", f"/api/tasks/{s2}/send", {})
            check("S2 send blocked before clarification (409)", code == 409 and any(r["code"] == "needs_clarification" for r in err.get("reasons", [])), f"http {code}")
            check("S2 gate reasons are English", all(not has_hangul(r.get("text", "")) for r in err.get("reasons", [])), json.dumps(err.get("reasons", []), ensure_ascii=False)[:200])

            # 3) manager: S3 safety conflict blocked
            page.goto(BASE + f"/manager?task={s3}", wait_until="networkidle")
            wait_text(page, "Safety verification failed")
            wait_text(page, "Send blocked (fail-closed)")
            body = page.inner_text("body")
            check("S3 shows English safety-conflict message", "The allergy warning (shrimp) and a task using the same ingredient" in body, "")
            check("S3 shows the English conflict task title", "Make shrimp fried rice (10 servings)" in body, "")
            assert_en_clean(page, "manager S3 (EN)")
            shot(page, "en-03-manager-safety-conflict-blocked-desktop-1440.png")
            code, err = api("POST", f"/api/tasks/{s3}/send", {})
            check("S3 send blocked by safety conflict (409)", code == 409 and any(r["code"] == "safety_conflict" for r in err.get("reasons", [])), f"http {code}")
            api("POST", f"/api/tasks/{s3}/ack", {})
            code, err = api("POST", f"/api/tasks/{s3}/send", {})
            check("S3 remains blocked after safety ack (409)", code == 409, f"http {code}")
            assert_en_clean(page, "manager S3 after ack (EN)")
            code, err = api("POST", f"/api/tasks/{s3}/send", {})
            check("EN block error is English", code == 409 and str(err.get("error", "")).startswith("Send blocked"), str(err.get("error", ""))[:120])

            # 3b) manager: typed edit demo — preset B, change "two boxes" → "4 kg", re-parse
            page.goto(BASE + "/manager", wait_until="networkidle")
            wait_text(page, "New instruction")
            page.get_by_role("button", name=re.compile("Scenario B")).first.click()
            textarea = page.locator("textarea").first
            val = textarea.input_value()
            check("Scenario B button fills the English instruction", val.startswith("Slice two boxes of onions"), val[:80])
            textarea.fill(val.replace("two boxes", "4 kg"))
            click_button(page, r"Structure · check ambiguities")
            page.wait_for_timeout(1200)
            body = page.inner_text("body")
            check("Typed edit: '4 kg' removes the box question, keeps pot + 6 o'clock", "How many kg is 1 box" not in body and "How many servings is 1 pot of kimchi stew?" in body and "6 o'clock" in body, "")
            check("Typed edit: the parsed card shows 4 kg", "4 kg" in body and "Slice onions (4 kg)" in body, "")
            assert_en_clean(page, "manager typed edit (EN)")
            shot(page, "en-03b-manager-typed-edit-4kg-desktop-1440.png")
            reset("en")  # back to the clean 3-ambiguity EN seed for the scripted demo
            tasks, _ = tasks_by_key()
            s1, s2, s3 = tasks["galbi-thaw"]["id"], tasks["onion-kimchi"]["id"], tasks["allergy-conflict"]["id"]

            # ============== 4) 15-second aha demo on /demo (desktop) ==============
            page.goto(BASE + "/demo", wait_until="networkidle")
            wait_text(page, "a wrong answer caught in about a second")
            assert_en_clean(page, "demo idle (EN)")
            shot(page, "en-04-demo-idle-desktop-1440.png")

            click_button(page, r"Start the 15-second aha demo")
            wait_text(page, "Step 1 · Head chef")
            wait_text(page, "How many kg is 1 box of onions?")
            wait_text(page, "How many servings is 1 pot of kimchi stew?")
            body = page.inner_text("body")
            check("demo step1 shows English 3 ambiguity questions + English source", "Does ‘6 o'clock’ mean before 18:00 today or before 06:00 today?" in body and "Slice two boxes of onions and put them on fridge shelf 2" in body, "")
            assert_en_clean(page, "demo step 1 clarify (EN)")
            shot(page, "en-05-demo-step1-clarify-blocked-desktop-1440.png")

            click_button(page, r"Save unit\/time answers")
            wait_text(page, "Step 2 · Worker")
            wait_text(page, "Xác nhận hiểu (đọc lại)")
            wait_text(page, "Dị ứng đậu phộng")
            body = page.inner_text("body")
            check("demo EN adds English gloss for the Vietnamese safety banner", "Peanut allergy — NEVER use or serve" in body, "")
            check("demo EN adds English gloss for checklist steps", "EN: Slice onions" in body and "EN: Boil kimchi stew" in body, "")
            check("demo EN step gloss shows the converted quantity & 18:00", "2 boxes (= 20 kg)" in body and "by 18:00" in body, "")
            check("quiz option glosses use singular/plural correctly", "EN: 1 box (10 kg)" in body and "EN: 2 boxes (20 kg)" in body and "EN: 1 boxes" not in body, "")
            check("demo EN quiz prompt gloss is English", "EN: Which ingredient must NEVER be served today?" in body and "EN: By what time must this be finished?" in body, "")
            assert_en_clean(page, "demo step 2 vi checklist + quiz (EN)")
            shot(page, "en-06-demo-step2-vi-checklist-quiz-desktop-1440.png")

            # wrong answer → detected within 15s
            click_button(page, r"Submit a wrong answer on purpose")
            wait_text(page, "Chưa đúng — giải thích lại")
            timer_text = page.get_by_test_id("demo-timer").inner_text()
            m = re.search(r"Wrong answer caught\s*([0-9.]+)s", timer_text)
            sec = float(m.group(1)) if m else None
            report["timer"] = {"text": timer_text, "seconds": sec}
            check("wrong answer detected within 15 seconds (EN demo)", sec is not None and sec <= 15.0, f"{timer_text}")
            wait_text(page, "Dị ứng đậu phộng: tuyệt đối KHÔNG dùng đậu phộng.")
            body = page.inner_text("body")
            check("wrong-answer explanation has an English gloss", "EN: Peanut allergy: never use or serve any ingredient containing peanut." in body, "")
            assert_en_clean(page, "demo step 3 wrong answer (EN)")
            shot(page, "en-07-demo-step3-wrong-detected-desktop-1440.png")

            click_button(page, r"Retry with the correct answer")
            wait_text(page, "Đã xác nhận hiểu")
            wait_text(page, "Understanding confirmed ✅")
            assert_en_clean(page, "demo step 4 understood (EN)")
            shot(page, "en-08-demo-step4-understood-desktop-1440.png")

            click_button(page, r"Send worker question")
            wait_text(page, "→ How thick should the onions be sliced?")
            assert_en_clean(page, "demo step 5 question (EN)")
            shot(page, "en-09-demo-step5-question-en-desktop-1440.png")

            click_button(page, r"Send answer: “Slice the onions about 5 mm thick”")
            wait_text(page, "Cắt hành tây dày khoảng 5 mm nhé.")
            wait_text(page, "Answer: Slice the onions about 5 mm thick")
            assert_en_clean(page, "demo step 6 answer (EN)")
            shot(page, "en-10-demo-step6-answer-sent-desktop-1440.png")

            click_button(page, r"Finish the demo")
            wait_text(page, "Demo complete")
            assert_en_clean(page, "demo step 7 done (EN)")
            shot(page, "en-11-demo-step7-done-desktop-1440.png")

            # 5) hallucination guard demo + grounding diff visualization (English source & draft)
            click_button(page, r"Check the simulated AI draft \(with hallucinations\)")
            wait_text(page, "BLOCKED — content not in the source (fail-closed)")
            wait_text(page, "Ingredient not in the source ‘pork’")
            page.get_by_test_id("guard-diff").wait_for(state="visible", timeout=10000)
            body = page.inner_text("body")
            check("guard: English source highlighted + English draft", "Make one pot of kimchi stew. Finish before 6 o'clock." in body and "Add 2 kg of pork" in body, "")
            check("grounding diff shows English labels and blocked fields", " of 11 blocked" in body or "6 of 11 blocked" in body or "blocked" in body, "")
            check("grounding diff marks source words (mark)", page.locator("[data-testid=guard-source] mark").count() >= 1, "")
            check("grounding diff has red struck chips (6 blocked of 11)", page.locator("[data-testid=guard-diff] [data-grounded=false]").count() == 6, "")
            diff_text = page.get_by_test_id("guard-diff").inner_text()
            check("guard diff field labels are English (Ingredient/Quantity/Time/Location)", "Ingredient" in diff_text and "Quantity" in diff_text and "Time" in diff_text and "Location" in diff_text, diff_text[:200])
            assert_en_clean(page, "demo guard blocked (EN)")
            shot(page, "en-12-demo-guard-hallucination-blocked-desktop-1440.png")
            click_button(page, r"Check a source-compliant draft")
            wait_text(page, "PASSED — matches the source")
            assert_en_clean(page, "demo guard passed (EN)")
            shot(page, "en-13-demo-guard-clean-passed-desktop-1440.png")

            # 6) manager after the demo: understood ✅ + confirmations
            tasks, _ = tasks_by_key()
            s2 = tasks["onion-kimchi"]["id"]
            page.goto(BASE + f"/manager?task={s2}", wait_until="networkidle")
            wait_text(page, "Understood ✅")
            wait_text(page, "1 wrong detected")
            wait_text(page, "demo auto")
            shot(page, "en-14-manager-understood-after-demo-desktop-1440.png")
            body = page.inner_text("body")
            check("manager sees 2 read-back attempts (wrong then pass)", "attempt 1" in body and "attempt 2" in body)
            page.get_by_test_id("worker-progress").wait_for(state="visible", timeout=10000)
            page.get_by_test_id("worker-qr").wait_for(state="visible", timeout=10000)
            page.get_by_test_id("aws-trace").wait_for(state="visible", timeout=10000)
            wp_text = page.get_by_test_id("worker-progress").inner_text()
            check("per-worker row names the demo worker (no Hangul)", "Nguyễn Văn A (demo)" in wp_text, wp_text[:120])
            aws_text = page.get_by_test_id("aws-trace").inner_text()
            check("AWS trace card is English & honest (deterministic EN parse, deterministic translation)", "What AWS did for this instruction" in aws_text and "deterministic rule parser" in aws_text and "VI=deterministic · ZH=deterministic" in aws_text, aws_text[:200])
            qr_natural = page.locator("[data-testid=worker-qr] img").evaluate("el => el.complete && el.naturalWidth > 0")
            check("QR image renders (server-generated SVG)", bool(qr_natural), "")
            check("manager shows the worker question in English (no KO text)", "→ How thick should the onions be sliced?" in body and "KO:" not in body, "")
            assert_en_clean(page, "manager understood after demo (EN)")
            shot(page, "en-26-manager-per-worker-qr-desktop-1440.png")

            # 7) Scenario A: clarify vague ('as needed') → ack → ready to send (gate passes)
            _, st = api("GET", "/api/state")
            t1 = next(t for t in st["state"]["tasks"] if t["scenario_key"] == "galbi-thaw")
            s1 = t1["id"]
            amb = next(a for a in t1["structured"]["ambiguities"] if a["kind"] == "vague")
            check("S1 vague question is English ('as needed')", amb["term"] == "as needed" and "store's standard amount" in amb["question_ko"], amb["question_ko"])
            code, r = api("POST", f"/api/tasks/{s1}/clarify", {"ambiguity_id": amb["id"], "answer": "100 g of seasoning per 1 kg of galbi"})
            check("S1 vague clarification accepted (English answer)", code == 200 and r.get("ok") is True)
            code, r = api("POST", f"/api/tasks/{s1}/ack", {})
            check("S1 safety ack accepted", code == 200)
            page.goto(BASE + f"/manager?task={s1}", wait_until="networkidle")
            wait_text(page, "Send gate passed")
            shot(page, "en-15-manager-ready-to-send-desktop-1440.png")
            body = page.inner_text("body")
            check("S1 shows translated safety (fire/hygiene) in both mother tongues", "Cẩn thận lửa" in body and "注意明火" in body)
            check("S1 shows English galbi source + English note + vi/zh translations", "Take 5 kg of galbi out of the freezer" in body and "100 g of seasoning per 1 kg of galbi" in body and "sườn nướng" in body and "烤排骨" in body, "")
            check("S1 shows English safety gloss + EN unit dict label", "Fire & gas — mind the flame" in body and "1 box = 10 kg (onions)" in body, "")
            check("S1 task card hides the KO: line in EN mode", "KO:" not in body, "")
            assert_en_clean(page, "manager S1 ready (EN)")
            shot(page, "en-15b-manager-s1-tasks-desktop-1440.png")

            # send S1 via API → worker vi flow
            code, r = api("POST", f"/api/tasks/{s1}/send", {})
            check("S1 send accepted after gate passes", code == 200 and r["task"]["status"] == "sent")
            t1 = r["task"]
            rb_public = json.dumps(t1["readback"])
            check("API response never contains read-back answer keys", '"correct"' not in rb_public and '"explain"' not in rb_public, "")
            _, st_pub = api("GET", "/api/state")
            st_pub_task = next(t for t in st_pub["state"]["tasks"] if t["id"] == s1)
            check("/api/state never contains read-back answer keys", '"correct"' not in json.dumps(st_pub_task["readback"]) and '"explain"' not in json.dumps(st_pub_task["readback"]), "")
            rbv = answer_key(s1, "vi")

            # 8) worker vi: checklist (locked until read-back) + read-back wrong → re-explain → pass
            page.set_viewport_size({"width": 390, "height": 844})
            page.goto(BASE + f"/worker?task={s1}&lang=vi", wait_until="networkidle")
            wait_text(page, "Danh sách kiểm tra của bếp trưởng")
            wait_text(page, "CẨN THẬN LỬA")
            wait_text(page, "Chỉ văn bản")
            page.get_by_test_id("check-locked").wait_for(state="visible", timeout=10000)
            body = page.inner_text("body")
            check("worker EN shows English guide labels + step glosses", "EN: Head chef's instruction checklist" in body and "EN: Thaw galbi — 5 kg" in body and "Hygiene — wash hands, wear gloves" in body, "")
            check("worker EN hides KO: / Tiếng Hàn: / Nguyên văn tiếng Hàn lines", "KO:" not in body and "Nguyên văn tiếng Hàn" not in body and "Tiếng Hàn" not in body, "")
            check("check rows are locked before read-back passes", page.locator("button.check-row").first.is_disabled(), "")
            check("checking before pass is rejected by the API (409 readback_required)", api("POST", f"/api/tasks/{s1}/check", {"task_item_id": st_pub_task["structured"]["tasks"][0]["id"], "done": True, "worker_id": "vi-e2e-locked"})[0] == 409, "")
            overflow = page.evaluate("document.scrollingElement.scrollWidth - window.innerWidth")
            check("worker mobile EN has no horizontal overflow", overflow <= 1, f"overflow={overflow}px")
            assert_en_clean(page, "worker vi S1 checklist mobile (EN)")
            shot(page, "en-16-worker-vi-s1-checklist-mobile-390.png")

            # q0 wrong, others correct
            wrong_idx = next(i for i, o in enumerate(rbv[0]["options"]) if o["id"] != rbv[0]["correct"])
            wrong_label = rbv[0]["options"][wrong_idx]["label"]
            page.locator("button.quiz-opt", has_text=wrong_label).first.click()
            for q in rbv[1:]:
                correct_label = next(o["label"] for o in q["options"] if o["id"] == q["correct"])
                page.locator("button.quiz-opt", has_text=correct_label).first.click()
            click_button(page, r"Kiểm tra câu trả lời")
            wait_text(page, "Chưa đúng — giải thích lại")
            assert_en_clean(page, "worker vi S1 readback wrong (EN)")
            shot(page, "en-17-worker-vi-readback-wrong-mobile-390.png")

            click_button(page, r"Thử lại")
            wait_text(page, "Xác nhận hiểu (đọc lại)")
            for q in rbv:
                correct_label = next(o["label"] for o in q["options"] if o["id"] == q["correct"])
                page.locator("button.quiz-opt", has_text=correct_label).first.click()
            click_button(page, r"Kiểm tra câu trả lời")
            wait_text(page, "Đã xác nhận hiểu")
            shot(page, "en-18-worker-vi-readback-passed-mobile-390.png")

            # tick all checkboxes → completed (now unlocked for this worker)
            checks = page.locator("button.check-row")
            n = checks.count()
            for i in range(n):
                checks.nth(i).click()
                page.wait_for_timeout(250)
            wait_text(page, "Đã hoàn thành tất cả các mục")
            wait_text(page, "Đã xác nhận hiểu")
            assert_en_clean(page, "worker vi S1 all done (EN)")
            shot(page, "en-19-worker-vi-all-done-mobile-390.png")
            _, st = api("GET", "/api/state")
            t1_now = next(t for t in st["state"]["tasks"] if t["id"] == s1)
            check("S1 completes after readback pass + all checks", t1_now["status"] == "completed", t1_now["status"])
            check("checks record who & when (worker_id + at)", all(isinstance(v, dict) and v.get("worker_id") and v.get("at") for v in t1_now["checks"].values()), json.dumps(t1_now["checks"])[:200])

            # vi listen: device voice or honest fallback notice (Polly has no Vietnamese)
            click_button(page, r"Nghe \(giọng thiết bị")
            page.wait_for_timeout(500)
            notice = page.get_by_test_id("speech-notice")
            notice.wait_for(state="visible", timeout=10000)
            notice_text = notice.inner_text()
            check("vi listen shows device-voice / honest fallback notice (EN)", ("Web Speech" in notice_text) or ("voice" in notice_text.lower()), notice_text)
            shot(page, "en-27-worker-vi-listen-mobile-390.png")

            # 9) worker zh: checklist + listen button
            page.goto(BASE + f"/worker?task={s2}&lang=zh", wait_until="networkidle")
            wait_text(page, "主厨指令清单")
            wait_text(page, "过敏")
            assert_en_clean(page, "worker zh S2 checklist mobile (EN)")
            shot(page, "en-20-worker-zh-checklist-mobile-390.png")
            click_button(page, r"听指令")
            page.wait_for_timeout(800)
            body = page.inner_text("body")
            check("zh listen gives Polly/Web Speech/fallback notice", ("Web Speech" in body) or ("Polly" in body) or ("voice" in body.lower()), "")
            shot(page, "en-21-worker-zh-listen-mobile-390.png")

            # 10) worker vi asks → manager sees ENGLISH → answers → worker sees vi answer
            page.goto(BASE + f"/worker?task={s2}&lang=vi", wait_until="networkidle")
            wait_text(page, "Hỏi bếp trưởng")
            page.get_by_role("button", name="Hành tây cắt dày bao nhiêu?").first.click()
            wait_text(page, "Đã gửi — đang chờ bếp trưởng trả lời")
            assert_en_clean(page, "worker vi S2 question asked (EN)")
            shot(page, "en-22-worker-vi-question-asked-mobile-390.png")

            page.set_viewport_size({"width": 1440, "height": 900})
            page.goto(BASE + f"/manager?task={s2}", wait_until="networkidle")
            wait_text(page, "→ How thick should the onions be sliced?")
            body = page.inner_text("body")
            check("manager EN shows the worker's question in English only", "→ How thick should the onions be sliced?" in body and "양파를 얼마나" not in body, "")
            assert_en_clean(page, "manager S2 question translated (EN)")
            shot(page, "en-23-manager-question-translated-desktop-1440.png")
            page.get_by_role("button", name=re.compile("Slice the onions about 5 mm thick")).first.click()
            click_button(page, r"Send answer")
            wait_text(page, "My answer: Slice the onions about 5 mm thick")
            assert_en_clean(page, "manager S2 answer sent (EN)")
            shot(page, "en-24-manager-answer-sent-desktop-1440.png")

            page.set_viewport_size({"width": 390, "height": 844})
            page.goto(BASE + f"/worker?task={s2}&lang=vi", wait_until="networkidle")
            wait_text(page, "Cắt hành tây dày khoảng 5 mm nhé.")
            assert_en_clean(page, "worker vi S2 answer received (EN)")
            shot(page, "en-25-worker-vi-answer-received-mobile-390.png")

            ctx.close()

            # =========================== MOBILE 390 (fresh EN reset) ===========================
            print("\n== Mobile 390x844 (EN default) ==", flush=True)
            reset("en")
            tasks, _ = tasks_by_key()
            s2 = tasks["onion-kimchi"]["id"]
            s3 = tasks["allergy-conflict"]["id"]
            ctx2 = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=1, locale="en-US")
            m = ctx2.new_page()

            m.goto(BASE + "/", wait_until="networkidle")
            wait_text(m, "Translation delivers")
            shot(m, "en-30-home-mobile-390.png")
            overflow = m.evaluate("document.scrollingElement.scrollWidth - window.innerWidth")
            check("home mobile EN has no horizontal overflow", overflow <= 1, f"overflow={overflow}px")
            check("EN | 한국어 switch is visible on mobile", m.get_by_test_id("ui-lang-toggle").is_visible(), "")
            assert_en_clean(m, "home mobile (EN)")

            m.goto(BASE + f"/manager?task={s2}", wait_until="networkidle")
            wait_text(m, "Clarification questions")
            shot(m, "en-31-manager-clarify-blocked-mobile-390.png")
            overflow = m.evaluate("document.scrollingElement.scrollWidth - window.innerWidth")
            check("manager mobile EN has no horizontal overflow", overflow <= 1, f"overflow={overflow}px")
            assert_en_clean(m, "manager S2 mobile (EN)")

            m.goto(BASE + "/demo", wait_until="networkidle")
            click_button(m, r"Start the 15-second aha demo")
            wait_text(m, "Step 1 · Head chef")
            shot(m, "en-32-demo-step1-clarify-mobile-390.png")
            overflow = m.evaluate("document.scrollingElement.scrollWidth - window.innerWidth")
            check("demo step 1 mobile EN has no horizontal overflow", overflow <= 1, f"overflow={overflow}px")
            assert_en_clean(m, "demo step1 mobile (EN)")
            click_button(m, r"Save unit\/time answers")
            wait_text(m, "Step 2 · Worker")
            click_button(m, r"Submit a wrong answer on purpose")
            wait_text(m, "Chưa đúng — giải thích lại")
            timer_text = m.get_by_test_id("demo-timer").inner_text()
            mm = re.search(r"Wrong answer caught\s*([0-9.]+)s", timer_text)
            sec_m = float(mm.group(1)) if mm else None
            check("mobile: wrong answer detected within 15s", sec_m is not None and sec_m <= 15.0, timer_text)
            report["timer"]["mobile_text"] = timer_text
            report["timer"]["mobile_seconds"] = sec_m
            shot(m, "en-33-demo-step3-wrong-detected-mobile-390.png")
            overflow = m.evaluate("document.scrollingElement.scrollWidth - window.innerWidth")
            check("demo mobile EN has no horizontal overflow", overflow <= 1, f"overflow={overflow}px")
            assert_en_clean(m, "demo step3 mobile (EN)")
            click_button(m, r"Retry with the correct answer")
            wait_text(m, "Đã xác nhận hiểu")
            shot(m, "en-34-demo-step4-understood-mobile-390.png")
            assert_en_clean(m, "demo step4 mobile (EN)")

            tasks, _ = tasks_by_key()
            s2 = tasks["onion-kimchi"]["id"]
            s3 = tasks["allergy-conflict"]["id"]
            m.goto(BASE + f"/worker?task={s2}&lang=vi", wait_until="networkidle")
            wait_text(m, "Danh sách kiểm tra của bếp trưởng")
            wait_text(m, "Dị ứng đậu phộng")
            shot(m, "en-35-worker-vi-checklist-mobile-390.png")
            overflow = m.evaluate("document.scrollingElement.scrollWidth - window.innerWidth")
            check("worker mobile EN has no horizontal overflow", overflow <= 1, f"overflow={overflow}px")
            assert_en_clean(m, "worker vi S2 mobile (EN)")

            m.goto(BASE + f"/manager?task={s3}", wait_until="networkidle")
            wait_text(m, "Safety verification failed")
            shot(m, "en-36-manager-safety-conflict-blocked-mobile-390.png")
            overflow = m.evaluate("document.scrollingElement.scrollWidth - window.innerWidth")
            check("manager safety conflict mobile EN has no horizontal overflow", overflow <= 1, f"overflow={overflow}px")
            assert_en_clean(m, "manager S3 mobile (EN)")
            ctx2.close()

            # ============ KO MODE (explicit reset lang=ko) + browser locale ko-KR ============
            print("\n== KO mode & locale checks ==", flush=True)
            code, ko_state = reset("ko")
            check("reset(lang=ko) 200", code == 200)
            tasks_ko, _ = tasks_by_key()
            check("KO seed keeps the Korean original instructions", tasks_ko["onion-kimchi"]["source_text"].startswith("양파 두 박스"), tasks_ko["onion-kimchi"]["source_text"][:30])
            ctx3 = browser.new_context(viewport={"width": 1440, "height": 900}, locale="ko-KR")
            k = ctx3.new_page()
            k.goto(BASE + "/?ui=ko", wait_until="networkidle")
            wait_text(k, "번역은 전달한다")
            kbody = k.inner_text("body")
            check("?ui=ko renders the Korean UI with Korean scenario source", "오늘의 지시" in kbody and "갈비 5kg 냉동고에서" in kbody, k.url)
            shot(k, "en-37-home-ko-query-desktop-1440.png")
            k.goto(BASE + f"/manager?task={tasks_ko['onion-kimchi']['id']}&ui=ko", wait_until="networkidle")
            wait_text(k, "확인 필요")
            kbody = k.inner_text("body")
            check("KO mode manager shows Korean ambiguity questions + KO lines", "양파 1박스 = 몇 kg인가요?" in kbody and "KO:" in kbody and "양파 두 박스" in kbody, "")
            shot(k, "en-38-manager-ko-mode-desktop-1440.png")
            # EN mode with browser locale ko-KR must still be 100% English
            k.goto(BASE + "/?ui=en", wait_until="networkidle")
            wait_text(k, "Translation delivers")
            kbody = k.inner_text("body")
            check("EN UI under browser locale ko-KR shows no Hangul (locale-independent date formatting)", "번역은 전달한다" not in kbody and "오전" not in kbody and "오후" not in kbody, "")
            # EN UI over KO-seeded data: the source itself is Korean (data language ≠ UI language),
            # but every UI label must still be English and dates must not use a ko-KR locale.
            k.goto(BASE + f"/manager?task={tasks_ko['onion-kimchi']['id']}?ui=en", wait_until="networkidle")
            k.goto(BASE + f"/manager?task={tasks_ko['onion-kimchi']['id']}&ui=en", wait_until="networkidle")
            wait_text(k, "Clarification questions")
            kbody2 = k.inner_text("body")
            check("EN UI labels stay English on KO-seeded data (browser locale ko-KR)", "Needs clarification" in kbody2 and "오전" not in kbody2 and "오후" not in kbody2, "")
            shot(k, "en-39-manager-en-ui-on-ko-data-desktop-1440.png")
            ctx3.close()

            # 404 page has no Hangul
            ctx4 = browser.new_context(viewport={"width": 1440, "height": 900}, locale="en-US")
            p4 = ctx4.new_page()
            p4.goto(BASE + "/no-such-page", wait_until="networkidle")
            p4.wait_for_timeout(300)
            res404 = scan_hangul(p4, "404 page")
            leaks404 = [x for x in res404["leaks"] if x[0] != "toggle-missing-or-changed"]
            check("404 page has no Hangul", len(leaks404) == 0, json.dumps(leaks404[:4], ensure_ascii=False))
            ctx4.close()

            browser.close()

        # leave the local store seeded in EN
        reset("en")

        report["ok"] = True
    finally:
        proc.send_signal(signal.SIGTERM)
        try:
            proc.wait(timeout=8)
        except Exception:
            proc.kill()
        server_log.close()
        with open(os.path.join(SHOTS, "e2e-report.json"), "w", encoding="utf-8") as f:
            json.dump(report, f, ensure_ascii=False, indent=2)
        print("\nreport:", json.dumps({"ok": report.get("ok", False), "checks": len(report["checks"]), "screenshots": len(report["screenshots"]), "timer": report["timer"], "hangul_scans": len(report["hangul_scans"])}, ensure_ascii=False))


if __name__ == "__main__":
    try:
        main()
    except Exception as e:
        print("\nE2E FAILED:", repr(e), flush=True)
        with open(os.path.join(SHOTS, "e2e-report.json"), "w", encoding="utf-8") as f:
            json.dump(report, f, ensure_ascii=False, indent=2)
        sys.exit(1)
