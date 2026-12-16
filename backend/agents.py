"""Curriculum constrained education agents. No free text or personal identifiers enter the API."""
from __future__ import annotations
from datetime import datetime,timezone
from collections import Counter
import os,uuid,json,time
from typing import Any
import httpx
TOPICS=("measurement","sifting","eavesdropping","cyber_safety")
NAMES={"measurement":"Photon measurement","sifting":"Key sifting","eavesdropping":"Spy detection","cyber_safety":"Everyday cyber safety"}
# Immutable reviewed learning material. Claude chooses content IDs, never makes up game rules or answers.
BANK={
"measurement":{
 "hints":[("m1","Compare the two filter symbols before making a prediction."),("m2","Think about whether Bob uses the same measurement basis as Alice. A matching basis gives a predictable result; a different basis does not.")],
 "missions":[{"id":"m-foundation","difficulty":"foundation","question":"Alice prepares a photon using one basis. Bob measures using a different basis. Which outcome is expected?","choices":["Always the original bit","A random bit","No measurement is possible"],"answer":1,"explanation":"With a different basis, the measurement outcome is random in this simplified BB84 lab."},{"id":"m-transfer","difficulty":"transfer","question":"Bob gets the original bit even though his basis differs from Alice’s. What does that show?","choices":["The bases are really the same","The protocol is broken","A random outcome can match by chance"],"answer":2,"explanation":"A random result can match the original bit by coincidence; that does not make it predictable."}]},
"sifting":{
 "hints":[("s1","Compare Alice’s and Bob’s basis symbols, not the bit values."),("s2","A matching basis gives a candidate key bit. Publicly checked bits cannot remain secret.")],
 "missions":[{"id":"s-foundation","difficulty":"foundation","question":"Alice and Bob announce that their measurement bases match. What should happen to this row before testing for errors?","choices":["Keep it as a candidate key bit","Publish the secret key bit","Discard all matching rows"],"answer":0,"explanation":"Matching bases produce candidate key bits. Error checking is still needed."},{"id":"s-transfer","difficulty":"transfer","question":"Alice and Bob publicly compare a selected key bit. Can this publicly disclosed bit stay in the final secret key?","choices":["Yes, always","No, remove it","Only if it is zero"],"answer":1,"explanation":"A publicly disclosed bit is no longer secret and must be excluded."}]},
"eavesdropping":{
 "hints":[("e1","Examine several test cards before deciding whether the channel is safe."),("e2","In this lab, a mismatch is a warning. In real systems, noise can also cause errors, and security uses statistical tests.")],
 "missions":[{"id":"e-foundation","difficulty":"foundation","question":"A publicly checked pair of bits differs in the simplified noiseless lab. What is the safest decision?","choices":["Use the key immediately","Publish every unchecked bit","Discard the suspect key"],"answer":2,"explanation":"A mismatch is a warning in the noiseless lab. Discard the suspect key."},{"id":"e-transfer","difficulty":"transfer","question":"Only one test bit matches. Does this prove that Eve was absent?","choices":["No, one match is insufficient evidence","Yes, always","Yes, if it is a one"],"answer":0,"explanation":"Eavesdropping may go undetected in a small sample; evaluate a suitable sample and apply a security protocol."}]},
"cyber_safety":{
 "hints":[("c1","Pause before responding to requests for passwords or sensitive information."),("c2","Consider the source of a message, check independently, and use multi-factor authentication.")],
 "missions":[{"id":"c-foundation","difficulty":"foundation","question":"A message asks for your password to unlock a prize. What should you do?","choices":["Share the password","Ignore the request and report it","Forward your password to a friend"],"answer":1,"explanation":"Unexpected requests for credentials are a warning sign. Never share passwords."},{"id":"c-transfer","difficulty":"transfer","question":"Which action best protects an account if a password is stolen?","choices":["Reuse the password","Turn off login notifications","Use multi-factor authentication"],"answer":2,"explanation":"Multi-factor authentication provides an additional protection layer."}]}}
