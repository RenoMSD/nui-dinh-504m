import {
  HIKER_PALETTES,
  INTRO_DIALOGUES,
  MEMORY_PHOTOS,
  DEFAULT_SECRET_LETTER,
} from './mountainData.js';
import { sound } from './sound.js';
import { ClimbGameEngine } from './climbEngine.js';
import {
  PixelClimbRenderer,
  renderHikerPreview,
  renderOpeningIntroScene,
} from './climbRenderer.js';
import { OnlineCoopManager } from './network.js';

const STORAGE_KEY = 'nuidinh_504m_v1';

// =========================================================
// DOM REFERENCES
// =========================================================
const openingScreen = document.getElementById('opening-screen');
const openingCanvas = document.getElementById('opening-canvas');
const btnEnterLobby = document.getElementById('btn-enter-lobby');
const btnSkipOpening = document.getElementById('btn-skip-opening');
const btnReplayOpening = document.getElementById('btn-replay-opening');

const lobbyScreen = document.getElementById('lobby-screen');
const gameScreen = document.getElementById('game-screen');
const climbCanvas = document.getElementById('climb-canvas');

const previewP1Canvas = document.getElementById('preview-p1');
const previewP2Canvas = document.getElementById('preview-p2');
const inputP1Name = document.getElementById('input-p1-name');
const inputP2Name = document.getElementById('input-p2-name');
const dotP1 = document.getElementById('dot-p1');
const dotP2 = document.getElementById('dot-p2');
const swatches1 = document.getElementById('swatches-1');
const swatches2 = document.getElementById('swatches-2');

const btnHostRoom = document.getElementById('btn-host-room');
const hostRoomBox = document.getElementById('host-room-box');
const hostRoomCode = document.getElementById('host-room-code');
const btnCopyInvite = document.getElementById('btn-copy-invite');
const inputRoomCode = document.getElementById('input-room-code');
const btnJoinRoom = document.getElementById('btn-join-room');
const netStatus = document.getElementById('net-status');
const btnStartOnline = document.getElementById('btn-start-online');
const btnStartLocal = document.getElementById('btn-start-local');

const hudAltitude = document.getElementById('hud-altitude');
const hudZone = document.getElementById('hud-zone');
const hudCollect = document.getElementById('hud-collect');
const hudTime = document.getElementById('hud-time');
const btnMute = document.getElementById('btn-mute');
const btnHome = document.getElementById('btn-home');

const tutorialBox = document.getElementById('tutorial-box');
const tutJumpEl = document.getElementById('tut-jump');
const tutClimbEl = document.getElementById('tut-climb');
const tutCoopEl = document.getElementById('tut-coop');
const tutPushEl = document.getElementById('tut-push');
const gameBanner = document.getElementById('game-banner');
const controlsBar = document.getElementById('controls-bar');

const introOverlay = document.getElementById('intro-overlay');
const introSpeaker = document.getElementById('intro-speaker');
const introText = document.getElementById('intro-text');
const btnNextIntro = document.getElementById('btn-next-intro');
const btnSkipIntro = document.getElementById('btn-skip-intro');

const outroDock = document.getElementById('outro-dock');
const outroStats = document.getElementById('outro-stats');
const btnOpenLetter = document.getElementById('btn-open-letter');
const btnOpenAlbum = document.getElementById('btn-open-album');
const btnOutroHome = document.getElementById('btn-outro-home');

const letterModal = document.getElementById('letter-modal');
const btnCloseLetter = document.getElementById('btn-close-letter');
const letterModalBody = document.getElementById('letter-modal-body');
const letterPhotoStrip = document.getElementById('letter-photo-strip');
const btnLetterToAlbum = document.getElementById('btn-letter-to-album');

const albumModal = document.getElementById('album-modal');
const btnCloseAlbum = document.getElementById('btn-close-album');
const suoidaPreviewImg = document.getElementById('suoida-preview-img');
const btnDownloadPng = document.getElementById('btn-download-png');
const albumPhotoGrid = document.getElementById('album-photo-grid');

const lightboxModal = document.getElementById('lightbox-modal');
const btnCloseLightbox = document.getElementById('btn-close-lightbox');
const lightboxImg = document.getElementById('lightbox-img');
const lightboxCaption = document.getElementById('lightbox-caption');
const btnLbPrev = document.getElementById('btn-lb-prev');
const btnLbNext = document.getElementById('btn-lb-next');

