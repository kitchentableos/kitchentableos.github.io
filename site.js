'use strict';
const frame = document.querySelector('#demo'), tries = document.querySelector('.tries');
if (matchMedia('(max-width:860px)').matches) frame.removeAttribute('src');       // phones open the demo on its own page
addEventListener('message', (e) => { if (e.origin === location.origin && e.data === 'demo-ready') tries.hidden = false; });
tries.addEventListener('click', (e) => { if (e.target.tagName === 'BUTTON') frame.contentWindow.say(e.target.textContent); });
const still = matchMedia('(prefers-reduced-motion:reduce)').matches;
for (const c of document.querySelectorAll('canvas[data-look]')) {
  const hud = createHud(c, {look: c.dataset.look, color: c.dataset.color});
  if (still) setTimeout(() => hud.stop(), 300);
}
for (const b of document.querySelectorAll('.cmd button')) b.addEventListener('click', async () => {
  const pre = b.previousElementSibling;
  try { await navigator.clipboard.writeText(pre.textContent); b.textContent = 'Copied'; } catch (e) { getSelection().selectAllChildren(pre); b.textContent = 'Selected'; }
  setTimeout(() => { b.textContent = 'Copy'; }, 1800);
});

/* Day or evening: the device decides until somebody uses the switch */
const theme = document.querySelector('#theme'), device = matchMedia('(prefers-color-scheme:dark)');
const isDark = () => (document.documentElement.dataset.theme || (device.matches ? 'dark' : 'light')) === 'dark';
const label = () => { theme.textContent = isDark() ? 'Light' : 'Dark'; theme.setAttribute('aria-label', `Switch to the ${isDark() ? 'light' : 'dark'} theme`); theme.hidden = false; };
theme.addEventListener('click', () => {
  const next = isDark() ? 'light' : 'dark'; document.documentElement.dataset.theme = next;
  try { localStorage.setItem('theme', next); } catch (e) { /* only for this visit then */ }
  label();
});
device.addEventListener('change', label); label();

/* One voice at a time; the same button stops it */
const player = new Audio(); let playing = null;
const quiet = () => { if (playing) playing.textContent = 'Hear ' + playing.dataset.who; playing = null; player.pause(); };
player.addEventListener('ended', quiet);
for (const b of document.querySelectorAll('.hear')) b.addEventListener('click', async () => {
  const again = playing === b; quiet(); if (again) return;
  playing = b; b.textContent = 'Stop'; player.src = b.dataset.clip;
  try { await player.play(); } catch (e) { if (e.name !== 'AbortError' && playing === b) { quiet(); b.textContent = 'No sound here'; } }
});