def trace(role,runtime,started,decision,mode="deterministic"):
    return {"agent":role,"runtime":runtime,"execution_id":uuid.uuid4().hex[:12],"elapsed_ms":round((time.monotonic()-started)*1000),"decision":decision,"mode":mode,"completed":datetime.now(timezone.utc).isoformat()}
def assess(events,runtime="local"):
    t=time.monotonic()
    totals={k:{"attempts":0,"correct":0,"errors":0} for k in TOPICS}
    for e in events:
        if e["topic"] not in TOPICS or type(e["correct"]) is not bool: raise ValueError("Invalid curriculum event")
        row=totals[e["topic"]];row["attempts"]+=1;row["correct"]+=int(e["correct"]);row["errors"]+=int(not e["correct"])
    observed=[k for k in TOPICS if totals[k]["attempts"]]
    focus=max(observed,key=lambda k:(totals[k]["errors"]/totals[k]["attempts"],totals[k]["errors"])) if observed else "measurement"
    if observed and sum(x["errors"] for x in totals.values())==0:
        focus=next((k for k in TOPICS if k not in observed),observed[-1])
    row=totals[focus]
    difficulty="foundation" if not row["attempts"] or row["errors"]/row["attempts"]>=.5 else "transfer"
    out={"focus":focus,"focus_label":NAMES[focus],"difficulty":difficulty,"metrics":totals,"observations":len(events)}
    out["trace"]=trace("Assessment Agent",runtime,t,f"{NAMES[focus]} → {difficulty}", "deterministic evidence analysis")
    return out
def configured():return bool(os.getenv("ANTHROPIC_API_KEY") and os.getenv("ANTHROPIC_MODEL"))
def choose(role,assessment,ids,default,content):
    """Constrained Claude choice over reviewed candidate IDs; safe fallback is explicitly labelled."""
    if not configured():return default,"deterministic (no Claude credentials)"
    payload={"focus":assessment["focus"],"difficulty":assessment["difficulty"],"metrics":assessment["metrics"],"allowed_ids":ids,"recommended_id":default,"reviewed_candidates":content}
    try:
        r=httpx.post("https://api.anthropic.com/v1/messages",headers={"x-api-key":os.environ["ANTHROPIC_API_KEY"],"anthropic-version":"2023-06-01","content-type":"application/json"},json={"model":os.environ["ANTHROPIC_MODEL"],"system":f"You are the {role}. Select the best curriculum content ID given the learner's anonymous aggregate objective evidence and recommended difficulty. Return ONLY a JSON object with one key id, whose value MUST be one of allowed_ids. Do not generate free text, answers, or private data.","messages":[{"role":"user","content":json.dumps(payload)}],"max_tokens":100},timeout=25)
        r.raise_for_status()
        raw="".join(b.get("text","") for b in r.json()["content"] if b.get("type")=="text").strip()
        if raw.startswith("```"):raw=raw.split("\n",1)[-1].rsplit("```",1)[0].strip()
        result=json.loads(raw)["id"]
        if result not in ids: raise ValueError()
        return result,"Claude API"
    except Exception:
        return default,"deterministic fallback (Claude request failed)"
def tutor(a,runtime="local"):
    t=time.monotonic(); options=BANK[a["focus"]]["hints"]; default=options[0 if a["difficulty"]=="foundation" else 1][0]
    chosen,mode=choose("Tutor Agent",a,[h[0] for h in options],default,[{"id":h[0],"hint":h[1]} for h in options])
    return {"hint_id":chosen,"trace":trace("Tutor Agent",runtime,t,f"Selected reviewed hint {chosen}",mode)}
