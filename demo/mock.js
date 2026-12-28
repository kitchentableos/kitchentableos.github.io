/* Stands in for the app's server: made-up data, scripted answers, all in this browser tab. Nothing is sent or saved. */
'use strict';
(() => {
  try { delete Navigator.prototype.serviceWorker; } catch (e) { /* the settings page just shows less */ }
  const iso = (n = 0) => { const d = new Date(); d.setDate(d.getDate() + n); return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-'); };
  const long = (n = 0) => { const d = new Date(); d.setDate(d.getDate() + n); return d.toLocaleDateString('en-US', {weekday: 'long', month: 'long', day: 'numeric'}); };
  const clock = (t) => { const [h, m] = t.split(':').map(Number); return `${h % 12 || 12}${m ? ':' + String(m).padStart(2, '0') : ''} ${h < 12 ? 'AM' : 'PM'}`; };
  let n = 0; const id = () => 'x' + ++n;
  const todo = (text, due = '', state = 'todo') => ({id: id(), text, due, state});
  let S = {
    week: [todo('Finish the spring service price list', iso(1), 'doing'), todo("Book Biscuit's vet check"), todo('Order brake pads', '', 'done')],
    projects: [
      {path: 'os/projects/online-booking.md', title: 'Online booking', status: 'active', goal: 'customers book a repair without calling', target: iso(30), todos: [todo('List what a booking must ask', '', 'done'), todo('Compare three booking tools', '', 'doing'), todo('Ask two regular customers what they think', iso(3)), todo('Write the text for the booking page')]},
      {path: 'os/projects/garden-shed.md', title: 'Garden shed', status: 'active', goal: 'a dry place for tools before the rain', target: '', todos: [todo('Measure the back wall', iso(-2)), todo('Get a quote for the roof')]},
      {path: 'os/projects/learn-italian.md', title: 'Learn Italian', status: 'idea', goal: 'order dinner in Rome without pointing', target: '', todos: [todo('Try one evening class')]}],
    reminders: [{id: id(), text: 'Put the bins out', at: iso(1) + 'T19:00', state: 'waiting', repeat: 'every week'}],
    log: {done: [], decisions: [], notes: [], next: []},
    notes: {
      'context/about-me.md': '# About me\n\n- Name: Robin\n- What I do: runs a small bike repair shop, two days a week from home\n- Pets: Biscuit, a beagle\n- What I want more of: evenings off, time outdoors\n',
      'knowledge/winter-bike-storage.md': '# Winter bike storage\n\nClean and dry the chain first, then oil it lightly. Hang the bike or move the tyres every few weeks. Keep batteries indoors at about half charge.\n',
      'knowledge/decisions/booking-tool.md': '# Decision: which booking tool\n\n- Status: proposed\n\n## What forced this decision\nTwelve calls on one Saturday.\n\n## Options\n1. A plugin on the website\n2. A separate booking service\n\n## What I chose, and why\nLeaning to the separate service: it sends reminders by itself.\n'},
  };
  const set = {character: 'norm', name: 'Norm', look: 'globe', color: 'gold', voice: 'am_michael', address: 'Robin', speed: 1.05, speak: false, voice_on: false, ai: 'claude', models: {}, local_url: '', timezone: Intl.DateTimeFormat().resolvedOptions().timeZone, weather_at: '', weather_place: '', allowed: [], hosts: []};
  const people = {norm: {name: 'Norm', look: 'globe', color: 'gold', voice: 'am_michael'}, sterling: {name: 'Sterling', look: 'rings', color: 'cyan', voice: 'sterling'}};
  const CLAUDE = {'claude-opus-5-6': 'Opus 5.6: most capable', 'claude-sonnet-5-6': 'Sonnet 5.6: quick and capable, costs less', 'claude-haiku-5-5': 'Haiku 5.5: fastest, costs least'};
  const ais = () => Object.fromEntries([['claude', 'Claude'], ['chatgpt', 'ChatGPT plan'], ['openai', 'OpenAI'], ['gemini', 'Gemini'], ['local', 'On your computer']].map(([k, name]) => [k, {name, ready: k === 'claude', key: k === 'claude', from_env: false, model: k === 'claude' ? set.models.claude || 'claude-opus-5-6' : ''}]));
  const settings = () => ({...set, native: false, autostart: false, calendars: 1, ready: true, chatgpt: {email: '', problem: ''}, ais: ais(), vault: true, notes: paths().length, folder: 'this demo', version: 'demo', devices: 0, voice_state: {state: 'off', detail: 'The demo has no voice.'},
    characters: {norm: {name: 'Norm', about: 'Easygoing and plain-spoken'}, sterling: {name: 'Sterling', about: 'A composed British butler'}}, looks: ['rings', 'liquid', 'waves', 'globe', 'bars', 'face'], colors: ['cyan', 'emerald', 'gold', 'coral', 'violet', 'white'],
    voices: {am_michael: 'Michael, American', sterling: 'Sterling, British'}});

  const undo = {};
  const mark = () => { const t = id(); undo[t] = JSON.stringify(S); return t; };
  const all = () => [...S.week.map((t) => [t, 'This week', 'os/priorities.md']), ...S.projects.flatMap((p) => p.todos.map((t) => [t, p.title, p.path]))];
  const card = ([t, project, path], u = null) => ({kind: 'todo', ...t, project, path, line: 0, undo: u});
  const rcard = (r, u = null) => { const d = Math.round((new Date(r.at.slice(0, 10) + 'T12:00') - new Date(iso() + 'T12:00')) / 864e5); return {kind: 'reminder', ...r, when: `${long(d)} at ${clock(r.at.slice(11))}`, undo: u}; };
  const markOf = {todo: ' ', doing: '/', done: 'x'};
  const lines = (ts) => ts.map((t) => `- [${markOf[t.state]}] ${t.text}${t.due ? ` (due ${t.due})` : ''}`).join('\n');
  const logPath = () => `worklog/${iso().slice(0, 4)}/${iso()}.md`;
  const paths = () => ['os/priorities.md', ...S.projects.map((p) => p.path), logPath(), ...Object.keys(S.notes)].sort();
  function read(p) {
    if (S.notes[p] !== undefined) return S.notes[p];
    if (p === 'os/priorities.md') return `# Priorities\n\n## This week\n${lines(S.week)}\n\n## This quarter\n1. Make bookings online instead of by phone\n2. Two evenings off every week\n`;
    if (p === logPath()) return `# ${iso()}\n\n${[['Done', 'done'], ['Decisions', 'decisions'], ['Notes / ideas', 'notes'], ['Next', 'next']].map(([h, k]) => `## ${h}\n${S.log[k].map((x) => '- ' + x).join('\n') || '-'}`).join('\n\n')}\n`;
    const x = S.projects.find((q) => q.path === p); if (!x) return null;
    return `# ${x.title}\n\n- Status: ${x.status}\n- Goal: ${x.goal}\n\n## Next actions\n${lines(x.todos)}\n\n## Notes\n`;
  }
  const title = (p) => (read(p).match(/^# (.*)/) || [0, p])[1];
  const now = () => new Date().toTimeString().slice(0, 5);
  const bad = (m) => { throw new Error(m); };

  function addTodo(text, where, due = '') {
    const u = mark(), t = todo(text, due), p = S.projects.find((q) => q.title === where || q.path === where);
    (p ? p.todos : S.week).push(t); return card([t, p ? p.title : 'This week', p ? p.path : 'os/priorities.md'], u);
  }
  function changeTodo(b) {
    const hit = all().find(([t]) => t.id === b.id) || bad('That to-do is gone.'), u = mark(), t = hit[0], was = t.state;
    for (const k of ['state', 'due', 'text']) if (b[k] !== undefined && b[k] !== null) t[k] = b[k];
    if (t.state === 'done' && was !== 'done') S.log.done.push(`${now()} Completed: ${t.text} (${hit[1]})`);
    return card(hit, u);
  }
  function addReminder(text, at, repeat) {
    const u = mark(), r = {id: id(), text, at, state: 'waiting', repeat: {daily: 'every day', weekdays: 'every weekday', weekly: 'every week', monthly: 'every month', yearly: 'every year'}[repeat] || ''};
    S.reminders.push(r); return rcard(r, u);
  }
  function log(kind, text) { const u = mark(); S.log[kind].push(text); return {kind: 'note', text, project: "Today's worklog", path: logPath(), undo: u}; }

  const api = {
    'GET /api/settings': () => settings(),
    'PUT /api/settings': (b) => { Object.assign(set, b.character ? {...people[b.character], ...b} : b); socket && socket.push({type: 'style', ...style()}); return settings(); },
    'GET /api/models': () => CLAUDE,
    'GET /api/local': () => ({found: [{name: 'Ollama', url: 'http://127.0.0.1:11434/v1'}], get: {state: 'idle', detail: ''}, memory: 16, suggest: {model: 'qwen3:4b-instruct', size: '2.5 GB'}}),
    'POST /api/local': () => bad('The demo does not download a model.'),
    'POST /api/chatgpt': () => bad('The demo does not sign in anywhere.'),
    'POST /api/chatgpt/out': () => ({confirmed: true}),
    'POST /api/key': () => bad('The demo does not take a key.'),
    'GET /api/home': () => {
      const h = new Date().getHours(), open = all().filter(([t, p]) => t.state !== 'done' && p !== 'This week'), soon = iso(7);
      return {greeting: `Good ${h >= 4 && h < 12 ? 'morning' : h >= 12 && h < 18 ? 'afternoon' : 'evening'}, ${set.address || 'Robin'}`, date: long(), today: iso(), evening: true, week: S.week.map((t) => card([t, 'This week', 'os/priorities.md'])),
        due: open.filter(([t]) => t.due && t.due <= soon).sort((a, b) => (a[0].due < b[0].due ? -1 : 1)).map((x) => card(x)), doing: open.filter(([t]) => t.state === 'doing' && !(t.due && t.due <= soon)).map((x) => card(x)),
        reminders: S.reminders.filter((r) => r.state !== 'done').map((r) => rcard(r)), log: Object.values(S.log).some((x) => x.length) ? S.log : null, projects: S.projects.filter((p) => p.status !== 'done').map((p) => p.title)};
    },
    'GET /api/day': () => ({calendar: {on: true, error: '', days: [{date: iso(), name: long(), events: [{when: '9:30 AM to 10 AM', title: 'Parts delivery', where: 'Workshop'}, {when: '6 PM to 7 PM', title: 'Dinner with Sam', where: ''}]}, {date: iso(1), name: long(1), events: [{when: '2 PM to 2:30 PM', title: 'Call with the school', where: 'online'}]}]},
      weather: {on: true, place: 'town', temp: 58, now: 'Partly cloudy', warnings: [], days: [{name: 'Today', short: 'Partly cloudy', temp: 63, high: true, rain: 10}, {name: 'Tonight', short: 'Rain likely', temp: 47, high: false, rain: 70}]}}),
    'POST /api/todo': (b) => (b.id ? changeTodo(b) : addTodo(b.text, b.project, b.due || '')),
    'POST /api/reminder': (b) => { if (!b.id) return addReminder(b.text, b.at, b.repeat); const u = mark(), r = S.reminders.find((x) => x.id === b.id); if (b.done) r.state = 'done'; if (b.skip) { const d = new Date(r.at); d.setDate(d.getDate() + 7); r.at = [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-') + r.at.slice(10); } return rcard(r, u); },
    'POST /api/capture': (b) => log('notes', `${now()} ${b.text}`),
    'POST /api/undo': (b) => { if (!undo[b.text]) bad('That can no longer be undone.'); S = JSON.parse(undo[b.text]); delete undo[b.text]; return {ok: true}; },
    'GET /api/projects': () => S.projects.map((p) => ({...p, todos: p.todos.map((t) => card([t, p.title, p.path]))})),
    'POST /api/project': (b) => { if (b.path) { S.projects.find((p) => p.path === b.path).status = b.status; return {ok: true}; } const u = mark(), path = `os/projects/${b.title.toLowerCase().replace(/[^\w]+/g, '-')}.md`; S.projects.push({path, title: b.title, status: 'active', goal: b.goal || '', target: '', todos: []}); return {kind: 'note', text: b.title, project: 'New project', path, undo: u}; },
    'GET /api/notes': (_, q) => { const w = (q.get('q') || '').toLowerCase().trim(); return paths().filter((p) => !w || (p + read(p)).toLowerCase().includes(w)).map((p) => ({path: p, title: title(p), text: ''})); },
    'GET /api/note': (_, q) => { const p = q.get('path'), text = read(p); return text === null ? bad('That note is not part of the demo.') : {path: p, title: title(p), text}; },
    'POST /api/note': (b) => { const p = b.path || `knowledge/${(b.title || 'note').toLowerCase().replace(/[^\w]+/g, '-')}.md`; if (b.path && S.notes[p] === undefined) bad('In the demo only notes under context and knowledge can be edited.'); S.notes[p] = b.path ? b.text : `# ${b.title || 'Note'}\n\n${b.text}`; return {path: p}; },
  };
  const real = window.fetch.bind(window);
  window.fetch = async (url, o = {}) => {
    const u = new URL(url, location.origin); if (!u.pathname.startsWith('/api/')) return real(url, o);
    let body, status = 200;
    try { const f = api[`${o.method || 'GET'} ${u.pathname}`] || (() => bad('That is not part of the demo.')); body = f(o.body ? JSON.parse(o.body) : {}, u.searchParams); } catch (e) { body = {detail: e.message}; status = 409; }
    return new Response(JSON.stringify(body), {status, headers: {'Content-Type': 'application/json'}});
  };

  /* ---------- the assistant's script */
  const butler = () => set.character === 'sterling';
  const late = () => all().filter(([t]) => t.due && t.due < iso() && t.state !== 'done');
  function answer(q) {
    const l = q.toLowerCase(); let m;
    if (/brief|good morning|my day\b(?!.*wrap)/.test(l) && !/wrap/.test(l)) { const o = late(); return {text: `${butler() ? 'Good day, Robin.' : 'Morning, Robin.'} The parts delivery comes at 9:30, and dinner with Sam is at 6. ${o.length ? `"${o[0][0].text}" for the garden shed is two days late, and rain is likely tonight, so I would do that one first.` : 'Nothing is overdue, which is a pleasant state of affairs.'} The price list is due tomorrow and you are already on it.`}; }
    if (/overdue|late\b|behind/.test(l)) { const o = late(); return {text: o.length ? `Just one: **${o[0][0].text}**, for the garden shed. It was due two days ago. Shall I move it to tomorrow?` : 'Nothing is overdue.', then: o.length ? 'move' : ''}; }
    if (/^(yes|sure|ok|okay|please|yes please|do it)\b/.test(l) && next === 'move' && late().length) return {text: butler() ? 'Moved to tomorrow. The wall will wait.' : 'Done, it is on tomorrow now.', card: () => changeTodo({id: late()[0][0].id, due: iso(1)})};
    if (/remind/.test(l)) { m = l.match(/\bto (.*?)[.!]?$/); const h = l.match(/\bat (\d{1,2})(?::(\d\d))?\s*(am|pm)?/), x = h ? (+h[1] % 12) + (h[3] === 'pm' || (!h[3] && +h[1] < 7) ? 12 : 0) : 9; const what = m ? m[1].replace(/\s*(tomorrow|today)?\s*at \d.*$/, '') : 'the thing you mentioned'; return {text: butler() ? 'Certainly. I shall remind you.' : "Got it. I'll remind you.", card: () => addReminder(what[0].toUpperCase() + what.slice(1), `${iso(1)}T${String(x).padStart(2, '0')}:${h && h[2] ? h[2] : '00'}`)}; }
    if (/wrap/.test(l)) return {text: `Today's log has ${S.log.done.length ? S.log.done.length + (S.log.done.length === 1 ? ' finished to-do' : ' finished to-dos') : 'nothing finished yet'}. What else happened that is worth keeping?`, then: 'wrap'};
    if (next === 'wrap') return {text: butler() ? 'Noted for posterity. Enjoy your evening.' : "Written down. That's the day done, enjoy dinner.", card: () => log('done', `${now()} ${q}`)};
    if ((m = q.match(/(?:add|new)(?: a)?(?: to-?do)?(?: to)?:? (.+)/i))) return {text: 'Added to this week.', card: () => addTodo(m[1][0].toUpperCase() + m[1].slice(1).replace(/[.!]$/, ''))};
    if (/batter|storage|winter/.test(l)) return {text: 'Your note on winter storage says to keep batteries indoors at about half charge, and to clean and oil the chain first.'};
    if (/booking/.test(l)) return {text: 'You are comparing three booking tools and leaning towards the separate service, because it sends reminders by itself. Next: ask two regular customers what they think.'};
    return {text: "I'm the demo, so I only know a few lines. Try **Brief me on my day**, **What is overdue?**, **Remind me tomorrow at 9 to call the dentist** or **Let's wrap up my day**. The real one answers anything about your own notes."};
  }
  let next = '', socket = null;
  const style = () => ({name: set.name, look: set.look, color: set.color, voice: 'off', speak: false});
  window.WebSocket = class {
    constructor() { this.readyState = 0; socket = this; this.turns = []; this.run = 0; setTimeout(() => { this.readyState = 1; this.push({type: 'hello', turns: [], style: style()}); parent !== window && parent.postMessage('demo-ready', location.origin); }, 30); }
    push(m) { this.onmessage && this.onmessage({data: JSON.stringify(m)}); }
    async send(raw) {
      const m = JSON.parse(raw), me = ++this.run, wait = (ms) => new Promise((r) => setTimeout(r, ms));
      if (m.type === 'new') { next = ''; return this.push({type: 'turns', turns: []}); }
      if (m.type === 'stop') return this.push({type: 'done', error: ''});
      if (m.type !== 'text') return;
      this.push({type: 'you', text: m.text}); this.push({type: 'state', state: 'thinking'}); await wait(700); if (me !== this.run) return;
      const a = answer(m.text); next = a.then || '';
      if (a.card) this.push({type: 'card', card: a.card()});
      for (const w of a.text.match(/\S+\s*/g)) { if (me !== this.run) return; this.push({type: 'text', text: w}); await wait(32); }
      this.push({type: 'done', error: '', changed: !!a.card});
    }
  };
  window.WebSocket.OPEN = 1;
})();
