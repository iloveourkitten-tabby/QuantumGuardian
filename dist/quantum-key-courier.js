/*!
 * Quantum Key Courier v1.1.0
 * A mini-game for the Quantum Guardian Cyber Security Lab.
 * Teaches quantum key distribution (the BB84 idea) and everyday cyber safety.
 *
 * - Single file, no dependencies.
 * - No network requests, no cookies, no local storage, no personal data.
 * - Playable with mouse or keyboard. Optional read-aloud narrator (browser speech).
 * - Voice play (Pipecat) plugs in through the public API: dispatch(), on(), getSummary().
 *
 * Usage
 *   <div id="quantum-guardian-game" style="width:100%;height:100vh"></div>
 *   <script src="quantum-key-courier.js"></script>      (auto-mounts)
 * or
 *   const game = QuantumGuardianGame.mount(element, { sound: true, narrator: false });
 *
 * AI disclosure: written with the help of Claude (Anthropic), reviewed by the student author.
 */
(function (global) {
  'use strict';

  var VERSION = '2.0.0-hackathon';

  // ---------------------------------------------------------------------------
  // Constants
  // ---------------------------------------------------------------------------
  var L1_TOTAL = 5;      // photons in level 1
  var L2_TOTAL = 8;      // photons in level 2
  var L3_MISSIONS = 3;   // spy missions in level 3
  var L3_PHOTONS = 16;   // photons per spy mission

  var BASIS_LABEL = { '+': '+', x: '×' };
  var BASIS_NAME = { '+': 'Straight', x: 'Diagonal' };
  var SYMBOL = { '+': ['→', '↑'], x: ['↗', '↖'] };

  var QUIZ = [
    {
      q: 'Eve measured some photons with the wrong filter. What happened?',
      options: [
        'Nothing. Photons can be copied perfectly.',
        'She changed some photons, so Alice and Bob found errors.',
        'The photons turned into an email.'
      ],
      answer: 1,
      why: 'Measuring a photon can change it. Those changes show up as errors, so the spy gets noticed.'
    },
    {
      q: 'Which password is the strongest?',
      options: ['password123', 'Tiger2010', 'purple-rocket-cloud-42'],
      answer: 2,
      why: 'Long passphrases made of random words are hard to guess and easy to remember.'
    },
    {
      q: 'A message says: "Send me your password to win a prize!" What should you do?',
      options: [
        'Send it quickly before the prize is gone.',
        'Do not reply, and tell a trusted adult.',
        'Send only half of the password.'
      ],
      answer: 1,
      why: 'Real companies never ask for your password. Rushing you with a prize is a classic phishing trick.'
    },
    {
      q: 'Why do Alice and Bob compare only some of their key bits out loud?',
      options: [
        'To check for a spy while keeping the rest secret.',
        'Because they forgot the other bits.',
        'To make the key longer.'
      ],
      answer: 0,
      why: 'Checked bits are no longer secret, so they check just enough to spot a spy and keep the rest.'
    }
  ];

  var TIPS = [
    'Use a long passphrase, like three random words and a number, and never share it.',
    'Turn on two-step verification wherever you can.',
    'If a message rushes you or asks for a password, stop and tell a trusted adult.',
    'Keep your apps and devices updated. Updates fix security holes.',
    'Think before you click. Check where a link really goes.'
  ];

  // ---------------------------------------------------------------------------
  // Helpers: randomness and "physics"
  // ---------------------------------------------------------------------------
  function randInt(n) {
    if (global.crypto && global.crypto.getRandomValues) {
      var a = new Uint32Array(1);
      global.crypto.getRandomValues(a);
      return a[0] % n;
    }
    return Math.floor(Math.random() * n);
  }
  function randBit() { return randInt(2); }
  function randBasis() { return randInt(2) ? 'x' : '+'; }
  function otherBasis(b) { return b === '+' ? 'x' : '+'; }
  function shuffle(arr) {
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = randInt(i + 1);
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }
  // Measuring a photon: same filter gives the same bit; a different filter gives a random bit.
  // Either way the photon now carries the measured bit in the measuring filter.
  function measure(photon, basis) {
    return { bit: photon.basis === basis ? photon.bit : randBit(), basis: basis };
  }
  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function normBasis(v) {
    var s = String(v == null ? '' : v).toLowerCase().trim();
    if (s === '+' || s === 'plus' || s === 'straight' || s === 'rectilinear' || s === 'p') return '+';
    if (s === 'x' || s === '×' || s === 'diagonal' || s === 'cross' || s === 'times') return 'x';
    return null;
  }
  function normBit(v) {
    var s = String(v == null ? '' : v).toLowerCase().trim();
    if (s === '0' || s === 'zero') return 0;
    if (s === '1' || s === 'one') return 1;
    return null;
  }

  // ---------------------------------------------------------------------------
  // Styles (all scoped under .vqg-root)
  // ---------------------------------------------------------------------------
  var CSS = `
.vqg-root{--bg:#0a0f22;--panel:#111a36;--panel2:#16224a;--line:#2b3d78;--txt:#eef2ff;--muted:#a5b4e6;
--cyan:#3be3ff;--mag:#ff5ad9;--ok:#3ee07a;--bad:#ff5b6b;--warn:#ffcc4d;
position:relative;box-sizing:border-box;width:100%;height:100%;min-height:540px;display:flex;flex-direction:column;
background:radial-gradient(1100px 520px at 15% -10%,#1d2d66 0%,transparent 60%),radial-gradient(900px 500px at 110% 110%,#3a1650 0%,transparent 55%),var(--bg);
color:var(--txt);font-family:"Segoe UI",system-ui,-apple-system,Roboto,Arial,sans-serif;font-size:16px;line-height:1.45;overflow:hidden;outline:none}
.vqg-root *{box-sizing:border-box}
.vqg-hud{display:flex;align-items:center;gap:12px;padding:10px 16px;border-bottom:1px solid var(--line);background:rgba(10,15,34,.75);flex-wrap:wrap}
.vqg-brand{font-weight:800;letter-spacing:.08em;font-size:13px;color:var(--cyan)}
.vqg-level{font-size:13px;color:var(--muted)}
.vqg-spacer{flex:1}
.vqg-score{font-weight:700;font-variant-numeric:tabular-nums;background:var(--panel2);border:1px solid var(--line);border-radius:999px;padding:3px 12px}
.vqg-tog{font:inherit;font-size:13px;color:var(--txt);background:transparent;border:1px solid var(--line);border-radius:999px;padding:3px 10px;cursor:pointer}
.vqg-tog[aria-pressed="true"]{border-color:var(--cyan);color:var(--cyan)}
.vqg-tog.vqg-live-on{border-color:var(--ok);color:var(--ok)}
.vqg-main{flex:1;overflow:auto;padding:18px 22px 26px}
.vqg-wrap{max-width:980px;margin:0 auto}
.vqg-root h1{font-size:44px;line-height:1.05;margin:6px 0 10px;background:linear-gradient(90deg,var(--cyan),var(--mag));-webkit-background-clip:text;background-clip:text;color:transparent}
.vqg-root h2{font-size:24px;margin:0 0 4px}
.vqg-root h3{font-size:17px;margin:0 0 8px}
.vqg-goal{color:var(--muted);margin:0 0 14px}
.vqg-small{font-size:13px;color:var(--muted)}
.vqg-badge{display:inline-block;font-size:12px;letter-spacing:.12em;color:var(--cyan);border:1px solid var(--line);border-radius:999px;padding:3px 10px}
.vqg-row{display:flex;gap:10px;flex-wrap:wrap;align-items:center}
.vqg-center{text-align:center}
.vqg-btn{font:inherit;font-weight:600;color:var(--txt);background:var(--panel2);border:1px solid var(--line);border-radius:12px;padding:10px 18px;cursor:pointer;transition:transform .08s,border-color .15s,background .15s}
.vqg-btn:hover:not(:disabled){border-color:var(--cyan);transform:translateY(-1px)}
.vqg-btn:focus-visible{outline:3px solid var(--cyan);outline-offset:2px}
.vqg-btn:disabled{opacity:.4;cursor:not-allowed}
.vqg-primary{background:linear-gradient(90deg,#1aa6c9,#7b3fe0);border-color:transparent}
.vqg-danger{background:#5a1a2a;border-color:var(--bad)}
.vqg-safe{background:#123c2a;border-color:var(--ok)}
.vqg-kbd{display:inline-block;font-size:11px;color:var(--muted);border:1px solid var(--line);border-radius:5px;padding:0 5px;margin-left:6px;font-weight:400}
.vqg-panel{background:rgba(17,26,54,.85);border:1px solid var(--line);border-radius:16px;padding:16px}
.vqg-grid3{display:grid;grid-template-columns:1fr 1.2fr 1fr;gap:14px;align-items:stretch;margin-bottom:14px}
@media (max-width:760px){.vqg-grid3{grid-template-columns:1fr}.vqg-root h1{font-size:34px}}
.vqg-who{font-size:12px;letter-spacing:.1em;color:var(--muted);text-transform:uppercase;margin-bottom:6px}
.vqg-cards{display:flex;gap:10px;flex-wrap:wrap}
.vqg-card{font:inherit;color:var(--txt);min-width:92px;padding:12px 14px;border-radius:14px;border:2px solid var(--line);background:linear-gradient(180deg,#1a2756,#121b3c);cursor:pointer;text-align:center;transition:transform .1s,border-color .15s,box-shadow .15s}
.vqg-card:hover:not(:disabled){transform:translateY(-2px);border-color:var(--cyan)}
.vqg-card:focus-visible{outline:3px solid var(--cyan);outline-offset:2px}
.vqg-card.is-on{border-color:var(--cyan);box-shadow:0 0 0 3px rgba(59,227,255,.25),0 0 22px rgba(59,227,255,.35)}
.vqg-card .vqg-big{display:block;font-size:30px;font-weight:800;line-height:1.1}
.vqg-card .vqg-cap{display:block;font-size:12px;color:var(--muted)}
.vqg-photon{display:inline-flex;align-items:center;justify-content:center;width:64px;height:64px;border-radius:50%;font-size:32px;font-weight:800;
background:radial-gradient(circle at 35% 30%,#fff 0%,#9ff3ff 18%,#1fb8e0 55%,#0b3e66 100%);color:#04203a;box-shadow:0 0 24px rgba(59,227,255,.7)}
.vqg-photon.vqg-sm{width:34px;height:34px;font-size:18px;box-shadow:0 0 10px rgba(59,227,255,.6)}
.vqg-photon.vqg-ghost{background:#1a2550;color:var(--muted);box-shadow:none;border:2px dashed var(--line)}
.vqg-channel{position:relative;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;min-height:150px;
background:repeating-linear-gradient(90deg,rgba(59,227,255,.08) 0 12px,transparent 12px 24px);border-radius:16px;border:1px solid var(--line)}
.vqg-fly{animation:vqg-fly .9s ease-out both}
@keyframes vqg-fly{from{transform:translateX(-140px) scale(.6);opacity:0}to{transform:none;opacity:1}}
.vqg-pop{animation:vqg-pop .35s ease-out both}
@keyframes vqg-pop{from{transform:scale(.7);opacity:0}to{transform:none;opacity:1}}
.vqg-filter{display:inline-flex;align-items:center;justify-content:center;width:52px;height:52px;border-radius:12px;border:2px solid var(--mag);color:var(--mag);font-size:30px;font-weight:800}
.vqg-filter.vqg-unknown{border-style:dashed;color:var(--muted);border-color:var(--line)}
.vqg-big-bit{font-size:40px;font-weight:800;font-variant-numeric:tabular-nums}
.vqg-ok{color:var(--ok)}.vqg-bad{color:var(--bad)}.vqg-warn{color:var(--warn)}.vqg-cyan{color:var(--cyan)}.vqg-mag{color:var(--mag)}
.vqg-feedback{margin:12px 0 0;padding:12px 14px;border-radius:12px;background:rgba(59,227,255,.08);border:1px solid rgba(59,227,255,.35)}
.vqg-feedback.vqg-good{background:rgba(62,224,122,.1);border-color:rgba(62,224,122,.5)}
.vqg-feedback.vqg-oops{background:rgba(255,91,107,.1);border-color:rgba(255,91,107,.5)}
.vqg-rule{font-size:20px;font-weight:700;margin:6px 0}
.vqg-table{width:100%;border-collapse:collapse;font-size:14px}
.vqg-table th,.vqg-table td{padding:6px 8px;border-bottom:1px solid var(--line);text-align:center}
.vqg-table th{color:var(--muted);font-weight:600;font-size:12px;text-transform:uppercase;letter-spacing:.06em}
.vqg-table tr.is-wrong td{background:rgba(255,91,107,.15)}
.vqg-table tr.is-match td{background:rgba(62,224,122,.07)}
.vqg-mark{font:inherit;font-size:13px;padding:4px 10px;border-radius:999px;border:1px solid var(--line);background:transparent;color:var(--txt);cursor:pointer}
.vqg-mark.is-keep{border-color:var(--ok);background:rgba(62,224,122,.2)}
.vqg-mark.is-toss{border-color:var(--bad);background:rgba(255,91,107,.18)}
.vqg-keybits{display:flex;gap:6px;flex-wrap:wrap;margin-top:8px}
.vqg-keybit{width:34px;height:40px;border-radius:8px;display:flex;align-items:center;justify-content:center;font-weight:800;font-size:20px;background:var(--panel2);border:1px solid var(--cyan)}
.vqg-stream{display:flex;flex-wrap:wrap;gap:6px;justify-content:center;max-width:620px;margin:0 auto}
.vqg-stream .vqg-photon{animation:vqg-fly .6s ease-out both}
.vqg-check-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(96px,1fr));gap:10px;margin:10px 0}
.vqg-check{font:inherit;color:var(--txt);height:96px;border-radius:14px;border:2px solid var(--line);background:linear-gradient(160deg,#1e2c63,#141d42);cursor:pointer;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px}
.vqg-check:hover:not(:disabled){border-color:var(--cyan)}
.vqg-check:focus-visible{outline:3px solid var(--cyan);outline-offset:2px}
.vqg-check.is-same{border-color:var(--ok);background:rgba(62,224,122,.12);cursor:default}
.vqg-check.is-diff{border-color:var(--bad);background:rgba(255,91,107,.16);cursor:default}
.vqg-check .vqg-n{font-size:12px;color:var(--muted)}
.vqg-check .vqg-v{font-size:20px;font-weight:800}
.vqg-meter{display:flex;gap:16px;flex-wrap:wrap;font-weight:600}
.vqg-meter span b{font-size:20px}
.vqg-eve{display:inline-flex;align-items:center;gap:10px;font-weight:700}
.vqg-quiz-opt{display:block;width:100%;text-align:left;margin:8px 0}
.vqg-quiz-opt.is-right{border-color:var(--ok);background:rgba(62,224,122,.15)}
.vqg-quiz-opt.is-wrong{border-color:var(--bad);background:rgba(255,91,107,.15)}
.vqg-stars{font-size:44px;letter-spacing:6px}
.vqg-star-off{opacity:.2}
.vqg-tip{border:2px solid var(--mag);border-radius:16px;padding:16px;background:linear-gradient(160deg,rgba(255,90,217,.12),rgba(59,227,255,.08))}
.vqg-legend{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
.vqg-legend div{display:flex;align-items:center;gap:10px}
.vqg-sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
.vqg-steps{display:flex;gap:6px;margin:0 0 12px}
.vqg-steps i{flex:1;height:6px;border-radius:999px;background:var(--line)}
.vqg-steps i.is-done{background:var(--cyan)}
`;

  var styleInjected = false;
  function injectStyle(doc) {
    if (styleInjected || doc.getElementById('vqg-style')) { styleInjected = true; return; }
    var st = doc.createElement('style');
    st.id = 'vqg-style';
    st.textContent = CSS;
    (doc.head || doc.documentElement).appendChild(st);
    styleInjected = true;
  }

  // Small inline icon for Eve (no external images, no emoji font needed)
  var EVE_SVG = '<svg width="40" height="40" viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="19" fill="#2a1240" stroke="#ff5ad9" stroke-width="2"/><path d="M8 21c4-6 8-8 12-8s8 2 12 8c-4 6-8 8-12 8s-8-2-12-8z" fill="#fff"/><circle cx="20" cy="21" r="5" fill="#ff5ad9"/><circle cx="20" cy="21" r="2" fill="#1a0826"/></svg>';

  // ---------------------------------------------------------------------------
  // Game
  // ---------------------------------------------------------------------------
  function Game(root, opts) {
    opts = opts || {};
    this.root = root;
    this.opts = opts;
    this.listeners = {};
    this.timers = [];
    this.lastNarration = '';
    this.audio = null;
    this.voice = { available: !!opts.voice, status: 'off' };
    this.s = this._fresh();
    this.s.sound = opts.sound !== false;
    this.s.narrator = !!opts.narrator;

    injectStyle(root.ownerDocument || document);
    root.classList.add('vqg-root');
    root.setAttribute('tabindex', '0');
    root.setAttribute('role', 'application');
    root.setAttribute('aria-label', 'Quantum Key Courier game');
    root.innerHTML = '<div class="vqg-hud"></div><main class="vqg-main"></main><div class="vqg-sr" aria-live="polite"></div>';
    this.hud = root.querySelector('.vqg-hud');
    this.main = root.querySelector('.vqg-main');
    this.live = root.querySelector('.vqg-sr');

    var self = this;
    this._onClick = function (e) {
      var el = e.target.closest ? e.target.closest('[data-action]') : null;
      if (!el || !root.contains(el) || el.disabled) return;
      var a = { type: el.getAttribute('data-action') };
      if (el.hasAttribute('data-value')) a.value = el.getAttribute('data-value');
      if (el.hasAttribute('data-index')) a.index = Number(el.getAttribute('data-index'));
      self.dispatch(a, 'pointer');
    };
    this._onKey = function (e) { self._key(e); };
    root.addEventListener('click', this._onClick);
    root.addEventListener('keydown', this._onKey);
    this.render();
  }

  Game.prototype._fresh = function () {
    return {
      screen: 'title',
      prev: 'title',
      score: 0,
      feedback: null,      // { text, tone: 'good' | 'oops' | 'info' }
      skipped: [],         // names of levels the player skipped
      l1: null,
      l2: null,
      l3: null,
      quiz: null,
      final: null
    };
  };

  // ----- events --------------------------------------------------------------
  Game.prototype.on = function (name, fn) {
    (this.listeners[name] = this.listeners[name] || []).push(fn);
    return this;
  };
  Game.prototype.off = function (name, fn) {
    var l = this.listeners[name] || [];
    this.listeners[name] = l.filter(function (f) { return f !== fn; });
    return this;
  };
  Game.prototype._emit = function (name, data) {
    (this.listeners[name] || []).slice().forEach(function (fn) {
      try { fn(data); } catch (err) { if (global.console) console.error('[QuantumKeyCourier]', err); }
    });
    (this.listeners['*'] || []).slice().forEach(function (fn) {
      try { fn({ name: name, data: data }); } catch (err) { if (global.console) console.error(err); }
    });
  };

  // ----- level setup ---------------------------------------------------------
  Game.prototype._setupL1 = function () {
    // Teaching order: two matching filters and two different ones, plus one surprise.
    var plan = shuffle([true, true, false, false, randBit() === 1]);
    this.s.l1 = { i: 0, plan: plan, phase: 'choose', bit: null, basis: null, cur: null, log: [], correct: 0 };
    this.s.screen = 'l1';
  };
  Game.prototype._setupL2 = function () {
    this.s.l2 = { phase: 'send', bit: null, basis: null, rows: [], marks: [], wrong: [], attempts: 0, key: [] };
    this.s.screen = 'l2';
  };
  Game.prototype._setupL3 = function () {
    // At least one spy mission and at least one safe mission; the third is random.
    var evePlan = shuffle([true, false, randBit() === 1]);
    this.s.l3 = { mission: 0, evePlan: evePlan, caught: 0, escaped: 0, falseAlarms: 0, safeKeys: 0, m: null, history: [] };
    this._newMission();
    this.s.screen = 'l3';
  };
  Game.prototype._newMission = function () {
    var l3 = this.s.l3;
    l3.m = { phase: 'brief', eve: l3.evePlan[l3.mission], rows: [], sifted: [], checked: [], errors: 0, outcome: null };
  };
  Game.prototype._transmit = function () {
    var m = this.s.l3.m;
    var rows, sifted;
    // Re-roll until there are enough matching filters to make the check interesting.
    do {
      rows = [];
      for (var i = 0; i < L3_PHOTONS; i++) {
        var a = { bit: randBit(), basis: randBasis() };
        var travelling = a;
        var eveBasis = null;
        if (m.eve) {
          eveBasis = randBasis();
          travelling = measure(a, eveBasis); // Eve's measurement changes the photon
        }
        var bobBasis = randBasis();
        var bob = measure(travelling, bobBasis);
        rows.push({ aBit: a.bit, aBasis: a.basis, eveBasis: eveBasis, bBasis: bobBasis, bBit: bob.bit });
      }
      sifted = rows.filter(function (r) { return r.aBasis === r.bBasis; });
    } while (sifted.length < 6);
    m.rows = rows;
    m.sifted = sifted;
    m.checked = [];
    m.errors = 0;
    m.phase = 'transmit';
  };
  Game.prototype._setupQuiz = function () {
    this.s.quiz = { i: 0, answered: null, correct: 0 };
    this.s.screen = 'quiz';
  };
  Game.prototype._setupFinal = function () {
    var l3 = this.s.l3 || { escaped: 0, caught: 0, safeKeys: 0, falseAlarms: 0 };
    var quiz = this.s.quiz || { correct: 0 };
    var missionsPlayed = (l3.caught || 0) + (l3.escaped || 0) + (l3.safeKeys || 0) + (l3.falseAlarms || 0);
    var stars = [
      this.s.skipped.length === 0,               // every level completed
      missionsPlayed > 0 && l3.escaped === 0,    // played spy missions and no spy escaped
      quiz.correct === QUIZ.length               // perfect quiz
    ];
    this.s.final = { stars: stars, tip: TIPS[randInt(TIPS.length)] };
    this.s.screen = 'final';
  };

  // ----- allowed actions -----------------------------------------------------
  Game.prototype.allowedActions = function () {
    var s = this.s;
    var a = ['sound_toggle', 'narrator_toggle', 'repeat', 'hint'];
    if (this.voice.available) a.push('voice_toggle');
    if (s.screen !== 'title') a.push('restart');
    if (s.screen === 'l1' || s.screen === 'l2' || s.screen === 'l3' || s.screen === 'quiz') a.push('skip_level');
    switch (s.screen) {
      case 'title': a.push('start', 'help'); break;
      case 'help': a.push('back'); if (!s_prevPlaying(s)) a.push('start'); break;
      case 'l1':
        if (s.l1.phase === 'choose') {
          a.push('bit', 'basis', 'help');
          if (s.l1.bit !== null && s.l1.basis) a.push('send');
        } else if (s.l1.phase === 'predict') a.push('predict');
        else a.push('next');
        break;
      case 'l2':
        if (s.l2.phase === 'send') {
          a.push('bit', 'basis', 'auto', 'help');
          if (s.l2.bit !== null && s.l2.basis) a.push('send');
        } else if (s.l2.phase === 'sift') a.push('mark', 'check');
        else a.push('next');
        break;
      case 'l3':
        var p = s.l3.m.phase;
        if (p === 'brief') a.push('transmit', 'help');
        else if (p === 'transmit') a.push('skip');
        else if (p === 'check') {
          a.push('decide');
          if (s.l3.m.checked.length < s.l3.m.sifted.length) a.push('compare');
        } else a.push('next');
        break;
      case 'quiz':
        a.push(s.quiz.answered === null ? 'answer' : 'next');
        break;
      case 'final': break;
    }
    return a;
  };

  // ----- dispatch ------------------------------------------------------------
  /**
   * Run a game action. Returns true if accepted.
   * action: { type, value?, index? }  (index is 1-based for rows/cards/answers)
   * source: 'pointer' | 'keyboard' | 'voice' | 'api'
   */
  Game.prototype.dispatch = function (action, source) {
    if (typeof action === 'string') action = { type: action };
    if (!action || !action.type) return false;
    source = source || 'api';
    var allowed = this.allowedActions();
    if (allowed.indexOf(action.type) === -1) {
      this._emit('rejected', { action: action, allowed: allowed, source: source });
      return false;
    }
    var gradedScreen = this.s.screen;
    var beforeAttempts = this.s.l2 ? this.s.l2.attempts : 0;
    var quizIndex = this.s.quiz ? this.s.quiz.i : -1;
    var ok = this._apply(action);
    if (ok === false) {
      this._emit('rejected', { action: action, allowed: allowed, source: source, reason: 'bad value' });
      return false;
    }
    // Only post-answer correctness and a fixed curriculum topic; never keys, transcripts or hidden answers.
    var grade = null;
    if (gradedScreen === 'l1' && action.type === 'predict' && this.s.l1.cur) {
      grade = { topic: 'measurement', correct: !!this.s.l1.cur.right };
    } else if (gradedScreen === 'l2' && action.type === 'check' && this.s.l2.attempts > beforeAttempts) {
      grade = { topic: 'sifting', correct: this.s.l2.wrong.length === 0 };
    } else if (gradedScreen === 'l3' && action.type === 'decide') {
      var completed = this.s.l3.m;
      grade = { topic: 'eavesdropping', correct: completed.outcome.decision === (completed.eve ? 'abort' : 'keep') };
    } else if (gradedScreen === 'quiz' && action.type === 'answer' && quizIndex >= 0) {
      grade = { topic: ['eavesdropping','cyber_safety','cyber_safety','sifting'][quizIndex], correct: this.s.quiz.answered === QUIZ[quizIndex].answer };
    }
    if (grade) this._emit('learning', grade);
    this._emit('action', { action: action, source: source });
    this.render();
    return true;
  };

  Game.prototype._apply = function (a) {
    var s = this.s, v, i;
    var lvl = s.screen === 'l1' ? s.l1 : s.screen === 'l2' ? s.l2 : null;
    switch (a.type) {
      // global
      case 'sound_toggle': s.sound = !s.sound; if (s.sound) this._sfx('click'); return true;
      case 'narrator_toggle':
        s.narrator = !s.narrator;
        if (!s.narrator) this._stopSpeech(); else this._speak(this.narration());
        return true;
      case 'voice_toggle': this._emit('voice_toggle', { status: this.voice.status }); return true;
      case 'repeat': this._announce(this.narration(), true); return true;
      case 'hint':
        s.feedback = { text: this.hintText(), tone: 'info' };
        return true;
      case 'restart': {
        var keep = { sound: s.sound, narrator: s.narrator };
        this._clearTimers();
        this.s = this._fresh();
        this.s.sound = keep.sound; this.s.narrator = keep.narrator;
        return true;
      }
      case 'start':
        this._sfx('send');
        s.feedback = null;
        this._setupL1();
        return true;
      case 'skip_level': {
        // Move on without finishing. Points already earned are kept; the
        // "every level completed" star is lost.
        var names = { l1: 'Level 1', l2: 'Level 2', l3: 'Level 3', quiz: 'Final quiz' };
        s.skipped.push(names[s.screen]);
        s.feedback = null;
        this._sfx('send');
        if (s.screen === 'l1') this._setupL2();
        else if (s.screen === 'l2') this._setupL3();
        else if (s.screen === 'l3') this._setupQuiz();
        else this._setupFinal();
        return true;
      }
      case 'help': s.prev = s.screen; s.screen = 'help'; s.feedback = null; return true;
      case 'back': s.screen = s.prev || 'title'; return true;

      // choosing cards
      case 'bit':
        v = normBit(a.value);
        if (v === null) return false;
        lvl.bit = v; this._sfx('click');
        return true;
      case 'basis':
        v = normBasis(a.value);
        if (!v) return false;
        lvl.basis = v; this._sfx('click');
        return true;

      case 'send':
        s.feedback = null;
        this._sfx('send');
        if (s.screen === 'l1') {
          var l1 = s.l1;
          var same = l1.plan[l1.i];
          var bobBasis = same ? l1.basis : otherBasis(l1.basis);
          var ph = { bit: l1.bit, basis: l1.basis };
          l1.cur = { aBit: ph.bit, aBasis: ph.basis, bBasis: bobBasis, bBit: measure(ph, bobBasis).bit, prediction: null, right: null };
          l1.phase = 'predict';
        } else {
          var l2 = s.l2;
          var p2 = { bit: l2.bit, basis: l2.basis };
          var bb = randBasis();
          l2.rows.push({ aBit: p2.bit, aBasis: p2.basis, bBasis: bb, bBit: measure(p2, bb).bit });
          if (l2.rows.length >= L2_TOTAL) this._toSift();
        }
        return true;

      case 'predict': {
        var pv = String(a.value || '').toLowerCase();
        var pred = (pv === 'sure' || pv === 'yes' || pv === 'same') ? 'sure'
          : (pv === 'coin' || pv === 'no' || pv === 'random' || pv === 'coin flip') ? 'coin' : null;
        if (!pred) return false;
        var c = s.l1.cur;
        var truth = c.aBasis === c.bBasis ? 'sure' : 'coin';
        c.prediction = pred;
        c.right = pred === truth;
        if (c.right) { s.score += 10; s.l1.correct++; this._sfx('good'); } else this._sfx('bad');
        s.l1.log.push(c);
        s.l1.phase = 'result';
        var res;
        if (truth === 'sure') {
          res = 'Same filter, so Bob reads your bit for sure: ' + c.bBit + '.';
        } else {
          res = 'Different filters, so Bob gets a random bit. This time he got ' + c.bBit +
            (c.bBit === c.aBit ? ', which matches only by luck.' : ', which does not match your ' + c.aBit + '.');
        }
        s.feedback = { text: (c.right ? 'Correct! +10. ' : 'Not quite. ') + res, tone: c.right ? 'good' : 'oops' };
        return true;
      }

      case 'auto': {
        var l2a = s.l2;
        while (l2a.rows.length < L2_TOTAL) {
          var pa = { bit: randBit(), basis: randBasis() };
          var bba = randBasis();
          l2a.rows.push({ aBit: pa.bit, aBasis: pa.basis, bBasis: bba, bBit: measure(pa, bba).bit });
        }
        this._sfx('send');
        this._toSift();
        return true;
      }

      case 'mark': {
        var l2m = s.l2;
        i = Number(a.index) - 1;
        if (!(i >= 0 && i < l2m.rows.length)) return false;
        var mv = a.value ? String(a.value).toLowerCase() : null;
        if (mv === 'keep' || mv === 'toss') l2m.marks[i] = mv;
        else if (!mv) l2m.marks[i] = l2m.marks[i] === 'keep' ? 'toss' : 'keep';
        else return false;
        l2m.wrong = l2m.wrong.filter(function (w) { return w !== i; });
        this._sfx('click');
        return true;
      }

      case 'check': {
        var l2c = s.l2;
        if (l2c.marks.some(function (m) { return !m; })) {
          s.feedback = { text: 'Mark every row as Keep or Toss first.', tone: 'oops' };
          return true;
        }
        var wrong = [], right = 0;
        l2c.rows.forEach(function (r, idx) {
          var shouldKeep = r.aBasis === r.bBasis;
          if ((l2c.marks[idx] === 'keep') === shouldKeep) right++; else wrong.push(idx);
        });
        if (l2c.attempts === 0) s.score += right * 5;
        l2c.attempts++;
        l2c.wrong = wrong;
        if (wrong.length === 0) {
          l2c.key = l2c.rows.filter(function (r) { return r.aBasis === r.bBasis; }).map(function (r) { return r.aBit; });
          l2c.phase = 'key';
          this._sfx('good');
          s.feedback = {
            text: l2c.attempts === 1 ? 'Perfect sifting! +' + right * 5 + ' points.' : 'All rows sorted correctly now.',
            tone: 'good'
          };
        } else {
          this._sfx('bad');
          s.feedback = {
            text: wrong.length + ' row' + (wrong.length > 1 ? 's are' : ' is') + ' not right (row ' +
              wrong.map(function (w) { return w + 1; }).join(', ') + '). Keep a row only when both filters match.',
            tone: 'oops'
          };
        }
        return true;
      }

      case 'transmit': {
        this._transmit();
        this._sfx('send');
        s.feedback = null;
        var self = this, mission = s.l3.m;
        this._later(function () {
          if (self.s.l3 && self.s.l3.m === mission && mission.phase === 'transmit') {
            mission.phase = 'check';
            self.render();
          }
        }, 2400);
        return true;
      }
      case 'skip':
        s.l3.m.phase = 'check';
        return true;

      case 'compare': {
        var m = s.l3.m;
        i = Number(a.index) - 1;
        if (!(i >= 0 && i < m.sifted.length)) {
          // "compare" with no index: pick the first unchecked card
          if (a.index == null) {
            for (var k = 0; k < m.sifted.length; k++) if (m.checked.indexOf(k) === -1) { i = k; break; }
          }
          if (!(i >= 0 && i < m.sifted.length)) return false;
        }
        if (m.checked.indexOf(i) !== -1) {
          s.feedback = { text: 'Card ' + (i + 1) + ' is already checked.', tone: 'info' };
          return true;
        }
        m.checked.push(i);
        var r3 = m.sifted[i];
        if (r3.aBit !== r3.bBit) { m.errors++; this._sfx('alarm'); } else this._sfx('good');
        s.feedback = {
          text: 'Card ' + (i + 1) + ': Alice ' + r3.aBit + ', Bob ' + r3.bBit + '. ' +
            (r3.aBit === r3.bBit ? 'They match.' : 'They do not match! Something changed this photon.'),
          tone: r3.aBit === r3.bBit ? 'good' : 'oops'
        };
        return true;
      }

      case 'decide': {
        var dv = String(a.value || '').toLowerCase();
        var d = (dv === 'keep' || dv === 'safe' || dv === 'use') ? 'keep'
          : (dv === 'abort' || dv === 'spy' || dv === 'stop' || dv === 'reject') ? 'abort' : null;
        if (!d) return false;
        var l3 = s.l3, md = l3.m;
        var left = md.sifted.length - md.checked.length;
        var pts = 0, text, tone;
        if (d === 'abort' && md.eve) {
          pts = 40; l3.caught++; tone = 'good';
          text = 'You caught Eve! She was measuring photons and her mistakes caused errors. Key thrown away safely. +40';
        } else if (d === 'keep' && !md.eve) {
          pts = 30 + 5 * left; l3.safeKeys++; tone = 'good';
          text = 'Safe channel, nobody was listening. You kept ' + left + ' secret key bit' + (left === 1 ? '' : 's') + '. +' + pts;
        } else if (d === 'keep' && md.eve) {
          l3.escaped++; tone = 'oops';
          text = md.errors > 0
            ? 'Eve was listening, and the errors you found were the clue! Any error means a spy in our lab.'
            : 'Eve was listening, but none of the cards you checked showed it. Checking more cards catches her more often.';
        } else {
          pts = 5; l3.falseAlarms++; tone = 'info';
          text = 'False alarm: nobody was listening. Staying safe is good, but you threw away a good key. +5';
        }
        s.score += pts;
        md.outcome = { decision: d, points: pts };
        md.phase = 'outcome';
        l3.history.push({ eve: md.eve, decision: d, errors: md.errors, checked: md.checked.length });
        s.feedback = { text: text, tone: tone };
        this._sfx(tone === 'good' ? 'win' : tone === 'oops' ? 'bad' : 'click');
        return true;
      }

      case 'answer': {
        var q = QUIZ[s.quiz.i];
        var av = a.value != null ? a.value : a.index;
        var idx = -1;
        if (typeof av === 'number' || /^\d+$/.test(String(av))) idx = Number(av) - 1;
        else if (/^[a-c]$/i.test(String(av))) idx = String(av).toLowerCase().charCodeAt(0) - 97;
        if (!(idx >= 0 && idx < q.options.length)) return false;
        s.quiz.answered = idx;
        var good = idx === q.answer;
        if (good) { s.quiz.correct++; s.score += 20; this._sfx('good'); } else this._sfx('bad');
        s.feedback = { text: (good ? 'Correct! +20. ' : 'Not quite. ') + q.why, tone: good ? 'good' : 'oops' };
        return true;
      }

      case 'next':
        s.feedback = null;
        if (s.screen === 'l1') {
          if (s.l1.phase === 'result') {
            s.l1.i++;
            if (s.l1.i < L1_TOTAL) { s.l1.phase = 'choose'; s.l1.bit = null; s.l1.basis = null; s.l1.cur = null; }
            else s.l1.phase = 'summary';
          } else this._setupL2();
        } else if (s.screen === 'l2') {
          this._setupL3();
        } else if (s.screen === 'l3') {
          s.l3.mission++;
          if (s.l3.mission < L3_MISSIONS) this._newMission(); else this._setupQuiz();
        } else if (s.screen === 'quiz') {
          s.quiz.i++;
          s.quiz.answered = null;
          if (s.quiz.i >= QUIZ.length) { this._setupFinal(); this._sfx('win'); }
        }
        return true;
    }
    return false;
  };

  Game.prototype._toSift = function () {
    var l2 = this.s.l2;
    l2.phase = 'sift';
    l2.marks = l2.rows.map(function () { return null; });
    l2.wrong = [];
  };

  // ----- keyboard ------------------------------------------------------------
  Game.prototype._key = function (e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    var t = e.target;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA')) return;
    var k = e.key;
    var kl = k.length === 1 ? k.toLowerCase() : k;
    var allowed = this.allowedActions();
    var has = function (x) { return allowed.indexOf(x) !== -1; };
    var act = null;

    if (kl === 'Enter') {
      // Let a focused button handle Enter itself
      if (t && t !== this.root && t.tagName === 'BUTTON') return;
      var order = ['start', 'send', 'next', 'transmit', 'skip', 'check'];
      for (var i = 0; i < order.length; i++) if (has(order[i])) { act = { type: order[i] }; break; }
    } else if ((kl === '0' || kl === '1') && has('bit')) act = { type: 'bit', value: kl };
    else if (/^[1-9]$/.test(kl) && has('compare')) act = { type: 'compare', index: Number(kl) };
    else if (/^[1-3]$/.test(kl) && has('answer')) act = { type: 'answer', value: Number(kl) };
    else if ((kl === '+' || kl === '=' || kl === 'p') && has('basis')) act = { type: 'basis', value: '+' };
    else if (kl === 'x' && has('basis')) act = { type: 'basis', value: 'x' };
    else if (kl === 's' && has('predict')) act = { type: 'predict', value: 'sure' };
    else if (kl === 'c' && has('predict')) act = { type: 'predict', value: 'coin' };
    else if (kl === 'r' && has('auto')) act = { type: 'auto' };
    else if (kl === 'k' && has('decide')) act = { type: 'decide', value: 'keep' };
    else if (kl === 'a' && has('decide')) act = { type: 'decide', value: 'abort' };
    else if (kl === 'l' && has('skip_level')) act = { type: 'skip_level' };
    else if (kl === 'h') act = { type: 'hint' };
    else if (kl === 'm') act = { type: 'sound_toggle' };
    else if (kl === 'n') act = { type: 'narrator_toggle' };
    else if (kl === 'Escape' && has('back')) act = { type: 'back' };

    if (act) {
      e.preventDefault();
      e.stopPropagation();
      this.dispatch(act, 'keyboard');
    }
  };

  // ----- narration and hints -------------------------------------------------
  Game.prototype.narration = function () {
    var s = this.s, fb = s.feedback ? s.feedback.text + ' ' : '';
    switch (s.screen) {
      case 'title': return 'Quantum Key Courier. Send secret keys with light, and catch the spy. Press Start mission.';
      case 'help': return 'How to play. You are Alice. You send photons to Bob. Each photon carries a bit, 0 or 1, through a straight or diagonal filter. If Bob uses the same filter, he reads your bit. If not, he gets a random bit.';
      case 'l1': {
        var l1 = s.l1;
        if (l1.phase === 'choose') {
          return fb + 'Level 1, Photon Lab. Photon ' + (l1.i + 1) + ' of ' + L1_TOTAL + '. Pick a bit card, 0 or 1, and a filter card, straight or diagonal. Then send the photon.';
        }
        if (l1.phase === 'predict') {
          return 'You sent ' + l1.cur.aBit + ' with the ' + BASIS_NAME[l1.cur.aBasis].toLowerCase() + ' filter. Bob used the ' +
            BASIS_NAME[l1.cur.bBasis].toLowerCase() + ' filter. Will Bob read your bit for sure, or is it a coin flip?';
        }
        if (l1.phase === 'result') return fb + 'Press Next.';
        return 'Level 1 complete. The big rule: same filter, same bit. Different filter, coin flip. Press Next for Level 2.';
      }
      case 'l2': {
        var l2 = s.l2;
        if (l2.phase === 'send') {
          return fb + 'Level 2, Sift the Key. Send ' + L2_TOTAL + ' photons. ' + l2.rows.length + ' sent so far. Pick cards and send, or choose random to send them all.';
        }
        if (l2.phase === 'sift') {
          return fb + 'Now Alice and Bob say their filters out loud, but never their bits. Mark each row: keep it if the filters match, toss it if they are different. Then press Check.';
        }
        return fb + 'Alice and Bob now share a secret key of ' + l2.key.length + ' bits, and they never sent it out loud. Press Next for Level 3.';
      }
      case 'l3': {
        var m = s.l3.m, n = s.l3.mission + 1;
        if (m.phase === 'brief') return 'Level 3, Spy in the Channel. Mission ' + n + ' of ' + L3_MISSIONS + '. Someone might be listening. Send the photons.';
        if (m.phase === 'transmit') return 'Sending ' + L3_PHOTONS + ' photons through the channel.';
        if (m.phase === 'check') {
          return fb + 'You have ' + m.sifted.length + ' key cards. Checked ' + m.checked.length + ', errors ' + m.errors +
            '. Compare cards to look for a spy, then keep the key or abort.';
        }
        return fb + 'Press Next.';
      }
      case 'quiz': {
        var q = QUIZ[s.quiz.i];
        if (s.quiz.answered !== null) return fb + 'Press Next.';
        return 'Quiz question ' + (s.quiz.i + 1) + ' of ' + QUIZ.length + '. ' + q.q + ' ' +
          q.options.map(function (o, i) { return 'Option ' + (i + 1) + ': ' + o; }).join(' ');
      }
      case 'final': {
        var st = s.final.stars.filter(Boolean).length;
        return 'Mission complete! Score ' + s.score + '. You earned ' + st + ' of 3 stars. Your security tip: ' + s.final.tip;
      }
    }
    return '';
  };

  Game.prototype.hintText = function () {
    var s = this.s;
    switch (s.screen) {
      case 'l1':
        if (s.l1.phase === 'predict') return 'Look at the two filters. If they are the same, Bob is sure to read your bit. If they are different, it is a coin flip.';
        return 'Pick any bit and any filter. Try both filters to see what happens.';
      case 'l2':
        if (s.l2.phase === 'sift') return 'Compare the Alice filter column with the Bob filter column. Same symbol means keep.';
        return 'Send photons one by one, or press Random to send them all.';
      case 'l3':
        if (s.l3.m.phase === 'check') return 'In this lab there is no noise. If any checked card does not match, a spy changed it. If several cards all match, the channel is probably safe.';
        return 'Send the photons, then check some key cards.';
      case 'quiz': return 'Think about what a spy or a scammer wants, and what keeps you safe.';
      default: return 'Press Start mission to begin.';
    }
  };

  // ----- summary for voice/AI helpers (never reveals Eve before the decision) -
  Game.prototype.getSummary = function () {
    var s = this.s;
    var out = { version: VERSION, screen: s.screen, score: s.score, allowed: this.allowedActions(), narration: this.narration() };
    if (s.screen === 'l1') {
      out.phase = s.l1.phase; out.photon = s.l1.i + 1; out.total = L1_TOTAL;
      out.selected = { bit: s.l1.bit, filter: s.l1.basis };
      if (s.l1.cur) out.current = { aliceBit: s.l1.cur.aBit, aliceFilter: s.l1.cur.aBasis, bobFilter: s.l1.cur.bBasis, bobBit: s.l1.phase === 'result' ? s.l1.cur.bBit : undefined };
    } else if (s.screen === 'l2') {
      out.phase = s.l2.phase; out.sent = s.l2.rows.length; out.total = L2_TOTAL;
      out.selected = { bit: s.l2.bit, filter: s.l2.basis };
      if (s.l2.phase !== 'send') out.rows = s.l2.rows.map(function (r, i) { return { row: i + 1, aliceFilter: r.aBasis, bobFilter: r.bBasis, mark: s.l2.marks[i] || null }; });
    } else if (s.screen === 'l3') {
      var m = s.l3.m;
      out.phase = m.phase; out.mission = s.l3.mission + 1; out.missions = L3_MISSIONS;
      out.keyCards = m.sifted.length; out.checked = m.checked.length; out.errors = m.errors;
      if (m.phase === 'outcome') out.spyWasThere = m.eve;
    } else if (s.screen === 'quiz') {
      var q = QUIZ[s.quiz.i];
      out.question = s.quiz.i + 1; out.text = q.q; out.options = q.options; out.answered = s.quiz.answered !== null;
    }
    return out;
  };
  Game.prototype.getState = Game.prototype.getSummary;

  // ----- rendering -----------------------------------------------------------
  Game.prototype.render = function () {
    if (!this.root) return;
    var hadFocus = this.root.ownerDocument.activeElement;
    var focusKey = hadFocus && this.root.contains(hadFocus) && hadFocus.getAttribute ? hadFocus.getAttribute('data-fk') : null;
    this.hud.innerHTML = this._hud();
    var screenKey = this._screenKey();
    this.main.innerHTML = '<div class="vqg-wrap">' + this._screen() + '</div>';
    if (screenKey !== this._lastScreenKey) { this.main.scrollTop = 0; this._lastScreenKey = screenKey; }
    // restore focus to the same control (keeps keyboard play smooth)
    if (focusKey) {
      var again = this.root.querySelector('[data-fk="' + focusKey + '"]');
      if (again && !again.disabled) again.focus(); else this.root.focus();
    }
    var text = this.narration();
    if (text !== this.lastNarration) this._announce(text);
    this._emit('state', this.getSummary());
  };

  Game.prototype._screenKey = function () {
    var s = this.s;
    if (s.screen === 'l1') return 'l1:' + s.l1.i + ':' + (s.l1.phase === 'summary');
    if (s.screen === 'l2') return 'l2:' + s.l2.phase;
    if (s.screen === 'l3') return 'l3:' + s.l3.mission + ':' + s.l3.m.phase;
    if (s.screen === 'quiz') return 'q:' + s.quiz.i;
    return s.screen;
  };

  Game.prototype._hud = function () {
    var s = this.s;
    var names = { title: 'Briefing', help: 'How to play', l1: 'Level 1 · Photon Lab', l2: 'Level 2 · Sift the Key', l3: 'Level 3 · Spy in the Channel', quiz: 'Final Quiz', final: 'Mission Report' };
    var voiceBtn = '';
    if (this.voice.available) {
      var vs = this.voice.status;
      var label = vs === 'connected' ? 'Voice: on' : vs === 'connecting' ? 'Voice: connecting…' : vs === 'error' ? 'Voice: retry' : 'Voice: off';
      voiceBtn = '<button class="vqg-tog' + (vs === 'connected' ? ' vqg-live-on' : '') + '" data-action="voice_toggle" data-fk="voice" aria-pressed="' + (vs === 'connected') + '">🎙 ' + label + '</button>';
    }
    return '<span class="vqg-brand">QUANTUM KEY COURIER</span>' +
      '<span class="vqg-level">' + esc(names[s.screen] || '') + '</span>' +
      '<span class="vqg-spacer"></span>' +
      voiceBtn +
      '<button class="vqg-tog" data-action="narrator_toggle" data-fk="narr" aria-pressed="' + s.narrator + '" title="Read aloud (N)">Read aloud: ' + (s.narrator ? 'on' : 'off') + '</button>' +
      '<button class="vqg-tog" data-action="sound_toggle" data-fk="snd" aria-pressed="' + s.sound + '" title="Sound effects (M)">Sound: ' + (s.sound ? 'on' : 'off') + '</button>' +
      (s.screen !== 'title' && s.screen !== 'final' ? '<button class="vqg-tog" data-action="hint" data-fk="hint" title="Hint (H)">Hint</button>' : '') +
      (this.allowedActions().indexOf('skip_level') !== -1
        ? '<button class="vqg-tog" data-action="skip_level" data-fk="skiplvl" title="Skip to the next part without finishing (L)">' + (s.screen === 'quiz' ? 'Skip quiz »' : 'Skip level »') + '</button>'
        : '') +
      '<span class="vqg-score" aria-label="Score">★ ' + s.score + '</span>';
  };

  Game.prototype._feedback = function () {
    var f = this.s.feedback;
    if (!f) return '';
    var cls = f.tone === 'good' ? ' vqg-good' : f.tone === 'oops' ? ' vqg-oops' : '';
    return '<div class="vqg-feedback vqg-pop' + cls + '" role="status">' + esc(f.text) + '</div>';
  };

  Game.prototype._steps = function (done, total) {
    var h = '<div class="vqg-steps" aria-hidden="true">';
    for (var i = 0; i < total; i++) h += '<i class="' + (i < done ? 'is-done' : '') + '"></i>';
    return h + '</div>';
  };

  function photonHtml(bit, basis, extra) {
    if (bit === null || bit === undefined || !basis) return '<span class="vqg-photon vqg-ghost ' + (extra || '') + '">?</span>';
    return '<span class="vqg-photon ' + (extra || '') + '" aria-label="photon ' + bit + ' ' + BASIS_NAME[basis] + '">' + SYMBOL[basis][bit] + '</span>';
  }
  function filterHtml(basis) {
    if (!basis) return '<span class="vqg-filter vqg-unknown">?</span>';
    return '<span class="vqg-filter" aria-label="' + BASIS_NAME[basis] + ' filter">' + BASIS_LABEL[basis] + '</span>';
  }

  Game.prototype._cardPicker = function (lvl) {
    var h = '<div class="vqg-who">Bit card</div><div class="vqg-cards">';
    [0, 1].forEach(function (b) {
      h += '<button class="vqg-card' + (lvl.bit === b ? ' is-on' : '') + '" data-action="bit" data-value="' + b + '" data-fk="bit' + b + '" aria-pressed="' + (lvl.bit === b) + '">' +
        '<span class="vqg-big">' + b + '</span><span class="vqg-cap">key ' + b + '</span></button>';
    });
    h += '</div><div class="vqg-who" style="margin-top:12px">Filter card</div><div class="vqg-cards">';
    ['+', 'x'].forEach(function (b) {
      h += '<button class="vqg-card' + (lvl.basis === b ? ' is-on' : '') + '" data-action="basis" data-value="' + b + '" data-fk="basis' + b + '" aria-pressed="' + (lvl.basis === b) + '">' +
        '<span class="vqg-big">' + BASIS_LABEL[b] + '</span><span class="vqg-cap">' + BASIS_NAME[b] + ' ' + SYMBOL[b][0] + ' ' + SYMBOL[b][1] + '</span></button>';
    });
    return h + '</div>';
  };

  Game.prototype._screen = function () {
    var s = this.s;
    switch (s.screen) {
      case 'title': return this._title();
      case 'help': return this._help();
      case 'l1': return this._l1();
      case 'l2': return this._l2();
      case 'l3': return this._l3();
      case 'quiz': return this._quiz();
      case 'final': return this._final();
    }
    return '';
  };

  Game.prototype._title = function () {
    return '<div class="vqg-center" style="padding-top:28px">' +
      '<span class="vqg-badge">QUANTUM GUARDIAN · CYBER SECURITY LAB</span>' +
      '<h1>Quantum Key Courier</h1>' +
      '<p class="vqg-goal" style="font-size:18px">Send secret keys with light. Catch the spy. Protect the message.</p>' +
      '<div class="vqg-row" style="justify-content:center;margin:22px 0">' +
      photonHtml(0, '+', 'vqg-fly') + photonHtml(1, 'x', 'vqg-fly') + photonHtml(1, '+', 'vqg-fly') + photonHtml(0, 'x', 'vqg-fly') +
      '</div>' +
      '<div class="vqg-row" style="justify-content:center">' +
      '<button class="vqg-btn vqg-primary" data-action="start" data-fk="start">Start mission <span class="vqg-kbd">Enter</span></button>' +
      '<button class="vqg-btn" data-action="help" data-fk="help">How to play</button>' +
      '</div>' +
      '<p class="vqg-small" style="margin-top:22px">3–5 minutes · Mouse or keyboard · No personal details are required.</p>' +
      '</div>';
  };

  Game.prototype._help = function () {
    var leg = '';
    ['+', 'x'].forEach(function (b) {
      [0, 1].forEach(function (bit) {
        leg += '<div>' + photonHtml(bit, b, 'vqg-sm') + '<span>bit <b>' + bit + '</b> with the ' + BASIS_NAME[b].toLowerCase() + ' filter (' + BASIS_LABEL[b] + ')</span></div>';
      });
    });
    return '<h2>How to play</h2>' +
      '<p class="vqg-goal">You are <b class="vqg-cyan">Alice</b>, a courier in the security centre. You send a secret key to <b class="vqg-mag">Bob</b> using single particles of light called <b>photons</b>.</p>' +
      '<div class="vqg-panel"><h3>Photon cards</h3><div class="vqg-legend">' + leg + '</div></div>' +
      '<div class="vqg-panel" style="margin-top:12px"><h3>The one big rule</h3>' +
      '<p class="vqg-rule">Same filter → Bob reads your bit. Different filter → coin flip.</p>' +
      '<p>Measuring a photon changes it. So if a spy called <b class="vqg-mag">Eve</b> peeks at the photons, she leaves mistakes behind, and you can catch her.</p></div>' +
      '<div class="vqg-panel" style="margin-top:12px"><h3>Keys</h3>' +
      '<p class="vqg-small">0 / 1 bit card · + or P straight filter · X diagonal filter · Enter send / next · S sure · C coin flip · R random photons · 1–9 compare card · K keep key · A abort · L skip level · H hint · N read aloud · M sound</p></div>' +
      '<div class="vqg-row" style="margin-top:16px"><button class="vqg-btn vqg-primary" data-action="' + (s_prevPlaying(this.s) ? 'back' : 'start') + '" data-fk="go">' + (s_prevPlaying(this.s) ? 'Back to the game' : 'Start mission') + '</button>' +
      (s_prevPlaying(this.s) ? '' : '<button class="vqg-btn" data-action="back" data-fk="back">Back</button>') + '</div>';
  };
  function s_prevPlaying(s) { return s.prev && s.prev !== 'title' && s.prev !== 'help'; }

  Game.prototype._l1 = function () {
    var l1 = this.s.l1;
    var h = '<h2>Level 1 · Photon Lab</h2>' +
      '<p class="vqg-goal">You are Alice. Send photons to Bob and discover the one big rule of quantum keys.</p>' +
      this._steps(l1.i + (l1.phase === 'choose' ? 0 : 1), L1_TOTAL);

    if (l1.phase === 'summary') {
      return h + '<div class="vqg-panel vqg-pop vqg-center">' +
        '<h3>Rule unlocked</h3>' +
        '<p class="vqg-rule"><span class="vqg-ok">Same filter → same bit.</span> <span class="vqg-warn">Different filter → coin flip.</span></p>' +
        '<p>You predicted ' + l1.correct + ' of ' + L1_TOTAL + ' photons correctly. Measuring a photon with the wrong filter scrambles it, and that is exactly how we will catch a spy.</p>' +
        '<button class="vqg-btn vqg-primary" data-action="next" data-fk="next">Go to Level 2 <span class="vqg-kbd">Enter</span></button></div>';
    }

    var cur = l1.cur;
    var alice = '<div class="vqg-panel"><div class="vqg-who">Alice (you)</div>' +
      (l1.phase === 'choose' ? this._cardPicker(l1) :
        '<div class="vqg-row">' + photonHtml(cur.aBit, cur.aBasis) + '<div>bit <b>' + cur.aBit + '</b><br>filter <b>' + BASIS_LABEL[cur.aBasis] + '</b></div></div>') +
      '</div>';
    var channel = '<div class="vqg-channel">' +
      (l1.phase === 'choose'
        ? photonHtml(l1.bit, l1.basis) + '<span class="vqg-small">' + (l1.bit !== null && l1.basis ? 'Ready to send' : 'Pick a bit card and a filter card') + '</span>' +
          '<button class="vqg-btn vqg-primary" data-action="send" data-fk="send"' + (l1.bit !== null && l1.basis ? '' : ' disabled') + '>Send photon <span class="vqg-kbd">Enter</span></button>'
        : photonHtml(cur.aBit, cur.aBasis, 'vqg-fly') + '<span class="vqg-small">Photon ' + (l1.i + 1) + ' arrived at Bob</span>') +
      '</div>';
    var bob = '<div class="vqg-panel"><div class="vqg-who">Bob</div>' +
      (l1.phase === 'choose'
        ? '<div class="vqg-row">' + filterHtml(null) + '<span class="vqg-small">Bob picks his filter at random.</span></div>'
        : '<div class="vqg-row">' + filterHtml(cur.bBasis) + '<span>Bob used the <b>' + BASIS_NAME[cur.bBasis].toLowerCase() + '</b> filter</span></div>' +
          (l1.phase === 'result' ? '<div style="margin-top:10px">Bob read: <span class="vqg-big-bit vqg-pop ' + (cur.bBit === cur.aBit ? 'vqg-ok' : 'vqg-bad') + '">' + cur.bBit + '</span></div>' : '')) +
      '</div>';

    h += '<div class="vqg-grid3">' + alice + channel + bob + '</div>';

    if (l1.phase === 'predict') {
      h += '<div class="vqg-panel vqg-pop"><h3>Predict: will Bob read your bit <i>for sure</i>?</h3><div class="vqg-row">' +
        '<button class="vqg-btn" data-action="predict" data-value="sure" data-fk="sure">Yes, for sure <span class="vqg-kbd">S</span></button>' +
        '<button class="vqg-btn" data-action="predict" data-value="coin" data-fk="coin">No, it is a coin flip <span class="vqg-kbd">C</span></button>' +
        '</div></div>';
    }
    h += this._feedback();
    if (l1.phase === 'result') {
      h += '<div class="vqg-row" style="margin-top:12px"><button class="vqg-btn vqg-primary" data-action="next" data-fk="next">' +
        (l1.i + 1 < L1_TOTAL ? 'Next photon' : 'Finish level') + ' <span class="vqg-kbd">Enter</span></button></div>';
    }
    if (l1.log.length) {
      h += '<div class="vqg-panel" style="margin-top:14px"><h3>Lab notebook</h3><table class="vqg-table"><thead><tr><th>#</th><th>Alice bit</th><th>Alice filter</th><th>Bob filter</th><th>Bob read</th><th>Same filter?</th></tr></thead><tbody>';
      l1.log.forEach(function (r, i) {
        var same = r.aBasis === r.bBasis;
        h += '<tr class="' + (same ? 'is-match' : '') + '"><td>' + (i + 1) + '</td><td>' + r.aBit + '</td><td>' + BASIS_LABEL[r.aBasis] + '</td><td>' + BASIS_LABEL[r.bBasis] + '</td><td class="' + (r.bBit === r.aBit ? 'vqg-ok' : 'vqg-bad') + '">' + r.bBit + '</td><td>' + (same ? 'yes' : 'no') + '</td></tr>';
      });
      h += '</tbody></table></div>';
    }
    return h;
  };

  Game.prototype._l2 = function () {
    var l2 = this.s.l2;
    var h = '<h2>Level 2 · Sift the Key</h2>';
    if (l2.phase === 'send') {
      h += '<p class="vqg-goal">Send ' + L2_TOTAL + ' photons. Bob measures each one with a random filter.</p>' + this._steps(l2.rows.length, L2_TOTAL);
      h += '<div class="vqg-grid3"><div class="vqg-panel"><div class="vqg-who">Alice (you)</div>' + this._cardPicker(l2) + '</div>' +
        '<div class="vqg-channel">' + photonHtml(l2.bit, l2.basis) +
        '<span class="vqg-small">' + l2.rows.length + ' of ' + L2_TOTAL + ' sent</span>' +
        '<button class="vqg-btn vqg-primary" data-action="send" data-fk="send"' + (l2.bit !== null && l2.basis ? '' : ' disabled') + '>Send photon <span class="vqg-kbd">Enter</span></button>' +
        '<button class="vqg-btn" data-action="auto" data-fk="auto">Send the rest at random <span class="vqg-kbd">R</span></button></div>' +
        '<div class="vqg-panel"><div class="vqg-who">Bob</div><p class="vqg-small">Bob writes down his filter and what he read. Nobody knows yet which bits are good.</p>' +
        '<div class="vqg-row">' + l2.rows.map(function (r) { return photonHtml(r.aBit, r.aBasis, 'vqg-sm vqg-pop'); }).join('') + '</div></div></div>';
      return h + this._feedback();
    }

    if (l2.phase === 'sift') {
      h += '<p class="vqg-goal">Alice and Bob say their <b>filters</b> out loud, but never their bits. Keep a row only when the filters match.</p>';
    } else {
      h += '<p class="vqg-goal">Sifting complete.</p>';
    }
    h += '<div class="vqg-panel"><table class="vqg-table"><thead><tr><th>Row</th><th>Alice filter</th><th>Bob filter</th><th>Alice bit</th><th>Bob read</th><th>Keep or toss?</th></tr></thead><tbody>';
    l2.rows.forEach(function (r, i) {
      var m = l2.marks[i];
      var wrong = l2.wrong.indexOf(i) !== -1;
      var match = r.aBasis === r.bBasis;
      var showBits = l2.phase === 'key';
      h += '<tr class="' + (wrong ? 'is-wrong' : (showBits && match ? 'is-match' : '')) + '"><td>' + (i + 1) + '</td>' +
        '<td class="vqg-cyan"><b>' + BASIS_LABEL[r.aBasis] + '</b></td><td class="vqg-mag"><b>' + BASIS_LABEL[r.bBasis] + '</b></td>' +
        '<td>' + (showBits ? r.aBit : '<span class="vqg-small">secret</span>') + '</td>' +
        '<td>' + (showBits ? r.bBit : '<span class="vqg-small">secret</span>') + '</td><td>';
      if (l2.phase === 'sift') {
        h += '<button class="vqg-mark' + (m === 'keep' ? ' is-keep' : '') + '" data-action="mark" data-index="' + (i + 1) + '" data-value="keep" data-fk="k' + i + '">Keep</button> ' +
          '<button class="vqg-mark' + (m === 'toss' ? ' is-toss' : '') + '" data-action="mark" data-index="' + (i + 1) + '" data-value="toss" data-fk="t' + i + '">Toss</button>';
      } else {
        h += match ? '<span class="vqg-ok">kept</span>' : '<span class="vqg-small">tossed</span>';
      }
      h += '</td></tr>';
    });
    h += '</tbody></table></div>';
    if (l2.phase === 'sift') {
      h += '<div class="vqg-row" style="margin-top:12px"><button class="vqg-btn vqg-primary" data-action="check" data-fk="check">Check my sifting <span class="vqg-kbd">Enter</span></button></div>';
      return h + this._feedback();
    }
    h += this._feedback();
    h += '<div class="vqg-panel vqg-pop" style="margin-top:12px"><h3>Your shared secret key</h3>';
    if (l2.key.length) {
      h += '<div class="vqg-keybits">' + l2.key.map(function (b) { return '<span class="vqg-keybit">' + b + '</span>'; }).join('') + '</div>' +
        '<p>Alice and Bob have the <b>same</b> key, and the bits themselves were never said out loud. Only the filters were.</p>';
    } else {
      h += '<p>No filters matched this time. Real systems send thousands of photons, so there are always plenty of matches.</p>';
    }
    h += '<button class="vqg-btn vqg-primary" data-action="next" data-fk="next">Go to Level 3 <span class="vqg-kbd">Enter</span></button></div>';
    return h;
  };

  Game.prototype._l3 = function () {
    var l3 = this.s.l3, m = l3.m;
    var h = '<h2>Level 3 · Spy in the Channel</h2>' +
      '<p class="vqg-goal">Mission ' + (l3.mission + 1) + ' of ' + L3_MISSIONS + '. Eve the spy might be secretly measuring photons. Find out before you trust the key.</p>' +
      this._steps(l3.mission + (m.phase === 'outcome' ? 1 : 0), L3_MISSIONS);

    if (m.phase === 'brief') {
      return h + '<div class="vqg-panel vqg-center vqg-pop">' +
        '<div class="vqg-eve" style="justify-content:center">' + EVE_SVG + '<span>Is Eve on the line?</span></div>' +
        '<p>You and Bob will send ' + L3_PHOTONS + ' photons and keep the ones where your filters match. Then you compare a few key cards out loud. <b>Any mismatch means someone changed the photons.</b></p>' +
        '<button class="vqg-btn vqg-primary" data-action="transmit" data-fk="transmit">Send ' + L3_PHOTONS + ' photons <span class="vqg-kbd">Enter</span></button></div>' + this._feedback();
    }
    if (m.phase === 'transmit') {
      var st = '<div class="vqg-stream">';
      m.rows.forEach(function (r, i) {
        st += photonHtml(r.aBit, r.aBasis, 'vqg-sm').replace('class="vqg-photon vqg-sm"', 'class="vqg-photon vqg-sm" style="animation-delay:' + (i * 0.12).toFixed(2) + 's"');
      });
      st += '</div>';
      return h + '<div class="vqg-channel" style="min-height:200px">' + st +
        '<span class="vqg-small">Sending photons… then Alice and Bob sift by filters.</span>' +
        '<button class="vqg-btn" data-action="skip" data-fk="skip">Skip <span class="vqg-kbd">Enter</span></button></div>';
    }

    var left = m.sifted.length - m.checked.length;
    h += '<div class="vqg-panel"><div class="vqg-meter">' +
      '<span>Key cards: <b>' + m.sifted.length + '</b></span>' +
      '<span>Checked: <b>' + m.checked.length + '</b></span>' +
      '<span>Errors: <b class="' + (m.errors ? 'vqg-bad' : 'vqg-ok') + '">' + m.errors + '</b></span>' +
      '<span>Secret bits left: <b class="vqg-cyan">' + left + '</b></span></div>' +
      '<p class="vqg-small" style="margin:8px 0 0">Click a card to compare Alice\'s bit with Bob\'s bit out loud (Alice = Bob means they match). Checked cards cannot be used in the key any more.</p>' +
      '<div class="vqg-check-grid">';
    m.sifted.forEach(function (r, i) {
      var done = m.checked.indexOf(i) !== -1;
      var same = r.aBit === r.bBit;
      if (done || m.phase === 'outcome') {
        var cls = done ? (same ? ' is-same' : ' is-diff') : '';
        h += '<button class="vqg-check' + cls + '" disabled aria-label="card ' + (i + 1) + '">' +
          '<span class="vqg-n">card ' + (i + 1) + '</span>' +
          (done ? '<span class="vqg-v">' + r.aBit + (same ? ' = ' : ' ≠ ') + r.bBit + '</span><span class="vqg-n">' + (same ? 'match' : 'ERROR') + '</span>'
            : '<span class="vqg-v">' + (m.outcome && m.outcome.decision === 'keep' ? '🔒' : '·') + '</span><span class="vqg-n">' + (m.outcome && m.outcome.decision === 'keep' ? 'in key' : 'unused') + '</span>') +
          '</button>';
      } else {
        h += '<button class="vqg-check" data-action="compare" data-index="' + (i + 1) + '" data-fk="c' + i + '" aria-label="compare card ' + (i + 1) + '">' +
          '<span class="vqg-n">card ' + (i + 1) + '</span><span class="vqg-v">?</span><span class="vqg-n">compare' + (i < 9 ? ' (' + (i + 1) + ')' : '') + '</span></button>';
      }
    });
    h += '</div></div>';

    h += this._feedback();
    if (m.phase === 'check') {
      h += '<div class="vqg-row" style="margin-top:12px">' +
        '<button class="vqg-btn vqg-safe" data-action="decide" data-value="keep" data-fk="keep">Keep the key: channel is safe <span class="vqg-kbd">K</span></button>' +
        '<button class="vqg-btn vqg-danger" data-action="decide" data-value="abort" data-fk="abort">Abort: spy detected! <span class="vqg-kbd">A</span></button></div>';
    } else {
      h += '<div class="vqg-panel vqg-pop" style="margin-top:12px"><div class="vqg-eve">' + EVE_SVG +
        '<span>' + (m.eve ? '<span class="vqg-mag">Eve WAS listening on this mission.</span>' : '<span class="vqg-ok">Nobody was listening on this mission.</span>') + '</span></div>' +
        '<div class="vqg-row" style="margin-top:12px"><button class="vqg-btn vqg-primary" data-action="next" data-fk="next">' +
        (l3.mission + 1 < L3_MISSIONS ? 'Next mission' : 'Go to the final quiz') + ' <span class="vqg-kbd">Enter</span></button></div></div>';
    }
    return h;
  };

  Game.prototype._quiz = function () {
    var qz = this.s.quiz, q = QUIZ[qz.i];
    var h = '<h2>Final Quiz</h2><p class="vqg-goal">Question ' + (qz.i + 1) + ' of ' + QUIZ.length + '</p>' + this._steps(qz.i + (qz.answered !== null ? 1 : 0), QUIZ.length) +
      '<div class="vqg-panel vqg-pop"><h3>' + esc(q.q) + '</h3>';
    q.options.forEach(function (o, i) {
      var cls = '';
      if (qz.answered !== null) {
        if (i === q.answer) cls = ' is-right';
        else if (i === qz.answered) cls = ' is-wrong';
      }
      h += '<button class="vqg-btn vqg-quiz-opt' + cls + '" data-action="answer" data-value="' + (i + 1) + '" data-fk="o' + i + '"' + (qz.answered !== null ? ' disabled' : '') + '>' +
        '<span class="vqg-kbd" style="margin:0 8px 0 0">' + (i + 1) + '</span>' + esc(o) + '</button>';
    });
    h += '</div>' + this._feedback();
    if (qz.answered !== null) {
      h += '<div class="vqg-row" style="margin-top:12px"><button class="vqg-btn vqg-primary" data-action="next" data-fk="next">' +
        (qz.i + 1 < QUIZ.length ? 'Next question' : 'See mission report') + ' <span class="vqg-kbd">Enter</span></button></div>';
    }
    return h;
  };

  Game.prototype._final = function () {
    var s = this.s, f = s.final, l3 = s.l3 || {};
    var starLabels = ['Every level completed', 'No spy escaped', 'Perfect quiz'];
    var stars = f.stars.map(function (on) { return '<span class="' + (on ? '' : 'vqg-star-off') + '">★</span>'; }).join('');
    return '<div class="vqg-center"><span class="vqg-badge">MISSION REPORT</span><h1>Key delivered!</h1>' +
      '<div class="vqg-stars vqg-warn" aria-label="' + f.stars.filter(Boolean).length + ' of 3 stars">' + stars + '</div>' +
      '<p class="vqg-small">' + starLabels.map(function (l, i) { return (f.stars[i] ? '✓ ' : '✗ ') + l; }).join(' · ') + '</p>' +
      '<p style="font-size:22px;font-weight:700">Score: ' + s.score + '</p>' +
      (s.skipped.length ? '<p class="vqg-small">Skipped: ' + esc(s.skipped.join(', ')) + '. Play again and finish every level for the first star.</p>' : '') +
      '</div>' +
      '<div class="vqg-panel"><div class="vqg-meter"><span>Spies caught: <b class="vqg-ok">' + (l3.caught || 0) + '</b></span>' +
      '<span>Spies escaped: <b class="vqg-bad">' + (l3.escaped || 0) + '</b></span>' +
      '<span>Safe keys kept: <b class="vqg-cyan">' + (l3.safeKeys || 0) + '</b></span>' +
      '<span>False alarms: <b>' + (l3.falseAlarms || 0) + '</b></span></div>' +
      '<p style="margin-bottom:0">What you used today is the idea behind <b>BB84</b>, a quantum key method invented by Charles Bennett and Gilles Brassard in 1984. Because measuring a photon changes it, a spy cannot copy the key without leaving clues.</p></div>' +
      '<div class="vqg-tip vqg-pop" style="margin-top:14px"><div class="vqg-who">Security tip card collected</div><p style="font-size:18px;margin:0">' + esc(f.tip) + '</p></div>' +
      '<div class="vqg-row" style="margin-top:16px;justify-content:center"><button class="vqg-btn vqg-primary" data-action="restart" data-fk="restart">Play again</button></div>';
  };

  // ----- narration output (screen reader + optional browser speech) ----------
  Game.prototype._announce = function (text, force) {
    if (!text) return;
    if (!force && text === this.lastNarration) return;
    this.lastNarration = text;
    this.live.textContent = text;
    this._emit('narrate', { text: text });
    if (this.s.narrator && !this.voiceSpeaks) this._speak(text);
  };
  Game.prototype._speak = function (text) {
    var ss = global.speechSynthesis;
    if (!ss || !global.SpeechSynthesisUtterance) return;
    try {
      ss.cancel();
      var u = new global.SpeechSynthesisUtterance(text);
      u.lang = 'en-GB';
      u.rate = 1;
      var voices = ss.getVoices ? ss.getVoices() : [];
      var v = voices.filter(function (x) { return /en-GB/i.test(x.lang); })[0] || voices.filter(function (x) { return /^en/i.test(x.lang); })[0];
      if (v) u.voice = v;
      ss.speak(u);
    } catch (e) { /* speech not available in this host */ }
  };
  Game.prototype._stopSpeech = function () {
    try { if (global.speechSynthesis) global.speechSynthesis.cancel(); } catch (e) { /* ignore */ }
  };

  // ----- sound effects (Web Audio, generated, no files) ----------------------
  Game.prototype._sfx = function (name) {
    if (!this.s.sound) return;
    var AC = global.AudioContext || global.webkitAudioContext;
    if (!AC) return;
    try {
      if (!this.audio) this.audio = new AC();
      var ctx = this.audio;
      if (ctx.state === 'suspended' && ctx.resume) ctx.resume();
      var seq = {
        click: [[660, 0.04, 'square']],
        send: [[440, 0.07, 'sine'], [880, 0.09, 'sine']],
        good: [[660, 0.08, 'triangle'], [990, 0.12, 'triangle']],
        bad: [[300, 0.12, 'sawtooth'], [200, 0.14, 'sawtooth']],
        alarm: [[880, 0.08, 'square'], [440, 0.08, 'square'], [880, 0.08, 'square']],
        win: [[523, 0.09, 'triangle'], [659, 0.09, 'triangle'], [784, 0.09, 'triangle'], [1046, 0.16, 'triangle']]
      }[name];
      if (!seq) return;
      var t = ctx.currentTime;
      seq.forEach(function (n) {
        var o = ctx.createOscillator(), g = ctx.createGain();
        o.type = n[2]; o.frequency.value = n[0];
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(0.06, t + 0.01);
        g.gain.exponentialRampToValueAtTime(0.0001, t + n[1]);
        o.connect(g); g.connect(ctx.destination);
        o.start(t); o.stop(t + n[1] + 0.02);
        t += n[1];
      });
    } catch (e) { /* audio not available */ }
  };

  // ----- timers and teardown -------------------------------------------------
  Game.prototype._later = function (fn, ms) {
    var self = this;
    var id = setTimeout(function () {
      self.timers = self.timers.filter(function (x) { return x !== id; });
      fn();
    }, ms);
    this.timers.push(id);
  };
  Game.prototype._clearTimers = function () {
    this.timers.forEach(clearTimeout);
    this.timers = [];
  };

  /** Called by a voice add-on: 'off' | 'connecting' | 'connected' | 'error' */
  Game.prototype.setVoiceStatus = function (status) {
    this.voice.available = true;
    this.voice.status = status;
    // While the voice assistant is connected, it speaks instead of the browser narrator.
    this.voiceSpeaks = status === 'connected';
    if (this.voiceSpeaks) this._stopSpeech();
    if (this.hud) this.hud.innerHTML = this._hud();
  };
  Game.prototype.setVoiceAvailable = function (yes) {
    this.voice.available = !!yes;
    if (this.hud) this.hud.innerHTML = this._hud();
  };

  Game.prototype.destroy = function () {
    this._clearTimers();
    this._stopSpeech();
    if (this.audio && this.audio.close) { try { this.audio.close(); } catch (e) { /* ignore */ } }
    if (this.root) {
      this.root.removeEventListener('click', this._onClick);
      this.root.removeEventListener('keydown', this._onKey);
      this.root.innerHTML = '';
      this.root.classList.remove('vqg-root');
    }
    this._emit('destroy', {});
    this.listeners = {};
    this.root = null;
    var i = instances.indexOf(this);
    if (i !== -1) instances.splice(i, 1);
  };

  // ---------------------------------------------------------------------------
  // Public API
  // ---------------------------------------------------------------------------
  var instances = [];
  var mountCalls = 0;
  var readyHooks = [];

  function mount(el, opts) {
    mountCalls++;
    if (typeof el === 'string') el = document.querySelector(el);
    if (!el) throw new Error('QuantumGuardianGame.mount: container element not found');
    var g = new Game(el, opts);
    instances.push(g);
    if (!opts || opts.autofocus !== false) { try { el.focus({ preventScroll: true }); } catch (e) { el.focus(); } }
    readyHooks.slice().forEach(function (fn) { try { fn(g); } catch (e) { if (global.console) console.error(e); } });
    return g;
  }

  var api = {
    version: VERSION,
    mount: mount,
    /** All live game instances. */
    instances: function () { return instances.slice(); },
    /** Run fn(game) for every game mounted now and later (used by the voice add-on). */
    onReady: function (fn) {
      readyHooks.push(fn);
      instances.forEach(function (g) { try { fn(g); } catch (e) { if (global.console) console.error(e); } });
    },
    // exposed for tests
    _internals: { measure: measure, QUIZ: QUIZ }
  };
  global.QuantumGuardianGame = api;

  // Auto-mount: into #quantum-guardian-game or [data-quantum-guardian-game],
  // or full page if the host page did not mount the game itself.
  var currentScript = typeof document !== 'undefined' ? document.currentScript : null;
  function autoMount() {
    if (currentScript && currentScript.getAttribute('data-autostart') === 'false') return;
    setTimeout(function () {
      if (mountCalls > 0) return;
      var el = document.getElementById('quantum-guardian-game') || document.querySelector('[data-quantum-guardian-game]');
      if (!el) {
        el = document.createElement('div');
        el.id = 'quantum-guardian-game';
        el.style.cssText = 'position:fixed;inset:0;';
        document.body.style.margin = '0';
        document.body.appendChild(el);
      }
      mount(el, {});
    }, 0);
  }
  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', autoMount);
    else autoMount();
  }
})(typeof window !== 'undefined' ? window : this);
