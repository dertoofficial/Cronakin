import { savedLocalDeck } from './deck-editor.js';
import { confirmChoice } from './confirm.js';

const validCode = /^[A-F0-9]{10}$/;
const factions = ['синих', 'красных'];
const recentKey = 'kingdom-recent-room';

async function request(path, { method = 'GET', token, body } = {}) {
  const headers = {};
  if (token) headers.Authorization = 'Bearer ' + token;
  if (body) headers['Content-Type'] = 'application/json';
  const response = await fetch(path, {
    method, headers, body: body ? JSON.stringify(body) : undefined,
    credentials: 'same-origin', cache: 'no-store', signal: AbortSignal.timeout(7000),
  });
  let data;
  try { data = await response.json(); }
  catch { throw new Error('Игра пока не отвечает. Проверь подключение.'); }
  return { ...data, ok: response.ok, status: response.status };
}

function loadTicket(code) {
  try {
    const key = 'kingdom-room:' + code;
    return JSON.parse(localStorage.getItem(key) ?? sessionStorage.getItem(key));
  }
  catch { return null; }
}

function saveTicket(room) {
  const { token, player, addresses } = room;
  try {
    localStorage.setItem('kingdom-room:' + room.code, JSON.stringify({ token, player, addresses }));
    localStorage.setItem(recentKey, room.code);
  }
  catch { /* The current tab can still play without storage. */ }
}

