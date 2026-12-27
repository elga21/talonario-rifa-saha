/**
 * Configuración del Talonario Digital SAHA
 * ---------------------------------------------------------
 * 1. Pega aquí la URL de tu aplicación web de Google Apps Script
 *    (cuando despliegues Code.gs como "Aplicación web").
 * 2. Ajusta TICKET_PRICE al valor real de cada boleta.
 */
const CONFIG = {
  APPS_SCRIPT_URL: 'https://script.google.com/macros/s/AKfycbwH-JDUfOL-s3iSxobfenh3BPcxL-poebZjJjYuKnXe1qPbns11OBlDqKkt-fm0xFoP/exec', // Ej: 'https://script.google.com/macros/s/AKfycb.../exec'
  TICKET_PRICE: 7000, // Valor por boleta en COP
  BRE_B_KEY: '1140867869',
  WHATSAPP_NUMBER: '573046066330',
  PRODUCT_NAME: 'Reloj Inteligente HAVIT M9078'
};

const STORAGE_DEMO_KEY = 'saha_rifa_demo_v1';

const state = {
  numbers: [], // [{ numero: '00', estado: 'Disponible'|'Apartado'|'Pagado', nombre, telefono }]
  selected: new Set(),
  adminPin: '',
  adminFilter: 'Apartado',
  isDemoMode: !CONFIG.APPS_SCRIPT_URL
};

// --- Utilidades ---
function formatCOP(amount) {
  return '$' + Number(amount || 0).toLocaleString('es-CO') + ' COP';
}

function showToast(message) {
  const toast = document.getElementById('toast');
  toast.textContent = message;
  toast.classList.remove('hidden');
  clearTimeout(showToast._timer);
  showToast._timer = setTimeout(() => toast.classList.add('hidden'), 3200);
}

function handleImgError(img) {
  const parent = img.parentElement;
  if (!parent) return;
  img.style.display = 'none';
  if (!parent.querySelector('.media-fallback')) {
    const fallback = document.createElement('div');
    fallback.className = 'media-fallback';
    fallback.innerHTML = '<span>🖼️</span><p>Coloca <code>' + img.getAttribute('src') + '</code> en la raíz del proyecto.</p>';
    parent.appendChild(fallback);
  }
}
window.handleImgError = handleImgError;

// --- Datos Demo (si aún no hay URL de Apps Script) ---
function getDemoNumbers() {
  const saved = localStorage.getItem(STORAGE_DEMO_KEY);
  if (saved) {
    try {
      return JSON.parse(saved);
    } catch (_) {}
  }
  const initial = Array.from({ length: 100 }, (_, i) => ({
    numero: String(i).padStart(2, '0'),
    estado: 'Disponible',
    nombre: '',
    telefono: ''
  }));
  localStorage.setItem(STORAGE_DEMO_KEY, JSON.stringify(initial));
  return initial;
}

function saveDemoNumbers(list) {
  localStorage.setItem(STORAGE_DEMO_KEY, JSON.stringify(list));
}

// --- Comunicación con Backend (Google Apps Script) ---
async function apiGetNumbers(pin = '') {
  if (state.isDemoMode) {
    return { ok: true, numbers: getDemoNumbers() };
  }
  const url = new URL(CONFIG.APPS_SCRIPT_URL);
  url.searchParams.set('action', 'list');
  if (pin) url.searchParams.set('pin', pin);

  const res = await fetch(url.toString(), { method: 'GET' });
  if (!res.ok) throw new Error('No se pudo conectar con Google Sheets.');
  return res.json();
}

async function apiPost(payload) {
  if (state.isDemoMode) {
    return handleDemoPost(payload);
  }
  // Usamos text/plain para evitar preflight CORS con Google Apps Script
  const res = await fetch(CONFIG.APPS_SCRIPT_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify(payload)
  });
  if (!res.ok) throw new Error('Error en la comunicación con Google Sheets.');
  return res.json();
}

