const vm=require('node:vm'),fs=require('node:fs'),assert=require('node:assert/strict');
// Run real game state and dispatch code with minimal DOM surface (not a browser visual test).
const context=vm.createContext({console,setTimeout,clearTimeout,setInterval,clearInterval});
const child=()=>({innerHTML:'',textContent:'',scrollTop:0});
const doc={getElementById:()=>null,createElement:()=>({}),head:{appendChild(){}},activeElement:null};
const nodes={'.vqg-hud':child(),'.vqg-main':child(),'.vqg-sr':child()};
const root={ownerDocument:doc,classList:{add(){},remove(){}},setAttribute(){},addEventListener(){},removeEventListener(){},querySelector:k=>nodes[k],contains:()=>false,focus(){}};
vm.runInContext(fs.readFileSync('src/quantum-key-courier.js','utf8'),context);
const game=context.QuantumGuardianGame.mount(root,{sound:false,autofocus:false});
const learned=[];game.on('learning',e=>learned.push(JSON.parse(JSON.stringify(e))));
assert(game.dispatch({type:'start'}));
assert(game.dispatch({type:'bit',value:'1'}));
assert(game.dispatch({type:'basis',value:'diagonal'}));
assert(game.dispatch({type:'send'}));
assert.equal(learned.length,0);
let cur=game.getSummary().current;const wrong=cur.aliceFilter===cur.bobFilter?'coin':'sure';
assert(game.dispatch({type:'predict',value:wrong}));
assert.deepEqual(learned,[{topic:'measurement',correct:false}]);
assert(game.dispatch({type:'skip_level'}));assert(game.dispatch({type:'auto'}));
assert(game.dispatch({type:'check'}));assert.equal(learned.length,1); // incomplete rows not graded
for (let i=0;i<game.s.l2.rows.length;i++){const r=game.s.l2.rows[i];game.dispatch({type:'mark',index:i+1,value:r.aBasis===r.bBasis?'keep':'toss'})}
assert(game.dispatch({type:'check'}));assert.deepEqual(learned[1],{topic:'sifting',correct:true});
assert(game.dispatch({type:'skip_level'}));assert(game.dispatch({type:'skip_level'}));
assert(game.dispatch({type:'answer',value:2}));assert.deepEqual(learned[2],{topic:'eavesdropping',correct:true});
assert(learned.every(e=>Object.keys(e).sort().join(',')==='correct,topic'));
console.log('Game telemetry: real dispatch paths, no pre-answer evidence, incomplete sifting ignored, topic/correct only — PASS');
