// Notas disponíveis: nome exibido e número MIDI correspondente.
const notes = [
  { name: "Dó", midi: 60 }, { name: "Ré", midi: 62 },
  { name: "Mi", midi: 64 }, { name: "Fá", midi: 65 },
  { name: "Sol", midi: 67 }, { name: "Lá", midi: 69 },
  { name: "Si", midi: 71 }, { name: "Dó♯", midi: 61 },
  { name: "Ré♯", midi: 63 }, { name: "Fá♯", midi: 66 },
  { name: "Sol♯", midi: 68 }, { name: "Lá♯", midi: 70 },
  { name: "Dó agudo", midi: 72 }
];

const noteButtons = document.getElementById("noteButtons");
const sequenceArea = document.getElementById("sequence");
const countLabel = document.getElementById("count");
const tempoInput = document.getElementById("tempo");
const tempoLabel = document.getElementById("tempoLabel");
const playButton = document.getElementById("play");
const stopButton = document.getElementById("stop");
const undoButton = document.getElementById("undo");
const clearButton = document.getElementById("clear");
const status = document.getElementById("status");
const songSelect = document.getElementById("songSelect");
const loadSongButton = document.getElementById("loadSong");

let sequence = [];
let audioContext = null;
let isPlaying = false;
let playbackToken = 0;
let playbackTimer = null;

// As durações são medidas em tempos. As melodias abaixo são versões didáticas
// simplificadas, usando notas naturais para facilitar o aprendizado.
const songLibrary = {
  twinkle: {
    title: "Brilha, Brilha, Estrelinha",
    tempo: 105,
    melody: [
      [60,1],[60,1],[67,1],[67,1],[69,1],[69,1],[67,2],
      [65,1],[65,1],[64,1],[64,1],[62,1],[62,1],[60,2],
      [67,1],[67,1],[65,1],[65,1],[64,1],[64,1],[62,2],
      [67,1],[67,1],[65,1],[65,1],[64,1],[64,1],[62,2],
      [60,1],[60,1],[67,1],[67,1],[69,1],[69,1],[67,2],
      [65,1],[65,1],[64,1],[64,1],[62,1],[62,1],[60,2]
    ]
  },
  ode: {
    title: "Ode à Alegria",
    tempo: 115,
    melody: [
      [64,1],[64,1],[65,1],[67,1],[67,1],[65,1],[64,1],[62,1],
      [60,1],[60,1],[62,1],[64,1],[64,1.5],[62,.5],[62,2],
      [64,1],[64,1],[65,1],[67,1],[67,1],[65,1],[64,1],[62,1],
      [60,1],[60,1],[62,1],[64,1],[62,1.5],[60,.5],[60,2]
    ]
  },
  frere: {
    title: "Frère Jacques",
    tempo: 110,
    melody: [
      [60,1],[62,1],[64,1],[60,1],
      [60,1],[62,1],[64,1],[60,1],
      [64,1],[65,1],[67,2],
      [64,1],[65,1],[67,2],
      [67,.5],[69,.5],[67,.5],[65,.5],[64,1],[60,1],
      [67,.5],[69,.5],[67,.5],[65,.5],[64,1],[60,1],
      [60,1],[55,1],[60,2],
      [60,1],[55,1],[60,2]
    ]
  }
};

function noteNameFromMidi(midi) {
  const found = notes.find(note => note.midi === midi);
  if (found) return found.name;
  const names = ["Dó","Dó♯","Ré","Ré♯","Mi","Fá","Fá♯","Sol","Sol♯","Lá","Lá♯","Si"];
  const octave = Math.floor(midi / 12) - 1;
  return `${names[midi % 12]}${octave}`;
}

function getAudioContext() {
  if (!audioContext) {
    audioContext = new (window.AudioContext || window.webkitAudioContext)();
  }
  if (audioContext.state === "suspended") audioContext.resume();
  return audioContext;
}

function playSound(midiNote, duration = 0.48) {
  const context = getAudioContext();
  const now = context.currentTime;
  const frequency = 440 * Math.pow(2, (midiNote - 69) / 12);
  const master = context.createGain();
  master.connect(context.destination);
  master.gain.setValueAtTime(0.0001, now);
  master.gain.exponentialRampToValueAtTime(0.20, now + 0.018);
  master.gain.exponentialRampToValueAtTime(0.0001, now + Math.max(0.08, duration));

  [1, 2, 3].forEach((harmonic, index) => {
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = index === 0 ? "triangle" : "sine";
    oscillator.frequency.value = frequency * harmonic;
    gain.gain.value = [1, 0.24, 0.08][index];
    oscillator.connect(gain);
    gain.connect(master);
    oscillator.start(now);
    oscillator.stop(now + Math.max(0.08, duration) + 0.03);
  });
  setTimeout(() => master.disconnect(), (duration + 0.15) * 1000);
}

