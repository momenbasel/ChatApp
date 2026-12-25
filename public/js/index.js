const byId = id => document.getElementById(id);
const input = byId('message');
const send = byId('send');
const locationButton = byId('send-location');
const locationDialog = byId('location-dialog');
const messages = byId('messages');
const feedback = byId('feedback');
const togglePeople = byId('toggle-people');
const clock = new Intl.DateTimeFormat(undefined, {hour: 'numeric', minute: '2-digit'});
const socket = typeof io === 'function' ? io() : null;
let identity;
let pending;
let locating = false;

function updateActions() {
  const available = Boolean(socket && socket.connected && identity && !pending && !locating);
  send.disabled = !available || !input.value.trim();
  locationButton.disabled = !available;
  byId('counter').textContent = input.value.length > 1800 ? `${input.value.length} / 2000` : '';
}

function showPeople(expanded) {
  togglePeople.setAttribute('aria-expanded', String(expanded));
  byId('people').classList.toggle('expanded', expanded);
}

function presence(names) {
  const roster = byId('roster');
  roster.replaceChildren();
  byId('total').textContent = names.length;
  byId('mobile-total').textContent = names.length;
  names.forEach(name => {
    const row = document.createElement('li');
    const avatar = document.createElement('span');
    avatar.className = 'avatar';
    avatar.setAttribute('aria-hidden', 'true');
    avatar.textContent = name.slice(6);
    row.append(avatar, name);
    if (name === identity) {
      const badge = document.createElement('span');
      badge.className = 'you';
      badge.textContent = 'You';
      row.append(badge);
    }
    roster.append(row);
  });
}

function offline(reason) {
  identity = null;
  locating = false;
  if (pending) {
    clearTimeout(pending);
    pending = null;
    feedback.textContent = 'Connection lost. Delivery could not be confirmed.';
  } else if (feedback.textContent === 'Finding your location…') {
    feedback.textContent = 'Location sharing canceled.';
  }
  if (locationDialog.open) locationDialog.close('cancel');
  const stopped = !socket || reason === 'io server disconnect' || reason === 'io client disconnect';
  byId('connection').textContent = stopped ? 'Offline' : 'Reconnecting';
  byId('retry').hidden = !stopped;
  togglePeople.hidden = stopped;
  showPeople(false);
  byId('connection').classList.remove('online');
  byId('identity').textContent = 'Your draft will stay here.';
  presence([]);
  updateActions();
}

function nearBottom() {
  return messages.scrollHeight - messages.scrollTop - messages.clientHeight < 60;
}

function latest() {
  messages.scrollTop = messages.scrollHeight;
  byId('latest').hidden = true;
}

function addMessage(message, isLocation) {
  const own = message.from === identity;
  const follow = own || nearBottom();
  const row = document.createElement('li');
  row.className = own ? 'message own' : 'message';
  const sender = document.createElement('strong');
  sender.textContent = own ? 'You' : message.from;
  const time = document.createElement('time');
  time.dateTime = new Date(message.createdAt).toISOString();
  time.textContent = clock.format(message.createdAt);
  const bubble = document.createElement(isLocation ? 'a' : 'p');
  if (isLocation) {
    bubble.href = message.url;
    bubble.target = '_blank';
    bubble.rel = 'noopener noreferrer';
    bubble.textContent = 'View location in Google Maps';
  } else {
    bubble.dir = 'auto';
    bubble.textContent = message.text;
  }
  row.append(sender, time, bubble);
  byId('empty').hidden = true;
  messages.append(row);
  if (follow) latest();
  else byId('latest').hidden = false;
}

function submit(event, data) {
  if (!identity || !socket.connected || pending) return;
  feedback.textContent = 'Sending…';
  const timer = setTimeout(() => {
    pending = null;
    feedback.textContent = 'Delivery could not be confirmed. Check the conversation before retrying.';
    updateActions();
  }, 10000);
  pending = timer;
  updateActions();
  socket.emit(event, data, accepted => {
    if (timer !== pending) return;
    clearTimeout(timer);
    pending = null;
    if (accepted && event === 'createMessage' && input.value === data.text) input.value = '';
    feedback.textContent = accepted ? '' : 'Unable to send. Check your message and try again.';
    updateActions();
  });
}

if (socket) {
  socket.on('identity', name => {
    identity = name;
    byId('retry').hidden = true;
    togglePeople.hidden = false;
    byId('connection').textContent = 'Online';
    byId('connection').classList.add('online');
    byId('identity').textContent = `You’re chatting as ${name}`;
    updateActions();
  });
  socket.on('presence', presence);
  socket.on('newMessage', message => addMessage(message, false));
  socket.on('newLocationMessage', message => addMessage(message, true));
  socket.on('disconnect', offline);
  socket.on('connect_error', offline);
} else {
  offline();
  feedback.textContent = 'Unable to load chat. Reload the page to try again.';
}

byId('retry').addEventListener('click', () => {
  if (!socket) window.location.reload();
  else socket.connect();
});

byId('message-form').addEventListener('submit', event => {
  event.preventDefault();
  if (send.disabled) return;
  submit('createMessage', {text: input.value});
  input.focus();
});

input.addEventListener('input', updateActions);
byId('latest').addEventListener('click', latest);
messages.addEventListener('scroll', () => {
  if (nearBottom()) byId('latest').hidden = true;
});
togglePeople.addEventListener('click', () => showPeople(togglePeople.getAttribute('aria-expanded') !== 'true'));
document.addEventListener('keydown', event => {
  if (event.key === 'Escape') showPeople(false);
});
document.addEventListener('click', event => {
  if (!byId('people').contains(event.target) && !togglePeople.contains(event.target)) showPeople(false);
});

locationButton.addEventListener('click', () => {
  if (!navigator.geolocation) {
    feedback.textContent = 'Location is unavailable in this browser.';
    return;
  }
  locationDialog.returnValue = 'cancel';
  locationDialog.showModal();
});

locationDialog.addEventListener('close', () => {
  if (locationDialog.returnValue !== 'share' || locationButton.disabled) return;
  const session = socket.id;
  locating = true;
  updateActions();
  feedback.textContent = 'Finding your location…';
  navigator.geolocation.getCurrentPosition(position => {
    if (!identity || socket.id !== session) return;
    locating = false;
    submit('createLocationMessage', {
      latitude: position.coords.latitude,
      longitude: position.coords.longitude
    });
  }, () => {
    if (!identity || socket.id !== session) return;
    locating = false;
    feedback.textContent = 'Location unavailable. Check your browser permissions and try again.';
    updateActions();
  }, {timeout: 10000});
});
