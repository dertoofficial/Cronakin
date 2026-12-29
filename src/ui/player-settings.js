import { releases } from '../data/changelog.js';
import { playSound } from './sound.js';

const systemMotion = matchMedia('(prefers-reduced-motion: reduce)');
const root = document.documentElement;
const desktop = window.kingdomWindow;
function read(key) {
  try { return localStorage.getItem('kingdom.player.' + key); } catch { return null; }
}
function write(key, value) {
  try { localStorage.setItem('kingdom.player.' + key, String(value)); } catch { /* Session settings still apply. */ }
}
export const motionPreference = {
  get matches() { return root.hasAttribute('data-reduced-motion') || systemMotion.matches; },
};

function setupScreenshots() {
  const toast = document.querySelector('#shot-toast');
  const previews = document.querySelector('#player-shot-preview');
  previews.checked = read('shotPreview') !== 'false';
  previews.addEventListener('change', () => {
    write('shotPreview', previews.checked);
    if (!previews.checked) for (const image of toast.querySelectorAll('img')) image.remove();
  });
  let capturing = false, directory;
  const pending = [];
  const timers = new Map();
  function dismiss(card) {
    timers.delete(card);
    card.remove();
    present();
  }
  function present() {
    if (document.hidden) return;
    // Give each result its own visible time, even when a burst is taller than
    // the screen. A resize can move the newest items back into the queue.
    if (pending.length && !toast.matches(':popover-open')) toast.showPopover();
    while (pending.length && toast.childElementCount < 4) {
      const card = pending.shift();
      if (!previews.checked) card.querySelector('img')?.remove();
      toast.append(card);
      timers.set(card, setTimeout(() => dismiss(card), 4600));
    }
    while (toast.childElementCount > 1 && toast.scrollHeight > toast.clientHeight + 1) {
      const card = toast.lastElementChild;
      clearTimeout(timers.get(card));
      timers.delete(card);
      card.remove();
      pending.unshift(card);
    }
    if (!toast.childElementCount) toast.hidePopover();
  }
  window.addEventListener('resize', () => { if (toast.childElementCount) present(); });
  document.addEventListener('visibilitychange', present);
  function notify({ filename, directory: folder, preview: thumbnail, error }) {
    const card = document.createElement('div');
    card.className = 'shot-item';
    if (thumbnail && previews.checked) {
      const preview = document.createElement('img');
      preview.src = thumbnail;
      preview.alt = '';
      card.append(preview);
    }
    const copy = document.createElement('div'), title = document.createElement('strong'), detail = document.createElement('small');
    title.textContent = error || 'Снимок экрана сохранён';
    detail.textContent = error ? '' : filename;
    if (folder) detail.title = folder;
    copy.append(title, detail);
    card.append(copy);
    pending.push(card);
    present();
    if (!error) playSound('screenshot');
  }
  desktop?.onScreenshot(notify);
  const directoryButton = document.querySelector('#shot-directory');
  directoryButton.hidden = Boolean(desktop || !window.showDirectoryPicker);
  directoryButton.addEventListener('click', async () => {
    try {
      const selected = await window.showDirectoryPicker({ mode: 'readwrite' });
      directory = await selected.getDirectoryHandle('screenshots', { create: true });
      document.querySelector('#settings-notice').textContent = 'Снимки этой сессии будут в ' + selected.name + '/screenshots.';
    } catch (error) {
      if (error.name !== 'AbortError') document.querySelector('#settings-notice').textContent = 'Не удалось выбрать папку.';
    }
  });

  async function captureWeb() {
    if (capturing) return;
    if (!navigator.mediaDevices?.getDisplayMedia) {
      notify({ error: 'Съёмка вкладки недоступна в этом браузере. F12 работает в приложении игры.' });
      return;
    }
    capturing = true;
    let stream;
    try {
      stream = await navigator.mediaDevices.getDisplayMedia({ video: { displaySurface: 'browser' }, audio: false,
        preferCurrentTab: true, selfBrowserSurface: 'include', monitorTypeSurfaces: 'exclude' });
      const video = document.createElement('video');
      video.muted = true;
      video.srcObject = stream;
      await video.play();
      const canvas = document.createElement('canvas');
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      canvas.getContext('2d').drawImage(video, 0, 0);
      const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
      if (!blob) throw new Error('empty capture');
      const filename = 'cronakin-' + new Date().toISOString().replace(/[:.]/g, '-') + '.png';
      if (directory) {
        const file = await directory.getFileHandle(filename, { create: true });
        const writer = await file.createWritable();
        await writer.write(blob);
        await writer.close();
      } else {
        const anchor = document.createElement('a');
        anchor.href = URL.createObjectURL(blob);
        anchor.download = filename;
        anchor.click();
        setTimeout(() => URL.revokeObjectURL(anchor.href), 60000);
      }
      const thumb = document.createElement('canvas');
      thumb.width = 180;
      thumb.height = Math.max(1, Math.round(180 * canvas.height / canvas.width));
      thumb.getContext('2d').drawImage(canvas, 0, 0, thumb.width, thumb.height);
      notify({ filename, directory: directory ? 'screenshots/' + filename : 'Загрузки браузера', preview: thumb.toDataURL() });
    } catch (error) {
      if (error.name !== 'NotAllowedError' && error.name !== 'AbortError') notify({ error: 'Не удалось записать снимок экрана.' });
    } finally {
      for (const track of stream?.getTracks() || []) track.stop();
      capturing = false;
    }
  }
  document.querySelector('[data-screenshot]').addEventListener('click', () => {
    document.querySelector('#pause-dialog').close();
    if (desktop) requestAnimationFrame(() => requestAnimationFrame(() => void desktop.takeScreenshot()));
    else void captureWeb();
  });
  addEventListener('keydown', event => {
    if (event.key !== 'F12') return;
    event.preventDefault();
    if (!event.repeat) {
      if (desktop) void desktop.takeScreenshot();
      else void captureWeb();
    }
  });
}

