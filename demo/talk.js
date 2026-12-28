/* The conversation: typed or spoken, answers as text and sound. Loudness decides when a spoken question is finished. */
'use strict';
const hud = createHud($('#hud'), {look: 'globe', color: 'gold'});
let ws, busy = false, answerEl = null, answerText = '', style = {}, dropping = false;

function setState(s) {
  hud.setState(s);
  $('#state').textContent = {idle: micOn ? 'listening' : 'ready', listening: 'listening', thinking: 'thinking', speaking: 'speaking'}[s];
  $('#send').textContent = busy || sources.length ? 'Stop' : 'Send';
}
const settle = () => setState(sources.length ? 'speaking' : busy ? 'thinking' : micOn ? 'listening' : 'idle');
function add(el) { $('#log').append(el); $('#log').scrollTop = 1e9; $('#hints').hidden = true; return el; }
const note = (text) => add(h('div', {class: 'quiet'}, text));
function showTurns(turns) {
  $('#log').replaceChildren(); answerEl = null;
  for (const t of turns) add(t.role === 'user' ? h('div', {class: 'u'}, t.text) : h('div', {class: 'a'}, ...markdown(t.text)));
  $('#hints').hidden = turns.length > 0;
}
function hintsNow() {
  api('/api/settings').then((s) => { $('#plan').hidden = !(s.ready && s.ai === 'chatgpt'); $('#hints').replaceChildren(...(s.ready ? ['Brief me on my day.', 'What is overdue?', 'Remind me tomorrow at 9 to call the dentist.'].map((t) => h('button', {onclick: () => say(t)}, t))
    : [h('span', {class: 'dim'}, 'To talk with me, choose an AI service first.'), h('button', {onclick: () => { location.hash = '#settings'; document.body.classList.remove('talking'); }}, 'Open Settings')])); }).catch(() => {});
}
function cardChip(c) {
  const small = c.kind === 'reminder' ? c.when + (c.repeat ? ' · ' + c.repeat : '') + (c.state === 'done' ? ' · done' : '') : c.project + (c.due ? ' · due ' + dayName(c.due) : '') + ({done: ' · done', doing: ' · in progress'}[c.state] || '');
  const undo = c.undo && h('button', {onclick: async () => { undo.disabled = true; if (await takeBack(c.undo)) undo.replaceWith(h('small', {}, 'Undone')); }}, 'Undo');
  return h('div', {class: 'chip'}, h('div', {class: 'words'}, c.text, h('small', {}, small)), undo || h('span'));
}
function connect() {
  ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/ws');
  ws.binaryType = 'arraybuffer';
  ws.onmessage = (ev) => {
    if (typeof ev.data !== 'string') { if (!dropping) play(ev.data); return; }
    const m = JSON.parse(ev.data);
    if (m.type === 'hello') { busy = dropping = false; restyle(m.style); showTurns(m.turns); settle(); }
    else if (m.type === 'style') restyle(m);
    else if (m.type === 'turns') { if (!busy) showTurns(m.turns); if (m.changed && calm()) draw(); }
    else if (m.type === 'you') { dropping = false; busy = true; answerEl = null; answerText = ''; add(h('div', {class: 'u'}, m.text)); settle(); }
    else if (m.type === 'quiet') { note(m.text); answerEl = null; answerText = ''; }
    else if (m.type === 'state') { busy = true; settle(); }
    else if (m.type === 'text') { if (dropping) return; answerText += m.text; answerEl ||= add(h('div', {class: 'a'})); answerEl.replaceChildren(...markdown(answerText)); $('#log').scrollTop = 1e9; }
    else if (m.type === 'card') { add(cardChip(m.card)); answerEl = null; answerText = ''; }
    else if (m.type === 'due') { add(cardChip({...m.card, undo: null})); toast(`${m.card.title}: ${m.card.text}`); if (calm()) draw(); }
    else if (m.type === 'done') { busy = dropping = false; answerEl = null; if (m.error) add(h('div', {class: 'a err'}, m.error)); if (m.changed && calm()) draw(); settle(); }
  };
  ws.onclose = () => { busy = false; $('#state').textContent = 'connecting'; setTimeout(connect, 2000); };
}
function restyle(s) {
  if (style.voice === 'loading' && s.voice === 'ready') toast('Voice is on.');
  if (style.voice === 'loading' && s.voice === 'failed') toast('Voice could not start. Settings says why.');
  style = s; hud.setLook(s.look, s.color);
  document.documentElement.style.setProperty('--acc', `rgb(${HUD_COLORS[s.color]})`);
  document.querySelectorAll('.ainame').forEach((e) => { e.textContent = s.name; }); document.title = s.name;
  $('#mic').hidden = s.voice === 'off'; if (s.voice === 'off' && micOn) micStop();
}
const send = (o) => { if (ws && ws.readyState === 1) { ws.send(o instanceof ArrayBuffer ? o : JSON.stringify(o)); return true; } toast('Not connected yet. Try again in a moment.'); return false; };
function say(text) { document.body.classList.add('talking'); soundOn(); hush(); return send({type: 'text', text}); }
function halt() { hush(); if (busy) { dropping = true; send({type: 'stop'}); } settle(); }

