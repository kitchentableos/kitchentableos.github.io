/* The pages. Everything from the notes goes in as text, never as HTML, so a note can not run anything here. */
'use strict';
const $ = (s) => document.querySelector(s);
function h(tag, props, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'class') e.className = v;
    else if (k in e && k !== 'list') e[k] = v;
    else if (v !== null && v !== undefined) e.setAttribute(k, v);
  }
  e.append(...kids.flat().filter((x) => x !== null && x !== undefined && x !== false));
  return e;
}
async function api(path, body, method) {
  let r;
  try {
    r = await fetch(path, body === undefined ? {} : {method: method || 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(body)});
  } catch (e) { throw new Error('Kitchen Table is not answering. Is it still running?'); }
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(typeof d.detail === 'string' ? d.detail : 'That did not work.');
  return d;
}
let toastTimer;
function toast(text, undo) {
  clearTimeout(toastTimer);
  $('#toast').replaceChildren(text, ...(undo ? [h('button', {onclick: () => { $('#toast').classList.remove('on'); takeBack(undo); }}, 'Undo')] : []));
  $('#toast').classList.add('on');
  toastTimer = setTimeout(() => $('#toast').classList.remove('on'), undo ? 8000 : 4500);
}
const oops = (e) => toast(e.message);
async function takeBack(token) {
  try { await api('/api/undo', {text: token}); toast('Undone.'); draw(); return true; } catch (e) { oops(e); return false; }
}
/* A change, then the page again. */
async function act(path, body, text) {
  try { const c = await api(path, body); if (text) toast(text, c.undo); draw(); return c; } catch (e) { oops(e); draw(); }
}

