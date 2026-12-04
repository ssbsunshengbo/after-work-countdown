const form = document.querySelector('#countdown-form');
const clockOut = document.querySelector('#clock-out');
const clockOutValue = document.querySelector('#clock-out-value');
const picker = document.querySelector('#time-picker');
const pickerForm = document.querySelector('#picker-form');
const cancelPicker = document.querySelector('#cancel-picker');
const hourOptions = document.querySelector('#picker-hours');
const minuteOptions = document.querySelector('#picker-minutes');
const headline = document.querySelector('#headline');
const seconds = document.querySelector('#seconds');
const announcement = document.querySelector('#announcement');
const reminder = document.querySelector('#clock-out-reminder');
const reminderFile = document.querySelector('#reminder-file');
const reminderStatus = document.querySelector('#reminder-status');
const playReminderButton = document.querySelector('#play-reminder');
const previewReminderButton = document.querySelector('#preview-reminder');
const formatter = new Intl.NumberFormat('zh-CN');
const storageKey = 'after-work-countdown.time';

let deadline = null;
let timeoutId;
let timerWasRunning = false;
let audioContext;
let reminderAudio;
let reminderSource;
let fileSelection = 0;
let playbackRevision = 0;

const audioDatabase = new Promise((resolve, reject) => {
  const request = indexedDB.open('after-work-countdown', 1);
  request.onupgradeneeded = () => request.result.createObjectStore('settings');
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error);
});

async function accessStoredAudio(mode, file) {
  const database = await audioDatabase;
  return new Promise((resolve, reject) => {
    const transaction = database.transaction('settings', mode);
    const store = transaction.objectStore('settings');
    const request = mode === 'readwrite' ? store.put(file, 'reminder') : store.get('reminder');
    transaction.oncomplete = () => resolve(request.result);
    transaction.onabort = () => reject(transaction.error);
  });
}

async function decodeReminder(file) {
  audioContext ??= new AudioContext();
  return audioContext.decodeAudioData(await file.arrayBuffer());
}

function setReminderAudio(file, buffer) {
  reminderAudio = buffer;
  reminderStatus.textContent = `已选：${file.name}`;
  previewReminderButton.hidden = false;
  playReminderButton.hidden = false;
}

function stopReminderAudio() {
  playbackRevision += 1;
  if (reminderSource) {
    reminderSource.stop();
    reminderSource = null;
  }
}

async function playReminderAudio(userInitiated = false) {
  if (!reminderAudio) return;
  stopReminderAudio();
  const revision = playbackRevision;
  try {
    if (userInitiated) await audioContext.resume();
    if (revision !== playbackRevision || audioContext.state !== 'running') return;
    const start = reminderAudio.duration >= 49 ? 22 : 0;
    const duration = Math.min(27, reminderAudio.duration - start);
    const source = audioContext.createBufferSource();
    const volume = audioContext.createGain();
    const now = audioContext.currentTime;
    source.buffer = reminderAudio;
    source.connect(volume).connect(audioContext.destination);
    volume.gain.setValueAtTime(1, now + duration - Math.min(.4, duration / 2));
    volume.gain.linearRampToValueAtTime(0, now + duration);
    source.onended = () => {
      if (reminderSource === source) reminderSource = null;
      source.disconnect();
      volume.disconnect();
    };
    source.start(now, start, duration);
    reminderSource = source;
  } catch {
    reminderStatus.textContent = '浏览器暂时无法播放这段音频。';
  }
}

reminderFile.addEventListener('change', async () => {
  const [file] = reminderFile.files;
  if (!file) return;
  const selection = ++fileSelection;
  reminderFile.value = '';
  let buffer;
  try {
    buffer = await decodeReminder(file);
  } catch {
    if (selection === fileSelection) {
      reminderStatus.textContent = '无法读取这段音频，请选一个 MP3 或 WAV 文件。';
    }
    return;
  }
  if (selection !== fileSelection) return;
  setReminderAudio(file, buffer);

  try {
    await accessStoredAudio('readwrite', file);
  } catch {
    if (selection === fileSelection) reminderStatus.textContent = `已选：${file.name}（仅本次有效）`;
  }
});

