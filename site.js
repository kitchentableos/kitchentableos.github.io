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