const btnSecretSetup = document.getElementById('btn-secret-setup');
const secretEditorModal = document.getElementById('secret-editor-modal');
const btnCloseSecretEditor = document.getElementById('btn-close-secret-editor');
const textareaSecret = document.getElementById('textarea-secret');
const btnSaveSecret = document.getElementById('btn-save-secret');

// =========================================================
// STATE
// =========================================================
let p1Pal = HIKER_PALETTES[0];
let p2Pal = HIKER_PALETTES[1];
let secretLetter = DEFAULT_SECRET_LETTER;
let playMode = 'local'; // 'local' | 'host' | 'guest'
let inGame = false;
let inOpening = true;
let openingTime = 0;
let uiAnimTime = 0;
let outroDockShown = false;
let lightboxIdx = 0;

const keysDown = new Set();
let remoteGuestInput = { dx: 0, dy: 0, jump: false, climb: false, crouch: false, interact: false, cheer: false };
let lastNetSend = 0;
let lastHudTick = 0;

const renderer = new PixelClimbRenderer(climbCanvas);
const engine = new ClimbGameEngine({
  onSound: (ev) => sound.play(ev),
  onOutroStart: () => handleOutroStart(),
});

const net = new OnlineCoopManager({
  onStatus: (msg) => setNetStatus(msg),
  onConnected: (role, code) => {
    setNetStatus(`Đã kết nối thành công! (Phòng ${code})`, 'connected');
    if (role === 'host') {
      btnStartOnline.classList.remove('hidden');
      syncLobbyToGuest();
    } else {
      btnStartOnline.classList.add('hidden');
      net.send({
        type: 'guest_profile',
        name: inputP2Name.value.trim() || 'Em',
        palId: p2Pal.id,
      });
    }
  },
  onDisconnected: () => {
    btnStartOnline.classList.add('hidden');
    setNetStatus('Đã ngắt kết nối Online. Bạn có thể tạo phòng mới hoặc chơi chung 1 máy!', 'error');
    if (inGame && playMode !== 'local') returnToLobby();
  },
  onMessage: (msg) => handleNetMsg(msg),
});

// =========================================================
// PHOTO PATH HELPER (properly encodes Vietnamese & spaces!)
// =========================================================
function getPhotoUrl(file) {
  return `images/${encodeURIComponent(file)}`;
}

function populateMemoryPhotos() {
  letterPhotoStrip.innerHTML = '';
  albumPhotoGrid.innerHTML = '';

  MEMORY_PHOTOS.forEach((item, idx) => {
    const src = getPhotoUrl(item.file);

    // Mini polaroid inside Letter Modal
    const thumb = document.createElement('div');
    thumb.className = 'polaroid-thumb';
    thumb.innerHTML = `<img src="${src}" alt="${item.caption}" loading="lazy" />`;
    thumb.addEventListener('click', () => openLightbox(idx));
    letterPhotoStrip.appendChild(thumb);

    // Full card inside Album Modal
    const card = document.createElement('div');
    card.className = 'album-item';
    card.innerHTML = `
      <img src="${src}" alt="${item.caption}" loading="lazy" />
      <span>${item.caption}</span>
    `;
    card.addEventListener('click', () => openLightbox(idx));
    albumPhotoGrid.appendChild(card);
  });
}

function openLightbox(idx) {
  lightboxIdx = ((idx % MEMORY_PHOTOS.length) + MEMORY_PHOTOS.length) % MEMORY_PHOTOS.length;
  const item = MEMORY_PHOTOS[lightboxIdx];
  lightboxImg.src = getPhotoUrl(item.file);
  lightboxCaption.textContent = `${item.caption} (${lightboxIdx + 1}/${MEMORY_PHOTOS.length})`;
  lightboxModal.classList.remove('hidden');
}

// =========================================================
// CONFIG & LOBBY HELPERS
// =========================================================
function loadSaved() {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
    if (raw.p1Name) inputP1Name.value = raw.p1Name;
    if (raw.p2Name) inputP2Name.value = raw.p2Name;
    if (raw.p1PalId) p1Pal = HIKER_PALETTES.find((p) => p.id === raw.p1PalId) || p1Pal;
    if (raw.p2PalId) p2Pal = HIKER_PALETTES.find((p) => p.id === raw.p2PalId) || p2Pal;
    if (raw.letter) secretLetter = raw.letter;
  } catch {}

  textareaSecret.value = secretLetter;
  buildSwatches(swatches1, 1);
  buildSwatches(swatches2, 2);
  applyProfiles();
  populateMemoryPhotos();

  // Check ?room=XXXX invite link
  const roomParam = new URLSearchParams(window.location.search).get('room');
  if (roomParam) {
    inputRoomCode.value = roomParam.toUpperCase().slice(0, 6);
    setNetStatus(`Đã điền sẵn mã phòng ${inputRoomCode.value} — nhấn "Vào Phòng (Máy 2)" nhé!`);
  }
}

