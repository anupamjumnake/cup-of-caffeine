let audio

// Browsers allow sound only after the person has tapped the page at least once
export function unlockSound() {
  const Context = window.AudioContext || window.webkitAudioContext
  if (!Context) return
  audio ??= new Context()
  if (audio.state !== 'running') audio.resume()
}

export function beep() {
  navigator.vibrate?.(200)
  if (audio?.state !== 'running') return
  const tone = audio.createOscillator()
  tone.frequency.value = 880
  tone.connect(audio.destination)
  tone.start()
  tone.stop(audio.currentTime + 0.3)
}

window.addEventListener('pointerdown', unlockSound)
