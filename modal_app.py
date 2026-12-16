"""Run four separate Modal Functions for the adaptive-learning pipeline."""
import asyncio,os
from pathlib import Path
import modal
ROOT=Path(__file__).resolve().parent
app=modal.App("quantum-guardian")
use_claude=os.getenv("QG_USE_CLAUDE")=="1"
image=(modal.Image.debian_slim(python_version="3.12")
       .pip_install_from_requirements(str(ROOT/"requirements.txt"))
       .env({"QG_USE_CLAUDE":"1" if use_claude else "0"})
       .add_local_dir(str(ROOT/"backend"),remote_path="/root/backend")
       .add_local_dir(str(ROOT/"dist"),remote_path="/root/dist"))
# Set QG_USE_CLAUDE=1 at deploy only after creating a Modal secret with API key & model.
secret_name=os.getenv("QG_CLAUDE_SECRET","soulsync-claude")
secrets=[modal.Secret.from_name(secret_name,required_keys=["ANTHROPIC_API_KEY","ANTHROPIC_MODEL"])] if use_claude else []
@app.function(image=image,timeout=30)
def assessment_agent(events):
    from backend.agents import assess
    return assess(events,"Modal Function")
@app.function(image=image,timeout=60,secrets=secrets)
def tutor_agent(assessment):
    from backend.agents import tutor
    return tutor(assessment,"Modal Function")
@app.function(image=image,timeout=60,secrets=secrets)
def mission_agent(assessment):
    from backend.agents import mission
    return mission(assessment,"Modal Function")
@app.function(image=image,timeout=30)
def safety_agent(assessment,tutor,mission):
    from backend.agents import review
    return review(assessment,tutor,mission,"Modal Function")
async def cloud_pipeline(events):
    a=await assessment_agent.remote.aio(events)
    t,m=await asyncio.gather(tutor_agent.remote.aio(a),mission_agent.remote.aio(a))
    r=await safety_agent.remote.aio(a,t,m)
    return {"assessment":{k:v for k,v in a.items() if k!="trace"},"hint":r["hint"],"mission":r["mission"],"traces":[a["trace"],t["trace"],m["trace"],r["trace"]]}
@app.function(image=image,timeout=180,max_containers=3)
@modal.concurrent(max_inputs=8)
@modal.asgi_app()
def web():
    from backend.web import create_app
    return create_app(cloud_pipeline,"Modal",use_claude)
