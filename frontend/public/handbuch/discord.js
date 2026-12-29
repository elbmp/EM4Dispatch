// Invites to the Discord once per visitor. A page cannot see who is a member, so it remembers the answer:
// joined or already there never asks again, closing it asks again after two weeks.
{
  const LINK = 'https://discord.gg/GwDf2mdtpY', MERKER = 'elbstadtDiscord', PAUSE = 14 * 864e5;
  const logo = klasse => `<svg class="${klasse}" viewBox="0 0 576 512" aria-hidden="true"><path d="M492.5 69.8c-.2-.3-.4-.6-.8-.7-38.1-17.5-78.4-30-119.7-37.1-.4-.1-.8 0-1.1 .1s-.6 .4-.8 .8c-5.5 9.9-10.5 20.2-14.9 30.6-44.6-6.8-89.9-6.8-134.4 0-4.5-10.5-9.5-20.7-15.1-30.6-.2-.3-.5-.6-.8-.8s-.7-.2-1.1-.2c-41.3 7.1-81.6 19.6-119.7 37.1-.3 .1-.6 .4-.8 .7-76.2 113.8-97.1 224.9-86.9 334.5 0 .3 .1 .5 .2 .8s.3 .4 .5 .6c44.4 32.9 94 58 146.8 74.2 .4 .1 .8 .1 1.1 0s.7-.4 .9-.7c11.3-15.4 21.4-31.8 30-48.8 .1-.2 .2-.5 .2-.8s0-.5-.1-.8-.2-.5-.4-.6-.4-.3-.7-.4c-15.8-6.1-31.2-13.4-45.9-21.9-.3-.2-.5-.4-.7-.6s-.3-.6-.3-.9 0-.6 .2-.9 .3-.5 .6-.7c3.1-2.3 6.2-4.7 9.1-7.1 .3-.2 .6-.4 .9-.4s.7 0 1 .1c96.2 43.9 200.4 43.9 295.5 0 .3-.1 .7-.2 1-.2s.7 .2 .9 .4c2.9 2.4 6 4.9 9.1 7.2 .2 .2 .4 .4 .6 .7s.2 .6 .2 .9-.1 .6-.3 .9-.4 .5-.6 .6c-14.7 8.6-30 15.9-45.9 21.8-.2 .1-.5 .2-.7 .4s-.3 .4-.4 .7-.1 .5-.1 .8 .1 .5 .2 .8c8.8 17 18.8 33.3 30 48.8 .2 .3 .6 .6 .9 .7s.8 .1 1.1 0c52.9-16.2 102.6-41.3 147.1-74.2 .2-.2 .4-.4 .5-.6s.2-.5 .2-.8c12.3-126.8-20.5-236.9-86.9-334.5zm-302 267.7c-29 0-52.8-26.6-52.8-59.2s23.4-59.2 52.8-59.2c29.7 0 53.3 26.8 52.8 59.2 0 32.7-23.4 59.2-52.8 59.2zm195.4 0c-29 0-52.8-26.6-52.8-59.2s23.4-59.2 52.8-59.2c29.7 0 53.3 26.8 52.8 59.2 0 32.7-23.2 59.2-52.8 59.2z"/></svg>`;
  const lesen = () => { try { return localStorage.getItem(MERKER); } catch { return 'ja'; } };
  const merken = wert => { try { localStorage.setItem(MERKER, wert); } catch { /* storage blocked */ } };
  const faellig = () => { const w = lesen(); return !w || (w !== 'ja' && Date.now() > +w); };

  // Browsers only allow sound after a click or key press on the page, before that the invitation stays silent.
  function klingeln() {
    if (!navigator.userActivation?.hasBeenActive) return;
    const ton = new AudioContext(), t = ton.currentTime;
    [[659, .12], [988, .26]].forEach(([hz, ab]) => {
      const o = ton.createOscillator(), g = ton.createGain(); o.frequency.value = hz; o.connect(g).connect(ton.destination);
      g.gain.setValueAtTime(0, t + ab); g.gain.linearRampToValueAtTime(.06, t + ab + .015); g.gain.exponentialRampToValueAtTime(.0001, t + ab + .45);
      o.start(t + ab); o.stop(t + ab + .5);
    });
    setTimeout(() => ton.close(), 1200);
  }

  function zeigen() {
    const k = document.createElement('aside');
    k.className = 'dc'; k.setAttribute('role', 'status'); k.setAttribute('aria-label', 'Einladung zum Discord');
    k.innerHTML = `<style>
.dc { position: fixed; z-index: 60; right: 20px; bottom: 20px; width: min(350px, 100vw - 24px); padding: 18px 20px 20px; border-radius: 14px; color: #fff; background: #5865f2; overflow: hidden; box-shadow: 0 18px 50px rgb(0 0 0 / .38); font-size: 16px; line-height: 1.45; --feder: linear(0, .18 8%, .62 20%, .94 31%, 1.05 40%, 1.065 47%, 1.02 60%, .993 73%, 1); transition: opacity 160ms ease, transform 160ms cubic-bezier(.23, 1, .32, 1); animation: dc-karte 720ms var(--feder) backwards; }
.dc.weg { opacity: 0; transform: translateY(10px); }
@keyframes dc-karte { from { transform: translateY(calc(100% + 40px)) scale(.94); } }
@keyframes dc-logo { from { opacity: 0; transform: scale(.4) rotate(-24deg); } }
@keyframes dc-gross { from { opacity: 0; transform: translate(50px, 40px) rotate(14deg); } }
@keyframes dc-text { from { opacity: 0; transform: translateY(9px); } }
.dc .logo { animation: dc-logo 620ms 260ms var(--feder) backwards; } .dc .gross { animation: dc-gross 900ms 180ms cubic-bezier(.23, 1, .32, 1) backwards; }
.dc p, .dc div { animation: dc-text 380ms 340ms cubic-bezier(.23, 1, .32, 1) backwards; } .dc div { animation-delay: 410ms; }
.dc b { display: flex; align-items: center; gap: 11px; font-size: 18px; padding-right: 28px; } .dc p { margin: 8px 0 15px; }
.dc .logo { width: 30px; height: 24px; flex: none; fill: currentColor; } .dc .gross { position: absolute; right: -26px; bottom: -34px; width: 170px; height: 132px; fill: #fff; opacity: .1; pointer-events: none; }
.dc div { position: relative; display: flex; flex-wrap: wrap; gap: 8px; }
.dc a, .dc button { font: inherit; font-weight: 700; cursor: pointer; border: 0; border-radius: 9px; padding: 10px 15px; color: #fff; text-decoration: none; transition: background-color 160ms ease, transform 160ms cubic-bezier(.23, 1, .32, 1); }
.dc a { color: #3c45a5; background: #fff; } .dc button { background: #444dbd; }
.dc :focus-visible { outline: 3px solid #fff; outline-offset: 2px; } .dc a:active, .dc button:active { transform: scale(.97); }
.dc .zu { position: absolute; top: 8px; right: 8px; width: 40px; height: 40px; padding: 0; background: none; display: grid; place-items: center; }
.dc .zu svg { width: 16px; height: 16px; stroke: currentColor; stroke-width: 2.2; stroke-linecap: round; }
@media (hover: hover) and (pointer: fine) { .dc a:hover { background: #e4e7ff; } .dc button:hover { background: #3a42a6; } }
@media (max-width: 600px) { .dc { right: 12px; bottom: 12px; } }
@media (prefers-reduced-motion: reduce) { .dc, .dc * { animation: none; transition: none; } }
@media print { .dc { display: none; } }
</style>${logo('gross')}<b>${logo('logo')}Schon auf dem Discord?</b><p>Dort findest du Mitspieler, Hilfe und Neuigkeiten.</p>
<div><a href="${LINK}" target="_blank" rel="noopener">Beitreten</a><button type="button">Bin schon dabei</button></div>
<button type="button" class="zu" aria-label="Schließen"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 3l10 10M13 3L3 13"/></svg></button>`;
    const weg = wert => { merken(wert); removeEventListener('keydown', esc); k.classList.add('weg'); setTimeout(() => k.remove(), 200); };
    const esc = e => { if (e.key === 'Escape' && !document.querySelector('dialog[open]')) weg(Date.now() + PAUSE); };
    k.querySelector('a').onclick = k.querySelector('div button').onclick = () => weg('ja');
    k.querySelector('.zu').onclick = () => weg(Date.now() + PAUSE); addEventListener('keydown', esc);
    document.body.append(k); klingeln();
  }

  if (faellig()) {
    let sekunden = 0;
    const uhr = setInterval(() => {
      if (document.hidden || document.querySelector('dialog[open]')) return;
      if (++sekunden < 25) return;
      clearInterval(uhr); if (faellig()) zeigen();
    }, 1000);
  }
}
