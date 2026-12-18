#!/usr/bin/env python3
"""
KitchenBridge E2E + screenshot capture (EN default UI + 한국어 toggle).

Starts the production server (`next start`) on a free port, drives the real UI
with Playwright at 1440x900 (desktop) and 390x844 (mobile), verifies the
English-default fail-closed behaviour end to end plus the `EN | 한국어` switch,
and writes screenshots into `projects/kitchenbridge/screenshots/`.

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
report = {"base": BASE, "ui_lang": "en", "screenshots": [], "checks": [], "timer": {}}


def check(name: str, cond: bool, detail: str = ""):
    report["checks"].append({"name": name, "ok": bool(cond), "detail": detail})
    print(("  PASS " if cond else "  FAIL ") + name + (f" — {detail}" if detail else ""), flush=True)
    if not cond:
        raise AssertionError(f"{name}: {detail}")


def api(method: str, path: str, body=None):
    data = None if body is None else json.dumps(body).encode("utf-8")
    req = urllib.request.Request(BASE + path, data=data, method=method, headers={"Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            return r.status, json.loads(r.read().decode("utf-8"))
    except urllib.error.HTTPError as e:
        try:
            return e.code, json.loads(e.read().decode("utf-8"))
        except Exception:
            return e.code, {}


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
    # sticky headers get painted mid-page in full-page captures if the page is scrolled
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
        # First /api/state GET (file mode) is the demo auto-seed → the file now exists.
        api("GET", "/api/state")
        check("file-mode GET /api/state auto-seeds the demo store", os.path.exists(state_file()))

        from playwright.sync_api import sync_playwright

        with sync_playwright() as pw:
            browser = pw.chromium.launch(args=["--no-sandbox", "--disable-dev-shm-usage"])

            # =========================== DESKTOP 1440 ===========================
            print("\n== Desktop 1440x900 (EN default) ==", flush=True)
            ctx = browser.new_context(viewport={"width": 1440, "height": 900}, device_scale_factor=1)
            page = ctx.new_page()

            # reset + initial assertions via API
            code, reset = api("POST", "/api/demo/reset")
            check("reset 200", code == 200)
            tasks, _ = tasks_by_key()
            s1, s2, s3 = tasks["galbi-thaw"]["id"], tasks["onion-kimchi"]["id"], tasks["allergy-conflict"]["id"]
            done_id = tasks["completed-sample"]["id"]

            # 1) home — English by default
            page.goto(BASE + "/", wait_until="networkidle")
            wait_text(page, "Translation delivers")
            wait_text(page, "Today's instructions")
            wait_text(page, "Meaning in English")
            body = page.inner_text("body")
            check("home defaults to English UI", "Translation delivers" in body and "번역은 전달한다" not in body, "")
            check("home scenario A shows Galbi (갈비) in EN, old menu gone", "Galbi: thaw · marinate · portion" in body and "갈비 5kg 냉동고에서" in body and ("뼈" + "구이") not in body, "")
            check("home nav is English", "15s Demo" in body and "Head chef" in body, "")
            shot(page, "en-01-home-desktop-1440.png")

            # 1b) EN | 한국어 switch → Korean UI instantly, then back to English
            page.get_by_test_id("ui-lang-ko").click()
            wait_text(page, "번역은 전달한다")
            body_ko = page.inner_text("body")
            check("한국어 toggle switches the UI to Korean", "번역은 전달한다" in body_ko and "오늘의 지시" in body_ko, page.url)
            check("?ui=ko is reflected in the URL", "ui=ko" in page.url, page.url)
            shot(page, "en-01b-home-ko-toggle-desktop-1440.png")
            page.get_by_test_id("ui-lang-en").click()
            wait_text(page, "Translation delivers")
            check("EN toggle switches the UI back to English", "번역은 전달한다" not in page.inner_text("body"), page.url)

            # 2) manager: S2 needs clarification (blocked) — English UI + Korean source
            page.goto(BASE + f"/manager?task={s2}", wait_until="networkidle")
            wait_text(page, "Clarification questions")
            wait_text(page, "Needs clarification")
            shot(page, "en-02-manager-clarify-blocked-desktop-1440.png")
            body = page.inner_text("body")
            check("S2 shows English unit ambiguity question", "How many kg is 1 box (박스) of onion? (Store units vary)" in body, "")
            check("S2 shows English time ambiguity question", "18:00 today" in body, "")
            check("S2 shows English allergy safety item", "Peanut allergy — NEVER use or serve" in body, "")
            check("S2 keeps the Korean source text and KO lines", "양파 두 박스 썰어서" in body and "KO:" in body, "")

            # fail-closed: sending S2 before clarification must be rejected by the API (409)
            code, err = api("POST", f"/api/tasks/{s2}/send", {})
            check("S2 send blocked before clarification (409)", code == 409 and any(r["code"] == "needs_clarification" for r in err.get("reasons", [])), f"http {code}")

            # 3) manager: S3 safety conflict blocked
            page.goto(BASE + f"/manager?task={s3}", wait_until="networkidle")
            wait_text(page, "Safety verification failed")
            wait_text(page, "Send blocked (fail-closed)")
            body = page.inner_text("body")
            check(
                "S3 shows English safety-conflict message",
                "The allergy warning (shrimp) and a task using the same ingredient" in body,
                "",
            )
            shot(page, "en-03-manager-safety-conflict-blocked-desktop-1440.png")
            code, err = api("POST", f"/api/tasks/{s3}/send", {})
            check("S3 send blocked by safety conflict (409)", code == 409 and any(r["code"] == "safety_conflict" for r in err.get("reasons", [])), f"http {code}")
            # even after ack, still blocked
            api("POST", f"/api/tasks/{s3}/ack", {})
            code, err = api("POST", f"/api/tasks/{s3}/send", {})
            check("S3 remains blocked after safety ack (409)", code == 409, f"http {code}")

            # ============== 4) 15-second aha demo on /demo (desktop) ==============
            page.goto(BASE + "/demo", wait_until="networkidle")
            wait_text(page, "A wrong answer is caught in 15 seconds")
            shot(page, "en-04-demo-idle-desktop-1440.png")

            click_button(page, r"Start the 15-second aha demo")
            wait_text(page, "Step 1 · Head chef")
            wait_text(page, "How many kg is 1 box (박스) of onion?")
            wait_text(page, "How many servings is 1 pot (솥) of kimchi stew?")
            shot(page, "en-05-demo-step1-clarify-blocked-desktop-1440.png")

            click_button(page, r"Save unit\/time answers")
            wait_text(page, "Step 2 · Worker")
            wait_text(page, "Xác nhận hiểu (đọc lại)")
            wait_text(page, "Dị ứng đậu phộng")
            body = page.inner_text("body")
            check("demo EN adds English gloss for the Vietnamese safety banner", "Peanut allergy — NEVER use or serve" in body, "")
            check("demo EN adds English gloss for checklist steps", "EN: Slice onion" in body and "EN: Boil kimchi stew" in body, "")
            check("quiz option glosses use singular/plural correctly", "EN: 1 box (10 kg)" in body and "EN: 2 boxes (20 kg)" in body and "EN: 1 boxes" not in body, "")
            shot(page, "en-06-demo-step2-vi-checklist-quiz-desktop-1440.png")

            # wrong answer → detected within 15s
            click_button(page, r"Submit a wrong answer on purpose")
            wait_text(page, "Chưa đúng — giải thích lại")
            timer_text = page.get_by_test_id("demo-timer").inner_text()
            m = re.search(r"Wrong answer caught\s*([0-9.]+)s", timer_text)
            sec = float(m.group(1)) if m else None
            report["timer"] = {"text": timer_text, "seconds": sec}
            check("wrong answer detected within 15 seconds", sec is not None and sec <= 15.0, f"{timer_text}")
            wait_text(page, "Dị ứng đậu phộng: tuyệt đối KHÔNG dùng đậu phộng.")
            body = page.inner_text("body")
            check("wrong-answer explanation has an English gloss", "EN: Peanut allergy: never use or serve" in body, "")
            shot(page, "en-07-demo-step3-wrong-detected-desktop-1440.png")

            click_button(page, r"Retry with the correct answer")
            wait_text(page, "Đã xác nhận hiểu")
            wait_text(page, "Understanding confirmed ✅")
            shot(page, "en-08-demo-step4-understood-desktop-1440.png")

            click_button(page, r"Send worker question")
            wait_text(page, "→ 양파를 얼마나 굵게 썰어요?")
            wait_text(page, "How thick should the onions be sliced?")
            shot(page, "en-09-demo-step5-question-ko-desktop-1440.png")

            click_button(page, r"Send answer: “양파는 5mm")
            wait_text(page, "Cắt hành tây dày khoảng 5 mm nhé.")
            shot(page, "en-10-demo-step6-answer-sent-desktop-1440.png")

            click_button(page, r"Finish the demo")
            wait_text(page, "Demo complete")
            shot(page, "en-11-demo-step7-done-desktop-1440.png")

            # 5) hallucination guard demo + grounding diff visualization
            click_button(page, r"Check the mock AI draft \(with hallucinations\)")
            wait_text(page, "BLOCKED — content not in the source (fail-closed)")
            wait_text(page, "Ingredient not in the source ‘pork’")
            page.get_by_test_id("guard-diff").wait_for(state="visible", timeout=10000)
            body = page.inner_text("body")
            check("grounding diff shows English labels and blocked fields", " of " in body and "blocked" in body and "pork" in body, "")
            check("grounding diff marks source words (mark)", page.locator("[data-testid=guard-source] mark").count() >= 1, "")
            check("grounding diff has red struck chips", page.locator("[data-testid=guard-diff] [data-grounded=false]").count() >= 3, "")
            diff_text = page.get_by_test_id("guard-diff").inner_text()
            check("guard diff field labels are English (Quantity/Time/Location)", "Ingredient" in diff_text and "Quantity" in diff_text and "Time" in diff_text, diff_text[:200])
            shot(page, "en-12-demo-guard-hallucination-blocked-desktop-1440.png")
            click_button(page, r"Check a source-compliant draft")
            wait_text(page, "PASSED — matches the source")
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
            # per-worker panel + QR + AWS trace
            page.get_by_test_id("worker-progress").wait_for(state="visible", timeout=10000)
            page.get_by_test_id("worker-qr").wait_for(state="visible", timeout=10000)
            page.get_by_test_id("aws-trace").wait_for(state="visible", timeout=10000)
            check("per-worker row names the demo worker", "Nguyễn Văn A" in page.get_by_test_id("worker-progress").inner_text(), "")
            check("AWS trace card is English", "What AWS did for this instruction" in page.get_by_test_id("aws-trace").inner_text(), "")
            qr_natural = page.locator("[data-testid=worker-qr] img").evaluate("el => el.complete && el.naturalWidth > 0")
            check("QR image renders (server-generated SVG)", bool(qr_natural), "")
            shot(page, "en-26-manager-per-worker-qr-desktop-1440.png")

            # 7) Scenario A: clarify vague → ack → ready to send (gate passes)
            _, st = api("GET", "/api/state")
            t1 = next(t for t in st["state"]["tasks"] if t["scenario_key"] == "galbi-thaw")
            s1 = t1["id"]
            amb = next(a for a in t1["structured"]["ambiguities"] if a["kind"] == "vague")
            code, r = api("POST", f"/api/tasks/{s1}/clarify", {"ambiguity_id": amb["id"], "answer": "갈비 1kg당 양념 100g"})
            check("S1 vague clarification accepted", code == 200 and r.get("ok") is True)
            code, r = api("POST", f"/api/tasks/{s1}/ack", {})
            check("S1 safety ack accepted", code == 200)
            page.goto(BASE + f"/manager?task={s1}", wait_until="networkidle")
            wait_text(page, "Send gate passed")
            shot(page, "en-15-manager-ready-to-send-desktop-1440.png")
            body = page.inner_text("body")
            check("S1 shows translated safety (fire/hygiene) in both languages", "Cẩn thận lửa" in body and "注意明火" in body)
            check("S1 shows Korean 갈비 source/answer (old menu gone) and English gloss", "갈비 5kg 냉동고에서" in body and "갈비 1kg당 양념 100g" in body and ("뼈" + "구이") not in body and "sườn nướng" in body and "烤排骨" in body, "")
            check("S1 shows English safety gloss + unit dict entry", "Fire & gas — mind the flame" in body and "1 box" in body, "")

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
            check("worker EN shows English guide labels + step glosses", "EN: Head chef's instruction checklist" in body and "EN: Thaw galbi" in body and "Hygiene — wash hands, wear gloves" in body, "")
            check("check rows are locked before read-back passes", page.locator("button.check-row").first.is_disabled(), "")
            check("checking before pass is rejected by the API (409 readback_required)", api("POST", f"/api/tasks/{s1}/check", {"task_item_id": st_pub_task["structured"]["tasks"][0]["id"], "done": True, "worker_id": "vi-e2e-locked"})[0] == 409, "")
            overflow = page.evaluate("document.scrollingElement.scrollWidth - window.innerWidth")
            check("worker mobile EN has no horizontal overflow", overflow <= 1, f"overflow={overflow}px")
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
            shot(page, "en-20-worker-zh-checklist-mobile-390.png")
            click_button(page, r"听指令")
            page.wait_for_timeout(800)
            body = page.inner_text("body")
            check("zh listen gives Polly/Web Speech/fallback notice", ("Web Speech" in body) or ("Polly" in body) or ("voice" in body.lower()), "")
            shot(page, "en-21-worker-zh-listen-mobile-390.png")

            # 10) worker vi asks → manager sees Korean → answers → worker sees vi answer
            page.goto(BASE + f"/worker?task={s2}&lang=vi", wait_until="networkidle")
            wait_text(page, "Hỏi bếp trưởng")
            page.get_by_role("button", name="Hành tây cắt dày bao nhiêu?").first.click()
            wait_text(page, "Đã gửi — đang chờ bếp trưởng trả lời")
            shot(page, "en-22-worker-vi-question-asked-mobile-390.png")

            page.set_viewport_size({"width": 1440, "height": 900})
            page.goto(BASE + f"/manager?task={s2}", wait_until="networkidle")
            wait_text(page, "→ 양파를 얼마나 굵게 썰어요?")
            wait_text(page, "How thick should the onions be sliced?")
            shot(page, "en-23-manager-question-translated-desktop-1440.png")
            page.get_by_role("button", name=re.compile("양파는 5mm 정도로 썰어 주세요")).first.click()
            click_button(page, r"Send answer")
            wait_text(page, "My answer: 양파는 5mm 정도로 썰어 주세요")
            shot(page, "en-24-manager-answer-sent-desktop-1440.png")

            page.set_viewport_size({"width": 390, "height": 844})
            page.goto(BASE + f"/worker?task={s2}&lang=vi", wait_until="networkidle")
            wait_text(page, "Cắt hành tây dày khoảng 5 mm nhé.")
            shot(page, "en-25-worker-vi-answer-received-mobile-390.png")

            ctx.close()

            # =========================== MOBILE 390 (fresh reset) ===========================
            print("\n== Mobile 390x844 (EN default) ==", flush=True)
            api("POST", "/api/demo/reset")
            tasks, _ = tasks_by_key()
            s2 = tasks["onion-kimchi"]["id"]
            s3 = tasks["allergy-conflict"]["id"]
            ctx2 = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=1)
            m = ctx2.new_page()

            m.goto(BASE + "/", wait_until="networkidle")
            wait_text(m, "Translation delivers")
            shot(m, "en-30-home-mobile-390.png")
            overflow = m.evaluate("document.scrollingElement.scrollWidth - window.innerWidth")
            check("home mobile EN has no horizontal overflow", overflow <= 1, f"overflow={overflow}px")
            check("EN | 한국어 switch is visible on mobile", m.get_by_test_id("ui-lang-toggle").is_visible(), "")

            m.goto(BASE + f"/manager?task={s2}", wait_until="networkidle")
            wait_text(m, "Clarification questions")
            shot(m, "en-31-manager-clarify-blocked-mobile-390.png")
            overflow = m.evaluate("document.scrollingElement.scrollWidth - window.innerWidth")
            check("manager mobile EN has no horizontal overflow", overflow <= 1, f"overflow={overflow}px")

            m.goto(BASE + "/demo", wait_until="networkidle")
            click_button(m, r"Start the 15-second aha demo")
            wait_text(m, "Step 1 · Head chef")
            shot(m, "en-32-demo-step1-clarify-mobile-390.png")
            overflow = m.evaluate("document.scrollingElement.scrollWidth - window.innerWidth")
            check("demo step 1 mobile EN has no horizontal overflow", overflow <= 1, f"overflow={overflow}px")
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
            click_button(m, r"Retry with the correct answer")
            wait_text(m, "Đã xác nhận hiểu")
            shot(m, "en-34-demo-step4-understood-mobile-390.png")

            tasks, _ = tasks_by_key()
            s2 = tasks["onion-kimchi"]["id"]
            s3 = tasks["allergy-conflict"]["id"]
            m.goto(BASE + f"/worker?task={s2}&lang=vi", wait_until="networkidle")
            wait_text(m, "Danh sách kiểm tra của bếp trưởng")
            wait_text(m, "Dị ứng đậu phộng")
            shot(m, "en-35-worker-vi-checklist-mobile-390.png")
            overflow = m.evaluate("document.scrollingElement.scrollWidth - window.innerWidth")
            check("worker mobile EN has no horizontal overflow", overflow <= 1, f"overflow={overflow}px")

            m.goto(BASE + f"/manager?task={s3}", wait_until="networkidle")
            wait_text(m, "Safety verification failed")
            shot(m, "en-36-manager-safety-conflict-blocked-mobile-390.png")
            overflow = m.evaluate("document.scrollingElement.scrollWidth - window.innerWidth")
            check("manager safety conflict mobile EN has no horizontal overflow", overflow <= 1, f"overflow={overflow}px")

            # 11) ?ui=ko query param forces Korean on a fresh page, cookie persists, EN toggle returns
            m.goto(BASE + "/?ui=ko", wait_until="networkidle")
            wait_text(m, "번역은 전달한다")
            check("?ui=ko query param renders the Korean UI", "오늘의 지시" in m.inner_text("body"), m.url)
            overflow = m.evaluate("document.scrollingElement.scrollWidth - window.innerWidth")
            check("home mobile KO has no horizontal overflow", overflow <= 1, f"overflow={overflow}px")
            shot(m, "en-37-home-ko-query-mobile-390.png")
            m.goto(BASE + "/", wait_until="networkidle")
            wait_text(m, "번역은 전달한다")
            check("cookie keeps the Korean choice on the next page load", "오늘의 지시" in m.inner_text("body"), "")
            m.get_by_test_id("ui-lang-en").click()
            wait_text(m, "Translation delivers")
            check("EN toggle returns to English and persists", "번역은 전달한다" not in m.inner_text("body"), m.url)

            ctx2.close()
            browser.close()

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
        print("\nreport:", json.dumps({"ok": report.get("ok", False), "checks": len(report["checks"]), "screenshots": len(report["screenshots"]), "timer": report["timer"]}, ensure_ascii=False))


if __name__ == "__main__":
    try:
        main()
    except Exception as e:
        print("\nE2E FAILED:", repr(e), flush=True)
        with open(os.path.join(PROJECT, "screenshots", "e2e-report.json"), "w", encoding="utf-8") as f:
            json.dump(report, f, ensure_ascii=False, indent=2)
        sys.exit(1)