/* ---------- markdown, as elements */
function inline(text, base) {
  const out = [], rx = /`([^`]+)`|\*\*(.+?)\*\*|\*([^*\s][^*]*)\*|\[([^\]]+)\]\(([^)\s]+)\)|\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g;
  let at = 0, m;
  while ((m = rx.exec(text))) {
    out.push(text.slice(at, m.index)); at = rx.lastIndex;
    if (m[1]) out.push(h('code', {}, m[1]));
    else if (m[2]) out.push(h('b', {}, ...inline(m[2], base)));
    else if (m[3]) out.push(h('i', {}, m[3]));
    else if (m[4]) out.push(link(m[4], m[5], base));
    else out.push(h('a', {href: '#notes?q=' + encodeURIComponent(m[6])}, m[7] || m[6]));
  }
  out.push(text.slice(at));
  return out;
}
function link(text, to, base) {
  if (/^https?:\/\//i.test(to)) return h('a', {href: to, target: '_blank', rel: 'noopener noreferrer'}, text);
  if (/^[a-z][\w+.-]*:/i.test(to) || !/\.md(#.*)?$/i.test(to)) return h('span', {}, text);
  const parts = to.startsWith('/') ? [] : (base || '').split('/').slice(0, -1);
  for (const p of decodeURI(to.replace(/#.*$/, '')).split('/')) if (p === '..') parts.pop(); else if (p && p !== '.') parts.push(p);
  return h('a', {href: '#note/' + encodeURIComponent(parts.join('/'))}, text);
}
function markdown(src, base) {
  const out = [], lines = src.replace(/\r/g, '').split('\n');
  let list = null, para = [];
  const flush = () => { if (para.length) out.push(h('p', {}, ...inline(para.join(' '), base))); para = []; };
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i]; let m;
    if (/^```/.test(l)) { flush(); list = null; const code = []; while (++i < lines.length && !/^```/.test(lines[i])) code.push(lines[i]); out.push(h('pre', {}, code.join('\n'))); }
    else if ((m = l.match(/^(#{1,6})\s+(.*)/))) { flush(); list = null; out.push(h('h' + Math.min(6, m[1].length + 0), {}, ...inline(m[2], base))); }
    else if ((m = l.match(/^\s*(?:([-*])|(\d+)[.)])\s+(?:\[([ xX/])\]\s+)?(.*)/))) {
      flush(); const tag = m[1] ? 'UL' : 'OL';
      if (!list || list.tagName !== tag) { list = h(tag.toLowerCase()); out.push(list); }
      list.append(h('li', {class: m[3] ? 'box' : ''}, m[3] ? {' ': '☐ ', '/': '◧ '}[m[3]] || '☑ ' : '', ...inline(m[4], base)));
    } else if (/^\s*\|.*\|\s*$/.test(l)) {
      flush(); list = null; const rows = [];
      for (; i < lines.length && /^\s*\|.*\|\s*$/.test(lines[i]); i++) if (!/^[\s|:-]+$/.test(lines[i])) rows.push(lines[i].trim().slice(1, -1).split('|'));
      i--; out.push(h('table', {}, ...rows.map((r, n) => h('tr', {}, ...r.map((c) => h(n ? 'td' : 'th', {}, ...inline(c.trim(), base)))))));
    } else if (!l.trim()) { flush(); list = null; } else { if (list) list = null; para.push(l.replace(/^>\s?/, '')); }
  }
  flush();
  return out;
}

/* ---------- days */
const isoDay = (d) => [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
let today = isoDay(new Date());
const plus = (n) => { const d = new Date(today + 'T12:00'); d.setDate(d.getDate() + n); return isoDay(d); };
function dayName(iso) {
  const n = Math.round((new Date(iso + 'T12:00') - new Date(today + 'T12:00')) / 864e5);
  return {0: 'today', 1: 'tomorrow', '-1': 'yesterday'}[n] || new Date(iso + 'T12:00').toLocaleDateString([], {weekday: 'short', month: 'short', day: 'numeric'});
}

/* ---------- to-dos and reminders */
let openMenu = '';
function todoRow(t, showProject = true) {
  const late = t.due && t.due < today && t.state !== 'done';
  const send = (b, text) => { openMenu = ''; act('/api/todo', {id: t.id, ...b}, text); };
  const row = h('div', {class: 'todo ' + t.state},
    h('button', {class: 'tick', 'aria-label': (t.state === 'done' ? 'Reopen: ' : 'Done: ') + t.text, onclick: () => send({state: t.state === 'done' ? 'todo' : 'done'}, t.state === 'done' ? 'Open again.' : 'Done.')}, t.state === 'done' ? '✓' : ''),
    h('div', {class: 'words'}, t.text, (showProject || t.due) && h('small', {class: late ? 'late' : ''}, [showProject && t.project, t.due && t.state !== 'done' && (late ? 'was due ' : 'due ') + dayName(t.due)].filter(Boolean).join(' · '))),
    h('button', {class: 'quiet more', 'aria-label': 'Change: ' + t.text, 'aria-expanded': String(openMenu === t.id), onclick: () => { openMenu = openMenu === t.id ? '' : t.id; draw(); }}, '⋯'));
  if (openMenu === t.id) row.append(h('div', {class: 'menu'},
    t.state !== 'doing' && t.state !== 'done' && h('button', {onclick: () => send({state: 'doing'}, 'In progress.')}, 'Start'),
    t.state === 'doing' && h('button', {onclick: () => send({state: 'todo'}, 'Back to open.')}, 'Not started'),
    h('button', {onclick: () => send({due: plus(1)}, 'Moved to tomorrow.')}, 'Tomorrow'),
    h('input', {type: 'date', value: t.due || '', 'aria-label': 'Due date', onchange: (e) => e.target.value && send({due: e.target.value}, 'Date changed.')}),
    t.due && h('button', {onclick: () => send({due: ''}, 'Date removed.')}, 'No date'),
    h('button', {onclick: () => { const x = prompt('Change the words', t.text); if (x && x.trim() && x !== t.text) send({text: x}, 'Changed.'); }}, 'Edit words')));
  return row;
}
function reminderRow(r) {
  const send = (b, text) => act('/api/reminder', {id: r.id, ...b}, text);
  return h('div', {class: 'todo'}, h('button', {class: 'tick', 'aria-label': 'Done: ' + r.text, onclick: () => send({done: true}, r.repeat ? 'Stopped for good.' : 'Done.')}),
    h('div', {class: 'words'}, r.text, h('small', {class: r.state === 'sent' ? 'late' : ''}, (r.state === 'sent' ? 'Was for ' : '') + r.when + (r.repeat ? ' · ' + r.repeat : ''))),
    r.repeat ? h('button', {class: 'quiet', onclick: () => send({skip: true}, 'The next one is skipped.')}, 'Skip next') : h('span'));
}

/* ---------- pages */
const views = {
  async home() {
    const d = await api('/api/home'); today = d.today;
    const kind = h('select', {'aria-label': 'What it is'}, h('option', {value: 'note'}, 'Note'), h('option', {value: 'todo:'}, 'To-do this week'), ...d.projects.map((p) => h('option', {value: 'todo:' + p}, 'To-do: ' + p)));
    const text = h('input', {type: 'text', id: 'captext', placeholder: 'Write something down', 'aria-label': 'Write something down', maxLength: 2000, autocomplete: 'off'});
    const day = h('div', {class: 'stack'});
    const page = [
      h('div', {class: 'top'}, h('div', {}, h('h1', {}, d.greeting), h('p', {class: 'sub'}, d.date)),
        h('div', {class: 'row'}, h('button', {onclick: () => say('Brief me on my day.')}, 'Brief me'), d.evening && h('button', {onclick: () => say("Let's wrap up my day.")}, 'Wrap up my day'))),
      h('form', {id: 'capture', class: 'row', onsubmit: async (e) => {
        e.preventDefault(); const v = text.value.trim(); if (!v) return;
        const k = kind.value, c = await act(k === 'note' ? '/api/capture' : '/api/todo', k === 'note' ? {text: v} : {text: v, project: k.slice(5)}, k === 'note' ? "Added to today's worklog." : 'To-do added.');
        if (c) $('#captext').focus(); else if ($('#captext')) $('#captext').value = v;
      }}, text, kind, h('button', {class: 'main'}, 'Add')),
      h('div', {class: 'cols'},
        h('div', {class: 'stack'},
          card('This week', d.week.map((t) => todoRow(t, false)), 'Nothing yet. Add what would make this week a good one.'),
          card('Coming up', [...d.due, ...d.doing].map((t) => todoRow(t)), 'No to-dos with a date in the next seven days.')),
        h('div', {class: 'stack'}, day, reminders(d.reminders),
          card("Today's log", d.log && ['done', 'decisions', 'notes', 'next'].flatMap((k) => d.log[k]).map((x) => h('p', {class: 'words', style: 'margin:4px 0'}, ...inline(x))), 'Empty. Finished to-dos and notes from today land here.'))),
    ];
    api('/api/day').then((x) => day.replaceChildren(...dayCards(x))).catch(() => {});
    return page;
  },
  async projects() {
    const ps = await api('/api/projects'), order = ['active', 'idea', 'paused', 'done'];
    ps.sort((a, b) => order.indexOf(a.status) - order.indexOf(b.status));
    const title = h('input', {type: 'text', placeholder: 'New project', 'aria-label': 'New project', maxLength: 120});
    return [h('h1', {}, 'Projects'), h('p', {class: 'sub'}, 'Anything that takes more than one step. Each project is a note with its own to-dos.'),
      h('form', {class: 'row', id: 'capture', onsubmit: (e) => { e.preventDefault(); if (title.value.trim()) act('/api/project', {title: title.value}, 'Project created.'); }}, title, h('button', {class: 'main'}, 'Create')),
      h('div', {class: 'board'}, ...ps.map((p) => {
        const add = h('input', {type: 'text', placeholder: 'Next step', 'aria-label': 'Next step for ' + p.title, maxLength: 300});
        const done = p.todos.filter((t) => t.state === 'done');
        return h('section', {class: 'card' + (['paused', 'done'].includes(p.status) ? ' off' : '')},
          h('div', {class: 'top'}, h('h2', {}, h('a', {href: '#note/' + encodeURIComponent(p.path)}, p.title)),
            h('select', {'aria-label': 'Status of ' + p.title, onchange: (e) => act('/api/project', {path: p.path, status: e.target.value}, 'Status changed.')}, ...order.map((s) => h('option', {value: s, selected: s === p.status}, s)))),
          p.goal && h('p', {class: 'dim', style: 'margin:0 0 8px'}, p.goal), p.target && h('small', {}, 'Target: ' + dayName(p.target)),
          p.status === 'done' ? null : p.todos.filter((t) => t.state !== 'done').map((t) => todoRow(t, false)),
          done.length ? h('small', {}, `${done.length} done`) : null,
          p.status !== 'done' && h('form', {class: 'row', style: 'margin-top:10px', onsubmit: (e) => { e.preventDefault(); if (add.value.trim()) act('/api/todo', {text: add.value, project: p.path}, 'To-do added.'); }}, add, h('button', {}, 'Add')));
      })), ps.length ? null : h('p', {class: 'dim'}, 'No projects yet.')];
  },
  async notes(_, q) {
    const list = h('div', {class: 'card list'}), box = h('input', {type: 'text', id: 'q', value: q.get('q') || '', placeholder: 'Search your notes', 'aria-label': 'Search your notes'});
    let n = 0, timer;
    const load = async () => {
      const me = ++n, r = await api('/api/notes?q=' + encodeURIComponent(box.value)); if (me !== n) return;
      list.replaceChildren(...(r.length ? r.map((x) => h('a', {href: '#note/' + encodeURIComponent(x.path)}, h('b', {}, x.title), h('small', {style: 'display:block'}, x.text || x.path))) : [h('span', {class: 'dim'}, 'Nothing found.')]));
    };
    box.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(() => load().catch(oops), 200); });
    await load();
    return [h('div', {class: 'top'}, h('h1', {}, 'Notes'), h('button', {onclick: () => { location.hash = '#new'; }}, 'New note')), h('div', {class: 'row', style: 'margin:16px 0'}, box), list];
  },
  async note(path) {
    const n = await api('/api/note?path=' + encodeURIComponent(path));
    return [h('div', {class: 'top', style: 'margin-bottom:16px'}, h('small', {}, path), h('button', {onclick: () => { location.hash = '#edit/' + encodeURIComponent(path); }}, 'Edit')), h('article', {class: 'card note'}, ...markdown(n.text, path))];
  },
  async edit(path) {
    const n = path ? await api('/api/note?path=' + encodeURIComponent(path)) : {text: ''};
    const area = h('textarea', {value: n.text, 'aria-label': 'The note'}), title = h('input', {type: 'text', placeholder: 'Title', 'aria-label': 'Title'});
    dirty = () => area.value !== n.text;
    const save = async () => { try { const r = await api('/api/note', {path, title: title.value, text: area.value, was: n.text}); dirty = null; toast('Saved.'); location.hash = '#note/' + encodeURIComponent(r.path); } catch (e) { oops(e); } };
    return [h('div', {class: 'row', style: 'margin-bottom:14px'}, path ? h('small', {style: 'flex:1'}, path) : title, h('button', {onclick: () => history.back()}, 'Cancel'), h('button', {class: 'main', onclick: save}, 'Save')), area];
  },
  new() { return views.edit(''); },
  settings: () => settingsPage(),
};
let dirty = null;
function card(title, rows, empty) { return h('section', {class: 'card'}, h('h2', {}, title), ...(rows && rows.length ? rows : [h('span', {class: 'dim'}, empty)])); }
function reminders(rs) {
  const text = h('input', {type: 'text', placeholder: 'Remind me to…', 'aria-label': 'Remind me to', maxLength: 200}), at = h('input', {type: 'datetime-local', 'aria-label': 'When'});
  const again = h('select', {'aria-label': 'Repeat'}, ...[['', 'Once'], ['daily', 'Every day'], ['weekdays', 'Weekdays'], ['weekly', 'Every week'], ['monthly', 'Every month'], ['yearly', 'Every year']].map(([v, t]) => h('option', {value: v}, t)));
  return h('section', {class: 'card'}, h('h2', {}, 'Reminders'), ...rs.map(reminderRow),
    h('details', {}, h('summary', {class: 'dim', style: 'cursor:pointer;padding:6px 0'}, 'Add a reminder'),
      h('form', {class: 'row', onsubmit: (e) => { e.preventDefault(); if (!text.value.trim() || !at.value) return toast('Fill in what and when.'); act('/api/reminder', {text: text.value, at: at.value, repeat: again.value}, 'Reminder set.'); }}, text, at, again, h('button', {}, 'Set'))));
}
function dayCards({calendar: c, weather: w}) {
  const out = [];
  if (c.on) out.push(h('section', {class: 'card'}, h('h2', {}, 'Calendar'), c.error && h('p', {class: 'err'}, c.error), ...c.days.flatMap((d, i) => [h('small', {}, i ? 'Tomorrow' : 'Today'),
    ...(d.events.length ? d.events.map((e) => h('div', {class: 'ev'}, h('span', {}, e.when), h('span', {class: 'words'}, e.title, e.where && h('small', {style: 'display:block'}, e.where)))) : [h('p', {style: 'margin:4px 0 10px'}, 'Nothing planned.')])])));
  if (w.on) out.push(h('section', {class: 'card'}, h('h2', {}, 'Weather' + (w.place ? ' in ' + w.place : '')), ...(w.error ? [h('span', {class: 'dim'}, w.error)] : [
    ...w.warnings.map((x) => h('p', {class: 'err', style: 'margin:0'}, x)), h('div', {}, h('span', {class: 'temp'}, w.temp + '° '), w.now),
    ...w.days.slice(0, 3).map((x) => h('div', {class: 'ev'}, h('span', {}, x.name), h('span', {}, `${x.short}, ${x.temp}°` + (x.rain >= 20 ? `, ${x.rain}% rain or snow` : ''))))])));
  return out;
}

/* ---------- settings */
let settingsTimer;
const progress = (x) => { const n = x.state === 'loading' && /(\d+)%/.exec(x.detail); return n && h('progress', {max: 100, value: +n[1], 'aria-label': 'Download'}); };
async function settingsPage() {
  const s = await api('/api/settings');
  clearTimeout(settingsTimer);
  if (s.voice_state.state === 'loading') settingsTimer = setTimeout(() => { if (route()[0] === 'settings' && !document.activeElement.matches('input, select')) draw(); }, 1500);
  const put = async (b, text) => { try { await api('/api/settings', b, 'PUT'); toast(text || 'Saved.'); draw(); } catch (e) { oops(e); } };
  const field = (k, props) => { const i = h('input', {type: 'text', value: s[k], ...props}); i.addEventListener('change', () => put({[k]: i.value})); return i; };
  const choice = (k, all) => h('select', {'aria-label': k, onchange: (e) => put({[k]: e.target.value})}, ...Object.entries(all).map(([v, t]) => h('option', {value: v, selected: v === s[k]}, t)));
  const cap = (x) => x[0].toUpperCase() + x.slice(1);
  const cal = h('input', {type: 'password', placeholder: s.calendars ? `${s.calendars} connected. A new link replaces them` : 'https://…/basic.ics', autocomplete: 'off', 'aria-label': 'Calendar links'});
  return [h('h1', {}, 'Settings'), h('p', {class: 'sub'}, `Kitchen Table ${s.version}. ${s.notes} notes in ${s.folder}`), h('div', {class: 'stack', style: 'max-width:760px'},
    h('section', {class: 'card'}, h('h2', {}, 'Your assistant'), h('div', {class: 'set'},
      h('label', {}, 'Character'), h('div', {class: 'pick'}, ...Object.entries(s.characters).map(([k, c]) => h('button', {'aria-pressed': String(k === s.character), onclick: () => put({character: k}, c.name + ' it is.')}, h('b', {}, c.name), h('small', {style: 'display:block'}, c.about)))),
      h('label', {}, 'Name'), field('name', {maxLength: 20, 'aria-label': 'Name'}),
      h('label', {}, 'Calls you'), field('address', {maxLength: 30, placeholder: 'Your first name, or leave empty', 'aria-label': 'Calls you'}),
      h('label', {}, 'Look'), choice('look', Object.fromEntries(s.looks.map((l) => [l, HUD_LOOKS[l].name]))),
      h('label', {}, 'Color'), h('div', {class: 'pick'}, ...s.colors.map((c) => h('button', {class: 'swatch', style: `background:rgb(${HUD_COLORS[c]})`, 'aria-label': cap(c), 'aria-pressed': String(c === s.color), onclick: () => put({color: c})}))))),
    aiCard(s, put),
    h('section', {class: 'card'}, h('h2', {}, 'Voice'), h('p', {class: 'dim'}, 'Listening and speaking both happen on the computer that runs Kitchen Table. Switching it on downloads about 270 MB, once. It needs about 1 GB of memory.'),
      h('div', {class: 'set'}, h('label', {}, 'Voice'), h('div', {class: 'row'}, h('button', {class: s.voice_on ? '' : 'main', onclick: () => put({voice_on: !s.voice_on}, s.voice_on ? 'Voice is off.' : 'Voice is starting.')}, s.voice_on ? 'Switch off' : 'Switch on'), h('span', {class: s.voice_state.state === 'failed' ? 'err' : 'dim'}, s.voice_on ? s.voice_state.detail : 'Off'), s.voice_on && progress(s.voice_state),
        s.voice_on && s.voice_state.state === 'failed' && h('button', {onclick: () => put({voice_on: true}, 'Trying again.')}, 'Try again')),
        h('label', {}, 'Sounds like'), h('div', {class: 'row'}, choice('voice', s.voices), s.voice_state.state === 'ready' && s.voice_on && h('button', {onclick: () => sample(s.name)}, 'Listen')),
        h('label', {}, 'Speed'), field('speed', {type: 'number', min: .7, max: 1.5, step: .05, 'aria-label': 'Speed'}),
        h('label', {}, 'Typed questions'), h('select', {'aria-label': 'Typed questions', onchange: (e) => put({speak: e.target.value === '1'})}, h('option', {value: '1', selected: s.speak}, 'Answer aloud too'), h('option', {value: '', selected: !s.speak}, 'Answer in writing only')))),
    h('section', {class: 'card'}, h('h2', {}, 'Notifications on this device'), await pushBox(s)),
    devicesCard(s, put),
    h('section', {class: 'card'}, h('h2', {}, 'Calendar and weather'), h('div', {class: 'set'},
      h('label', {}, 'Calendar link'), h('form', {class: 'row', onsubmit: (e) => { e.preventDefault(); if (cal.value.trim()) put({calendars: cal.value.split(/[\s,]+/)}, 'Calendar saved.'); }}, cal, h('button', {}, 'Save'), s.calendars > 0 && h('button', {type: 'button', onclick: () => put({calendars: []}, 'Calendar removed.')}, 'Remove')),
      h('small', {class: 'wide'}, 'In Google Calendar: Settings, your calendar, "Secret address in iCal format". Kitchen Table only reads it. The link works like a password, so do not share it. Several links: separate them with a comma.'),
      h('label', {}, 'Location'), h('div', {class: 'row'}, field('weather_at', {placeholder: '38.90,-77.04', 'aria-label': 'Location'}), navigator.geolocation && window.isSecureContext && h('button', {onclick: () => navigator.geolocation.getCurrentPosition((p) => put({weather_at: `${p.coords.latitude.toFixed(2)},${p.coords.longitude.toFixed(2)}`}), () => toast('This device did not give a location.'))}, 'Use this place')),
      h('label', {}, 'Place name'), field('weather_place', {maxLength: 40, 'aria-label': 'Place name'}),
      h('small', {class: 'wide'}, 'Weather is for the United States only. The weather service gets the location, rounded to about a kilometre.'),
      h('label', {}, 'Time zone'), h('div', {class: 'row'}, h('span', {}, s.timezone || 'not set'), s.timezone !== here && h('button', {onclick: () => put({timezone: here})}, 'Use ' + here)))),
    s.native && programCard(s))];
}
/* Reaching Kitchen Table from a phone: the command with the right number in it, and who gets in */
const GUIDES = 'https://github.com/kitchentableos/kitchen-table-os/blob/main/docs/';
function devicesCard(s, put) {
  const demo = s.version === 'demo', local = demo || ['localhost', '127.0.0.1'].includes(location.hostname), list = (t) => t.split(/[\s,]+/).filter(Boolean);
  const many = (k, props) => { const i = h('input', {type: 'text', value: s[k].join(', '), spellcheck: false, ...props}); i.addEventListener('change', () => put({[k]: list(i.value)})); return i; };
  return h('section', {class: 'card'}, h('h2', {}, 'Phone and other devices'),
    ...(local ? [h('p', {}, 'Install ', link('Tailscale', 'https://tailscale.com/download'), ' on this computer and on your phone, with the same account. Then run this in a terminal here:'), h('pre', {}, `tailscale serve --bg ${demo ? 7940 : location.port || 80}`),
      h('p', {class: 'dim'}, 'It answers with a private https address for your phone. ', link('Step by step', GUIDES + 'tailscale.md'), ', also for Macs and Linux.')]
      : [h('p', {class: 'dim'}, `This device is connected through ${location.hostname}. `, link('More about this', GUIDES + 'tailscale.md'))]),
    h('div', {class: 'set'}, h('label', {}, 'Who may open it'), many('allowed', {placeholder: 'Everyone in your Tailscale network', 'aria-label': 'Who may open it'}),
      h('small', {class: 'wide'}, 'Only needed if you share your Tailscale network. Give the names people sign in to Tailscale with, yours too. This computer itself always gets in.'),
      h('label', {}, 'Your own address'), many('hosts', {placeholder: 'table.example.com', 'aria-label': 'Your own address'}),
      h('small', {class: 'wide'}, 'Only if you have your own domain, or use NetBird. ', link('How that works', GUIDES + 'own-domain.md'))));
}
/* A model on this computer: find the program, offer one that fits, and wait for the download */
let localTimer;
async function localBox(box, s, use, refresh) {
  clearTimeout(localTimer);
  let l; const show = (...x) => box.replaceChildren(...x.filter(Boolean));
  try { l = await api('/api/local'); } catch (e) { show(h('span', {class: 'err'}, e.message)); return; }
  const later = (ms) => { localTimer = setTimeout(() => { if (box.isConnected) localBox(box, s, use, refresh); }, ms); };
  const ollama = l.found.find((f) => f.name === 'Ollama'), row = (...x) => h('div', {class: 'row'}, ...x);
  if (l.get.state === 'loading') { box.dataset.was = 'loading'; show(h('span', {role: 'status'}, l.get.detail + '. You can go on meanwhile.')); return later(1500); }
  if (box.dataset.was === 'loading' && l.get.state === 'ready') { toast('Your own model is ready.'); refresh(); return; }
  if (!l.found.length) {
    show(h('p', {}, 'No AI program found on this computer yet. The easiest is ', link('Ollama', 'https://ollama.com/download'), ', which is free. Install it and open it; this page notices by itself.'),
      !l.suggest && l.memory > 0 && h('p', {class: 'err'}, `This computer has ${l.memory} GB of memory, which is too little for this. Choose another one above.`));
    return later(4000);
  }
  const get = ollama && l.suggest && s.ais.local.model !== 'kitchen-table' && h('button', {class: 'main', onclick: async () => { try { await api('/api/local', {}); localBox(box, s, use, refresh); } catch (e) { oops(e); } }}, `Get a model that fits (${l.suggest.size})`);
  show(row(h('span', {}, 'Found: ' + l.found.map((f) => f.name).join(' and ') + '.'), get, ...l.found.filter((f) => f.url !== s.local_url).map((f) => h('button', {onclick: () => use(f.url)}, `Use what ${f.name} already has`))),
    l.get.state === 'failed' && h('p', {class: 'err'}, l.get.detail));
}
/* Which AI answers: one card, with only what the chosen one needs */
const AI_TEXT = {
  claude: ['Claude by Anthropic, with an API key', () => ['Make a key at ', link('platform.claude.com', 'https://platform.claude.com/'), ' and set a spending limit there. You pay Anthropic for what you use, separately from a Claude subscription. Your question goes to Anthropic with the notes needed to answer it.']],
  chatgpt: ['Your ChatGPT plan, without a key', () => ['Sign in, and answers count toward the usage of your ChatGPT plan. OpenAI is still trying this out, so it may not work for every account. Your question goes to OpenAI with the notes needed to answer it.']],
  openai: ['GPT models, with an API key', () => ['Make a key at ', link('platform.openai.com', 'https://platform.openai.com/api-keys'), ' and set a spending limit there. You pay OpenAI for what you use, separately from a ChatGPT plan. Your question goes to OpenAI with the notes needed to answer it.']],
  gemini: ['Google\'s models, with an API key', () => ['Make a key at ', link('aistudio.google.com', 'https://aistudio.google.com/apikey'), '. Your question goes to Google with the notes needed to answer it. ', h('b', {}, 'With free use, Google may use what you send to improve its products, and people may read it. For your own notes, switch on billing first.')]],
  local: ['Ollama, LM Studio and others', () => ['Nothing leaves your computer and it costs nothing, but it needs a strong computer, and answers are slower and less reliable. This one is experimental.']],
};
function aiCard(s, put) {
  const ai = s.ai, a = s.ais[ai], refresh = () => { draw(); hintsNow(); };
  const choose = async (k) => { await put({ai: k}, s.ais[k].ready ? `Now using: ${s.ais[k].name}.` : 'Finish setting it up below.'); hintsNow(); };
  const key = h('input', {type: 'password', placeholder: a.key ? 'A key is saved' : {claude: 'sk-ant-…', openai: 'sk-…', local: 'Usually not needed'}[ai] || 'Paste the key', autocomplete: 'off', 'aria-label': 'API key'});
  const saveKey = async (v) => { try { await api('/api/key', {ai, text: v}); toast(v ? 'Key saved.' : 'Key removed.'); refresh(); } catch (e) { oops(e); } };
  const signIn = async (other) => { try { location.href = (await api('/api/chatgpt', {other})).url; } catch (e) { oops(e); } };
  const signOut = async () => { try { toast((await api('/api/chatgpt/out', {})).confirmed ? 'Signed out.' : 'Signed out here. OpenAI did not confirm it: check your connected apps in ChatGPT.'); refresh(); } catch (e) { oops(e); } };
  const rows = [];
  if (ai === 'chatgpt') rows.push(h('label', {}, 'Account'), h('div', {class: 'row'}, ...(a.ready
    ? [h('span', {}, 'Using your ChatGPT plan' + (s.chatgpt.email ? ` (${s.chatgpt.email})` : '')), link('Manage usage', 'https://chatgpt.com/settings/usage'), h('button', {onclick: signOut}, 'Sign out')]
    : [h('button', {class: 'main', onclick: () => signIn(false)}, 'Continue with ChatGPT'), s.chatgpt.problem && h('button', {onclick: () => signIn(true)}, 'Use another account')])),
    s.chatgpt.problem && h('p', {class: 'err wide'}, s.chatgpt.problem));
  if (ai === 'local') {
    const url = h('input', {type: 'text', value: s.local_url, placeholder: 'http://127.0.0.1:11434/v1', 'aria-label': 'Address'}), box = h('div', {class: 'wide'}, h('span', {class: 'dim'}, 'Looking for Ollama or LM Studio…'));
    const use = async (v) => { await put({local_url: v, models: {local: ''}}); hintsNow(); };
    url.addEventListener('change', () => use(url.value));
    rows.push(box, h('label', {}, 'Address'), url);
    localBox(box, s, use, refresh);
  }
  if (ai !== 'chatgpt') rows.push(h('label', {}, 'Key'), a.from_env ? h('span', {}, 'Set outside the app.') : h('form', {class: 'row', onsubmit: (e) => { e.preventDefault(); if (key.value.trim()) saveKey(key.value.trim()); }}, key, h('button', {}, 'Save'), a.key && h('button', {type: 'button', onclick: () => saveKey('')}, 'Remove')));
  if (a.ready) {
    const note = h('span', {class: 'dim'}), pick = h('select', {'aria-label': 'Model', onchange: () => put({models: {[ai]: pick.value}})}, h('option', {value: a.model}, a.model || 'Looking…'));
    rows.push(h('label', {}, 'Model'), h('div', {class: 'row'}, pick, note));
    api('/api/models?which=' + ai).then((all) => {
      const ids = Object.keys(all);
      if (!ids.length) { note.textContent = ai === 'local' ? 'It answers, but has no models yet.' : 'No models found.'; return; }
      const now = a.model || ids[0];
      pick.replaceChildren(...(all[now] ? [] : [h('option', {value: now}, now)]), ...ids.map((i) => h('option', {value: i}, all[i])));
      pick.value = now;
    }).catch((e) => { note.className = 'err'; note.textContent = e.message; });
  }
  return h('section', {class: 'card'}, h('h2', {}, 'The AI behind it'),
    h('div', {class: 'pick ais'}, ...Object.entries(s.ais).map(([k, x]) => h('button', {'aria-pressed': String(k === ai), onclick: () => choose(k)}, h('b', {}, x.name), h('small', {style: 'display:block'}, AI_TEXT[k][0])))),
    h('p', {class: 'dim'}, ...AI_TEXT[ai][1]()), h('div', {class: 'set'}, ...rows));
}
function programCard(s) {
  const auto = async (on) => { try { await api('/api/app', {autostart: on}); toast(on ? 'It will start with your computer.' : 'It will no longer start by itself.'); draw(); } catch (e) { oops(e); } };
  const stop = async () => {
    if (!confirm('Stop Kitchen Table? Reminders wait until you open it again.')) return;
    try { await api('/api/app', {stop: true}); document.body.replaceChildren(h('main', {class: 'gone'}, h('h1', {}, 'Kitchen Table is stopped'), h('p', {}, 'Open it again with its icon. You can close this page.'))); } catch (e) { oops(e); }
  };
  return h('section', {class: 'card'}, h('h2', {}, 'This program'), h('div', {class: 'set'},
    h('label', {}, 'With the computer'), h('div', {class: 'row'}, h('button', {onclick: () => auto(!s.autostart)}, s.autostart ? 'Do not start by itself' : 'Start by itself'), h('span', {class: 'dim'}, s.autostart ? 'Starts when you sign in, so reminders arrive.' : 'Reminders only arrive while it runs.')),
    h('label', {}, 'Running'), h('div', {}, h('button', {onclick: stop}, 'Stop'))));
}
async function sample(name) {
  try {
    const r = await fetch('/api/speak', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({text: `Hello, I'm ${name}. This is how I sound.`})});
    if (!r.ok) throw new Error((await r.json()).detail);
    hush(); play(await r.arrayBuffer());
  } catch (e) { oops(e); }
}
async function pushBox(s) {
  if (!window.isSecureContext || !('serviceWorker' in navigator)) return h('p', {class: 'dim'}, 'These need a secure address. Below, under Phone and other devices, is how to get one.');
  if (!('PushManager' in window)) return h('p', {class: 'dim'}, /iPhone|iPad/.test(navigator.userAgent) ? 'On an iPhone or iPad: tap Share, then Add to Home Screen, and open Kitchen Table from there.' : 'This browser does not support notifications.');
  const reg = await navigator.serviceWorker.ready, sub = await reg.pushManager.getSubscription();
  const on = async () => {
    try {
      if (await Notification.requestPermission() !== 'granted') return toast('The browser did not allow notifications.');
      const raw = atob((await api('/api/push')).key.replace(/-/g, '+').replace(/_/g, '/'));
      const n = await reg.pushManager.subscribe({userVisibleOnly: true, applicationServerKey: Uint8Array.from(raw, (c) => c.charCodeAt(0))});
      await api('/api/push', n.toJSON()); toast('Notifications are on.'); draw();
    } catch (e) { oops(e); }
  };
  const off = async () => { try { await api('/api/push', {off: sub.endpoint}); await sub.unsubscribe(); draw(); } catch (e) { oops(e); } };
  return h('div', {class: 'row'}, h('button', {class: sub ? '' : 'main', onclick: sub ? off : on}, sub ? 'Switch off' : 'Switch on'), h('span', {class: 'dim'}, sub ? 'Reminders arrive here, even when Kitchen Table is closed.' : 'Get reminders here, even when Kitchen Table is closed.', ` ${s.devices} device${s.devices === 1 ? '' : 's'} in total.`));
}