function showLobbyFromOpening() {
  sound.unlock();
  inOpening = false;
  openingScreen.classList.add('hidden');
  lobbyScreen.classList.remove('hidden');
}

function replayOpeningIntro() {
  inOpening = true;
  openingTime = 0;
  lobbyScreen.classList.add('hidden');
  openingScreen.classList.remove('hidden');
}

function saveConfig() {
  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        p1Name: inputP1Name.value.trim() || 'Anh',
        p2Name: inputP2Name.value.trim() || 'Em',
        p1PalId: p1Pal.id,
        p2PalId: p2Pal.id,
        letter: secretLetter,
      })
    );
  } catch {}
}

function buildSwatches(container, who) {
  container.innerHTML = '';
  const active = who === 1 ? p1Pal : p2Pal;
  HIKER_PALETTES.forEach((pal) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `swatch${pal.id === active.id ? ' active' : ''}`;
    btn.style.background = pal.shirt;
    btn.title = pal.name;
    btn.addEventListener('click', () => {
      if (who === 1) p1Pal = pal;
      else p2Pal = pal;
      buildSwatches(container, who);
      applyProfiles();
      saveConfig();
      syncLobbyChanges();
    });
    container.appendChild(btn);
  });
}

function applyProfiles() {
  dotP1.style.background = p1Pal.shirt;
  dotP2.style.background = p2Pal.shirt;
  engine.setProfiles(
    { name: inputP1Name.value.trim() || 'Anh', palette: p1Pal },
    { name: inputP2Name.value.trim() || 'Em', palette: p2Pal }
  );
}

function setNetStatus(text, tone = '') {
  netStatus.textContent = text;
  netStatus.className = `net-status${tone ? ` ${tone}` : ''}`;
}

function syncLobbyToGuest() {
  if (net.role !== 'host' || !net.connected) return;
  net.send({
    type: 'lobby_sync',
    p1: { name: inputP1Name.value.trim() || 'Anh', palId: p1Pal.id },
    p2: { name: inputP2Name.value.trim() || 'Em', palId: p2Pal.id },
    letter: secretLetter,
  });
}

function syncLobbyChanges() {
  if (net.role === 'host' && net.connected) syncLobbyToGuest();
  else if (net.role === 'guest' && net.connected) {
    net.send({
      type: 'guest_profile',
      name: inputP2Name.value.trim() || 'Em',
      palId: p2Pal.id,
    });
  }
}

function handleNetMsg(msg) {
  if (net.role === 'host') {
    if (msg.type === 'guest_profile') {
      inputP2Name.value = (msg.name || 'Em').slice(0, 10);
      p2Pal = HIKER_PALETTES.find((p) => p.id === msg.palId) || p2Pal;
      buildSwatches(swatches2, 2);
      applyProfiles();
      syncLobbyToGuest();
    } else if (msg.type === 'input') {
      remoteGuestInput = msg.inp || remoteGuestInput;
    } else if (msg.type === 'intro_next') {
      engine.advanceIntro(INTRO_DIALOGUES.length);
      updateIntroUI();
    }
  } else if (net.role === 'guest') {
    if (msg.type === 'lobby_sync') {
      if (msg.p1) {
        inputP1Name.value = msg.p1.name;
        p1Pal = HIKER_PALETTES.find((p) => p.id === msg.p1.palId) || p1Pal;
        buildSwatches(swatches1, 1);
      }
      if (msg.letter) secretLetter = msg.letter;
      applyProfiles();
    } else if (msg.type === 'start_game') {
      if (msg.letter) secretLetter = msg.letter;
      startJourney('guest');
    } else if (msg.type === 'state') {
      engine.applySnapshot(msg.snap);
      updateIntroUI();
    } else if (msg.type === 'back_lobby') {
      returnToLobby();
    }
  }
}

