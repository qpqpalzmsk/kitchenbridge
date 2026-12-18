# KitchenBridge — English demo video narration script (target 2:15–2:45)

Voice: Charon · Segments are generated individually with the `speech` command so each can be placed at the moment its scene appears on screen.

## Chapter 1 — The handoff gap (Home)

**c1a**
A translated order was delivered — but was it understood? In a busy kitchen, two boxes can become two bags, and nobody lied. This is KitchenBridge, my entry for the AWS Amplify Your Ideas Competition, in workplace efficiency.

**c1b**
Three fictional scenarios: Galbi — thaw, marinate, portion; onions with a peanut allergy; and a shrimp-allergy conflict that fails closed.

## Chapter 2 — The 15-second aha demo: the ambiguity gate (/demo)

**c2a**
Here's the fifteen-second aha demo. A chef gives a short Korean instruction: onions, kimchi stew, before six, with a peanut allergy.

**c2b**
KitchenBridge refuses to send until the ambiguities are resolved. How many kilograms is a box? How many servings is a pot? Is six o'clock morning or evening?

**c2c**
The store's answers become a unit dictionary: two boxes becomes twenty kilograms next time.

**c2d**
The allergy warning is reviewed, the send gate turns green, and the Vietnamese checklist appears.

## Chapter 3 — Read-back: wrong answer, re-explain, pass (/demo)

**c3a**
Here's the rule we're proud of: if you haven't confirmed your understanding, you cannot tick a single item. A wrong answer is caught instantly and re-explained in simpler words. The answer key never leaves the server.

**c3b**
On the retry, the worker passes — and the chef's screen flips to Understanding confirmed.

## Chapter 4 — Worker question and chef's answer (/demo)

**c4a**
Workers can ask questions in their own language. How thick should the onions be sliced? arrives in Korean on the chef's screen.

**c4b**
The chef answers: about five millimeters. The reply is translated, and appears on the worker's screen.

## Chapter 5 — AI hallucination guard, QR, and Chinese Polly (/demo → /manager → /worker?lang=zh)

**c5a**
We use Amazon Bedrock, but never trust it blindly. Every AI draft is compared against the Korean source, field by field. The hallucinated draft is blocked: six of eleven fields.

**c5b**
A source-compliant draft passes.

**c5c**
The chef shows a QR code, and the checklist opens in the worker's language — no install, no login.

**c5d**
For Chinese, Amazon Polly reads the instruction aloud — the Zhiyu voice, live on this app.

## Chapter 6 — Architecture and close (Home → end card)

**c6a**
Under the hood: AWS Amplify Gen Three hosting, PostgreSQL seventeen with row-level security, and Amazon Bedrock and Polly. A database trigger enforces the pass-before-tick rule.

**c6b**
Don't just translate — verify the handoff. Try it at kitchenbridge dot amplify dot app. Thanks for watching.