/* ---------- getting around */
function route() {
  const [path, q] = (location.hash.slice(1) || 'home').split('?'), [name, ...rest] = path.split('/');
  return [views[name] ? name : 'home', decodeURIComponent(rest.join('/')), new URLSearchParams(q || '')];
}
let drawing = 0, ready = false;
async function draw() {
  if (welcoming) return welcoming();
  if (!ready) return;
  const me = ++drawing, [name, arg, q] = route(), page = $('#page'), top = page.scrollTop, same = page.dataset.at === location.hash;
  const typing = same && $('#captext') ? $('#captext').value : '';
  let kids;
  try { kids = await views[name](arg, q); } catch (e) { kids = [h('p', {class: 'err'}, e.message), h('button', {onclick: draw}, 'Try again')]; }
  if (me !== drawing) return;
  page.replaceChildren(...kids.flat().filter(Boolean)); page.dataset.at = location.hash; page.scrollTop = same ? top : 0;
  if (typing && document.activeElement !== $('#captext')) $('#captext').value = $('#captext').value || (sent === typing ? '' : typing);
  document.querySelectorAll('nav a').forEach((a) => { const on = a.hash === '#' + ({note: 'notes', edit: 'notes', new: 'notes'}[name] || name); a.classList.toggle('on', on); on ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'); });
}
let sent = '';
addEventListener('submit', (e) => { if (e.target.id === 'capture' && $('#captext')) sent = $('#captext').value; }, true);
let lastHash = location.hash;
addEventListener('hashchange', () => {
  if (welcoming) return;
  if (location.hash === lastHash) return;
  if (dirty && dirty() && !confirm('Leave without saving?')) { history.replaceState(null, '', lastHash); return; }
  dirty = null; openMenu = ''; lastHash = location.hash; document.body.classList.remove('talking'); draw();
});
addEventListener('beforeunload', (e) => { if (dirty && dirty()) e.preventDefault(); });
const calm = () => !welcoming && !['edit', 'new', 'settings'].includes(route()[0]) && !openMenu && !(document.activeElement && document.activeElement.matches('#page input,#page textarea,#page select')) && !document.querySelector('#page details[open]');
document.addEventListener('visibilitychange', () => { if (!document.hidden && calm()) draw(); });
setInterval(() => { if (!document.hidden && calm()) draw(); }, 60000);

const here = Intl.DateTimeFormat().resolvedOptions().timeZone;
/* The first visit: who, where, which AI. Then the home page. */
function welcome(s) {
  document.body.classList.add('welcome');
  const name = h('input', {type: 'text', maxLength: 30, id: 'wname', autocomplete: 'given-name'}), folder = h('input', {type: 'text', value: s.folder, id: 'wfolder', spellcheck: false}), auto = h('input', {type: 'checkbox', checked: true, id: 'wauto'}), talk = h('input', {type: 'checkbox', checked: s.native, id: 'wtalk'});
  const next = h('button', {class: 'main'}, 'Next'), err = h('p', {class: 'err', role: 'alert'});
  const pick = h('div', {class: 'pick'}, ...Object.entries(s.characters).map(([k, c]) => h('button', {type: 'button', 'aria-pressed': String(k === s.character), onclick: async (e) => {
    try { await api('/api/settings', {character: k}, 'PUT'); [...pick.children].forEach((b) => b.setAttribute('aria-pressed', String(b === e.currentTarget || b.contains(e.target)))); } catch (x) { oops(x); }
  }}, h('b', {}, c.name), h('small', {style: 'display:block'}, c.about))));
  $('#page').replaceChildren(h('form', {class: 'card first', onsubmit: async (e) => {
    e.preventDefault(); next.disabled = true; err.textContent = '';
    try {
      if (name.value.trim()) await api('/api/settings', {address: name.value}, 'PUT');
      await api('/api/vault', {folder: s.native ? folder.value : ''});
      if (s.native && auto.checked) await api('/api/app', {autostart: true}).catch(oops);
      if (talk.checked) await api('/api/settings', {voice_on: true}, 'PUT').catch(oops);
      welcomeAi();
    } catch (x) { err.textContent = x.message; next.disabled = false; }
  }}, h('h1', {}, 'Welcome to your kitchen table'), h('p', {class: 'dim'}, 'Two short steps. Name, helper and AI can be changed later in Settings.'),
    h('label', {htmlFor: 'wname'}, 'What should I call you?'), name,
    h('label', {}, 'Who should help you?'), pick,
    h('label', {htmlFor: 'wfolder'}, 'Where should your notes be?'), s.native ? folder : h('code', {}, s.folder),
    h('small', {}, 'Your notes are ordinary text files that stay in this folder. If you already have a Kitchen Table folder, name that one.'),
    s.native && h('label', {class: 'check'}, auto, 'Start with this computer, so that reminders arrive'),
    h('label', {class: 'check'}, talk, 'Talk with me out loud'), h('small', {}, 'Answers are read aloud and you can use the microphone. All of it happens on this computer. It downloads about 270 MB, once, while you go on, and needs about 1 GB of memory.'), err, h('div', {}, next)));
  name.focus();
}
function voiceLine(s) {
  const p = h('p', {role: 'status'});
  const show = (x) => { p.className = x.state === 'failed' ? 'err' : 'dim'; p.textContent = x.state === 'ready' ? 'Voice is on.' : x.state === 'failed' ? x.detail + ' You can go on, and try again later in Settings.' : `Voice: ${x.detail}. You can go on meanwhile.`; const bar = progress(x); if (bar) p.append(' ', bar); if (x.state === 'loading') setTimeout(look, 1500); };
  const look = async () => { if (p.isConnected) show((await api('/api/settings').catch(() => ({voice_state: {state: 'loading', detail: 'Starting voice'}}))).voice_state); };
  show(s.voice_state); return p;
}
async function welcomeAi() {
  const s = await api('/api/settings');
  const put = async (b, text) => { try { await api('/api/settings', b, 'PUT'); if (text) toast(text); again(); } catch (e) { oops(e); } };
  const again = () => welcomeAi();
  const done = () => { document.body.classList.remove('welcome'); welcoming = null; location.hash = '#home'; begin(); };
  welcoming = again;
  $('#page').replaceChildren(h('div', {class: 'first'}, h('h1', {}, 'Which AI should answer?'), h('p', {class: 'dim'}, 'Notes, to-dos and reminders work without one, so you can also do this later.'), aiCard(s, put), s.voice_on && voiceLine(s),
    h('div', {class: 'row'}, h('button', {class: s.ready ? 'main' : '', onclick: done}, s.ready ? 'Done, open my table' : 'Skip for now'))));
}
let welcoming = null;
async function begin() {
  const s = await api('/api/settings');
  if (!s.timezone && here) await api('/api/settings', {timezone: here}, 'PUT').catch(() => {});
  if (!s.vault) return welcome(s);
  ready = true; draw(); hintsNow();
}
if ('serviceWorker' in navigator && window.isSecureContext) navigator.serviceWorker.register('/sw.js').catch(() => {});
