// The browser dialog traps focus and also closes with Escape.
const aboutDialog = document.querySelector('#about');
let pausedScene;
let openedAt;

function openAbout() {
  if (aboutDialog.open) return;
  openedAt = millis();
  pausedScene = scene;

  if (scene === STATES.decision) {
    remainingMs = Math.max(0, deadline - openedAt);
    quietAlarm();
  }
  aboutDialog.showModal();
  aboutDialog.scrollTop = 0;
}

aboutDialog.addEventListener('close', () => {
  if (pausedScene !== scene) return;
  if (scene === STATES.decision) deadline = millis() + remainingMs;
  if (scene === STATES.sailing) sailStart += millis() - openedAt;
});

document.querySelector('#aboutButton').onclick = openAbout;

function privacyNote() {
  const note = add(controls, 'p', 'Please do not enter personal information. See ', 'hint');
  button('About', openAbout, note).className = 'inline-link';
  note.append(' for privacy details.');
}