function handleDemoPost(payload) {
  const list = getDemoNumbers();
  if (payload.action === 'reserve') {
    const conflicts = payload.numbers.filter((n) => {
      const item = list[parseInt(n, 10)];
      return !item || item.estado !== 'Disponible';
    });
    if (conflicts.length) {
      return {
        ok: false,
        code: 'CONFLICT',
        conflicts,
        error: 'Los siguientes números ya fueron apartados o pagados: ' + conflicts.join(', ')
      };
    }
    payload.numbers.forEach((n) => {
      const item = list[parseInt(n, 10)];
      item.estado = 'Apartado';
      item.nombre = payload.nombre;
      item.telefono = payload.telefono;
    });
    saveDemoNumbers(list);
    return { ok: true, reserved: payload.numbers };
  }

  if (payload.pin !== '1119') {
    return { ok: false, error: 'PIN incorrecto.' };
  }

  const targets = Array.isArray(payload.numbers) ? payload.numbers : [payload.numero];
  targets.forEach((n) => {
    const item = list[parseInt(n, 10)];
    if (!item) return;
    if (payload.action === 'confirmPayment') {
      item.estado = 'Pagado';
    } else if (payload.action === 'releaseNumber') {
      item.estado = 'Disponible';
      item.nombre = '';
      item.telefono = '';
    }
  });
  saveDemoNumbers(list);
  return { ok: true };
}

// --- Renderizado del Talonario ---
async function loadBoard(showFeedback = false) {
  try {
    const data = await apiGetNumbers(state.adminPin);
    if (!data.ok) throw new Error(data.error || 'Error cargando números');
    state.numbers = data.numbers;

    // Limpiar de la selección cualquier número que ya haya sido tomado por otro usuario
    for (const num of Array.from(state.selected)) {
      const found = state.numbers.find((x) => x.numero === num);
      if (!found || found.estado !== 'Disponible') {
        state.selected.delete(num);
      }
    }

    renderBoard();
    renderSelectionBar();
    if (state.adminPin) renderAdminTable();
    if (showFeedback) showToast('Disponibilidad actualizada.');
  } catch (err) {
    showToast('⚠️ ' + err.message);
  }
}

function renderBoard() {
  const grid = document.getElementById('numbersGrid');
  grid.innerHTML = '';

  let available = 0;
  let reserved = 0;
  let paid = 0;

  state.numbers.forEach((item) => {
    const btn = document.createElement('button');
    btn.type = 'button';

    const status = item.estado || 'Disponible';
    const isSelected = state.selected.has(item.numero);

    if (status === 'Disponible') {
      available++;
      btn.className = 'num-tile available' + (isSelected ? ' selected' : '');
      btn.innerHTML = `<span>${item.numero}</span>${isSelected ? '<small>Elegido</small>' : ''}`;
      btn.addEventListener('click', () => toggleNumber(item.numero));
    } else if (status === 'Apartado') {
      reserved++;
      btn.className = 'num-tile reserved';
      btn.disabled = true;
      btn.title = `Número ${item.numero} apartado`;
      btn.innerHTML = `<span>${item.numero}</span><small>Apartado</small>`;
    } else {
      paid++;
      btn.className = 'num-tile paid';
      btn.disabled = true;
      btn.title = `Número ${item.numero} pagado`;
      btn.innerHTML = `<span>${item.numero}</span><small>Pagado</small>`;
    }

    grid.appendChild(btn);
  });

  document.getElementById('countAvailable').textContent = available;
  document.getElementById('countReserved').textContent = reserved;
  document.getElementById('countPaid').textContent = paid;
}

function toggleNumber(numero) {
  const found = state.numbers.find((x) => x.numero === numero);
  if (!found || found.estado !== 'Disponible') return;

  if (state.selected.has(numero)) {
    state.selected.delete(numero);
  } else {
    state.selected.add(numero);
  }
  renderBoard();
  renderSelectionBar();
}

function renderSelectionBar() {
  const bar = document.getElementById('selectionBar');
  const count = state.selected.size;

  if (count === 0) {
    bar.classList.add('hidden');
    return;
  }

  bar.classList.remove('hidden');
  const sorted = Array.from(state.selected).sort();
  document.getElementById('selectedCount').textContent = count;
  document.getElementById('selectedTotal').textContent = formatCOP(count * CONFIG.TICKET_PRICE);

  const pills = document.getElementById('selectedPills');
  pills.innerHTML = sorted.map((n) => `<span class="pill-num">${n}</span>`).join('');
}

// --- Modales ---
function openModal(id) {
  document.getElementById(id).classList.remove('hidden');
}

function closeModal(id) {
  document.getElementById(id).classList.add('hidden');
}

// --- Flujo de Reserva -> Pago -> WhatsApp ---
function openFormModal() {
  if (state.selected.size === 0) return;
  const sorted = Array.from(state.selected).sort();
  document.getElementById('formNumbersPreview').textContent = sorted.join(', ');
  document.getElementById('formTotalPreview').textContent = formatCOP(sorted.length * CONFIG.TICKET_PRICE);
  document.getElementById('formError').classList.add('hidden');
  openModal('formModal');
}

