const form = document.querySelector('#countdown-form');
const clockOut = document.querySelector('#clock-out');
const error = document.querySelector('#time-error');
const headline = document.querySelector('#headline');
const seconds = document.querySelector('#seconds');
const announcement = document.querySelector('#announcement');
const formatter = new Intl.NumberFormat('zh-CN');

let deadline = null;
let timeoutId;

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
    return;
  }

  timeoutId = window.setTimeout(updateCountdown, remaining % 1000 || 1000);
}

form.addEventListener('submit', (event) => {
  event.preventDefault();

  const match = /^(\d{1,2})(?::?(\d{2}))?$/.exec(clockOut.value.normalize('NFKC').trim());
  const hour = Number(match?.[1]);
  const minute = Number(match?.[2] ?? 0);

  if (!match || hour > 23 || minute > 59) {
    clockOut.setAttribute('aria-invalid', 'true');
    error.hidden = false;
    clockOut.focus();
    return;
  }

  const now = new Date();
  deadline = now.setHours(hour, minute, 0, 0);
  clockOut.value = [hour, minute].map((part) => String(part).padStart(2, '0')).join(':');
  clockOut.removeAttribute('aria-invalid');
  error.hidden = true;
  document.body.classList.remove('is-finished');
  headline.textContent = '距离下班还有';
  announcement.textContent = `已开始倒数，今天 ${clockOut.value} 下班。`;
  updateCountdown();
});

clockOut.addEventListener('input', () => {
  clockOut.removeAttribute('aria-invalid');
  error.hidden = true;
});

document.addEventListener('visibilitychange', () => {
  if (!document.hidden) updateCountdown();
});

window.addEventListener('pageshow', updateCountdown);
