(() => {
  const byId = (id) => document.getElementById(id);
  const widget = byId('demo-widget');
  const checkout = byId('demo-checkout');
  const speedControl = byId('demo-speed');
  const pauseControl = byId('demo-pause');
  const dueControl = byId('demo-due');
  const clock = byId('demo-clock');
  const clockLabel = byId('clock-label');
  const wallTime = byId('demo-wall-time');
  const status = byId('demo-status-text');
  const tableEnd = byId('demo-table-end');
  const tableStatus = byId('demo-table-status');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const menuControl = byId('demo-menu-control');
  const menuTrigger = byId('demo-menu-trigger');
  const menu = byId('demo-menu');
  const showControl = byId('demo-show-widget');
  const tryMenu = byId('demo-try-menu');

  const dailyPay = 18400 / 23;
  const priorPay = dailyPay * 11;
  const elapsedBeforeDemo = 3 * 3600 + 51 * 60 + 45;
  const demoClockStart = 15 * 3600 + 44 * 60 + 51;
  const timeUntilDue = 18 * 3600 - demoClockStart;
  const amountFormatter = new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 5,
    maximumFractionDigits: 5,
  });

  let epoch = performance.now();
  let offset = 0;
  let speed = 1;
  let paused = false;
  let checkoutAt = null;

  function setText(element, value) {
    if (element.textContent !== value) element.textContent = value;
  }

  function setMenu(open) {
    menu.hidden = !open;
    menuTrigger.setAttribute('aria-expanded', String(open));
  }

  function showWidget(animated) {
    widget.hidden = false;
    if (animated && !reducedMotion.matches) {
      widget.animate([
        { opacity: 0, transform: 'translateY(16px) scale(.97)' },
        { opacity: 1, transform: 'translateY(-2px) scale(1)' },
        { opacity: 1, transform: 'none' },
      ], { duration: 380, easing: 'cubic-bezier(.2,.7,.2,1)' });
    }
  }

  function showAmount(output) {
    const base = output.querySelector('.amount-base');
    const tails = [...output.querySelector('.amount-tail').children];
    let lastDigits = null;

    return (value, animate) => {
      const [integer, decimals] = amountFormatter.format(value).split('.');
      setText(base, integer + '.' + decimals.slice(0, 2));
      const digits = decimals.slice(2);

      tails.forEach((rail, index) => {
        const prior = lastDigits?.[index];
        const digit = digits[index];
        if (prior === digit) return;

        const incoming = document.createElement('b');
        incoming.textContent = digit;
        rail.replaceChildren(incoming);
        if (animate && !reducedMotion.matches && prior !== undefined) {
          const outgoing = document.createElement('b');
          outgoing.textContent = prior;
          rail.append(outgoing);
          incoming.className = 'tail-in';
          outgoing.className = 'tail-out';
          outgoing.addEventListener('animationend', () => outgoing.remove(), { once: true });
        }
      });
      lastDigits = digits;
    };
  }

  const showToday = showAmount(byId('demo-today'));
  const showMonth = showAmount(byId('demo-month'));

  function elapsed(now = performance.now()) {
    return offset + (paused ? 0 : (now - epoch) * speed / 1000);
  }

  function formatClock(seconds) {
    return [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
      .map((unit) => String(unit).padStart(2, '0')).join(':');
  }

  function render() {
    const time = elapsed();
    const due = time >= timeUntilDue;
    const settled = checkoutAt !== null;
    const todayPay = settled ? dailyPay : dailyPay * Math.min(1, (elapsedBeforeDemo + time) / (8 * 3600));
    const rolling = !settled && !paused && todayPay < dailyPay;
    showToday(todayPay, rolling);
    showMonth(priorPay + todayPay, rolling);

    setText(clock, formatClock(Math.max(0, Math.ceil(timeUntilDue - time))));
    setText(wallTime, formatClock(Math.floor((demoClockStart + time) % 86400)).slice(0, 5));
    setText(clockLabel, due ? '到点下班' : '距下班');
    widget.classList.toggle('is-due', due);
    dueControl.disabled = due;

    setText(status, settled ? '已结算日薪' : paused ? '已暂停' : due ? '倒计时归零' : '演示中');
    setText(checkout, settled ? '已打卡下班' : '下班打卡');
    checkout.disabled = settled;

    if (settled) {
      const minutes = Math.floor((elapsedBeforeDemo + checkoutAt) / 60);
      setText(tableEnd, formatClock(Math.floor((demoClockStart + checkoutAt) % 86400)).slice(0, 5));
      setText(tableStatus, Math.floor(minutes / 60) + ' 小时 ' + (minutes % 60) + ' 分');
    } else {
      setText(tableEnd, '—');
      setText(tableStatus, '上班中');
    }
  }

  checkout.addEventListener('click', () => {
    checkoutAt = elapsed();
    render();
  });

  speedControl.addEventListener('click', () => {
    offset = elapsed();
    epoch = performance.now();
    speed = speed === 1 ? 60 : 1;
    speedControl.setAttribute('aria-pressed', String(speed === 60));
    render();
  });

  dueControl.addEventListener('click', () => {
    offset = Math.max(elapsed(), timeUntilDue);
    epoch = performance.now();
    checkoutAt ??= offset;
    render();
  });

  pauseControl.addEventListener('click', () => {
    offset = elapsed();
    epoch = performance.now();
    paused = !paused;
    setText(pauseControl, paused ? '继续' : '暂停');
    render();
  });

  menuTrigger.addEventListener('click', () => setMenu(menu.hidden));
  showControl.addEventListener('click', () => {
    showWidget(true);
    setMenu(false);
    menuTrigger.focus();
  });
  byId('demo-open-ledger').addEventListener('click', () => setMenu(false));
  byId('demo-hide-widget').addEventListener('click', () => {
    widget.hidden = true;
    menuTrigger.focus();
  });
  tryMenu.addEventListener('click', () => {
    widget.hidden = true;
    setMenu(true);
    showControl.focus({ preventScroll: true });
  });
  document.addEventListener('click', (event) => {
    if (!menu.hidden && event.target !== tryMenu && !menuControl.contains(event.target)) setMenu(false);
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !menu.hidden) {
      setMenu(false);
      menuTrigger.focus();
    }
  });

  byId('demo-reset').addEventListener('click', () => {
    offset = 0;
    epoch = performance.now();
    speed = 1;
    paused = false;
    checkoutAt = null;
    setMenu(false);
    showWidget(false);
    setText(pauseControl, '暂停');
    speedControl.setAttribute('aria-pressed', 'false');
    render();
  });

  render();
  window.setInterval(() => {
    if (!document.hidden) render();
  }, 65);
})();
