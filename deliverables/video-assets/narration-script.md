# KitchenBridge — English demo video narration script (v2 · 2026-12-19 · 100% English live mode, target < 3:00)

Voice: Charon · Segments are generated individually with the `speech` command so each can be placed at the moment its scene appears on screen.
v2 changes: typed-edit scene (c1c), English instruction in the demo (c2a), honest Bedrock wording (c5a, c6a), English on the chef's screen (c4a), CMO closing line (c6b).

## Chapter 1 — The handoff gap (Home)

**c1a**
A translated order was delivered — but was it understood? In a busy kitchen, two boxes can become two bags, and nobody lied. This is KitchenBridge, my entry for the AWS Amplify Your Ideas Competition, in workplace efficiency.

**c1b**
Three fictional scenarios: Galbi — thaw, marinate, portion; onions with a peanut allergy; and a shrimp-allergy conflict that fails closed. Everything you see is English — no Korean needed.

## Chapter 1b — A typed English instruction changes the result (/manager)

**c1c**
This works on a typed instruction too. I change "two boxes" to four kilograms, and parse it again. The box question disappears.

## Chapter 2 — The 15-second aha demo: the ambiguity gate (/demo)

**c2a**
Here's the fifteen-second aha demo. A chef gives a short English instruction: slice two boxes of onions, boil one pot of kimchi stew, before six — with a peanut allergy.

**c2b**
KitchenBridge refuses to send until the ambiguities are resolved. How many kilograms is a box? How many servings is a pot? Is six o'clock morning or evening?

**c2c**
The store's answers become a unit dictionary: two boxes becomes twenty kilograms next time.

**c2d**
The allergy warning is reviewed, the send gate turns green, and the Vietnamese checklist appears — with an English gloss.

## Chapter 3 — Read-back: wrong answer, re-explain, pass (/demo)

**c3a**
Here's the rule we're proud of: if you haven't confirmed your understanding, you cannot tick a single item. A wrong answer is caught instantly and re-explained in simpler words. The answer key never leaves the server.

**c3b**
On the retry, the worker passes — and the chef's screen flips to Understanding confirmed.

## Chapter 4 — Worker question and chef's answer (/demo)

**c4a**
Workers can ask questions in their own language. How thick should the onions be sliced? arrives in English on the chef's screen.

**c4b**
The chef answers: about five millimeters. The reply is translated, and appears on the worker's screen.

## Chapter 5 — AI hallucination guard, QR, and Chinese Polly (/demo → /manager → /worker?lang=zh)

**c5a**
We never trust an AI draft blindly. This simulated draft is compared against the source, field by field. The hallucinated draft is blocked: six of eleven fields.

**c5b**
A source-compliant draft passes.

**c5c**
The chef shows a QR code, and the checklist opens in the worker's language — no install, no login.

**c5d**
For Chinese, Amazon Polly reads the instruction aloud — the Zhiyu voice, live on this app.

## Chapter 6 — Architecture and close (Home → end card)

**c6a**
Under the hood: AWS Amplify Gen Three, PostgreSQL seventeen with row-level security, Amazon Polly for Chinese voice, and Amazon Bedrock for Korean-source instructions, with deterministic fallback.

**c6b**
Don't just translate — verify the handoff. Translation is only the first step; understanding is what matters. Try it at kitchenbridge dot amplify dot app.