async function handleReserveSubmit(e) {
  e.preventDefault();
  const errorBox = document.getElementById('formError');
  const submitBtn = document.getElementById('submitReserveBtn');
  errorBox.classList.add('hidden');

  const nombre = document.getElementById('buyerName').value.trim();
  const telefono = document.getElementById('buyerPhone').value.trim();
  const selectedList = Array.from(state.selected).sort();

  if (!selectedList.length) {
    errorBox.textContent = 'No hay números seleccionados.';
    errorBox.classList.remove('hidden');
    return;
  }

  submitBtn.disabled = true;
  submitBtn.textContent = 'Guardando en Google Sheets...';

  try {
    const res = await apiPost({
      action: 'reserve',
      numbers: selectedList,
      nombre,
      telefono
    });

    if (!res.ok) {
      errorBox.textContent = res.error || 'No se pudo completar la reserva.';
      errorBox.classList.remove('hidden');
      await loadBoard(false);
      return;
    }

    // Reserva exitosa: limpiamos selección, recargamos tablero y mostramos ventana de pago
    state.selected.clear();
    await loadBoard(false);
    closeModal('formModal');
    openPaymentModal({ numbers: selectedList, nombre, telefono });
  } catch (err) {
    errorBox.textContent = 'Error de conexión: ' + err.message;
    errorBox.classList.remove('hidden');
  } finally {
    submitBtn.disabled = false;
    submitBtn.textContent = 'Guardar y ver instrucciones de pago →';
  }
}

function openPaymentModal({ numbers, nombre, telefono }) {
  const total = formatCOP(numbers.length * CONFIG.TICKET_PRICE);
  document.getElementById('payNumbersPreview').textContent = numbers.join(', ');
  document.getElementById('payTotalPreview').textContent = total;
  document.getElementById('brebKeyText').textContent = CONFIG.BRE_B_KEY;

  const waMessage = [
    `¡Hola! Acabo de apartar boleta(s) para la rifa del *${CONFIG.PRODUCT_NAME}*.`,
    `• *Números:* ${numbers.join(', ')}`,
    `• *Nombre:* ${nombre}`,
    `• *Teléfono:* ${telefono}`,
    `• *Total:* ${total}`,
    `• *Llave Bre-B:* ${CONFIG.BRE_B_KEY}`,
    ``,
    `Adjunto mi volante/comprobante de pago para confirmar mis números.`
  ].join('\n');

  const waUrl = `https://wa.me/${CONFIG.WHATSAPP_NUMBER}?text=${encodeURIComponent(waMessage)}`;
  document.getElementById('whatsappConfirmBtn').setAttribute('href', waUrl);

  openModal('paymentModal');
}

// --- Panel de Administrador ---
async function handleAdminLogin(e) {
  e.preventDefault();
  const pinInput = document.getElementById('adminPinInput').value.trim();
  const errBox = document.getElementById('adminLoginError');
  errBox.classList.add('hidden');

  try {
    if (state.isDemoMode) {
      if (pinInput !== '1119') throw new Error('PIN incorrecto.');
    } else {
      const url = new URL(CONFIG.APPS_SCRIPT_URL);
      url.searchParams.set('action', 'verifyAdmin');
      url.searchParams.set('pin', pinInput);
      const res = await fetch(url.toString());
      const data = await res.json();
      if (!data.isAdmin) throw new Error('PIN incorrecto.');
    }

    state.adminPin = pinInput;
    document.getElementById('adminLoginForm').classList.add('hidden');
    document.getElementById('adminPanelContent').classList.remove('hidden');
    await loadBoard(false);
  } catch (err) {
    errBox.textContent = err.message;
    errBox.classList.remove('hidden');
  }
}

function renderAdminTable() {
  const tbody = document.getElementById('adminTableBody');
  const reservedCount = state.numbers.filter((n) => n.estado === 'Apartado').length;
  const paidCount = state.numbers.filter((n) => n.estado === 'Pagado').length;

  document.getElementById('admCountReserved').textContent = reservedCount;
  document.getElementById('admCountPaid').textContent = paidCount;

  const filtered = state.numbers.filter((n) => {
    if (state.adminFilter === 'ALL') return n.estado !== 'Disponible';
    return n.estado === state.adminFilter;
  });

  if (!filtered.length) {
    tbody.innerHTML = `<tr><td colspan="5" style="text-align:center;color:#94a3b8;padding:20px;">No hay números en esta categoría.</td></tr>`;
    return;
  }

  tbody.innerHTML = filtered
    .map((item) => {
      const confirmBtn =
        item.estado === 'Apartado'
          ? `<button type="button" class="btn btn-success btn-sm" onclick="adminAction('confirmPayment', '${item.numero}')">✓ Confirmar Pago</button>`
          : '';
      const releaseBtn = `<button type="button" class="btn btn-danger btn-sm" onclick="adminAction('releaseNumber', '${item.numero}')">Liberar</button>`;

      return `
        <tr>
          <td><strong>${item.numero}</strong></td>
          <td><span class="badge-status badge-${item.estado}">${item.estado}</span></td>
          <td>${item.nombre || '—'}</td>
          <td>${item.telefono || '—'}</td>
          <td class="admin-actions-cell">${confirmBtn}${releaseBtn}</td>
        </tr>
      `;
    })
    .join('');
}

