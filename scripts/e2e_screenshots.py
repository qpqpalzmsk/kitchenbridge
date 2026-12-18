#!/usr/bin/env python3
"""
KitchenBridge E2E + screenshot capture.

Starts the production server (`next start`) on a free port, drives the real UI
with Playwright at 1440x900 (desktop) and 390x844 (mobile), verifies the
fail-closed behaviour end to end, and writes screenshots into
`projects/kitchenbridge/screenshots/`.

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
report = {"base": BASE, "screenshots": [], "checks": [], "timer": {}}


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


def main():
    env = os.environ.copy()
    env["PATH"] = os.path.dirname(NODE_BIN) + ":" + env.get("PATH", "")
    env["NEXT_TELEMETRY_DISABLED"] = "1"
    server_log = open(os.path.join(PROJECT, ".data", "e2e-server.log"), "w")
    os.makedirs(os.path.join(PROJECT, ".data"), exist_ok=True)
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

        from playwright.sync_api import sync_playwright

        with sync_playwright() as pw:
            browser = pw.chromium.launch(args=["--no-sandbox", "--disable-dev-shm-usage"])

            # =========================== DESKTOP 1440 ===========================
            print("\n== Desktop 1440x900 ==", flush=True)
            ctx = browser.new_context(viewport={"width": 1440, "height": 900}, device_scale_factor=1)
            page = ctx.new_page()

            # reset + initial assertions via API
            code, reset = api("POST", "/api/demo/reset")
            check("reset 200", code == 200)
            tasks, _ = tasks_by_key()
            s1, s2, s3 = tasks["galbi-thaw"]["id"], tasks["onion-kimchi"]["id"], tasks["allergy-conflict"]["id"]
            done_id = tasks["completed-sample"]["id"]

            # 1) home
            page.goto(BASE + "/", wait_until="networkidle")
            wait_text(page, "번역은 전달한다")
            wait_text(page, "오늘의 지시")
            shot(page, "01-home-desktop-1440.png")

            # 2) manager: S2 needs clarification (blocked)
            page.goto(BASE + f"/manager?task={s2}", wait_until="networkidle")
            wait_text(page, "확인 필요 질문")
            wait_text(page, "확인 필요")
            shot(page, "02-manager-clarify-blocked-desktop-1440.png")
            body = page.inner_text("body")
            check("S2 shows unit ambiguity question", "양파 1박스 = 몇 kg인가요?" in body)
            check("S2 shows time ambiguity question", "18:00 전인가요" in body)
            check("S2 shows allergy safety item", "땅콩 알레르기" in body)

            # fail-closed: sending S2 before clarification must be rejected by the API (409)
            code, err = api("POST", f"/api/tasks/{s2}/send", {})
            check("S2 send blocked before clarification (409)", code == 409 and any(r["code"] == "needs_clarification" for r in err.get("reasons", [])), f"http {code}")

            # 3) manager: S3 safety conflict blocked
            page.goto(BASE + f"/manager?task={s3}", wait_until="networkidle")
            wait_text(page, "안전 검증 실패")
            wait_text(page, "발송 차단 (fail-closed)")
            shot(page, "03-manager-safety-conflict-blocked-desktop-1440.png")
            code, err = api("POST", f"/api/tasks/{s3}/send", {})
            check("S3 send blocked by safety conflict (409)", code == 409 and any(r["code"] == "safety_conflict" for r in err.get("reasons", [])), f"http {code}")
            # even after ack, still blocked
            api("POST", f"/api/tasks/{s3}/ack", {})
            code, err = api("POST", f"/api/tasks/{s3}/send", {})
            check("S3 remains blocked after safety ack (409)", code == 409, f"http {code}")

            # ============== 4) 15-second aha demo on /demo (desktop) ==============
            page.goto(BASE + "/demo", wait_until="networkidle")
            wait_text(page, "15초 아하 데모")
            shot(page, "04-demo-idle-desktop-1440.png")

            click_button(page, r"15초 아하 데모 시작")
            wait_text(page, "1단계 · 주방장")
            wait_text(page, "양파 1박스 = 몇 kg인가요?")
            shot(page, "05-demo-step1-clarify-blocked-desktop-1440.png")

            click_button(page, r"단위·시간 확인 저장")
            wait_text(page, "2단계 · 근로자")
            wait_text(page, "Xác nhận hiểu (đọc lại)")
            wait_text(page, "Dị ứng đậu phộng")
            shot(page, "06-demo-step2-vi-checklist-quiz-desktop-1440.png")

            # wrong answer → detected within 15s
            click_button(page, r"일부러 오답 누르기")
            wait_text(page, "Chưa đúng — giải thích lại")
            timer_text = page.get_by_test_id("demo-timer").inner_text()
            m = re.search(r"오답 감지\s*([0-9.]+)초", timer_text)
            sec = float(m.group(1)) if m else None
            report["timer"] = {"text": timer_text, "seconds": sec}
            check("wrong answer detected within 15 seconds", sec is not None and sec <= 15.0, f"{timer_text}")
            wait_text(page, "Dị ứng đậu phộng: tuyệt đối KHÔNG dùng đậu phộng.")
            shot(page, "07-demo-step3-wrong-detected-desktop-1440.png")

            click_button(page, r"정답으로 다시 확인")
            wait_text(page, "Đã xác nhận hiểu")
            wait_text(page, "이해 확인됨 ✅")
            shot(page, "08-demo-step4-understood-desktop-1440.png")

            click_button(page, r"근로자 질문 보내기")
            wait_text(page, "→ 양파를 얼마나 굵게 썰어요?")
            shot(page, "09-demo-step5-question-ko-desktop-1440.png")

            click_button(page, r"답변 보내기: “양파는 5mm")
            wait_text(page, "Cắt hành tây dày khoảng 5 mm nhé.")
            shot(page, "10-demo-step6-answer-sent-desktop-1440.png")

            click_button(page, r"데모 마무리")
            wait_text(page, "데모 완료")
            shot(page, "11-demo-step7-done-desktop-1440.png")

            # 5) hallucination guard demo
            click_button(page, r"모의 AI 초안\(환각 포함\) 검사")
            wait_text(page, "BLOCKED — 원문에 없는 내용(fail-closed)")
            wait_text(page, "원문에 없는 식재료 ‘돼지고기’")
            shot(page, "12-demo-guard-hallucination-blocked-desktop-1440.png")
            click_button(page, r"원문 준수 초안 검사")
            wait_text(page, "PASSED — 원문과 일치")
            shot(page, "13-demo-guard-clean-passed-desktop-1440.png")

            # 6) manager after the demo: understood ✅ + confirmations
            tasks, _ = tasks_by_key()
            s2 = tasks["onion-kimchi"]["id"]
            page.goto(BASE + f"/manager?task={s2}", wait_until="networkidle")
            wait_text(page, "이해 확인됨 ✅")
            wait_text(page, "오답 1개 감지")
            shot(page, "14-manager-understood-after-demo-desktop-1440.png")
            body = page.inner_text("body")
            check("manager sees 2 read-back attempts (wrong then pass)", "1차 시도" in body and "2차 시도" in body)

            # 7) Scenario A: clarify vague → ack → ready to send (gate passes)
            _, st = api("GET", "/api/state")
            t1 = next(t for t in st["state"]["tasks"] if t["scenario_key"] == "galbi-thaw")
            s1 = t1["id"]
            amb = next(a for a in t1["structured"]["ambiguities"] if a["kind"] == "vague")
            code, r = api("POST", f"/api/tasks/{s1}/clarify", {"ambiguity_id": amb["id"], "answer": "뼈구이 1kg당 양념 100g"})
            check("S1 vague clarification accepted", code == 200 and r.get("ok") is True)
            code, r = api("POST", f"/api/tasks/{s1}/ack", {})
            check("S1 safety ack accepted", code == 200)
            page.goto(BASE + f"/manager?task={s1}", wait_until="networkidle")
            wait_text(page, "발송 게이트 통과")
            shot(page, "15-manager-ready-to-send-desktop-1440.png")
            body = page.inner_text("body")
            check("S1 shows translated safety (fire/hygiene) in both languages", "Cẩn thận lửa" in body and "注意明火" in body)

            # send S1 via API → worker vi flow
            code, r = api("POST", f"/api/tasks/{s1}/send", {})
            check("S1 send accepted after gate passes", code == 200 and r["task"]["status"] == "sent")
            t1 = r["task"]
            rbv = t1["readback"]["vi"]

            # 8) worker vi: checklist + readback wrong → re-explain → pass
            page.set_viewport_size({"width": 390, "height": 844})
            page.goto(BASE + f"/worker?task={s1}&lang=vi", wait_until="networkidle")
            wait_text(page, "Danh sách kiểm tra của bếp trưởng")
            wait_text(page, "CẨN THẬN LỬA")
            wait_text(page, "Chỉ văn bản")
            shot(page, "16-worker-vi-s1-checklist-mobile-390.png")

            # q0 wrong, others correct
            wrong_idx = next(i for i, o in enumerate(rbv[0]["options"]) if o["id"] != rbv[0]["correct"])
            wrong_label = rbv[0]["options"][wrong_idx]["label"]
            page.locator("button.quiz-opt", has_text=wrong_label).first.click()
            for q in rbv[1:]:
                correct_label = next(o["label"] for o in q["options"] if o["id"] == q["correct"])
                page.locator("button.quiz-opt", has_text=correct_label).first.click()
            click_button(page, r"Kiểm tra câu trả lời")
            wait_text(page, "Chưa đúng — giải thích lại")
            shot(page, "17-worker-vi-readback-wrong-mobile-390.png")

            click_button(page, r"Thử lại")
            wait_text(page, "Xác nhận hiểu (đọc lại)")
            for q in rbv:
                correct_label = next(o["label"] for o in q["options"] if o["id"] == q["correct"])
                page.locator("button.quiz-opt", has_text=correct_label).first.click()
            click_button(page, r"Kiểm tra câu trả lời")
            wait_text(page, "Đã xác nhận hiểu")
            shot(page, "18-worker-vi-readback-passed-mobile-390.png")

            # tick all checkboxes → completed
            checks = page.locator("button.check-row")
            n = checks.count()
            for i in range(n):
                checks.nth(i).click()
                page.wait_for_timeout(250)
            wait_text(page, "Đã hoàn thành tất cả các mục")
            wait_text(page, "Đã xác nhận hiểu")
            shot(page, "19-worker-vi-all-done-mobile-390.png")
            _, st = api("GET", "/api/state")
            t1_now = next(t for t in st["state"]["tasks"] if t["id"] == s1)
            check("S1 completes after readback pass + all checks", t1_now["status"] == "completed", t1_now["status"])

            # 9) worker zh: checklist + listen button
            page.goto(BASE + f"/worker?task={s2}&lang=zh", wait_until="networkidle")
            wait_text(page, "主厨指令清单")
            wait_text(page, "过敏")
            shot(page, "20-worker-zh-checklist-mobile-390.png")
            click_button(page, r"听指令")
            page.wait_for_timeout(800)
            body = page.inner_text("body")
            check("zh listen gives Polly/Web Speech/fallback notice", ("Web Speech" in body) or ("Polly" in body) or ("此设备没有中文语音" in body), "")
            shot(page, "21-worker-zh-listen-mobile-390.png")

            # 10) worker vi asks → manager sees Korean → answers → worker sees vi answer
            page.goto(BASE + f"/worker?task={s2}&lang=vi", wait_until="networkidle")
            wait_text(page, "Hỏi bếp trưởng")
            page.get_by_role("button", name="Hành tây cắt dày bao nhiêu?").first.click()
            wait_text(page, "Đã gửi — đang chờ bếp trưởng trả lời")
            shot(page, "22-worker-vi-question-asked-mobile-390.png")

            page.set_viewport_size({"width": 1440, "height": 900})
            page.goto(BASE + f"/manager?task={s2}", wait_until="networkidle")
            wait_text(page, "→ 양파를 얼마나 굵게 썰어요?")
            shot(page, "23-manager-question-translated-desktop-1440.png")
            page.get_by_role("button", name="양파는 5mm 정도로 썰어 주세요").first.click()
            click_button(page, r"답변 보내기")
            wait_text(page, "내 답변: 양파는 5mm 정도로 썰어 주세요")
            shot(page, "24-manager-answer-sent-desktop-1440.png")

            page.set_viewport_size({"width": 390, "height": 844})
            page.goto(BASE + f"/worker?task={s2}&lang=vi", wait_until="networkidle")
            wait_text(page, "Cắt hành tây dày khoảng 5 mm nhé.")
            shot(page, "25-worker-vi-answer-received-mobile-390.png")

            ctx.close()

            # =========================== MOBILE 390 (fresh reset) ===========================
            print("\n== Mobile 390x844 ==", flush=True)
            api("POST", "/api/demo/reset")
            tasks, _ = tasks_by_key()
            s2 = tasks["onion-kimchi"]["id"]
            s3 = tasks["allergy-conflict"]["id"]
            ctx2 = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=1)
            m = ctx2.new_page()

            m.goto(BASE + "/", wait_until="networkidle")
            wait_text(m, "번역은 전달한다")
            shot(m, "30-home-mobile-390.png")
            # no horizontal overflow
            overflow = m.evaluate("document.scrollingElement.scrollWidth - window.innerWidth")
            check("home mobile has no horizontal overflow", overflow <= 1, f"overflow={overflow}px")

            m.goto(BASE + f"/manager?task={s2}", wait_until="networkidle")
            wait_text(m, "확인 필요 질문")
            shot(m, "31-manager-clarify-blocked-mobile-390.png")
            overflow = m.evaluate("document.scrollingElement.scrollWidth - window.innerWidth")
            check("manager mobile has no horizontal overflow", overflow <= 1, f"overflow={overflow}px")

            m.goto(BASE + "/demo", wait_until="networkidle")
            click_button(m, r"15초 아하 데모 시작")
            wait_text(m, "1단계 · 주방장")
            shot(m, "32-demo-step1-clarify-mobile-390.png")
            click_button(m, r"단위·시간 확인 저장")
            wait_text(m, "2단계 · 근로자")
            click_button(m, r"일부러 오답 누르기")
            wait_text(m, "Chưa đúng — giải thích lại")
            timer_text = m.get_by_test_id("demo-timer").inner_text()
            mm = re.search(r"오답 감지\s*([0-9.]+)초", timer_text)
            sec_m = float(mm.group(1)) if mm else None
            check("mobile: wrong answer detected within 15s", sec_m is not None and sec_m <= 15.0, timer_text)
            report["timer"]["mobile_text"] = timer_text
            report["timer"]["mobile_seconds"] = sec_m
            shot(m, "33-demo-step3-wrong-detected-mobile-390.png")
            overflow = m.evaluate("document.scrollingElement.scrollWidth - window.innerWidth")
            check("demo mobile has no horizontal overflow", overflow <= 1, f"overflow={overflow}px")
            click_button(m, r"정답으로 다시 확인")
            wait_text(m, "Đã xác nhận hiểu")
            shot(m, "34-demo-step4-understood-mobile-390.png")

            tasks, _ = tasks_by_key()
            s2 = tasks["onion-kimchi"]["id"]
            m.goto(BASE + f"/worker?task={s2}&lang=vi", wait_until="networkidle")
            wait_text(m, "Danh sách kiểm tra của bếp trưởng")
            wait_text(m, "Dị ứng đậu phộng")
            shot(m, "35-worker-vi-checklist-mobile-390.png")
            overflow = m.evaluate("document.scrollingElement.scrollWidth - window.innerWidth")
            check("worker mobile has no horizontal overflow", overflow <= 1, f"overflow={overflow}px")

            m.goto(BASE + f"/manager?task={s3}", wait_until="networkidle")
            wait_text(m, "안전 검증 실패")
            shot(m, "36-manager-safety-conflict-blocked-mobile-390.png")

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