/* ---------- sound out */
let ctx, analyser, sources = [], playhead = 0, round = 0, order = Promise.resolve(), held = false;
function soundOn() {                                   // from a tap or a key: browsers allow sound only after one
  if (!ctx) { ctx = new AudioContext(); analyser = ctx.createAnalyser(); analyser.fftSize = 1024; analyser.connect(ctx.destination); }
  return ctx.state === 'running' ? Promise.resolve() : ctx.resume().catch(() => {});
}
function play(wav) {
  soundOn(); const mine = round;
  order = order.then(async () => {                      // in the order they came, however long unpacking takes
    const buf = await ctx.decodeAudioData(wav); if (mine !== round) return;
    const s = ctx.createBufferSource(); s.buffer = buf; s.connect(analyser);
    const at = Math.max(ctx.currentTime + .03, playhead); s.start(at); playhead = at + buf.duration + .12;
    sources.push(s); s.onended = () => { sources = sources.filter((x) => x !== s); settle(); }; settle();
    if (ctx.state !== 'running') await Promise.race([soundOn(), new Promise((ok) => setTimeout(ok, 1500))]);
    if (ctx.state !== 'running' && mine === round && !held) { held = true; note('Your browser is holding back the sound. Click anywhere to hear me.'); }
  }).catch((e) => { if (!held) { held = true; note('This browser could not play the sound: ' + e.message); } });
}
for (const k of ['pointerdown', 'keydown']) addEventListener(k, () => { held = false; if (ctx) soundOn(); });
function hush() { round++; for (const s of sources) try { s.stop(); } catch (e) { /* not started */ } sources = []; playhead = 0; }

