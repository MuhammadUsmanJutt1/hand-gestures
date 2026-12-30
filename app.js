import { SIGNS, load, read, Steady } from './reader.js';
import { glyph } from './glyphs.js';

const $ = (selector) => document.querySelector(selector);
const INK = '#24120a', ORANGE = '#f57f47';
const BONES = [[0, 1], [1, 2], [2, 3], [3, 4], [0, 5], [5, 6], [6, 7], [7, 8], [5, 9], [9, 10], [10, 11], [11, 12], [9, 13], [13, 14], [14, 15], [15, 16], [13, 17], [17, 18], [18, 19], [19, 20], [0, 17]];
// The last value says which part of the photo to show. The model always reads the whole photo.
const PHOTOS = [['victory', 'Victory', 'center'], ['pointing_up', 'Pointing up', 'top'], ['thumbs_up', 'Thumbs up', 'center'], ['thumbs_down', 'Thumbs down', 'whole']];
const view = $('.view'), photo = $('.view img'), video = $('.view video'), overlay = $('.view > canvas'), camButton = $('#cam');
const recordButton = $('#teach form button'), goButton = $('#go');

const remember = {
  get: (key, otherwise) => { try { return JSON.parse(localStorage.getItem(key)) ?? otherwise; } catch { return otherwise; } },
  set: (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* storage is blocked, so it lasts until the page is closed */ } },
};
let taught = remember.get('hg-signs', []), stream = null, live = false, steady = new Steady(), recording = null, game = null, hand = null;

// ---------- What it says ----------
function show(word, hint = '') {
  if ($('.word').textContent !== word) $('.word').textContent = word;
  if ($('#hint').textContent !== hint) $('#hint').textContent = hint;
  for (const li of document.querySelectorAll('.signs li')) li.classList.toggle('on', li.dataset.sign === word);
}
function listSigns() {
  $('.signs').replaceChildren(...[...Object.values(SIGNS), ...taught.map((s) => s.name)].map((name) => {
    const li = document.createElement('li'), label = document.createElement('span');
    li.dataset.sign = name;
    li.innerHTML = glyph(name);
    label.textContent = name;
    li.append(label);
    return li;
  }));
  $('#taught').replaceChildren(...taught.map((sign) => {
    const li = document.createElement('li'), name = document.createElement('span'), del = document.createElement('button');
    name.textContent = sign.name;
    del.textContent = 'Delete';
    del.setAttribute('aria-label', `Delete ${sign.name}`);
    del.onclick = () => { taught = taught.filter((s) => s !== sign); remember.set('hg-signs', taught); listSigns(); };
    li.append(name, del);
    return li;
  }));
}

// ---------- Drawing ----------
function drawHand(canvas, at, size, colour, joint) {
  const ctx = canvas.getContext('2d');
  ctx.lineCap = ctx.lineJoin = 'round';
  ctx.lineWidth = size;
  ctx.strokeStyle = colour;
  for (const [a, b] of BONES) { ctx.beginPath(); ctx.moveTo(...at[a]); ctx.lineTo(...at[b]); ctx.stroke(); }
  ctx.fillStyle = joint;
  for (const p of at) { ctx.beginPath(); ctx.arc(...p, size * 0.95, 0, 7); ctx.fill(); }
}
function draw(source, points) {
  const w = overlay.width = source.videoWidth || source.naturalWidth, h = overlay.height = source.videoHeight || source.naturalHeight;
  const bones = $('#bones'), ctx = bones.getContext('2d');
  if (!points) { ctx.clearRect(0, 0, 720, 720); return; }
  drawHand(overlay, points.map((p) => [p.x * w, p.y * h]), Math.max(w, h) / 130, '#fff', ORANGE);
  // The same hand alone, moved to the middle and scaled to fit
  const xs = points.map((p) => (live ? -p.x : p.x) * w), ys = points.map((p) => p.y * h);
  const x0 = Math.min(...xs), y0 = Math.min(...ys), bw = Math.max(...xs) - x0, bh = Math.max(...ys) - y0, k = 520 / Math.max(bw, bh);
  ctx.clearRect(0, 0, 720, 720);
  drawHand(bones, points.map((_, i) => [360 + (xs[i] - x0 - bw / 2) * k, 360 + (ys[i] - y0 - bh / 2) * k]), 12, ORANGE, '#fff6ef');
}

