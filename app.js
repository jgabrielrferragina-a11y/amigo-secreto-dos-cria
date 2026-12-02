(() => {
  'use strict';

  const STORAGE_KEY = 'amigo_secreto_dos_cria_v1';

  const FIXED_PAIRINGS = {
    joao: 'erick',
    erick: 'joao',
    leandrinha: 'matheus',
    matheus: 'gui',
    gui: 'alexandre',
    alexandre: 'leandrinha',
  };

  const PARTICIPANTS = [
    {
      id: 'erick',
      name: 'Erick',
      phrase: 'o mais parceiro',
      color: '#ffb703',
      textColor: '#140f22',
    },
    {
      id: 'joao',
      name: 'João Gabriel',
      phrase: 'o mais bonito e possuidor da maior rola do grupo',
      color: '#fb5607',
      textColor: '#ffffff',
    },
    {
      id: 'leandrinha',
      name: 'Leandrinha',
      phrase: 'o cara mais preto do grupo',
      color: '#8338ec',
      textColor: '#ffffff',
    },
    {
      id: 'gui',
      name: 'Gui Preto',
      phrase: 'o mais mulherengo',
      color: '#ff006e',
      textColor: '#ffffff',
    },
    {
      id: 'matheus',
      name: 'Matheus',
      phrase: 'o mais timido',
      color: '#00f5a0',
      textColor: '#140f22',
    },
    {
      id: 'alexandre',
      name: 'Alexandre',
      phrase: 'pau mandado da muié',
      color: '#00d9f5',
      textColor: '#140f22',
    },
  ];

  /**
   * Gera os pares do Amigo Secreto:
   * - João Gabriel e Erick sempre tiram um ao outro.
   * - Os demais 4 formam um desarranjo aleatório (ninguém tira a si mesmo).
   */
  function generatePairings() {
    const pairings = {
      joao: 'erick',
      erick: 'joao',
    };

    const remaining = ['leandrinha', 'gui', 'matheus', 'alexandre'];
    let shuffled = [];
    let valid = false;

    while (!valid) {
      shuffled = [...remaining];
      for (let i = shuffled.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
      }
      valid = remaining.every((id, index) => shuffled[index] !== id);
    }

    remaining.forEach((id, index) => {
      pairings[id] = shuffled[index];
    });

    return pairings;
  }

  function isValidState(parsed) {
    if (!parsed || typeof parsed !== 'object') return false;
    if (!parsed.pairings || !Array.isArray(parsed.drawn)) return false;
    if (parsed.pairings.joao !== 'erick' || parsed.pairings.erick !== 'joao') {
      return false;
    }

    const ids = PARTICIPANTS.map((p) => p.id);
    const targets = new Set();

    for (const id of ids) {
      const target = parsed.pairings[id];
      if (!ids.includes(target) || target === id) return false;
      targets.add(target);
    }

    return targets.size === ids.length;
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (isValidState(parsed)) {
          return parsed;
        }
      }
    } catch {
      // Ignora erro de armazenamento e cria novo estado
    }

    const fresh = {
      pairings: { ...FIXED_PAIRINGS },
      drawn: [],
    };
    saveState(fresh);
    return fresh;
  }

  function saveState(nextState) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(nextState));
    } catch {
      // Ignora falha de localStorage em navegação restrita
    }
  }

  // Exportação segura para testes em Node sem afetar o navegador
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { PARTICIPANTS, generatePairings, isValidState };
  }

  if (typeof document === 'undefined') {
    return;
  }

  const IS_HTTP =
    typeof window !== 'undefined' &&
    (window.location.protocol === 'http:' || window.location.protocol === 'https:');

  // Estado da aplicação (inicia em modo estático; ativa API se detectar servidor local)
  let useServerApi = false;
  let state = loadState();
  let currentUser = null;
  let isSpinning = false;
  let isMuted = false;
  let wheelRotation = 0;

  async function apiRequest(url, options = {}) {
    const res = await fetch(url, {
      headers: { 'Content-Type': 'application/json' },
      ...options,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error(data.error || 'Erro na requisição');
      err.status = res.status;
      err.data = data;
      throw err;
    }
    return data;
  }

  async function syncStateFromServer() {
    if (!useServerApi) return;
    try {
      const data = await apiRequest('/api/state');
      if (Array.isArray(data.drawn)) {
        state.drawn = data.drawn;
        renderParticipants();
      }
    } catch {
      // Mantém estado atual caso haja falha momentânea de rede
    }
  }

  async function detectServerApi() {
    if (!IS_HTTP) return;
    try {
      const data = await apiRequest('/api/state');
      if (Array.isArray(data.drawn)) {
        useServerApi = true;
        state.drawn = data.drawn;
        renderParticipants();
        setInterval(() => {
          if (!stepSelect.hidden) {
            syncStateFromServer();
          }
        }, 3000);
      }
    } catch {
      // Hospedagem estática (ex: GitHub Pages): segue normalmente com localStorage
      useServerApi = false;
    }
  }

  // Elementos do DOM
  const stepSelect = document.getElementById('step-select');
  const stepSpin = document.getElementById('step-spin');
  const participantsGrid = document.getElementById('participants-grid');
  const allDoneBanner = document.getElementById('all-done-banner');
  const progressText = document.getElementById('progress-text');
  const remainingSummaryEl = document.getElementById('remaining-summary');
  const currentUserNameEl = document.getElementById('current-user-name');
  const spinGreetingNameEl = document.getElementById('spin-greeting-name');
  const changeUserBtn = document.getElementById('change-user-btn');
  const spinBtn = document.getElementById('spin-btn');
  const hubSpinBtn = document.getElementById('hub-spin-btn');
  const wheelRing = document.getElementById('wheel-ring');
  const wheelCanvas = document.getElementById('wheel-canvas');
  const confettiCanvas = document.getElementById('confetti-canvas');
  const revealModal = document.getElementById('reveal-modal');
  const revealNameEl = document.getElementById('reveal-name');
  const revealPhraseEl = document.getElementById('reveal-phrase');
  const confirmBtn = document.getElementById('confirm-btn');
  const muteBtn = document.getElementById('mute-btn');
  const resetBtn = document.getElementById('reset-btn');
  const restartAllBtn = document.getElementById('restart-all-btn');

  // Áudio Web API (opcional e seguro)
  let audioCtx = null;

  function getAudioContext() {
    if (isMuted) return null;
    try {
      if (!audioCtx) {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (Ctx) audioCtx = new Ctx();
      }
      if (audioCtx && audioCtx.state === 'suspended') {
        audioCtx.resume();
      }
      return audioCtx;
    } catch {
      return null;
    }
  }

  function playTick() {
    const ctx = getAudioContext();
    if (!ctx) return;
    try {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(520, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(180, ctx.currentTime + 0.035);
      gain.gain.setValueAtTime(0.11, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.04);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.045);
    } catch {
      // Ignora erro de áudio
    }
  }

  function playWinFanfare() {
    const ctx = getAudioContext();
    if (!ctx) return;
    try {
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((freq, i) => {
        const start = ctx.currentTime + i * 0.085;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, start);
        gain.gain.setValueAtTime(0.001, start);
        gain.gain.linearRampToValueAtTime(0.15, start + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, start + 0.36);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(start);
        osc.stop(start + 0.38);
      });
    } catch {
      // Ignora erro de áudio
    }
  }

  // Confetes em Canvas High-DPI
  const confettiParticles = [];
  let confettiAnimating = false;
  const CONFETTI_COLORS = [
    '#ffb703',
    '#ffe066',
    '#fb5607',
    '#ff006e',
    '#00f5a0',
    '#00d9f5',
    '#ffffff',
  ];

  function resizeConfettiCanvas() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    confettiCanvas.width = Math.floor(window.innerWidth * dpr);
    confettiCanvas.height = Math.floor(window.innerHeight * dpr);
    const ctx = confettiCanvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function spawnConfettiBurst(originX, originY, count, angleMin, angleMax, speedMin, speedMax) {
    for (let i = 0; i < count; i++) {
      const angle = angleMin + Math.random() * (angleMax - angleMin);
      const speed = speedMin + Math.random() * (speedMax - speedMin);
      confettiParticles.push({
        x: originX,
        y: originY,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        size: 6 + Math.random() * 7,
        color: CONFETTI_COLORS[Math.floor(Math.random() * CONFETTI_COLORS.length)],
        rotation: Math.random() * Math.PI * 2,
        rotSpeed: (Math.random() - 0.5) * 0.25,
        shape: Math.random() > 0.35 ? 'rect' : 'circle',
        alpha: 1,
      });
    }
  }

  function triggerConfettiCelebration() {
    resizeConfettiCanvas();
    const w = window.innerWidth;
    const h = window.innerHeight;

    // Canhões laterais + chuva central
    spawnConfettiBurst(w * 0.1, h * 0.72, 65, -Math.PI * 0.45, -Math.PI * 0.15, 9, 17);
    spawnConfettiBurst(w * 0.9, h * 0.72, 65, -Math.PI * 0.85, -Math.PI * 0.55, 9, 17);
    spawnConfettiBurst(w * 0.5, h * 0.25, 70, 0, Math.PI * 2, 4, 12);

    if (!confettiAnimating) {
      confettiAnimating = true;
      requestAnimationFrame(stepConfetti);
    }
  }

  function stepConfetti() {
    const ctx = confettiCanvas.getContext('2d');
    const w = window.innerWidth;
    const h = window.innerHeight;
    ctx.clearRect(0, 0, w, h);

    for (let i = confettiParticles.length - 1; i >= 0; i--) {
      const p = confettiParticles[i];
      p.vx *= 0.985;
      p.vy = p.vy * 0.985 + 0.32; // gravidade
      p.x += p.vx;
      p.y += p.vy;
      p.rotation += p.rotSpeed;

      if (p.y > h + 30) {
        confettiParticles.splice(i, 1);
        continue;
      }

      if (p.y > h * 0.78) {
        p.alpha = Math.max(0, 1 - (p.y - h * 0.78) / (h * 0.25));
      }

      ctx.save();
      ctx.globalAlpha = p.alpha;
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rotation);
      ctx.fillStyle = p.color;

      if (p.shape === 'rect') {
        ctx.fillRect(-p.size / 2, -p.size * 0.3, p.size, p.size * 0.6);
      } else {
        ctx.beginPath();
        ctx.arc(0, 0, p.size * 0.38, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
    }

    if (confettiParticles.length > 0) {
      requestAnimationFrame(stepConfetti);
    } else {
      confettiAnimating = false;
      ctx.clearRect(0, 0, w, h);
    }
  }

  // Desenho da Roleta em Canvas High-DPI
  function drawWheel(rotationRad) {
    const rect = wheelCanvas.getBoundingClientRect();
    const size = Math.max(rect.width || 400, 260);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    if (wheelCanvas.width !== Math.floor(size * dpr)) {
      wheelCanvas.width = Math.floor(size * dpr);
      wheelCanvas.height = Math.floor(size * dpr);
    }

    const ctx = wheelCanvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const cx = size / 2;
    const cy = size / 2;
    const radius = size / 2 - 6;
    const sliceAngle = (2 * Math.PI) / PARTICIPANTS.length;

    ctx.clearRect(0, 0, size, size);

    PARTICIPANTS.forEach((p, idx) => {
      const start = rotationRad + idx * sliceAngle;
      const end = start + sliceAngle;

      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, radius, start, end);
      ctx.closePath();
      ctx.fillStyle = p.color;
      ctx.fill();

      ctx.lineWidth = 2.5;
      ctx.strokeStyle = '#0d0b14';
      ctx.stroke();

      // Texto da fatia
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(start + sliceAngle / 2);
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = p.textColor;
      const fontSize = Math.max(13, Math.round(size * 0.044));
      ctx.font = `800 ${fontSize}px Outfit, sans-serif`;
      ctx.shadowColor = 'rgba(0, 0, 0, 0.25)';
      ctx.shadowBlur = 3;
      ctx.fillText(p.name, radius - 18, 0);
      ctx.restore();
    });

    // Borda interna dourada
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(255, 248, 214, 0.75)';
    ctx.stroke();
  }

  function renderParticipants() {
    participantsGrid.innerHTML = '';
    const drawnSet = new Set(state.drawn);

    PARTICIPANTS.forEach((p) => {
      const alreadyDrawn = drawnSet.has(p.id);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'cria-card';
      btn.style.setProperty('--card-accent', p.color);
      btn.disabled = alreadyDrawn;
      btn.setAttribute('role', 'listitem');

      const initials = p.name
        .split(' ')
        .map((part) => part[0])
        .slice(0, 2)
        .join('')
        .toUpperCase();

      btn.innerHTML = `
        <span class="cria-avatar">${initials}</span>
        <span class="cria-info">
          <span class="cria-card-name">${p.name}</span>
          <span class="cria-card-status">${alreadyDrawn ? 'Já tirou ✓' : 'Falta tirar'}</span>
        </span>
        <span class="cria-arrow" aria-hidden="true">${alreadyDrawn ? '🔒' : '→'}</span>
      `;

      if (!alreadyDrawn) {
        btn.addEventListener('click', () => selectParticipant(p));
      }

      participantsGrid.appendChild(btn);
    });

    const total = PARTICIPANTS.length;
    const count = state.drawn.length;
    const missing = PARTICIPANTS.filter((p) => !drawnSet.has(p.id));
    progressText.textContent = `Já tiraram: ${count} • Faltam: ${missing.length}`;
    if (remainingSummaryEl) {
      remainingSummaryEl.textContent =
        missing.length > 0
          ? `Faltam tirar: ${missing.map((p) => p.name).join(', ')}`
          : 'Todos os crias já tiraram!';
    }
    allDoneBanner.hidden = count < total;
  }

  function selectParticipant(participant) {
    currentUser = participant;
    currentUserNameEl.textContent = participant.name;
    spinGreetingNameEl.textContent = participant.name;
    stepSelect.hidden = true;
    stepSpin.hidden = false;
    drawWheel(wheelRotation);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function returnToSelection() {
    if (isSpinning) return;
    currentUser = null;
    stepSpin.hidden = true;
    stepSelect.hidden = false;
    renderParticipants();
    syncStateFromServer();
  }

  async function spinWheel() {
    if (isSpinning || !currentUser) return;

    isSpinning = true;
    spinBtn.disabled = true;
    hubSpinBtn.disabled = true;
    changeUserBtn.disabled = true;

    let targetId = null;
    if (useServerApi) {
      try {
        const res = await apiRequest('/api/spin', {
          method: 'POST',
          body: JSON.stringify({ id: currentUser.id }),
        });
        targetId = res.targetId;
        if (Array.isArray(res.drawn)) {
          state.drawn = res.drawn;
        }
      } catch (err) {
        isSpinning = false;
        spinBtn.disabled = false;
        hubSpinBtn.disabled = false;
        changeUserBtn.disabled = false;
        if (err.status === 409 && Array.isArray(err.data?.drawn)) {
          state.drawn = err.data.drawn;
          window.alert('Esse cria já tirou o amigo secreto!');
          returnToSelection();
        } else {
          window.alert('Não foi possível conectar ao servidor. Tente novamente.');
        }
        return;
      }
    } else {
      targetId = state.pairings[currentUser.id];
    }

    const targetIndex = PARTICIPANTS.findIndex((p) => p.id === targetId);
    const targetParticipant = PARTICIPANTS[targetIndex];
    if (!targetParticipant) {
      isSpinning = false;
      spinBtn.disabled = false;
      hubSpinBtn.disabled = false;
      changeUserBtn.disabled = false;
      return;
    }

    wheelRing.classList.add('is-spinning');

    const sliceAngle = (2 * Math.PI) / PARTICIPANTS.length;
    const jitter = (Math.random() - 0.5) * 0.56; // cai sempre dentro da fatia escolhida
    const desiredMod =
      (((-Math.PI / 2 - (targetIndex + 0.5 + jitter) * sliceAngle) % (2 * Math.PI)) +
        2 * Math.PI) %
      (2 * Math.PI);
    const currentMod = ((wheelRotation % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
    const delta = (desiredMod - currentMod + 2 * Math.PI) % (2 * Math.PI);
    const extraSpins = (5 + Math.floor(Math.random() * 3)) * 2 * Math.PI;

    const startRotation = wheelRotation;
    const endRotation = startRotation + extraSpins + delta;
    const duration = 4800;
    const startTime = performance.now();
    let lastTickIndex = Math.floor((startRotation + Math.PI / 2) / sliceAngle);

    function animate(now) {
      const elapsed = now - startTime;
      const t = Math.min(elapsed / duration, 1);
      const eased = 1 - Math.pow(1 - t, 4); // ease-out quártico suave

      wheelRotation = startRotation + (endRotation - startRotation) * eased;
      drawWheel(wheelRotation);

      const currentTickIndex = Math.floor((wheelRotation + Math.PI / 2) / sliceAngle);
      if (currentTickIndex !== lastTickIndex) {
        lastTickIndex = currentTickIndex;
        playTick();
      }

      if (t < 1) {
        requestAnimationFrame(animate);
      } else {
        isSpinning = false;
        wheelRing.classList.remove('is-spinning');
        spinBtn.disabled = false;
        hubSpinBtn.disabled = false;
        changeUserBtn.disabled = false;
        showRevealModal(targetParticipant);
      }
    }

    requestAnimationFrame(animate);
  }

  function showRevealModal(target) {
    revealNameEl.textContent = target.name;
    revealPhraseEl.textContent = target.phrase;
    revealModal.hidden = false;
    playWinFanfare();
    triggerConfettiCelebration();
  }

  async function confirmReveal() {
    if (currentUser) {
      if (useServerApi) {
        try {
          const res = await apiRequest('/api/confirm', {
            method: 'POST',
            body: JSON.stringify({ id: currentUser.id }),
          });
          if (Array.isArray(res.drawn)) {
            state.drawn = res.drawn;
          }
        } catch {
          if (!state.drawn.includes(currentUser.id)) {
            state.drawn.push(currentUser.id);
          }
        }
      } else if (!state.drawn.includes(currentUser.id)) {
        state.drawn.push(currentUser.id);
        saveState(state);
      }
    }
    revealModal.hidden = true;
    returnToSelection();
  }

  async function resetDraw() {
    const shouldAsk = state.drawn.length > 0 && state.drawn.length < PARTICIPANTS.length;
    if (shouldAsk && !window.confirm('Tem certeza que quer reiniciar o sorteio todo do zero?')) {
      return;
    }

    if (useServerApi) {
      try {
        const res = await apiRequest('/api/reset', { method: 'POST' });
        state = {
          pairings: null,
          drawn: Array.isArray(res.drawn) ? res.drawn : [],
        };
      } catch {
        window.alert('Erro ao reiniciar o sorteio no servidor.');
        return;
      }
    } else {
      state = {
        pairings: { ...FIXED_PAIRINGS },
        drawn: [],
      };
      saveState(state);
    }

    revealModal.hidden = true;
    isSpinning = false;
    spinBtn.disabled = false;
    hubSpinBtn.disabled = false;
    changeUserBtn.disabled = false;
    wheelRing.classList.remove('is-spinning');
    returnToSelection();
  }

  function toggleMute() {
    isMuted = !isMuted;
    muteBtn.textContent = isMuted ? '🔇 Mudo' : '🔊 Som';
    muteBtn.title = isMuted ? 'Som desligado' : 'Som ligado';
  }

  // Event listeners
  changeUserBtn.addEventListener('click', returnToSelection);
  spinBtn.addEventListener('click', spinWheel);
  hubSpinBtn.addEventListener('click', spinWheel);
  confirmBtn.addEventListener('click', confirmReveal);
  muteBtn.addEventListener('click', toggleMute);
  resetBtn.addEventListener('click', resetDraw);
  restartAllBtn.addEventListener('click', resetDraw);

  window.addEventListener('resize', () => {
    resizeConfettiCanvas();
    if (!stepSpin.hidden) {
      drawWheel(wheelRotation);
    }
  });

  // Inicialização
  resizeConfettiCanvas();
  renderParticipants();
  detectServerApi();
})();