// =========================================================
// GAME FLOW: INTRO -> TUTORIAL -> CLIMB -> OUTRO SUỐI ĐÁ
// =========================================================
function startJourney(mode) {
  sound.unlock();
  playMode = mode;
  inGame = true;
  outroDockShown = false;

  applyProfiles();
  engine.startIntro();

  lobbyScreen.classList.add('hidden');
  openingScreen.classList.add('hidden');
  inOpening = false;
  letterModal.classList.add('hidden');
  albumModal.classList.add('hidden');
  outroDock.classList.add('hidden');
  gameScreen.classList.remove('hidden');

  if (mode === 'local') {
    controlsBar.innerHTML =
      `<span><strong>P1 (${engine.profiles[0].name}):</strong> <kbd>A/D</kbd> đi · <kbd>W/Space</kbd> nhảy · <kbd>Shift trái</kbd> bám đá · <kbd>S</kbd> cúi đỡ · <kbd>E</kbd> kéo dây/đẩy · <kbd>H</kbd> cụng nước</span>` +
      `<span><strong>P2 (${engine.profiles[1].name}):</strong> <kbd>←/→</kbd> đi · <kbd>↑</kbd> nhảy · <kbd>Shift phải</kbd> bám đá · <kbd>↓</kbd> cúi đỡ · <kbd>Enter</kbd> kéo dây/đẩy · <kbd>L</kbd> cụng nước</span>`;
  } else {
    const label = mode === 'host' ? `P1 · ${engine.profiles[0].name}` : `P2 · ${engine.profiles[1].name}`;
    controlsBar.innerHTML =
      `<span><strong>Bạn (${label}):</strong> <kbd>A/D</kbd> đi · <kbd>Space/W</kbd> nhảy · <kbd>Giữ Shift</kbd> bám vách đá · <kbd>S</kbd> cúi đỡ bạn · <kbd>E</kbd> thả dây kéo / đẩy đá · <kbd>H</kbd> cụng nước hồi lực</span>`;
  }

  sound.startTrekMusic();
  updateIntroUI();

  if (mode === 'host' && net.connected) {
    net.send({ type: 'start_game', letter: secretLetter });
  }
}

function updateIntroUI() {
  if (engine.status === 'intro' && engine.introStep < INTRO_DIALOGUES.length) {
    const line = INTRO_DIALOGUES[engine.introStep];
    const speakerName = engine.profiles[line.speaker]?.name || `P${line.speaker + 1}`;
    introSpeaker.textContent = speakerName;
    introSpeaker.style.background = engine.profiles[line.speaker]?.palette.shirt || '#40916C';
    introText.textContent = line.text;
    introOverlay.classList.remove('hidden');
  } else {
    introOverlay.classList.add('hidden');
  }
}

function handleOutroStart() {
  outroDockShown = false;
  introOverlay.classList.add('hidden');
  tutorialBox.classList.add('hidden');
  gameBanner.classList.add('hidden');
  sound.startOutroSuoiDaMusic();

  // Fill journey log stats for Outro Dock
  const mm = String(Math.floor(engine.climbElapsed / 60)).padStart(2, '0');
  const ss = String(Math.floor(engine.climbElapsed % 60)).padStart(2, '0');
  outroStats.innerHTML = `
    <span>⏱ ${mm}:${ss}</span>
    <span>🪢 Kéo dây cứu nhau: ${engine.stats.ropeRescues}</span>
    <span>💧 Cụng nước: ${engine.stats.cheers}</span>
    <span>🎒 Kỷ vật: ${engine.stats.collectibles}/3</span>
  `;
}

function returnToLobby() {
  inGame = false;
  sound.stopAllMusic();
  gameScreen.classList.add('hidden');
  letterModal.classList.add('hidden');
  albumModal.classList.add('hidden');
  lightboxModal.classList.add('hidden');
  lobbyScreen.classList.remove('hidden');
}

// =========================================================
// INPUT READERS
// =========================================================
function readSingleInput() {
  let dx = 0, dy = 0;
  if (keysDown.has('KeyA') || keysDown.has('ArrowLeft')) dx -= 1;
  if (keysDown.has('KeyD') || keysDown.has('ArrowRight')) dx += 1;
  if (keysDown.has('KeyW') || keysDown.has('ArrowUp')) dy -= 1;
  if (keysDown.has('KeyS') || keysDown.has('ArrowDown')) dy += 1;

  return {
    dx,
    dy,
    jump: keysDown.has('Space') || keysDown.has('KeyW') || keysDown.has('ArrowUp'),
    climb: keysDown.has('ShiftLeft') || keysDown.has('ShiftRight'),
    crouch: keysDown.has('KeyS') || keysDown.has('ArrowDown'),
    interact: keysDown.has('KeyE') || keysDown.has('Enter'),
    cheer: keysDown.has('KeyH') || keysDown.has('KeyC'),
  };
}

