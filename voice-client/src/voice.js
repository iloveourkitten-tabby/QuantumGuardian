/*!
 * Quantum Key Courier - Voice add-on (Pipecat client)
 * Lets players talk to "Q-Bot" to play the game by voice.
 *
 * Load AFTER quantum-key-courier.js:
 *   <script src="quantum-key-courier.js"></script>
 *   <script src="quantum-key-courier-voice.js" data-voice-server="http://localhost:7860"></script>
 *
 * Or configure before loading:
 *   window.VQG_VOICE_CONFIG = { serverUrl: 'https://your-bot-server', mode: 'push' };
 *
 * Privacy: the game asks for consent before the microphone is used. Nothing is recorded
 * or stored by this add-on. Push-to-talk is the default (the mic is only open while the
 * Talk button or the V key is held).
 *
 * AI disclosure: written with the help of Claude (Anthropic), reviewed by the student author.
 */
import { PipecatClient } from '@pipecat-ai/client-js';
import { SmallWebRTCTransport, WavMediaManager } from '@pipecat-ai/small-webrtc-transport';
// WavMediaManager uses only the browser's own audio APIs. The default media manager
// downloads extra code from Daily's CDN at runtime, which a locked-down the host platform
// browser panel may block.

const script = typeof document !== 'undefined' ? document.currentScript : null;

function readConfig() {
  const cfg = Object.assign({}, (typeof window !== 'undefined' && window.VQG_VOICE_CONFIG) || {});
  if (script) {
    if (!cfg.serverUrl && script.getAttribute('data-voice-server')) cfg.serverUrl = script.getAttribute('data-voice-server');
    if (!cfg.mode && script.getAttribute('data-voice-mode')) cfg.mode = script.getAttribute('data-voice-mode');
  }
  cfg.serverUrl = (cfg.serverUrl || 'http://localhost:7860').replace(/\/+$/, '');
  cfg.mode = cfg.mode === 'open' ? 'open' : 'push'; // 'push' = push-to-talk, 'open' = always listening
  return cfg;
}

const CSS = `
.vqgv-talk{position:absolute;right:18px;bottom:18px;z-index:20;display:flex;flex-direction:column;align-items:flex-end;gap:8px;pointer-events:none}
.vqgv-talk>*{pointer-events:auto}
.vqgv-btn{font:inherit;font-weight:700;color:#04203a;background:linear-gradient(90deg,#3be3ff,#ff5ad9);border:none;border-radius:999px;padding:14px 22px;cursor:pointer;box-shadow:0 6px 24px rgba(0,0,0,.4);user-select:none;touch-action:none}
.vqgv-btn.is-live{animation:vqgv-pulse 1s ease-in-out infinite;background:linear-gradient(90deg,#3ee07a,#3be3ff)}
@keyframes vqgv-pulse{0%,100%{box-shadow:0 0 0 0 rgba(62,224,122,.6)}50%{box-shadow:0 0 0 12px rgba(62,224,122,0)}}
.vqgv-cap{max-width:360px;font-size:13px;color:#eef2ff;background:rgba(10,15,34,.92);border:1px solid #2b3d78;border-radius:12px;padding:8px 12px}
.vqgv-cap b{color:#3be3ff}
.vqgv-overlay{position:absolute;inset:0;z-index:30;display:flex;align-items:center;justify-content:center;background:rgba(5,8,20,.78)}
.vqgv-dialog{max-width:480px;margin:16px;background:#111a36;border:1px solid #2b3d78;border-radius:18px;padding:22px;color:#eef2ff}
.vqgv-dialog h3{margin:0 0 10px;font-size:20px}
.vqgv-dialog ul{margin:8px 0 14px;padding-left:20px}
.vqgv-row{display:flex;gap:10px;flex-wrap:wrap}
.vqgv-dialog button{font:inherit;font-weight:600;border-radius:12px;padding:10px 18px;cursor:pointer;border:1px solid #2b3d78;color:#eef2ff;background:#16224a}
.vqgv-dialog .vqgv-yes{background:linear-gradient(90deg,#1aa6c9,#7b3fe0);border-color:transparent}
`;

function injectCss(doc) {
  if (doc.getElementById('vqgv-style')) return;
  const st = doc.createElement('style');
  st.id = 'vqgv-style';
  st.textContent = CSS;
  (doc.head || doc.documentElement).appendChild(st);
}

