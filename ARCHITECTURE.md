# Technical architecture

## 1. Design objective

Quantum Guardian transforms a learner's real gameplay evidence into personalised support. The public prototype combines a simplified quantum cybersecurity game, constrained AI curriculum selection, separate cloud workers, and spoken hints. The conversational Pipecat voice subsystem is maintained independently and is optional.

## 2. Runtime flow

```mermaid
sequenceDiagram
    participant L as Learner
    participant G as Game and dashboard
    participant W as FastAPI coordinator
    participant A as Modal Assessment
    participant T as Modal Tutor
    participant M as Modal Mission
    participant C as Anthropic Claude
    participant S as Modal Safety
    L->>G: Complete a graded decision
    G->>W: Topic + correct/incorrect evidence (opt-in)
    W->>A: Analyse topic-level evidence
    A-->>W: Focus, metrics, difficulty
    par Tutor
        W->>T: Assessment
        T->>C: Choose allowed hint ID
        C-->>T: Hint ID
        T-->>W: Hint selection and trace
    and Mission
        W->>M: Assessment
        M->>C: Choose allowed mission ID
        C-->>M: Mission ID
        M-->>W: Mission selection and trace
    end
    W->>S: Validate both selected IDs
    S-->>W: Approved hint, question and trace
    W-->>G: Personalised feedback and four execution records
    G-->>L: Hint (read aloud if desired) and targeted practice
    L->>G: Answer practice question
    G->>W: Mission ID + choice for grading
    W-->>G: Correct/incorrect + explanation
```

## 3. Execution boundaries

| Component | Where it runs | Function |
|---|---|---|
| BB84 game | Browser | Simulation, game state and learner interactions |
| Coaching UI | Browser | Opt-in evidence, feedback, practice and trace |
| FastAPI ASGI coordinator | Modal web function or local development server | Request validation, orchestration and grading |
| Assessment / Safety | Separate Modal CPU workers | Deterministic metrics and curriculum checks |
| Tutor / Mission | Separate Modal CPU workers | Constrained Claude API selection with fallback |
| Spoken hints | Browser | Speech synthesis, independent of cloud voice services |
| Optional voice client | Browser | WebRTC/RTVI connection and validated game commands |
| Private voice server | Independently operated, not shipped/deployed here | Pipecat orchestration; speech-to-text, language model and text-to-speech |

## 4. Data contract

`POST /api/analyse`

Example of synthetic, non-identifying evidence:

```json
{"events":[{"topic":"measurement","correct":false}]}
```

The accepted topics are measurement, sifting, eavesdropping and cyber_safety. Evidence is deduced from actual graded actions, not from chat transcripts. The assessment counts attempts and correct/incorrect outcomes and chooses the weakest observed or next unobserved concept. Practice content is separated into foundation and transfer difficulty.

Claude receives aggregate assessment information and approved candidate content IDs, not personal information or raw game state. It returns an ID, not unconstrained lesson text. The Safety Agent independently validates both selections before the coordinator sends the approved hint and unanswered practice question.

The response includes the four actual execution traces. Each trace records an application-generated execution ID, worker runtime, elapsed milliseconds, decision, execution mode and completion timestamp. Execution IDs are not Modal platform invocation IDs. Worker elapsed durations exclude some orchestration and network overhead.

`POST /api/grade` accepts a mission ID and one of three response choices. The backend returns a correctness flag and reviewed explanation; the original question response does not disclose the solution.

`GET /health` reports the application runtime and whether Claude is configured. The analysis trace distinguishes actual Claude API execution from explicit fallback.

## 5. Voice design

The separately maintained conversational prototype uses a Pipecat pipeline conceptually comprising audio capture, speech recognition, language-model-driven Q-Bot interaction, speech synthesis, and WebRTC/RTVI transport. The game validates available actions rather than allowing speech to execute arbitrary code. The client can connect to a compatible server. The hosted demo uses browser narration and spoken hints because the conversational server is private and not included in this repository.

The adaptive cloud tutoring interface is deliberately independent of conversational transcripts. Integrating conversational guidance and learner evidence in a future release would require a deliberate privacy and safeguarding design.

## 6. Deployment and verification

`modal_app.py` deploys the ASGI web application and four real, named Modal Functions. After assessment, Tutor and Mission execute concurrently; Safety runs after both return. Only Tutor and Mission require the Claude secret.

The deployed app was tested with a deliberately incorrect photon prediction on 16 December 2026. It displayed four Modal Function traces and Claude API labels for Tutor and Mission. The public implementation also supports local deterministic execution for development.

## 7. Limitations and next steps

This is an educational prototype: it does not perform production quantum cryptography, guarantee child safety, or establish learning efficacy. A real educational rollout would need educator evaluation, learner accessibility tests, appropriate privacy protections, secure authenticated endpoints, and reliable abuse/cost controls.