function readLocalDualInputs() {
  let dx1 = 0, dy1 = 0;
  if (keysDown.has('KeyA')) dx1 -= 1;
  if (keysDown.has('KeyD')) dx1 += 1;
  if (keysDown.has('KeyW')) dy1 -= 1;
  if (keysDown.has('KeyS')) dy1 += 1;

  let dx2 = 0, dy2 = 0;
  if (keysDown.has('ArrowLeft')) dx2 -= 1;
  if (keysDown.has('ArrowRight')) dx2 += 1;
  if (keysDown.has('ArrowUp')) dy2 -= 1;
  if (keysDown.has('ArrowDown')) dy2 += 1;

  return [
    {
      dx: dx1,
      dy: dy1,
      jump: keysDown.has('Space') || keysDown.has('KeyW'),
      climb: keysDown.has('ShiftLeft'),
      crouch: keysDown.has('KeyS'),
      interact: keysDown.has('KeyE'),
      cheer: keysDown.has('KeyH') || keysDown.has('KeyC'),
    },
    {
      dx: dx2,
      dy: dy2,
      jump: keysDown.has('ArrowUp'),
      climb: keysDown.has('ShiftRight'),
      crouch: keysDown.has('ArrowDown'),
      interact: keysDown.has('Enter') || keysDown.has('Slash'),
      cheer: keysDown.has('KeyL'),
    },
  ];
}

// =========================================================
// HUD & TUTORIAL UPDATE
// =========================================================
function getZoneName(alt) {
  if (alt < 42) return 'Chân Núi · Khởi Động';
  if (alt < 160) return 'Rừng Xanh & Khe Suối';
  if (alt < 300) return 'Rừng Trúc & Chòi 260m';
  if (alt < 410) return 'Hẻm Đá Hang Mai';
  if (alt < 495) return 'Sống Lưng Gió Vũng Tàu';
  return 'Đỉnh Núi Dinh 504M!';
}

function updateHud() {
  const alt = engine.status === 'outro' ? 504 : engine.getHighestAltitude();
  hudAltitude.textContent = `${alt}m / 504m`;
  hudZone.textContent = engine.status === 'outro' ? 'Suối Đá · Nghỉ Ngơi' : getZoneName(alt);
  hudCollect.textContent = `${engine.stats.collectibles} / 3`;

  const mm = String(Math.floor(engine.climbElapsed / 60)).padStart(2, '0');
  const ss = String(Math.floor(engine.climbElapsed % 60)).padStart(2, '0');
  hudTime.textContent = `${mm}:${ss}`;

  // Interactive Tutorial Checklist visibility
  const allTutDone = engine.tut.jump && engine.tut.climb && engine.tut.coop && engine.tut.push;
  const showTut = engine.status === 'playing' && alt < 60 && !allTutDone;
  tutorialBox.classList.toggle('hidden', !showTut);
  if (showTut) {
    tutJumpEl.classList.toggle('done', engine.tut.jump);
    tutJumpEl.innerHTML = `${engine.tut.jump ? '☑' : '☐'} 1. Nhảy qua bậc đá (<kbd>Space</kbd>)`;
    tutClimbEl.classList.toggle('done', engine.tut.climb);
    tutClimbEl.innerHTML = `${engine.tut.climb ? '☑' : '☐'} 2. Bám vách đá (<kbd>Giữ Shift</kbd>)`;
    tutCoopEl.classList.toggle('done', engine.tut.coop);
    tutCoopEl.innerHTML = `${engine.tut.coop ? '☑' : '☐'} 3. Cúi đỡ (<kbd>S</kbd>) &amp; Thả dây (<kbd>E</kbd>)`;
    tutPushEl.classList.toggle('done', engine.tut.push);
    tutPushEl.innerHTML = `${engine.tut.push ? '☑' : '☐'} 4. Cùng giữ <kbd>E</kbd> đẩy đá chắn đường`;
  }

  // Banner toast
  if (engine.bannerText && engine.status === 'playing') {
    gameBanner.textContent = engine.bannerText;
    gameBanner.classList.remove('hidden');
  } else if (engine.status === 'summit_celebrate') {
    gameBanner.textContent = '🚩 CHẠM ĐỈNH NÚI DINH 504M! Đang xuống Suối Đá nghỉ chân...';
    gameBanner.classList.remove('hidden');
  } else {
    gameBanner.classList.add('hidden');
  }

  // Reveal Outro interactive dock smoothly after the 300-day title fades in (~3.6s)
  if (engine.status === 'outro' && !outroDockShown && engine.outroTime >= 3.5) {
    outroDockShown = true;
    outroDock.classList.remove('hidden');
  }
}