function renderSequence() {
  sequenceArea.replaceChildren();
  countLabel.textContent = `${sequence.length} ${sequence.length === 1 ? "nota" : "notas"}`;

  if (sequence.length === 0) {
    const emptyMessage = document.createElement("p");
    emptyMessage.className = "empty";
    emptyMessage.textContent = "Sua sequência aparecerá aqui. Comece escolhendo uma nota ou carregue uma música de exemplo!";
    sequenceArea.appendChild(emptyMessage);
  }

  sequence.forEach((note, index) => {
    const chip = document.createElement("div");
    chip.className = "sequence-note";
    chip.dataset.index = index;

    const label = document.createElement("span");
    label.textContent = note.name;

    const durationLabel = document.createElement("small");
    durationLabel.className = "note-duration";
    const beats = note.beats || 1;
    durationLabel.textContent = `${beats} ${beats === 1 ? "tempo" : "tempos"}`;

    const removeButton = document.createElement("button");
    removeButton.type = "button";
    removeButton.textContent = "×";
    removeButton.setAttribute("aria-label", `Remover nota ${index + 1}`);
    removeButton.addEventListener("click", () => {
      if (isPlaying) stopPlayback();
      sequence.splice(index, 1);
      renderSequence();
    });

    chip.append(label, durationLabel, removeButton);
    sequenceArea.appendChild(chip);
  });

  undoButton.disabled = sequence.length === 0;
  clearButton.disabled = sequence.length === 0;
  playButton.disabled = sequence.length === 0 || isPlaying;
}

function setStatus(message) {
  status.textContent = message;
}

function highlightNote(index) {
  sequenceArea.querySelectorAll(".sequence-note").forEach((element, i) => {
    element.classList.toggle("active", i === index);
  });
}

function loadSelectedSong() {
  const song = songLibrary[songSelect.value];
  if (!song) return;
  if (isPlaying) stopPlayback();

  sequence = song.melody.map(([midi, beats]) => ({
    name: noteNameFromMidi(midi),
    midi,
    beats
  }));

  tempoInput.value = song.tempo;
  tempoLabel.textContent = `${song.tempo} BPM`;
  renderSequence();
  setStatus(`"${song.title}" carregada! Você pode reproduzir ou editar as notas.`);
  sequenceArea.scrollIntoView({ behavior: "smooth", block: "nearest" });
}

loadSongButton.addEventListener("click", loadSelectedSong);

notes.forEach((note) => {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "note";
  button.textContent = note.name;
  button.setAttribute("aria-label", `Adicionar ${note.name}`);

  button.addEventListener("click", () => {
    if (isPlaying) stopPlayback();
    sequence.push({ ...note, beats: 1 });
    renderSequence();
    playSound(note.midi, 0.4);
    setStatus(`${note.name} adicionada à composição.`);
  });

  noteButtons.appendChild(button);
});

function stopPlayback() {
  playbackToken++;
  isPlaying = false;
  if (playbackTimer !== null) clearTimeout(playbackTimer);
  playbackTimer = null;
  playButton.disabled = sequence.length === 0;
  stopButton.disabled = true;
  sequenceArea.querySelectorAll(".sequence-note").forEach(element => element.classList.remove("active"));
  setStatus("Reprodução interrompida.");
}

function wait(milliseconds, token) {
  return new Promise((resolve) => {
    playbackTimer = setTimeout(() => {
      playbackTimer = null;
      resolve(token === playbackToken);
    }, milliseconds);
  });
}

async function playSequence() {
  if (isPlaying || sequence.length === 0) return;

  const currentToken = ++playbackToken;
  isPlaying = true;
  playButton.disabled = true;
  stopButton.disabled = false;

  try {
    await getAudioContext().resume();
    for (let index = 0; index < sequence.length; index++) {
      if (currentToken !== playbackToken) return;

      const note = sequence[index];
      const beatDuration = 60000 / Number(tempoInput.value);
      const noteDuration = beatDuration * (note.beats || 1);
      highlightNote(index);
      playSound(note.midi, Math.max(0.12, (noteDuration / 1000) * 0.88));
      setStatus(`Tocando nota ${index + 1} de ${sequence.length}: ${note.name}`);

      const shouldContinue = await wait(noteDuration, currentToken);
      if (!shouldContinue) return;
    }

    if (currentToken !== playbackToken) return;
    isPlaying = false;
    playButton.disabled = false;
    stopButton.disabled = true;
    sequenceArea.querySelectorAll(".sequence-note").forEach(element => element.classList.remove("active"));
    setStatus("Melodia concluída! Que tal criar outra?");
  } catch (error) {
    if (currentToken === playbackToken) {
      isPlaying = false;
      playButton.disabled = false;
      stopButton.disabled = true;
      setStatus("Não foi possível reproduzir o áudio. Tente novamente.");
      console.error(error);
    }
  }
}

playButton.addEventListener("click", playSequence);
stopButton.addEventListener("click", stopPlayback);

undoButton.addEventListener("click", () => {
  if (isPlaying) stopPlayback();
  sequence.pop();
  renderSequence();
  setStatus("Última nota removida.");
});

clearButton.addEventListener("click", () => {
  if (isPlaying) stopPlayback();
  sequence = [];
  renderSequence();
  setStatus("Composição limpa.");
});

tempoInput.addEventListener("input", () => {
  tempoLabel.textContent = `${tempoInput.value} BPM`;
});

renderSequence();