// ---------- Photos ----------
let turn = 0;
const progress = (p) => show('Loading', p < 1 ? `${Math.round(p * 100)}%, only the first time` : 'Almost ready');
async function openPhoto(name, title, part) {
  const mine = ++turn;
  stopCamera();
  photo.src = `samples/${name}.jpg`;
  view.dataset.part = part;
  photo.alt = `A hand showing: ${title}`;
  for (const b of document.querySelectorAll('.thumbs button')) b.setAttribute('aria-pressed', b.dataset.name === name);
  try {
    await Promise.all([photo.decode(), load(progress)]);
    if (mine !== turn) return;
    hand = await read(photo, taught);
    draw(photo, hand?.points);
    show(hand?.sign ?? 'No sign found');
  } catch (err) {
    if (mine !== turn) return; // another photo was chosen before this one opened
    console.error(err);
    show('It did not load', 'Check your connection and reload the page.');
  }
}
$('.thumbs').append(...PHOTOS.map(([name, title, part]) => {
  const b = document.createElement('button');
  b.type = 'button';
  b.dataset.name = name;
  b.setAttribute('aria-label', `Photo: ${title}`);
  b.append(Object.assign(new Image(), { src: `samples/${name}-small.jpg`, alt: '', width: 68, height: 68 }));
  b.onclick = () => openPhoto(name, title, part);
  return b;
}));

// ---------- Camera ----------
function buttons() {
  recordButton.disabled = !live || !!recording;
  goButton.disabled = !live || !!game;
  camButton.textContent = stream ? 'Turn off camera' : 'Turn on camera';
}
async function startCamera() {
  const mine = ++turn;
  camButton.disabled = true;
  try {
    if (!navigator.mediaDevices?.getUserMedia) throw Object.assign(new Error(), { name: 'NotFoundError' });
    const got = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 960 } } });
    if (mine !== turn) return got.getTracks().forEach((t) => t.stop());
    stream = got;
    video.srcObject = stream;
    await video.play();
    show('Loading', 'Almost ready');
    await load(progress);
    if (mine !== turn) return;
    photo.hidden = true;
    video.hidden = false;
    view.classList.add('live');
    for (const b of document.querySelectorAll('.thumbs button')) b.setAttribute('aria-pressed', false);
    live = true;
    steady = new Steady();
    frame();
  } catch (err) {
    stopCamera();
    show('No camera', { NotAllowedError: 'Allow it in your browser’s settings for this site, then try again.', NotFoundError: 'No camera was found. You can still try the photos.', NotReadableError: 'Another app is using it. Close that app and try again.' }[err.name] ?? 'It did not start. Please try again.');
    if (!err.name?.startsWith('Not')) console.error(err);
  } finally { camButton.disabled = false; buttons(); }
}
function stopCamera() {
  stream?.getTracks().forEach((track) => track.stop());
  stream = null;
  live = false;
  video.srcObject = null;
  video.hidden = true;
  photo.hidden = false;
  view.classList.remove('live');
  if (recording) endRecording(false);
  if (game) endGame(false);
  buttons();
}
camButton.onclick = () => {
  if (!stream) return startCamera();
  openPhoto(...PHOTOS[0]);
};

let lastTime = -1;
async function frame() {
  if (!live) return;
  if (video.readyState >= 2 && video.currentTime !== lastTime) {
    lastTime = video.currentTime;
    try {
      hand = await read(video, taught);
    } catch (err) {
      console.error(err);
      stopCamera();
      return show('It stopped', 'Turn the camera on again.');
    }
    if (!live) return;
    draw(video, hand?.points);
    const sign = steady.add(hand?.sign ?? null);
    if (recording) record();
    else if (game) play(sign);
    if (sign) show(sign);
    else if (!hand) show('Show your hand');
    else if (!hand.sign) show('Not a sign I know', 'Teach it with “Teach”.');
  }
  requestAnimationFrame(frame);
}