// =========================================================
// EVENT LISTENERS
// =========================================================
btnEnterLobby.addEventListener('click', showLobbyFromOpening);
btnSkipOpening.addEventListener('click', showLobbyFromOpening);
btnReplayOpening.addEventListener('click', replayOpeningIntro);

inputP1Name.addEventListener('input', () => {
  applyProfiles();
  saveConfig();
  syncLobbyChanges();
});
inputP2Name.addEventListener('input', () => {
  applyProfiles();
  saveConfig();
  syncLobbyChanges();
});

btnHostRoom.addEventListener('click', async () => {
  btnHostRoom.disabled = true;
  try {
    const code = await net.hostRoom();
    hostRoomCode.textContent = code;
    hostRoomBox.classList.remove('hidden');
  } catch (err) {
    setNetStatus(err.message || 'Không tạo được phòng.', 'error');
  } finally {
    btnHostRoom.disabled = false;
  }
});

btnCopyInvite.addEventListener('click', () => {
  if (!net.roomCode) return;
  const url = `${window.location.origin}${window.location.pathname}?room=${net.roomCode}`;
  navigator.clipboard?.writeText(url).then(() => {
    btnCopyInvite.textContent = '✓ Đã copy Link!';
    setTimeout(() => (btnCopyInvite.textContent = '📋 Copy Link Mời'), 2000);
  }).catch(() => prompt('Copy link mời:', url));
});

btnJoinRoom.addEventListener('click', async () => {
  const code = inputRoomCode.value.trim();
  if (!code) {
    setNetStatus('Vui lòng nhập mã phòng 4 số!', 'error');
    return;
  }
  btnJoinRoom.disabled = true;
  try {
    await net.joinRoom(code);
  } catch (err) {
    setNetStatus(err.message || 'Không vào được phòng.', 'error');
  } finally {
    btnJoinRoom.disabled = false;
  }
});

btnStartOnline.addEventListener('click', () => {
  if (net.role === 'host' && net.connected) startJourney('host');
});

btnStartLocal.addEventListener('click', () => {
  if (net.connected) net.disconnect();
  hostRoomBox.classList.add('hidden');
  btnStartOnline.classList.add('hidden');
  startJourney('local');
});

// Intro controls
function onAdvanceIntro() {
  if (engine.status !== 'intro') return;
  if (playMode === 'guest') {
    net.send({ type: 'intro_next' });
  } else {
    engine.advanceIntro(INTRO_DIALOGUES.length);
    updateIntroUI();
  }
}

btnNextIntro.addEventListener('click', onAdvanceIntro);
btnSkipIntro.addEventListener('click', () => {
  if (playMode !== 'guest') {
    engine.skipIntro();
    updateIntroUI();
  }
});

// HUD buttons
btnMute.addEventListener('click', () => {
  sound.setMuted(!sound.muted);
  btnMute.textContent = sound.muted ? '🔇' : '🔊';
  if (!sound.muted && inGame) {
    if (engine.status === 'outro') sound.startOutroSuoiDaMusic();
    else sound.startTrekMusic();
  }
});

btnHome.addEventListener('click', () => {
  if (playMode === 'host' && net.connected) net.send({ type: 'back_lobby' });
  returnToLobby();
});
btnOutroHome.addEventListener('click', () => {
  if (playMode === 'host' && net.connected) net.send({ type: 'back_lobby' });
  returnToLobby();
});

// Outro Letter & Photo Album Modals
btnOpenLetter.addEventListener('click', () => {
  letterModalBody.textContent = secretLetter;
  letterModal.classList.remove('hidden');
});
btnCloseLetter.addEventListener('click', () => letterModal.classList.add('hidden'));