/* ---------- sound in */
let micOn = false, stream, node, noise = .006, talking = false, loud = 0, quiet = 0, before = [], heard = [], level = 0;
async function micStart() {
  if (!window.isSecureContext || !navigator.mediaDevices) return toast('The microphone needs a secure address. Open Kitchen Table through Tailscale, or as localhost on this computer.');
  if (style.voice !== 'ready') return toast('Voice is still starting. Settings shows how far it is.');
  try {
    const on = soundOn();
    stream = await navigator.mediaDevices.getUserMedia({audio: {echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1}});
    await Promise.race([on, new Promise((ok) => setTimeout(ok, 1000))]);
    if (!ctx.withMic) { await ctx.audioWorklet.addModule('/static/mic-worklet.js'); ctx.withMic = true; }
    node = new AudioWorkletNode(ctx, 'mic'); node.port.onmessage = (e) => chunk(e.data);
    const mute = ctx.createGain(); mute.gain.value = 0;
    ctx.createMediaStreamSource(stream).connect(node).connect(mute).connect(ctx.destination);
    stream.getTracks()[0].onended = micStop;
    micOn = true; $('#mic').classList.add('live'); $('#mic').setAttribute('aria-label', 'Stop listening'); settle();
  } catch (e) { micStop(); toast(e.name === 'NotAllowedError' ? 'The browser did not allow the microphone.' : 'The microphone did not start: ' + e.message); }
}
function micStop() {
  micOn = talking = false; before = []; heard = []; level = 0;
  if (stream) stream.getTracks().forEach((t) => { t.onended = null; t.stop(); });
  if (node) { node.port.onmessage = null; node.disconnect(); }
  stream = node = null; $('#mic').classList.remove('live'); $('#mic').setAttribute('aria-label', 'Talk'); settle();
}
function to16k(f) {
  const r = ctx.sampleRate / 16000, out = new Int16Array(Math.floor(f.length / r));
  for (let i = 0; i < out.length; i++) { const a = Math.floor(i * r), b = Math.max(a + 1, Math.floor((i + 1) * r)); let s = 0; for (let j = a; j < b; j++) s += f[j]; out[i] = Math.max(-1, Math.min(1, s / (b - a))) * 32767; }
  return out;
}
function chunk(f) {                                     // about 20 ms at a time
  if (!micOn) return;
  let e = 0; for (const x of f) e += x * x;
  const rms = Math.sqrt(e / f.length), dt = f.length / ctx.sampleRate, over = sources.length > 0, limit = Math.max(.012, noise * (over ? 6 : 3.2)), pcm = to16k(f);
  level = Math.min(1, Math.max(0, rms - noise) * 9);
  if (!talking) {
    if (!over && !busy) noise += (rms - noise) * (rms > limit ? .004 : .03);      // learn the room, but not from a voice
    before.push(pcm); if (before.length > 12) before.shift();
    loud = rms > limit ? loud + dt : 0;
    if (loud > (over ? .3 : .1)) { if (over || busy) halt(); talking = true; quiet = 0; heard = before; before = []; setState('listening'); }
  } else {
    heard.push(pcm); quiet = rms > limit * .7 ? 0 : quiet + dt;
    if (quiet > .9 || heard.length * dt > 45) {
      const all = heard; talking = false; loud = 0; heard = [];
      if (all.length * dt < .9 + .3) return settle();   // a cough, not a sentence
      for (const c of all) if (ws && ws.readyState === 1) ws.send(c.buffer);
      if (send({type: 'heard'})) { busy = true; dropping = false; settle(); }
    }
  }
}
setInterval(() => {
  if (!sources.length || !analyser) return hud.setAudio(talking || micOn ? level : 0, new Float32Array(64));
  const t = new Uint8Array(analyser.fftSize), f = new Uint8Array(analyser.frequencyBinCount); analyser.getByteTimeDomainData(t); analyser.getByteFrequencyData(f);
  let s = 0; for (const v of t) s += ((v - 128) / 128) ** 2;
  hud.setAudio(Math.min(1, Math.sqrt(s / t.length) * 3.2), Float32Array.from({length: 64}, (_, i) => f[Math.floor(i * 1.6)] / 255));
}, 40);

$('#ask').addEventListener('submit', (e) => {
  e.preventDefault(); const t = $('#typed').value.trim();
  if (t) { if (busy) halt(); if (say(t)) $('#typed').value = ''; } else if (busy || sources.length) halt();
});
$('#mic').addEventListener('click', () => (micOn ? micStop() : micStart()));
$('#fresh').addEventListener('click', () => { hush(); send({type: 'new'}); });
$('#opentalk').addEventListener('click', () => { document.body.classList.toggle('talking'); });
$('#closetalk').addEventListener('click', () => { document.body.classList.remove('talking'); hush(); if (micOn) micStop(); });
addEventListener('keydown', (e) => { if (e.key === 'Escape') { if (busy || sources.length) halt(); else document.body.classList.remove('talking'); } });
connect();
begin().catch((e) => { $('#page').replaceChildren(h('p', {class: 'err'}, e.message), h('button', {onclick: () => location.reload()}, 'Try again')); });