export function initRooms(onUpdate, { onPlay } = {}) {
  const dialog = document.querySelector('#room-dialog');
  const menu = document.querySelector('#online-menu');
  const startOnline = document.querySelector('#start-online');
  const lobby = document.querySelector('#room-lobby');
  const invite = document.querySelector('#room-invite');
  const active = document.querySelector('#room-active');
  const share = document.querySelector('#room-share');
  const codeField = document.querySelector('#room-code');
  const link = document.querySelector('#room-link');
  const notice = document.querySelector('#room-notice');
  const connection = document.querySelector('#room-connection');
  const phase = document.querySelector('#room-phase');
  const activeCode = document.querySelector('#active-code');
  const accept = document.querySelector('#room-accept');
  const create = document.querySelector('#room-create');
  const copy = document.querySelector('#room-copy');
  const joinForm = document.querySelector('#room-join-form');
  let invitation = (new URL(location.href).searchParams.get('room') ?? '').toUpperCase();
  if (!validCode.test(invitation)) invitation = '';
  let room = null;
  let timer;
  let busy = false;

  function say(message = '', error = false) {
    notice.hidden = !message;
    notice.textContent = message;
    notice.classList.toggle('error', error);
  }

  function show() {
    lobby.hidden = Boolean(room || invitation);
    invite.hidden = Boolean(room || !invitation);
    active.hidden = !room;
    const label = room ? 'Моя комната' : 'Играть с другом';
    menu.setAttribute('aria-label', label);
    startOnline.querySelector('span').textContent = label;
    if (invitation) document.querySelector('#room-invite-code').textContent = invitation;
    if (!room) return;
    activeCode.textContent = room.code;
    document.querySelector('#share-code').value = room.code;
    phase.textContent = room.expired ? 'Закрыта' : !room.connected ? 'Подключение…'
      : room.ready ? 'Оба места заняты' : 'Ждём друга';
    connection.textContent = room.expired ? 'Выйди из этой комнаты и создай новую.'
      : !room.connected ? 'Восстанавливаем связь с комнатой.'
      : room.ready ? 'Ты играешь за ' + factions[room.player] + '. Можно перейти к полю боя.'
      : 'Скопируй приглашение и отправь его другу.';
    share.hidden = room.player !== 0 || room.expired;
    if (!share.hidden) {
      const loopback = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
      const address = loopback ? room.addresses?.[0] ?? location.origin : location.origin;
      link.value = new URL('/?room=' + room.code, address).href;
      if (loopback && !room.addresses?.length && !room.ready) {
        connection.textContent = 'Эта ссылка открывается на этом устройстве. Для друга открой игру по общему адресу.';
      }
    }
  }

  function publish() {
    show();
    onUpdate(room ? { ...room, token: undefined } : null);
  }

  function setUrl(code) {
    const url = new URL(location.href);
    if (code) url.searchParams.set('room', code);
    else url.searchParams.delete('room');
    history.replaceState(null, '', url.href);
  }

  function acceptSnapshot(data) {
    const changed = !room.connected || data.revision > room.revision;
    room.connected = true;
    if (data.revision >= room.revision) {
      room.revision = data.revision;
      room.ready = data.ready;
      room.match = data.match;
    }
    if (changed) publish();
  }

  function later(session, delay = 1000) {
    if (room !== session || session.expired) return;
    clearTimeout(timer);
    timer = setTimeout(() => poll(session), delay);
  }

  async function poll(session) {
    if (room !== session) return;
    try {
      const data = await request('/api/rooms/' + session.code, { token: session.token });
      if (room !== session) return;
      if (data.ok) {
        acceptSnapshot(data);
      } else if (data.status === 404 || data.status === 403) {
        session.expired = true;
        session.connected = false;
        say(data.message, true);
        publish();
      } else if (session.connected) {
        session.connected = false;
        publish();
      }
    } catch {
      if (room === session && session.connected) {
        session.connected = false;
        publish();
      }
    }
    later(session, session.connected ? 950 : 2000);
  }

  function enter(data) {
    clearTimeout(timer);
    room = {
      ...data, connected: Boolean(data.match), expired: false, revision: data.revision ?? -1,
    };
    invitation = '';
    saveTicket(room);
    setUrl(data.code);
    publish();
    if (room.connected) later(room);
    else void poll(room);
  }

  async function connect(code) {
    if (busy) return;
    busy = true;
    create.disabled = accept.disabled = true;
    const joinButton = joinForm.querySelector('button');
    joinButton.disabled = true;
    say(code ? 'Подключаюсь…' : 'Создаю комнату…');
    try {
      const ticket = code ? loadTicket(code) : null;
      const suffix = code ? '/' + code + '/join' : '';
      const data = await request('/api/rooms' + suffix, { method: 'POST', token: ticket?.token,
        body: { deck: savedLocalDeck(0) ?? undefined } });
      if (!data.ok) {
        say(data.message, true);
        return;
      }
      say();
      enter(data);
      if (code) {
        dialog.close();
        onPlay?.();
      }
    } catch {
      say('Не получилось подключиться. Попробуй ещё раз.', true);
    } finally {
      busy = false;
      create.disabled = accept.disabled = joinButton.disabled = false;
    }
  }

  function open() {
    show();
    if (!dialog.open) dialog.showModal();
  }

  menu.addEventListener('click', open);
  startOnline.addEventListener('click', open);
  document.querySelector('#room-close').addEventListener('click', () => dialog.close());
  document.querySelector('#room-board').addEventListener('click', () => {
    dialog.close();
    onPlay?.();
  });
  create.addEventListener('click', () => connect(''));
  accept.addEventListener('click', () => connect(invitation));
  joinForm.addEventListener('submit', event => {
    event.preventDefault();
    const code = codeField.value.trim().toUpperCase();
    if (validCode.test(code)) void connect(code);
    else say('Код состоит из 10 букв A–F и цифр.', true);
  });
  async function copyValue(value, message) {
    try {
      await navigator.clipboard.writeText(value);
    } catch {
      const temp = document.createElement('textarea');
      temp.value = value;
      temp.setAttribute('aria-hidden', 'true');
      temp.style.cssText = 'position:fixed;inset:0 auto auto -10000px';
      const focus = document.activeElement;
      dialog.append(temp);
      temp.select();
      let copied = false;
      try { copied = document.execCommand('copy'); } finally { temp.remove(); focus?.focus(); }
      if (!copied) { say('Браузер запретил копирование. Разреши доступ к буферу обмена.', true); return; }
    }
    say(message);
  }
  copy.addEventListener('click', () => copyValue(link.value, 'Ссылка скопирована.'));
  document.querySelector('#room-copy-code').addEventListener('click', () => copyValue(room.code, 'Код комнаты скопирован.'));
  const exit = document.querySelector('#room-exit');
  exit.addEventListener('click', async () => {
    const session = room;
    if (!session || !await confirmChoice({ title: 'Покинуть комнату?', icon: 'exit', accept: 'Выйти',
      detail: session.ready && session.match?.winner == null ? 'Матч ещё идёт. Выход засчитается как сдача.' : 'Ты вернёшься к игре на одном экране.' })) return;
    if (session !== room) return;
    exit.disabled = true;
    try {
      if (!session.expired) {
        const reply = await request('/api/rooms/' + session.code + '/leave', { method: 'POST', token: session.token });
        if (!reply.ok && reply.status !== 404 && reply.status !== 403) throw new Error();
      }
    } catch {
      say('Не удалось подтвердить выход. Проверь связь и попробуй ещё раз.', true);
      return;
    } finally { exit.disabled = false; }
    room = null;
    clearTimeout(timer);
    setUrl('');
    try {
      localStorage.removeItem(recentKey);
      for (const storage of [localStorage, sessionStorage]) storage.removeItem('kingdom-room:' + session.code);
    } catch { /* Storage may be unavailable. */ }
    say();
    publish();
    dialog.close();
  });

  let recent = '';
  try { recent = localStorage.getItem(recentKey) ?? ''; } catch { /* Storage may be unavailable. */ }
  const resumeCode = invitation || recent;
  const ticket = validCode.test(resumeCode) && loadTicket(resumeCode);
  if (ticket?.token) enter({ code: resumeCode, ...ticket });
  else if (invitation) open();
  window.addEventListener('online', () => { if (room && !room.connected) later(room, 0); });

  return {
    async send(command) {
      const session = room;
      if (!session?.connected) return { ok: false, message: 'Связь с комнатой ещё не восстановилась.' };
      if (!session.ready && command.type !== 'deck') return { ok: false, message: 'Дождись подключения друга.' };
      try {
        const id = Array.from(crypto.getRandomValues(new Uint8Array(16)),
          byte => byte.toString(16).padStart(2, '0')).join('');
        const path = '/api/rooms/' + session.code + '/command';
        const options = { method: 'POST', token: session.token, body: { command, revision: session.revision, id } };
        let data;
        for (let attempt = 0; attempt < 3; attempt++) {
          try {
            data = await request(path, options);
            if (data.status < 500 || attempt === 2) break;
          } catch (error) {
            if (attempt === 2) throw error;
          }
          if (room !== session) return null;
          await new Promise(resolve => setTimeout(resolve, 450 * (attempt + 1)));
        }
        if (room !== session) return null;
        if (typeof data.revision === 'number') acceptSnapshot(data);
        return data;
      } catch {
        if (room !== session) return null;
        session.connected = false;
        publish();
        later(session, 450);
        return { ok: false, message: 'Связь прервалась. Сверяю состояние матча.' };
      }
    },
  };
}