class VoiceController {
  constructor(game, cfg) {
    this.game = game;
    this.cfg = cfg;
    this.client = null;
    this.status = 'off';
    this.consent = false;
    this.listening = false;
    this.lastStateJson = '';
    this.root = game.root;
    injectCss(this.root.ownerDocument);

    game.setVoiceAvailable(true);
    game.on('voice_toggle', () => this.toggle());
    game.on('state', (summary) => this.sendState(summary));
    game.on('narrate', ({ text }) => this.send('narrate', { text }));
    game.on('destroy', () => this.disconnect());

    this.onKeyDown = (e) => {
      if (this.cfg.mode !== 'push' || this.status !== 'connected') return;
      if ((e.key === 'v' || e.key === 'V') && !e.repeat) { e.preventDefault(); e.stopPropagation(); this.setListening(true); }
    };
    this.onKeyUp = (e) => {
      if (this.cfg.mode !== 'push') return;
      if (e.key === 'v' || e.key === 'V') { e.preventDefault(); e.stopPropagation(); this.setListening(false); }
    };
    // capture phase so the game does not treat V as a game key
    this.root.addEventListener('keydown', this.onKeyDown, true);
    this.root.addEventListener('keyup', this.onKeyUp, true);
  }

  // ----- UI ------------------------------------------------------------------
  setStatus(status) {
    this.status = status;
    this.game.setVoiceStatus(status);
    this.renderTalk();
  }

  renderTalk(caption) {
    let box = this.root.querySelector('.vqgv-talk');
    if (this.status !== 'connected') { if (box) box.remove(); return; }
    if (!box) {
      box = this.root.ownerDocument.createElement('div');
      box.className = 'vqgv-talk';
      box.innerHTML = '<div class="vqgv-cap" aria-live="polite"></div><button class="vqgv-btn" type="button"></button>';
      this.root.appendChild(box);
      const btn = box.querySelector('.vqgv-btn');
      if (this.cfg.mode === 'push') {
        btn.addEventListener('pointerdown', (e) => { e.preventDefault(); btn.setPointerCapture && btn.setPointerCapture(e.pointerId); this.setListening(true); });
        const stop = () => this.setListening(false);
        btn.addEventListener('pointerup', stop);
        btn.addEventListener('pointercancel', stop);
        btn.addEventListener('lostpointercapture', stop);
      } else {
        btn.addEventListener('click', () => this.setListening(!this.listening));
      }
    }
    const btn = box.querySelector('.vqgv-btn');
    btn.classList.toggle('is-live', this.listening);
    btn.textContent = this.cfg.mode === 'push'
      ? (this.listening ? 'Listening… (release to send)' : 'Hold to talk to Q-Bot (V)')
      : (this.listening ? 'Listening… click to mute' : 'Mic muted, click to talk');
    const cap = box.querySelector('.vqgv-cap');
    if (caption !== undefined) cap.innerHTML = caption;
    cap.style.display = cap.innerHTML ? '' : 'none';
  }

  showConsent() {
    if (this.root.querySelector('.vqgv-overlay')) return;
    const ov = this.root.ownerDocument.createElement('div');
    ov.className = 'vqgv-overlay';
    ov.innerHTML =
      '<div class="vqgv-dialog" role="dialog" aria-modal="true" aria-labelledby="vqgv-t">' +
      '<h3 id="vqgv-t">Turn on voice play?</h3>' +
      '<p>You can talk to <b>Q-Bot</b> to play the game.</p>' +
      '<ul>' +
      '<li>Your voice goes to the Q-Bot voice server so it can understand you. Your teacher can tell you whether it runs on this computer or uses an online AI service.</li>' +
      '<li>This game does not record or save your voice or what you say.</li>' +
      '<li>Never say personal details like your full name, address or passwords.</li>' +
      '<li>Ask your teacher first if you are not sure.</li>' +
      '</ul>' +
      '<div class="vqgv-row"><button class="vqgv-yes" type="button">Turn on voice</button><button class="vqgv-no" type="button">No thanks</button></div>' +
      '</div>';
    this.root.appendChild(ov);
    const close = () => { ov.remove(); this.root.focus(); };
    ov.querySelector('.vqgv-yes').addEventListener('click', () => { this.consent = true; close(); this.connect(); });
    ov.querySelector('.vqgv-no').addEventListener('click', close);
    ov.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Escape') close(); });
    ov.querySelector('.vqgv-yes').focus();
  }

  // ----- connection ------------------------------------------------------------
  toggle() {
    if (this.status === 'connected' || this.status === 'connecting') this.disconnect();
    else if (!this.consent) this.showConsent();
    else this.connect();
  }