def mission(a,runtime="local"):
    t=time.monotonic(); options=BANK[a["focus"]]["missions"]; default=next(m["id"] for m in options if m["difficulty"]==a["difficulty"])
    # Only choose content appropriate to assessment difficulty; the model may select from future bank extensions.
    eligible=[m["id"] for m in options if m["difficulty"]==a["difficulty"]]
    chosen,mode=choose("Mission Agent",a,eligible,default,[{"id":m["id"],"question":m["question"]} for m in options if m["id"] in eligible])
    return {"mission_id":chosen,"trace":trace("Mission Agent",runtime,t,f"Selected practice {chosen}",mode)}
def review(a,tutor_result,mission_result,runtime="local"):
    t=time.monotonic(); content=BANK[a["focus"]]
    hints=dict(content["hints"]); missions={m["id"]:m for m in content["missions"]}
    h=tutor_result["hint_id"]; mid=mission_result["mission_id"]
    if h not in hints or mid not in missions or missions[mid]["difficulty"]!=a["difficulty"]:
        raise ValueError("Agent output failed curriculum policy")
    m=missions[mid]
    # Solutions live server-side until the learner answers; no free text generated by model is published.
    return {"hint":hints[h],"mission":{"id":mid,"topic":a["focus"],"question":m["question"],"choices":m["choices"],"difficulty":m["difficulty"]},"trace":trace("Safety Agent",runtime,t,"Validated curriculum IDs, difficulty and no premature answer disclosure","deterministic policy")}
def grade(mission_id,choice):
    for topic,c in BANK.items():
        for m in c["missions"]:
            if m["id"]==mission_id:
                return {"topic":topic,"correct":choice==m["answer"],"explanation":m["explanation"]}
    raise ValueError("Unknown mission")
# Additional reviewed alternatives make Claude's mission selection meaningful.
EXTRA={
"measurement":[
("m-foundation-2","foundation","With matching bases in the ideal lab, how does Bob's measured bit relate to Alice's prepared bit?",["It matches","It reverses","It is always random"],0,"Matching bases preserve the encoded bit in the ideal model."),
("m-transfer-2","transfer","Two photons have the same bit label but different preparation bases. Is the bit label alone sufficient to predict every measurement?",["Yes","No, the measurement basis matters","Only for zero"],1,"Both preparation and measurement bases matter.")],
"sifting":[
("s-foundation-2","foundation","Alice uses the straight basis; Bob uses the diagonal basis. What is this row's role in the sifted key?",["Keep it","Discard it","Publish the key"],1,"Different bases are discarded during sifting."),
("s-transfer-2","transfer","After sifting and publicly checking a subset, are the remaining bits automatically a secure production key?",["Yes","Yes, if there are eight bits","No, further protocol steps are needed"],2,"Real QKD also needs authenticated communication, error correction and privacy amplification.")],
"eavesdropping":[
("e-foundation-2","foundation","Why can an eavesdropper introduce errors in quantum communication?",["Measuring in a different basis can disturb the encoded state","Light always becomes slower","A password grows longer"],0,"A different measurement basis can disturb the state."),
("e-transfer-2","transfer","Can errors in a real quantum channel arise without an eavesdropper?",["No","Yes, noise and imperfect devices can cause errors","Only on weekends"],1,"Real channels can be noisy; statistical error estimates are needed.")],
"cyber_safety":[
("c-foundation-2","foundation","A friend asks you to share a one-time login code. What is safest?",["Share the code","Post it publicly","Do not share it"],2,"Authentication codes must be kept private."),
("c-transfer-2","transfer","An account alert looks genuine but contains a suspicious link. What is a good next step?",["Open the service independently through a trusted route","Click immediately","Send your password to verify"],0,"Use a trusted route, not a suspicious link.")]}
for topic,items in EXTRA.items():
    for mid,difficulty,question,choices,answer,explanation in items:
        BANK[topic]["missions"].append(dict(id=mid,difficulty=difficulty,question=question,choices=choices,answer=answer,explanation=explanation))
