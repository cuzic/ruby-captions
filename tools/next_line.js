// Plays until the overlay shows a line with at least arguments[0] kana words, then pauses.
const v = document.querySelector('video');
const s = document.querySelector('[data-ruby-captions]').shadowRoot.querySelector('.sub');
const min = Number(arguments[0] || 4);
v.play();
for (let i = 0; i < 240; i++) {
  await new Promise(r => setTimeout(r, 250));
  if (s.querySelectorAll('ruby').length >= min) { await new Promise(r => setTimeout(r, 400)); v.pause(); return [v.currentTime, s.textContent]; }
}
v.pause();
return 'none';
