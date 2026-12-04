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
const reminderTrack = document.querySelector('#reminder-track');
const reminderStatus = document.querySelector('#reminder-status');
const playReminderButton = document.querySelector('#play-reminder');
const enableReminderButton = document.querySelector('#enable-reminder');
const formatter = new Intl.NumberFormat('zh-CN');
const storageKey = 'after-work-countdown.time';

let deadline = null;
let timeoutId;
let timerWasRunning = false;
let audioContext;
let reminderBuffer;
let reminderSource;
let playbackRevision = 0;

function loadReminderBuffer() {
  reminderBuffer ??= fetch(reminderTrack.src)
    .then((response) => {
      if (!response.ok) throw new Error('Could not load the clock-out bell');
      return response.arrayBuffer();
    })
    .then((bytes) => audioContext.decodeAudioData(bytes))
    .catch((error) => {
      reminderBuffer = undefined;
      throw error;
    });
  return reminderBuffer;
}

function enableReminderAudio() {
  try {
    audioContext ??= new AudioContext();
    audioContext.resume().then(() => {
      enableReminderButton.hidden = true;
    }).catch(() => {});
    loadReminderBuffer().catch(() => {});
  } catch {
    // The built-in audio player is still available.
  }
}

function stopReminderAudio() {
  playbackRevision += 1;
  if (reminderSource) {
    reminderSource.stop();
    reminderSource = null;
  }
  reminderTrack.pause();
  if (reminderTrack.readyState) reminderTrack.currentTime = 0;
  reminderStatus.textContent = '';
}

async function playReminderAudio() {
  stopReminderAudio();
  const revision = playbackRevision;
  try {
    if (audioContext?.state === 'running') {
      const buffer = await loadReminderBuffer().catch(() => null);
      if (revision !== playbackRevision) return;
      if (buffer && audioContext.state === 'running') {
        const source = audioContext.createBufferSource();
        source.buffer = buffer;
        source.connect(audioContext.destination);
        source.onended = () => {
          if (reminderSource === source) reminderSource = null;
          source.disconnect();
        };
        source.start();
        reminderSource = source;
        return;
      }
    }
    await reminderTrack.play();
  } catch (error) {
    if (revision !== playbackRevision) return;
    reminderStatus.textContent = error.name === 'NotAllowedError'
      ? '点「播放下班铃」开启声音。'
      : '铃声暂时无法播放，可以再试一次。';
  }
}

playReminderButton.addEventListener('click', playReminderAudio);
enableReminderButton.addEventListener('click', enableReminderAudio);

function updateCountdown() {
  window.clearTimeout(timeoutId);
  if (deadline === null) return;

  const remaining = Math.max(0, deadline - Date.now());
  const finished = remaining === 0;
  seconds.textContent = formatter.format(Math.ceil(remaining / 1000));

  if (finished) {
    deadline = null;
    enableReminderButton.hidden = true;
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
  enableReminderAudio();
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
  enableReminderButton.hidden = !timerWasRunning || typeof AudioContext !== 'function';
}