reminderFile.addEventListener('click', () => {
  try {
    audioContext ??= new AudioContext();
    audioContext.resume().catch(() => {});
  } catch {
    // The file selector remains usable if the browser cannot start audio yet.
  }
});

previewReminderButton.addEventListener('click', () => playReminderAudio(true));
playReminderButton.addEventListener('click', () => playReminderAudio(true));

accessStoredAudio('readonly').then(async (file) => {
  if (!file || fileSelection) return;
  const buffer = await decodeReminder(file);
  if (!fileSelection) setReminderAudio(file, buffer);
}).catch(() => {});

function updateCountdown() {
  window.clearTimeout(timeoutId);
  if (deadline === null) return;

  const remaining = Math.max(0, deadline - Date.now());
  const finished = remaining === 0;
  seconds.textContent = formatter.format(Math.ceil(remaining / 1000));

  if (finished) {
    deadline = null;
    headline.textContent = '到点了，下班！';
    announcement.textContent = '到点了，下班！';
    document.body.classList.add('is-finished');

    if (timerWasRunning) {
      timerWasRunning = false;
      document.body.classList.add('is-running-out');
      reminder.hidden = false;
      playReminderAudio();
    }
    return;
  }

  timeoutId = window.setTimeout(updateCountdown, remaining % 1000 || 1000);
}

function startCountdown(time) {
  const [hour, minute] = time.split(':').map(Number);
  deadline = new Date().setHours(hour, minute, 0, 0);
  timerWasRunning = deadline > Date.now();
  reminder.hidden = true;
  stopReminderAudio();
  clockOutValue.textContent = time;
  document.body.classList.remove('is-finished', 'is-running-out');
  headline.textContent = '距离下班还有';
  announcement.textContent = `已开始倒数，今天 ${time} 下班。`;
  updateCountdown();
}

function saveAndStart(time) {
  audioContext?.resume().catch(() => {});
  try {
    window.localStorage.setItem(storageKey, time);
  } catch {
    // Keep the countdown usable when browser storage is unavailable.
  }
  startCountdown(time);
}

function addTimeOptions(container, name, count) {
  return Array.from({ length: count }, (_, index) => {
    const label = document.createElement('label');
    const option = document.createElement('input');
    const number = document.createElement('span');
    label.className = 'time-option';
    option.type = 'radio';
    option.name = name;
    option.value = String(index).padStart(2, '0');
    number.textContent = option.value;
    label.append(option, number);
    container.append(label);
    return option;
  });
}

function centerOption(container, option) {
  const row = option.parentElement;
  container.scrollTop = row.offsetTop - (container.clientHeight - row.offsetHeight) / 2;
}

const hours = addTimeOptions(hourOptions, 'hour', 24);
const minutes = addTimeOptions(minuteOptions, 'minute', 60);

clockOut.addEventListener('click', () => {
  const [hour, minute] = clockOutValue.textContent.split(':').map(Number);
  const selectedHour = hours[hour];
  const selectedMinute = minutes[minute];
  selectedHour.checked = true;
  selectedMinute.checked = true;
  picker.showModal();
  centerOption(hourOptions, selectedHour);
  centerOption(minuteOptions, selectedMinute);
  selectedHour.focus({ preventScroll: true });
});

cancelPicker.addEventListener('click', () => picker.close());

pickerForm.addEventListener('submit', (event) => {
  event.preventDefault();
  const selection = new FormData(pickerForm);
  picker.close();
  saveAndStart(`${selection.get('hour')}:${selection.get('minute')}`);
});

form.addEventListener('submit', (event) => {
  event.preventDefault();
  saveAndStart(clockOutValue.textContent);
});

document.addEventListener('visibilitychange', () => {
  if (!document.hidden) updateCountdown();
});

window.addEventListener('pageshow', updateCountdown);

let savedTime;
try {
  savedTime = window.localStorage.getItem(storageKey);
} catch {
  // The default time is still available for this visit.
}
if (/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(savedTime)) {
  startCountdown(savedTime);
}