function openAlbumModal() {
  suoidaPreviewImg.src = renderer.exportSuoiDaPng(engine);
  letterModal.classList.add('hidden');
  albumModal.classList.remove('hidden');
}

btnOpenAlbum.addEventListener('click', openAlbumModal);
btnLetterToAlbum.addEventListener('click', openAlbumModal);
btnCloseAlbum.addEventListener('click', () => albumModal.classList.add('hidden'));

btnDownloadPng.addEventListener('click', () => {
  const dataUrl = renderer.exportSuoiDaPng(engine);
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = `300days-suoi-da-nui-dinh.png`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
});

// Lightbox viewer for ./images/ photos
btnCloseLightbox.addEventListener('click', () => lightboxModal.classList.add('hidden'));
btnLbPrev.addEventListener('click', () => openLightbox(lightboxIdx - 1));
btnLbNext.addEventListener('click', () => openLightbox(lightboxIdx + 1));
lightboxModal.addEventListener('click', (e) => {
  if (e.target === lightboxModal) lightboxModal.classList.add('hidden');
});

// Discreet Secret Letter Setup in Lobby
btnSecretSetup.addEventListener('click', () => {
  textareaSecret.value = secretLetter;
  secretEditorModal.classList.remove('hidden');
});
btnCloseSecretEditor.addEventListener('click', () => secretEditorModal.classList.add('hidden'));
btnSaveSecret.addEventListener('click', () => {
  secretLetter = textareaSecret.value.trim() || DEFAULT_SECRET_LETTER;
  saveConfig();
  syncLobbyChanges();
  secretEditorModal.classList.add('hidden');
});

// Keyboard events
window.addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;

  if (!lightboxModal.classList.contains('hidden')) {
    if (e.code === 'Escape') lightboxModal.classList.add('hidden');
    else if (e.code === 'ArrowLeft') openLightbox(lightboxIdx - 1);
    else if (e.code === 'ArrowRight') openLightbox(lightboxIdx + 1);
    return;
  }

  if (inOpening && (e.code === 'Space' || e.code === 'Enter')) {
    e.preventDefault();
    showLobbyFromOpening();
    return;
  }

  if (inGame && engine.status === 'intro' && (e.code === 'Space' || e.code === 'Enter')) {
    e.preventDefault();
    onAdvanceIntro();
    return;
  }

  // Hidden developer/preview shortcut (Shift+O) to test Outro Suối Đá & Photo Reveal immediately
  if (inGame && e.shiftKey && e.code === 'KeyO' && playMode !== 'guest') {
    engine.enterOutro();
    return;
  }

  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
    e.preventDefault();
  }
  keysDown.add(e.code);
});

window.addEventListener('keyup', (e) => keysDown.delete(e.code));
window.addEventListener('blur', () => keysDown.clear());

// =========================================================
// MAIN 60FPS LOOP
// =========================================================
loadSaved();

let lastFrame = performance.now();
function loop(now) {
  const dt = Math.min((now - lastFrame) / 1000, 0.04);
  lastFrame = now;
  uiAnimTime += dt;

  if (inOpening) {
    openingTime += dt;
    renderOpeningIntroScene(
      openingCanvas,
      openingTime,
      p1Pal,
      p2Pal,
      inputP1Name.value.trim() || 'Anh',
      inputP2Name.value.trim() || 'Em'
    );
  } else if (!inGame) {
    // Animate live 16-bit Pixel Art hiker portraits in the Lobby!
    renderHikerPreview(previewP1Canvas, p1Pal, 1, uiAnimTime);
    renderHikerPreview(previewP2Canvas, p2Pal, -1, uiAnimTime);
  } else {
    if (playMode === 'local') {
      engine.update(dt, readLocalDualInputs());
    } else if (playMode === 'host') {
      engine.update(dt, [readSingleInput(), remoteGuestInput]);
      if (net.connected && now - lastNetSend >= 35) {
        lastNetSend = now;
        net.send({ type: 'state', snap: engine.getSnapshot() });
      }
    } else if (playMode === 'guest') {
      engine.guestVisualTick(dt);
      if (net.connected && now - lastNetSend >= 30) {
        lastNetSend = now;
        net.send({ type: 'input', inp: readSingleInput() });
      }
    }

    renderer.render(engine);

    if (now - lastHudTick >= 100) {
      lastHudTick = now;
      updateHud();
    }
  }

  requestAnimationFrame(loop);
}

requestAnimationFrame(loop);