async function adminAction(action, numero) {
  const label = action === 'confirmPayment' ? `confirmar el pago del número ${numero}` : `liberar el número ${numero}`;
  if (!confirm(`¿Seguro que deseas ${label}?`)) return;

  try {
    const res = await apiPost({
      action,
      numero,
      pin: state.adminPin
    });
    if (!res.ok) throw new Error(res.error || 'No se pudo actualizar');
    showToast(action === 'confirmPayment' ? `✅ Número ${numero} confirmado como PAGADO.` : `🔓 Número ${numero} liberado.`);
    await loadBoard(false);
  } catch (err) {
    showToast('⚠️ ' + err.message);
  }
}
window.adminAction = adminAction;

// --- Slider / Presentación Automática Multimedia ---
function initMediaGallery() {
  const slider = document.getElementById('mediaSlider');
  if (!slider) return;

  const slides = Array.from(slider.querySelectorAll('.slide'));
  const dots = Array.from(document.querySelectorAll('.slider-dot'));
  const prevBtn = document.getElementById('sliderPrev');
  const nextBtn = document.getElementById('sliderNext');
  const progressBar = document.getElementById('sliderProgressBar');
  const video = document.getElementById('productVideo');
  const videoFallback = document.getElementById('videoFallback');
  const soundBtn = document.getElementById('videoSoundBtn');

  const IMAGE_DURATION_MS = 2000;
  let current = 0;
  let timer = null;
  let progressAnim = null;
  let isPaused = false;
  let videoHasError = false;
  let soundEnabled = false;

  function updateSoundBtn() {
    if (!soundBtn || !video) return;
    const isVideoSlide = slides[current] && slides[current].dataset.type === 'video' && !videoHasError;
    soundBtn.classList.toggle('hidden', !isVideoSlide);
    soundBtn.textContent = video.muted ? '🔇 Activar sonido' : '🔊 Sonido activo';
  }

  function enableSound() {
    if (!video || videoHasError) return;
    soundEnabled = true;
    video.muted = false;
    video.volume = 1;
    if (slides[current] && slides[current].dataset.type === 'video') {
      video.play().catch(() => {
        video.muted = true;
      });
    }
    updateSoundBtn();
  }

  if (soundBtn && video) {
    soundBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (video.muted) {
        enableSound();
      } else {
        soundEnabled = false;
        video.muted = true;
        updateSoundBtn();
      }
    });
  }

  if (video) {
    video.addEventListener('click', (e) => {
      e.stopPropagation();
      if (video.muted) {
        enableSound();
      } else {
        soundEnabled = false;
        video.muted = true;
        updateSoundBtn();
      }
      if (video.paused) {
        video.play().catch(() => {});
      }
    });
  }
  const unlockAudioOnce = () => {
    soundEnabled = true;
    if (video && !videoHasError) {
      video.muted = false;
      video.volume = 1;
      if (slides[current] && slides[current].dataset.type === 'video') {
        video.play().catch(() => {
          video.muted = true;
          soundEnabled = false;
        });
      }
      updateSoundBtn();
    }
  };
  window.addEventListener('click', unlockAudioOnce, { once: true });
  window.addEventListener('touchend', unlockAudioOnce, { once: true });

  if (video) {
    video.addEventListener('error', () => {
      videoHasError = true;
      video.classList.add('hidden');
      if (videoFallback) videoFallback.classList.remove('hidden');
      if (slides[current].dataset.type === 'video' && !isPaused) {
        startImageTimer(IMAGE_DURATION_MS);
      }
    });

    video.addEventListener('ended', () => {
      if (!isPaused && slides[current].dataset.type === 'video') {
        goToSlide((current + 1) % slides.length);
      }
    });

    video.addEventListener('timeupdate', () => {
      if (slides[current].dataset.type === 'video' && video.duration && isFinite(video.duration)) {
        const pct = Math.min(100, (video.currentTime / video.duration) * 100);
        if (progressBar) progressBar.style.width = pct + '%';
      }
    });
  }

  function startImageTimer(durationMs) {
    clearTimeout(timer);
    if (progressAnim) progressAnim.cancel();

    if (progressBar) {
      progressBar.style.width = '0%';
      progressAnim = progressBar.animate(
        [{ width: '0%' }, { width: '100%' }],
        { duration: durationMs, easing: 'linear', fill: 'forwards' }
      );
    }

    timer = setTimeout(() => {
      if (!isPaused) goToSlide((current + 1) % slides.length);
    }, durationMs);
  }

  function goToSlide(index) {
    clearTimeout(timer);
    if (progressAnim) {
      progressAnim.cancel();
      progressAnim = null;
    }

    slides[current].classList.remove('active');
    if (dots[current]) dots[current].classList.remove('active');

    current = (index + slides.length) % slides.length;

    slides[current].classList.add('active');
    if (dots[current]) dots[current].classList.add('active');

    const activeSlide = slides[current];
    const isVideo = activeSlide.dataset.type === 'video';

    if (isVideo && video && !videoHasError) {
      if (progressBar) progressBar.style.width = '0%';
      video.currentTime = 0;
      video.volume = 1;
      video.muted = !soundEnabled;
      updateSoundBtn();
      const playPromise = video.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(() => {
          video.muted = true;
          soundEnabled = false;
          updateSoundBtn();
          video.play().catch(() => startImageTimer(IMAGE_DURATION_MS));
        });
      }
      return;
    }

    if (video && !videoHasError) {
      video.pause();
    }
    updateSoundBtn();

    startImageTimer(IMAGE_DURATION_MS);
  }

  if (prevBtn) prevBtn.addEventListener('click', () => goToSlide(current - 1));
  if (nextBtn) nextBtn.addEventListener('click', () => goToSlide(current + 1));
  dots.forEach((dot) => {
    dot.addEventListener('click', () => goToSlide(Number(dot.dataset.index)));
  });

  // Solo pausar el temporizador de fotos al pasar el mouse en escritorio (nunca pausar el video)
  slider.addEventListener('mouseenter', () => {
    if (slides[current].dataset.type === 'image') {
      isPaused = true;
      clearTimeout(timer);
      if (progressAnim) progressAnim.pause();
    }
  });

  slider.addEventListener('mouseleave', () => {
    if (isPaused) {
      isPaused = false;
      if (slides[current].dataset.type === 'image') {
        startImageTimer(IMAGE_DURATION_MS);
      }
    }
  });

  goToSlide(0);
}