// ---------- Teach ----------
const SAMPLES = 30, note = (text) => { if ($('#teach-note').textContent !== text) $('#teach-note').textContent = text; };
$('#teach form').onsubmit = (e) => {
  e.preventDefault();
  const name = $('#sign-name').value.trim();
  if (!name || !live || recording) return;
  if (Object.values(SIGNS).some((s) => s.toLowerCase() === name.toLowerCase())) return note('It already knows a sign with that name. Choose another one.');
  recording = { name, examples: [], next: performance.now() + 1500, end: performance.now() + 14000 };
  buttons();
};
function record() {
  const now = performance.now();
  if (now > recording.end) return endRecording(false, 'It could not see your hand well. Try again with more light.');
  if (!recording.examples.length && now < recording.next) return note('Get ready');
  if (hand && now >= recording.next) { recording.examples.push(hand.shape); recording.next = now + 90; }
  note(hand ? `Hold it: ${Math.round(recording.examples.length / SAMPLES * 100)}%` : 'Show your hand');
  if (recording.examples.length >= SAMPLES) endRecording(true);
}
function endRecording(saved, text) {
  if (saved) {
    const { name, examples } = recording;
    taught = [...taught.filter((s) => s.name.toLowerCase() !== name.toLowerCase()), { name, examples }];
    remember.set('hg-signs', taught);
    listSigns();
    $('#sign-name').value = '';
    text = `It learned “${name}”. Show it again to check.`;
  }
  recording = null;
  steady = new Steady();
  note(text ?? 'Hold the sign for three seconds and move your hand a little.');
  buttons();
}

// ---------- Play ----------
function wish() {
  const all = [...Object.values(SIGNS), ...taught.map((s) => s.name)].filter((s) => s !== game.want);
  game.want = all[Math.floor(Math.random() * all.length)];
  game.since = performance.now();
  $('.wanted').innerHTML = glyph(game.want);
  const word = document.createElement('span');
  word.textContent = game.want;
  $('.wanted').append(word);
}
goButton.onclick = () => {
  if (!live || game) return;
  game = { score: 0, end: performance.now() + 30000, want: '' };
  $('.wanted').hidden = $('.score').hidden = false;
  goButton.hidden = true;
  $('.score b').textContent = 0;
  $('#play-note').textContent = 'Go';
  wish();
  buttons();
};
function play(sign) {
  const left = Math.ceil((game.end - performance.now()) / 1000);
  if (left <= 0) return endGame(true);
  $('.score span').textContent = left;
  if (sign === game.want) { $('.score b').textContent = ++game.score; steady = new Steady(); wish(); }
  else if (performance.now() - game.since > 8000) wish(); // too hard, so try another one
}
function endGame(finished) {
  const { score } = game, best = Math.max(score, remember.get('hg-best', 0));
  game = null;
  $('.wanted').hidden = $('.score').hidden = true;
  goButton.hidden = false;
  if (finished) remember.set('hg-best', best);
  $('#play-note').textContent = finished ? `You made ${score} ${score === 1 ? 'sign' : 'signs'}. Your best is ${best}.` : 'Make the sign you see. How many can you do in 30 seconds?';
  goButton.textContent = finished ? 'Play again' : 'Start';
  buttons();
}

// ---------- Tabs ----------
const tabs = [...document.querySelectorAll('[role=tab]')];
function openTab(tab) {
  for (const t of tabs) {
    t.setAttribute('aria-selected', t === tab);
    t.tabIndex = t === tab ? 0 : -1;
    document.getElementById(t.getAttribute('aria-controls')).hidden = t !== tab;
  }
  if (recording) endRecording(false);
  if (game) endGame(false);
  if (tab.id !== 't-read' && !live) show($('.word').textContent, 'Turn on your camera to start.');
}
tabs.forEach((tab, i) => {
  tab.onclick = () => openTab(tab);
  tab.onkeydown = (e) => { const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (step) { const next = tabs[(i + step + tabs.length) % tabs.length]; openTab(next); next.focus(); } };
});
document.addEventListener('visibilitychange', () => { if (document.hidden && stream) openPhoto(...PHOTOS[0]); });
listSigns();
buttons();
openPhoto(...PHOTOS[0]);
