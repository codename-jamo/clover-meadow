// Player settings (mouse speed, invert, volume) and playtest stats.
// Settings are kept apart from the game save, so they survive save resets.
const KEY = 'cloverMeadow.settings';

export const settings = Object.assign(
  { sensitivity: 1, invertY: false, volume: 0.8 },
  JSON.parse(localStorage.getItem(KEY) || '{}'),
);
export function saveSettings() { localStorage.setItem(KEY, JSON.stringify(settings)); }

// Hook the sliders on the start/pause card up to the settings.
// onChange() is called after every change so the game can apply it.
export function bindSettingsUI(onChange) {
  const sens = document.getElementById('set-sens');
  const vol = document.getElementById('set-vol');
  const inv = document.getElementById('set-invert');
  sens.value = settings.sensitivity;
  vol.value = settings.volume;
  inv.checked = settings.invertY;
  const update = () => {
    settings.sensitivity = Number(sens.value);
    settings.volume = Number(vol.value);
    settings.invertY = inv.checked;
    saveSettings();
    onChange();
  };
  for (const el of [sens, vol, inv]) el.addEventListener('input', update);
}

// ---------- playtest stats ----------
// A little diary of how a game went (when you bought what, cleared which
// plot), so testers can paste it back to us and we can tune the pacing.
export const fmtTime = (sec) => {
  const s = Math.floor(sec), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60);
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}` : `${m}:${String(s % 60).padStart(2, '0')}`;
};

export function statsReport(save, extra) {
  const p = save.playtest;
  const lines = [
    `Clover Meadow playtest (build ${extra.build})`,
    `Played: ${fmtTime(p.sec)}`,
    `Luck now: ${Math.floor(save.luck).toLocaleString()} · clovers picked: ${save.picked.toLocaleString()}` +
      ` · lucky found: ${save.found[4] || 0} four-leaf, ${save.found[5] || 0} five-leaf`,
    `Plots cleared: ${extra.plotsDone} / ${extra.plotsTotal} · ladybugs sold: ${(save.ladybugSold || 0).toLocaleString()} clovers`,
    `Settings: mouse ${settings.sensitivity}, invert ${settings.invertY ? 'on' : 'off'}`,
    '',
    'Timeline:',
    ...p.log.map(([t, what]) => `  ${fmtTime(t).padStart(7)}  ${what}`),
  ];
  return lines.join('\n');
}

// Feedback goes to the game's GitHub page as a new "issue" (a suggestion or
// bug report), already filled in with the playtest stats. The tester just
// writes their thoughts and clicks Submit (needs a free GitHub account).
const FEEDBACK_URL = 'https://github.com/codename-jamo/clover-meadow/issues/new';
export function feedbackLink(report) {
  // Keep the link short enough for browsers: only the most recent timeline lines.
  const lines = report.split('\n'), head = lines.indexOf('Timeline:') + 1;
  let dropped = 0;
  while (lines.join('\n').length > 3500 && lines.length > head + 1) { lines.splice(head, 1); dropped++; }
  if (dropped) lines.splice(head, 0, `  (${dropped} older lines left out)`);
  const stats = lines.join('\n');
  const body = [
    '**What happened, or what is your idea?**', '', '', '',
    '**Anything confusing, annoying, or really fun?**', '', '', '',
    '<details><summary>Playtest stats (added automatically)</summary>', '', '```', stats, '```', '</details>',
  ].join('\n');
  return `${FEEDBACK_URL}?${new URLSearchParams({ title: 'Feedback: ', labels: 'feedback', body })}`;
}

// Copy text to the clipboard; if the browser won't, show it to copy by hand.
export async function copyText(text, noteEl) {
  try {
    await navigator.clipboard.writeText(text);
    noteEl.textContent = 'Copied! Paste it into a message.';
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text; ta.rows = 8; ta.style.width = '100%';
    noteEl.textContent = 'Select this and copy it (Ctrl+C):';
    noteEl.appendChild(ta);
    ta.select();
  }
}