  async connect() {
    if (this.client) return;
    this.setStatus('connecting');
    const transport = new SmallWebRTCTransport({ mediaManager: new WavMediaManager() });
    const client = new PipecatClient({
      transport,
      enableMic: true,
      enableCam: false,
      callbacks: {
        onBotReady: () => {
          this.setStatus('connected');
          this.setListening(this.cfg.mode === 'open');
          this.lastStateJson = '';
          this.sendState(this.game.getSummary());
        },
        onDisconnected: () => this.cleanup('off'),
        // SmallWebRTC hands us Q-Bot's audio track; we play it in a hidden <audio> element.
        onTrackStarted: (track, participant) => {
          if (track && track.kind === 'audio' && !(participant && participant.local)) this.playBotAudio(track);
        },
        onServerMessage: (data) => this.onServerMessage(data),
        onUserTranscript: (d) => { if (d && d.final) this.renderTalk('<b>You:</b> ' + esc(d.text)); },
        onBotOutput: (d) => { if (d && d.text) this.renderTalk('<b>Q-Bot:</b> ' + esc(d.text)); },
        onError: (m) => { console.warn('[QKC voice] error', m); },
        onDeviceError: (e) => {
          console.warn('[QKC voice] microphone error', e);
          this.cleanup('error');
          this.game.dispatch({ type: 'repeat' });
        },
      },
    });
    this.client = client;
    try {
      await client.initDevices?.();
      await client.startBotAndConnect({ endpoint: this.cfg.serverUrl + '/start', requestData: { transport: 'webrtc' } });
    } catch (err) {
      console.warn('[QKC voice] could not connect to', this.cfg.serverUrl, err);
      this.cleanup('error');
    }
  }

  async disconnect() {
    const c = this.client;
    this.cleanup('off');
    if (c) { try { await c.disconnect(); } catch (e) { /* ignore */ } }
  }

  playBotAudio(track) {
    if (!this.audioEl) {
      this.audioEl = this.root.ownerDocument.createElement('audio');
      this.audioEl.autoplay = true;
      this.audioEl.style.display = 'none';
      this.root.appendChild(this.audioEl);
    }
    const cur = this.audioEl.srcObject && this.audioEl.srcObject.getAudioTracks()[0];
    if (cur === track) return;
    this.audioEl.srcObject = new MediaStream([track]);
    const p = this.audioEl.play();
    if (p && p.catch) p.catch((e) => console.warn('[QKC voice] audio play blocked', e));
  }

  cleanup(status) {
    this.client = null;
    this.listening = false;
    if (this.audioEl) { this.audioEl.srcObject = null; }
    this.setStatus(status);
  }

  setListening(on) {
    if (!this.client || this.status !== 'connected') return;
    this.listening = !!on;
    try { this.client.enableMic(this.listening); } catch (e) { /* ignore */ }
    this.renderTalk();
  }

  // ----- messages --------------------------------------------------------------
  send(type, data) {
    if (!this.client || this.status !== 'connected') return;
    try { this.client.sendClientMessage(type, data); } catch (e) { /* not connected yet */ }
  }

  sendState(summary) {
    const json = JSON.stringify(summary);
    if (json === this.lastStateJson) return;
    this.lastStateJson = json;
    this.send('game_state', summary);
  }

  onServerMessage(data) {
    if (!data || data.type !== 'game_action' || !Array.isArray(data.steps)) return;
    let ok = true, failedStep = null;
    for (const step of data.steps.slice(0, 5)) {
      if (!this.game.dispatch(step, 'voice')) { ok = false; failedStep = step; break; }
    }
    const s = this.game.getSummary();
    const result = { ok, screen: s.screen, phase: s.phase, allowed: s.allowed };
    if (!ok) result.error = 'Action not allowed right now: ' + JSON.stringify(failedStep);
    this.send('action_result', { id: data.id, result });
  }
}

function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

// ----- wire up ----------------------------------------------------------------
(function init() {
  if (typeof window === 'undefined') return;
  const api = window.QuantumGuardianGame;
  if (!api || !api.onReady) {
    console.warn('[QKC voice] Load quantum-key-courier.js before quantum-key-courier-voice.js');
    return;
  }
  const cfg = readConfig();
  api.onReady((game) => {
    if (game._voiceController) return;
    game._voiceController = new VoiceController(game, cfg);
  });
  api.voice = { version: '1.0.0', config: cfg };
})();
