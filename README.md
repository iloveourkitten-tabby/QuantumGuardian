# Quantum Guardian

**Making quantum cybersecurity education accessible to every child.**

An interactive quantum security learning game with a voice-first tutoring vision, personalised AI assessment, and adaptive learning missions. Built for children and young learners, especially those who may not have access to specialist tuition.

[Play the live demo](https://yunyoung-stewartncc--quantum-guardian-web.us-east.modal.run) · [System architecture](ARCHITECTURE.md) · [Two-minute demo script](DEMO_SCRIPT.md)  · 
[Watch the Interactive Voice AI Demonstration](https://www.loom.com/share/11396e539e9143ac9e43d49c81877cb4)


## Why Quantum Guardian?

Imagine two children with the same curiosity about science and technology. One has access to specialist classes and private tutors; the other does not. Their financial circumstances should not determine their opportunity to learn.

Quantum communication and cybersecurity are increasingly important, yet their concepts can be difficult to introduce to young learners. Quantum Guardian turns these concepts into interactive missions and uses mistakes as opportunities for personalised teaching, rather than simply awarding or deducting points.

The goal is to reduce barriers to learning through accessible, affordable digital education: a game that lets learners explore at their own pace, with spoken guidance and an AI coaching layer that adapts to their demonstrated understanding. The prototype demonstrates that approach; it does not yet establish educational outcomes or equitable access at scale.

## What learners experience

1. **Play:** Send photons, choose measurement bases, sift candidate keys, detect possible eavesdropping, and practise everyday cybersecurity.
2. **Learn from mistakes:** Each completed graded decision contributes to topic-level evidence.
3. **Receive personalised guidance:** The coaching pipeline identifies concepts that need support and selects reviewed hints and difficulty-matched practice.
4. **Practise again:** Answer a targeted question, receive feedback, and update the session's learning evidence.
5. **Listen or speak:** The public demo provides spoken hints through browser speech synthesis. An independently maintained Pipecat conversational voice prototype also supports Q-Bot game commands via WebRTC/RTVI when a compatible voice server is connected.

No learner name, account, microphone recording, or raw game answer is required for the adaptive cloud assessment.

## Try the live demo

Open the [Modal deployment](https://yunyoung-stewartncc--quantum-guardian-web.us-east.modal.run).

- Enable adaptive coaching.
- Start the mission and make a deliberately incorrect photon prediction.
- Watch the **Agent execution trace**; inspect the assessment decision, tutor hint, practice mission and safety validation.
- Read the personalised hint aloud, complete a practice question, and inspect updated progress.

The live demonstration was tested on 16 December 2026. The dashboard showed **Modal Cloud · Claude configured** and four actual Modal worker results, with Claude API execution reported for the Tutor and Mission agents. The full conversational voice server is private and is not running in this public deployment.

## Agentic architecture

The system does not use a single chatbot for every task. It separates evidence-based assessment, AI tutoring, adaptive mission selection, and content validation into four independently executed functions.

| Agent | Responsibility | Execution |
|---|---|---|
| Assessment | Aggregate correct/incorrect evidence; determine learning focus and difficulty | Deterministic Modal Function |
| Tutor | Select a relevant, reviewed curriculum hint | Claude Messages API on Modal |
| Mission | Select a suitable foundation or transfer question | Claude Messages API on Modal |
| Safety | Validate topic, difficulty and approved content; prevent exposing solutions before an answer | Deterministic Modal Function |

The tutor and mission functions run concurrently after assessment. The dashboard shows actual runtime, execution ID, elapsed time, decision and execution mode for each worker. If Claude is unavailable, the affected worker explicitly reports a deterministic fallback rather than claiming an AI response.

```mermaid
flowchart TD
    L[Young learner] --> G[Quantum Key Courier game]
    G -->|Consent-based topic + correct/incorrect| A[Assessment Agent]
    A --> T[Tutor Agent]
    A --> M[Mission Agent]
    T -->|Reviewed hint ID| S[Safety Agent]
    M -->|Reviewed mission ID| S
    T -.-> C[Claude API]
    M -.-> C
    S --> D[Personalised hint and practice dashboard]
    D -->|Practice evidence| A
    D --> R[Browser read-aloud]
    R --> L
    V[Private Pipecat voice server] <-->|Optional WebRTC / RTVI commands| G
    subgraph MODAL[Modal cloud worker pipeline]
        A
        T
        M
        S
    end
```

## Technology stack

- **Game:** JavaScript, HTML, CSS and an interactive, simplified BB84 quantum key distribution simulation.
- **Voice AI:** Pipecat, WebRTC/RTVI, speech recognition, LLM-driven Q-Bot commands and speech synthesis. The independently maintained local voice pipeline is designed around Whisper, Ollama and Kokoro; server source, models and credentials are not distributed here.
- **Public spoken guidance:** browser speech synthesis; optional compatible Pipecat server connection through the included voice client.
- **Adaptive intelligence:** Anthropic Claude API chooses from a reviewed curriculum bank; deterministic assessment and content validation constrain its output.
- **Cloud infrastructure:** Python, FastAPI and Modal serverless CPU functions, with parallel asynchronous agent execution.
- **Evidence and feedback:** topic-level scoring, foundation/transfer questions, opt-in session analytics and genuine execution traces.

## What was built for the buildathon?

The interactive Quantum Key Courier game and the independent Q-Bot voice prototype existed before this event. For the 16 December 2026 AI Agents Buildathon, the project adds:

- A graded-event interface that captures minimal learning evidence from real game decisions.
- Four separately executed adaptive-learning workers orchestrated on Modal.
- Claude-based curriculum selection with explicit fallback and policy validation.
- Live learning dashboard, personalised practice loop, spoken hints and verifiable execution traces.
- A browser-accessible cloud demo and a public, privacy-conscious source distribution.

This is a **General Track (Modal)** submission: it gives agents a real educational task, executes the work on Modal, and shows actual decisions and returned results.

## Run locally

Python 3.11+ is recommended. The local game and deterministic adaptive pipeline run without cloud credentials.

```bash
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
python -m uvicorn backend.web:app --host 127.0.0.1 --port 8001
```

Open http://127.0.0.1:8001. The original independent project can continue using port 8000.

To enable Claude locally, copy `.env.example` to `.env`, privately set `ANTHROPIC_API_KEY` and `ANTHROPIC_MODEL` to values authorised for your own developer account, then restart. Never commit secrets.

### Deploy the adaptive backend to Modal

```bash
python -m pip install modal
modal setup
modal deploy modal_app.py
```

For Claude-enabled cloud workers, create a private Modal Secret named `quantum-guardian-claude` with `ANTHROPIC_API_KEY` and `ANTHROPIC_MODEL`. Then deploy:

```bash
QG_USE_CLAUDE=1 QG_CLAUDE_SECRET=quantum-guardian-claude modal deploy modal_app.py
```

Use your own authorised workspace and monitor API/compute usage. The public prototype has a small per-container request-rate guard, not a production authentication or billing-control system. Stop or restrict the demo when no longer needed.

### Optional conversational Voice AI

The public repository includes the voice client and prebuilt browser bundles. The separate Pipecat server is deliberately excluded. A compatible independently hosted voice server is required to enable conversational voice; the public demo's read-aloud controls work without it.

## Privacy, safeguarding and limitations

- Adaptive coaching is opt-in. The analysis interface accepts a fixed topic and strict correct/incorrect flags; no personal identifiers or free-form conversations enter that interface.
- Evidence is kept in browser session memory; the prototype does not intentionally create persistent learner profiles. Cloud and API service logging/retention policies may still apply.
- The reviewed curriculum prevents arbitrary model-generated lesson text from being displayed; assessment and safety validation are deterministic. This is one technical safeguard, not a complete child-safety assessment.
- The BB84 lab is an educational simulation, not a production cryptographic protocol.
- Before deployment to real children, further accessibility testing, educator review, privacy assessment, safeguarding, infrastructure cost controls and evaluation of learning outcomes would be required.
- The voice pipeline is independent of the adaptive coaching workers. Conversational microphone input is not part of the public hosted demo. A future integration can connect conversational tutoring to longitudinal learning evidence with appropriate safeguards.

## Verification

```bash
python -m unittest discover -s test -p 'test_agents.py' -v
node test/test_game_events.js
```

The public tests cover topic-level evidence, input validation, curriculum policy, explicit model fallback, practice grading and actual JavaScript gameplay event paths. The live demo was also independently exercised to verify four real Modal executions and Claude API results.

## Future vision

Quantum Guardian aims to turn specialist cybersecurity education into a more inclusive learning experience, with accessible spoken support, broader curriculum content, multilingual guidance, and educator-reviewed learning paths. The aim is not to replace teachers, but to make additional learning support available to more children.

**Learn through play. Grow through AI. Protect tomorrow.**
