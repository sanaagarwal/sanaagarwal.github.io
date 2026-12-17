// Local audio clips supplied by the project author.
// Browsers allow playback after a visitor interacts with the page.
const oceanAudio = new Audio('audio/ocean.mp3');
const callAudio = new Audio('audio/call.mp3');

oceanAudio.loop = true;
oceanAudio.volume = 0.38;
callAudio.volume = 0.8;

let soundEnabled = true;

function playAudio(clip) {
  if (!soundEnabled) return;
  clip.play().catch(() => {
    // The visitor can continue if the browser blocks audio.
  });
}

function startSound() {
  playAudio(oceanAudio);
}

function distressSound() {
  quietAlarm();
  playAudio(callAudio);
}

function warningSound() {
  // Repeat the supplied call during the final five seconds.
  distressSound();
}

function quietAlarm() {
  callAudio.pause();
  callAudio.currentTime = 0;
}

function quietStorm() {
  quietAlarm();
  oceanAudio.pause();
  oceanAudio.currentTime = 0;
}

const soundButton = document.querySelector('#soundButton');
soundButton.onclick = function () {
  soundEnabled = !soundEnabled;
  this.textContent = soundEnabled ? 'Mute sound' : 'Unmute sound';

  const quietScenes = [
    STATES.intro,
    STATES.outcome,
    STATES.reason,
    STATES.responsibility,
    STATES.share,
    STATES.end,
  ];
  if (soundEnabled && !quietScenes.includes(scene)) {
    startSound();
  } else {
    quietStorm();
  }
};
