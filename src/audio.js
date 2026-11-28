const bgMusic = document.getElementById('bg-music');
let soundEnabled = localStorage.getItem('elitePlinkoSound') !== 'off';
bgMusic.volume = Math.min(1, Math.max(0, Number(localStorage.getItem('elitePlinkoVolume') ?? .12) || 0));
bgMusic.muted = !soundEnabled;

const sounds = {};
for (const [type, src] of Object.entries(soundFiles)) {
  const audio = new Audio(src);
  audio.preload = 'auto';
  sounds[type] = audio;
}

const audioBuffers = {};
const lastSoundAt = {};
let audioCtx = null;

function getAudioContext() {
  if (!audioCtx) {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (AudioContextClass) audioCtx = new AudioContextClass();
  }
  return audioCtx;
}

function preloadImpactSounds() {
  const context = getAudioContext();
  if (!context || location.protocol === 'file:') return;

  Object.entries(soundFiles).forEach(([type, src]) => {
    if (audioBuffers[type]) return;
    fetch(src)
      .then(response => response.arrayBuffer())
      .then(data => context.decodeAudioData(data))
      .then(buffer => {
        audioBuffers[type] = buffer;
      })
      .catch(() => {
        audioBuffers[type] = null;
      });
  });
}

function unlockAudio() {
  if (!soundEnabled) return;
  const context = getAudioContext();
  if (context && context.state === 'suspended') context.resume().catch(() => {});
  preloadImpactSounds();
  bgMusic.play().catch(() => {});
}

function setSound(enabled) {
  soundEnabled = enabled;
  bgMusic.muted = !enabled;
  localStorage.setItem('elitePlinkoSound', enabled ? 'on' : 'off');
  unlockAudio();
}

function playSound(type, volumeFactor = 1) {
  if (!soundEnabled) return;
  const now = performance.now();
  const cooldown = soundCooldowns[type] ?? 60;
  if (cooldown && now - (lastSoundAt[type] || 0) < cooldown) return;
  lastSoundAt[type] = now;

  const context = getAudioContext();
  const buffer = audioBuffers[type];
  const volume = clamp(bgMusic.volume * 1.9 * volumeFactor, 0, .9);

  if (context && buffer) {
    if (context.state === 'suspended') context.resume().catch(() => {});
    const source = context.createBufferSource();
    const gain = context.createGain();
    gain.gain.value = volume;
    source.buffer = buffer;
    source.connect(gain);
    gain.connect(context.destination);
    source.start(context.currentTime);
    return;
  }

  const fallback = sounds[type];
  if (!fallback) return;
  fallback.pause();
  fallback.currentTime = 0;
  fallback.volume = volume;
  fallback.play().catch(() => {});
}