// --- Inicialización ---
document.addEventListener('DOMContentLoaded', () => {
  if (state.isDemoMode) {
    document.getElementById('demoBanner').classList.remove('hidden');
  }

  document.getElementById('ticketPriceLabel').textContent = formatCOP(CONFIG.TICKET_PRICE);
  initMediaGallery();
  loadBoard(false);

  document.getElementById('refreshBtn').addEventListener('click', () => loadBoard(true));
  document.getElementById('clearSelectionBtn').addEventListener('click', () => {
    state.selected.clear();
    renderBoard();
    renderSelectionBar();
  });
  document.getElementById('continueBtn').addEventListener('click', openFormModal);
  document.getElementById('reserveForm').addEventListener('submit', handleReserveSubmit);

  document.getElementById('copyKeyBtn').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(CONFIG.BRE_B_KEY);
      showToast('📋 Llave Bre-B copiada: ' + CONFIG.BRE_B_KEY);
    } catch (_) {
      showToast('Llave Bre-B: ' + CONFIG.BRE_B_KEY);
    }
  });

  // Admin
  document.getElementById('openAdminBtn').addEventListener('click', () => openModal('adminModal'));
  document.getElementById('adminLoginForm').addEventListener('submit', handleAdminLogin);
  document.getElementById('adminRefreshBtn').addEventListener('click', () => loadBoard(true));

  document.querySelectorAll('.filter-chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      document.querySelectorAll('.filter-chip').forEach((c) => c.classList.remove('active'));
      chip.classList.add('active');
      state.adminFilter = chip.dataset.filter;
      renderAdminTable();
    });
  });

  // Cierre de modales
  document.querySelectorAll('[data-close]').forEach((btn) => {
    btn.addEventListener('click', () => closeModal(btn.dataset.close));
  });
});