export function setupPlayerSettings() {
  const motion = document.querySelector('#player-motion');
  const contrast = document.querySelector('#player-contrast');
  const fullscreen = document.querySelector('#player-fullscreen');
  const notice = document.querySelector('#settings-notice');
  let reduceMotion = read('motion') === 'true';
  function applyMotion() {
    motion.checked = reduceMotion || systemMotion.matches;
    motion.disabled = systemMotion.matches;
    motion.closest('label').title = systemMotion.matches ? 'Сокращение анимаций включено в настройках системы.' : '';
    root.toggleAttribute('data-reduced-motion', motion.checked);
  }
  applyMotion();
  systemMotion.addEventListener('change', applyMotion);
  motion.addEventListener('change', () => { reduceMotion = motion.checked; write('motion', reduceMotion); applyMotion(); });
  contrast.checked = read('contrast') === 'true';
  root.toggleAttribute('data-panel-contrast', contrast.checked);
  contrast.addEventListener('change', () => {
    root.toggleAttribute('data-panel-contrast', contrast.checked);
    write('contrast', contrast.checked);
  });
  if (desktop) {
    desktop.onFullscreen(value => { fullscreen.checked = value; write('fullscreen', value); });
    void desktop.fullscreen(read('fullscreen') === 'true').then(value => { fullscreen.checked = value; });
  } else {
    fullscreen.disabled = !document.fullscreenEnabled;
    document.addEventListener('fullscreenchange', () => { fullscreen.checked = Boolean(document.fullscreenElement); });
  }
  fullscreen.addEventListener('change', async () => {
    try {
      if (desktop) fullscreen.checked = await desktop.fullscreen(fullscreen.checked);
      else if (fullscreen.checked) await root.requestFullscreen();
      else await document.exitFullscreen();
      notice.textContent = '';
    } catch {
      fullscreen.checked = Boolean(document.fullscreenElement);
      notice.textContent = 'Смена режима экрана недоступна в этом окне.';
    }
  });
  const journal = document.querySelector('#changelog');
  for (const [index, release] of releases.entries()) {
    const entry = document.createElement('details'), heading = document.createElement('summary');
    entry.open = index === 0;
    const version = document.createElement('small'), title = document.createElement('strong'), list = document.createElement('ul');
    version.textContent = release.version;
    title.textContent = release.title;
    for (const change of release.changes) {
      const item = document.createElement('li');
      item.textContent = change;
      list.append(item);
    }
    heading.append(version, title);
    entry.append(heading, list);
    journal.querySelector('#journal-entries').append(entry);
  }
  document.querySelectorAll('[data-changelog]').forEach(button => button.addEventListener('click', () => journal.showModal()));
  document.addEventListener('beforetoggle', event => {
    if (event.newState === 'open') getSelection()?.removeAllRanges();
  }, true);
  document.addEventListener('click', event => {
    if (event.target.closest?.('button:not(:disabled)')) playSound('select');
  });
  setupScreenshots();
}
