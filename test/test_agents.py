import os,unittest
from unittest.mock import patch
from fastapi.testclient import TestClient
from backend import agents
from backend.web import app
class AgentTests(unittest.TestCase):
    def setUp(self):
        self.client=TestClient(app)
        self.env=patch.dict(os.environ,{"ANTHROPIC_API_KEY":"","ANTHROPIC_MODEL":""});self.env.start()
    def tearDown(self):self.env.stop()
    def analyse(self,events):return self.client.post("/api/analyse",json={"events":events})
    def test_page(self):
        self.assertEqual(self.client.get("/").status_code,200)
        self.assertEqual(self.client.get("/assets/quantum-key-courier-with-voice.js").status_code,200)
    def test_weakness(self):
        r=self.analyse([{"topic":"measurement","correct":True},{"topic":"sifting","correct":False}]).json()
        self.assertEqual(r["assessment"]["focus"],"sifting")
        self.assertEqual(r["assessment"]["difficulty"],"foundation")
        self.assertEqual(len(r["traces"]),4)
        self.assertEqual({x["runtime"] for x in r["traces"]},{"local"})
    def test_no_early_answers(self):
        r=self.analyse([]).json()
        self.assertNotIn("answer",r["mission"])
        self.assertNotIn("explanation",r["mission"])
    def test_practice_grading(self):
        r=self.analyse([]).json();m=r["mission"]
        expected=next(x["answer"] for x in agents.BANK[m["topic"]]["missions"] if x["id"]==m["id"])
        g=self.client.post("/api/grade",json={"mission_id":m["id"],"choice":expected})
        self.assertTrue(g.json()["correct"])
    def test_no_personal_fields(self):
        self.assertEqual(self.analyse([{"topic":"sifting","correct":False,"name":"test"}]).status_code,422)
    def test_invalid_bool(self):
        self.assertEqual(self.analyse([{"topic":"sifting","correct":"false"}]).status_code,422)
    def test_invalid_topic(self):
        self.assertEqual(self.analyse([{"topic":"private chat","correct":False}]).status_code,422)
    def test_safety_rejects_unknown_id(self):
        a=agents.assess([])
        with self.assertRaises(ValueError):agents.review(a,{"hint_id":"unreviewed"},agents.mission(a))
    def test_safety_rejects_wrong_difficulty(self):
        a=agents.assess([])
        with self.assertRaises(ValueError):agents.review(a,agents.tutor(a),{"mission_id":"m-transfer"})
    def test_real_model_response_is_constrained(self):
        a=agents.assess([])
        resp=type("Response",(),{"raise_for_status":lambda _:None,"json":lambda _:{"content":[{"type":"text","text":'{"id":"m-foundation-2"}'}]}})()
        with patch.dict(os.environ,{"ANTHROPIC_API_KEY":"test","ANTHROPIC_MODEL":"test"}),patch("backend.agents.httpx.post",return_value=resp):
            self.assertEqual(agents.mission(a)["mission_id"],"m-foundation-2")
    def test_provider_failure_explicit(self):
        a=agents.assess([])
        with patch.dict(os.environ,{"ANTHROPIC_API_KEY":"test","ANTHROPIC_MODEL":"test"}),patch("backend.agents.httpx.post",side_effect=Exception("offline")):
            self.assertIn("fallback",agents.mission(a)["trace"]["mode"])
    def test_invalid_answer(self):
        self.assertEqual(self.client.post("/api/grade",json={"mission_id":"unknown","choice":1}).status_code,422)
if __name__=="__main__":unittest.main()
