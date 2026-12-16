from __future__ import annotations
import asyncio,time
from collections import deque
from pathlib import Path
from typing import Literal
from fastapi import FastAPI,HTTPException
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse
from pydantic import BaseModel,Field,ConfigDict,StrictBool,StrictInt
from . import agents
try:
    from dotenv import load_dotenv
    load_dotenv()
except ImportError: pass
ROOT=Path(__file__).resolve().parents[1]

class Evidence(BaseModel):
    model_config=ConfigDict(extra="forbid")
    topic:Literal["measurement","sifting","eavesdropping","cyber_safety"]
    correct:StrictBool
class AnalysisRequest(BaseModel):
    model_config=ConfigDict(extra="forbid")
    events:list[Evidence]=Field(default_factory=list,max_length=100)
class Answer(BaseModel):
    model_config=ConfigDict(extra="forbid")
    mission_id:str=Field(max_length=40)
    choice:StrictInt=Field(ge=0,le=2)

async def local_pipeline(events):
    a=await asyncio.to_thread(agents.assess,events)
    t,m=await asyncio.gather(asyncio.to_thread(agents.tutor,a),asyncio.to_thread(agents.mission,a))
    r=await asyncio.to_thread(agents.review,a,t,m)
    return {"assessment":{k:v for k,v in a.items() if k!="trace"},"hint":r["hint"],"mission":r["mission"],"traces":[a["trace"],t["trace"],m["trace"],r["trace"]]}

def create_app(pipeline=local_pipeline,runtime="local",claude_enabled=None):
    app=FastAPI(title="Quantum Guardian",version="2.0.0")
    recent_requests=deque()
    app.mount("/assets",StaticFiles(directory=ROOT/"dist"),name="assets")
    @app.get("/")
    def home():return FileResponse(ROOT/"dist"/"index.html")
    @app.get("/health")
    def health():return {"ok":True,"runtime":runtime,"claude_configured":agents.configured() if claude_enabled is None else claude_enabled}
    @app.post("/api/analyse")
    async def analyse(req:AnalysisRequest):
        # Small anonymous per-container budget guard; not production authentication.
        now=time.monotonic()
        while recent_requests and now-recent_requests[0]>60:recent_requests.popleft()
        if len(recent_requests)>=30:raise HTTPException(429,"Coaching rate limit reached. Please wait a minute.")
        recent_requests.append(now)
        try:return await pipeline([e.model_dump() for e in req.events])
        except Exception:
            raise HTTPException(503,"Agent execution failed. Retry; no simulated cloud result was generated.")
    @app.post("/api/grade")
    def grade(req:Answer):
        try:return agents.grade(req.mission_id,req.choice)
        except ValueError:raise HTTPException(422,"Unknown practice mission")
    return app

app=create_app()
