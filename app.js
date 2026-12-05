const STORAGE_KEY = 'neko_task_app_v1';
const LEGACY_STORAGE_KEY = 'evie_tickets_app_v1';
const DEFAULT_AVATAR = 'avatar.png';
const DEFAULT_USER_NAME = 'Neko';
const MAX_AVATAR_BYTES = 1 * 1024 * 1024; // 1 MB
const LONG_PRESS_MS = 450;
const HISTORY_PAGE_SIZE = 10;

const TICKET_ICON_SVG = `<svg class="ticket-icon inline-ticket-icon" viewBox="0 0 24 24" fill="#F5AF88" stroke="#171622" stroke-width="1.8" aria-hidden="true"><path d="M3 9a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v1a2 2 0 0 0 0 4v1a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-1a2 2 0 0 0 0-4V9z"/></svg>`;

const defaultState = {
  userName: DEFAULT_USER_NAME,
  avatarData: '',
  balance: 0,
  weeklyEarned: 0,
  weeklyTarget: 100,
  weekStartDay: 1, // 1 = segunda-feira, 0 = domingo
  activeWeekKey: '',
  activeWeekGoal: 100,
  weeklyHistory: [],
  tasks: [
    { id: 't1', title: 'Organizar espaço', points: 10, repeatable: true, done: false },
    { id: 't2', title: 'Avançar no projeto criativo', points: 25, repeatable: true, done: false }
  ],
  shop: [
    { id: 's1', title: 'Episódio de série / descanso livre', price: 30 },
    { id: 's2', title: 'Lanchinho ou café especial', price: 60 }
  ],
  history: []
};

let state = loadState();
let currentFilter = 'all';
let reorderingState = { type: null, id: null };
let historyVisibleCount = HISTORY_PAGE_SIZE;

function cloneDefaultState() {
  return JSON.parse(JSON.stringify(defaultState));
}

function getCycleStartDate(date = new Date(), weekStartDay = 1) {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const startDay = Number.isInteger(weekStartDay) && weekStartDay >= 0 && weekStartDay <= 6 ? weekStartDay : 1;
  const diff = (d.getDay() - startDay + 7) % 7;
  d.setDate(d.getDate() - diff);
  return d;
}

function formatWeekKey(cycleStartDate) {
  const y = cycleStartDate.getFullYear();
  const m = String(cycleStartDate.getMonth() + 1).padStart(2, '0');
  const day = String(cycleStartDate.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function syncWeeklyCycle(targetState) {
  const startDay = Number.isInteger(Number(targetState.weekStartDay))
    ? Number(targetState.weekStartDay)
    : 1;
  targetState.weekStartDay = startDay;

  if (!Array.isArray(targetState.weeklyHistory)) {
    targetState.weeklyHistory = [];
  }

  const currentStart = getCycleStartDate(new Date(), startDay);
  const currentKey = formatWeekKey(currentStart);

  if (!targetState.activeWeekKey) {
    targetState.activeWeekKey = currentKey;
    targetState.activeWeekGoal = targetState.weeklyTarget;
    return false;
  }

  if (targetState.activeWeekKey !== currentKey) {
    const existingIdx = targetState.weeklyHistory.findIndex(w => w.key === targetState.activeWeekKey);
    const closedEntry = {
      key: targetState.activeWeekKey,
      earned: Number(targetState.weeklyEarned) || 0,
      goal: Number(targetState.activeWeekGoal) || Number(targetState.weeklyTarget) || 100
    };

    if (existingIdx >= 0) {
      targetState.weeklyHistory[existingIdx] = closedEntry;
    } else {
      targetState.weeklyHistory.push(closedEntry);
    }

    targetState.activeWeekKey = currentKey;
    targetState.weeklyEarned = 0;
    targetState.activeWeekGoal = targetState.weeklyTarget;
    return true;
  }

  targetState.activeWeekGoal = targetState.weeklyTarget;
  return false;
}

function loadState() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY) || localStorage.getItem(LEGACY_STORAGE_KEY);
    if (!saved) {
      const fresh = cloneDefaultState();
      syncWeeklyCycle(fresh);
      return fresh;
    }

    const parsed = JSON.parse(saved);
    if (!parsed || typeof parsed !== 'object') {
      const fresh = cloneDefaultState();
      syncWeeklyCycle(fresh);
      return fresh;
    }

    const merged = {
      ...cloneDefaultState(),
      ...parsed,
      tasks: Array.isArray(parsed.tasks) ? parsed.tasks : cloneDefaultState().tasks,
      shop: Array.isArray(parsed.shop) ? parsed.shop : cloneDefaultState().shop,
      history: Array.isArray(parsed.history) ? parsed.history : [],
      weeklyHistory: Array.isArray(parsed.weeklyHistory) ? parsed.weeklyHistory : []
    };

    merged.balance = Number.isFinite(Number(merged.balance)) ? Number(merged.balance) : 0;
    merged.weeklyEarned = Number.isFinite(Number(merged.weeklyEarned)) ? Number(merged.weeklyEarned) : 0;
    merged.weeklyTarget = Number(merged.weeklyTarget) > 0 ? Number(merged.weeklyTarget) : 100;
    merged.weekStartDay = Number.isInteger(Number(merged.weekStartDay)) && Number(merged.weekStartDay) >= 0 && Number(merged.weekStartDay) <= 6
      ? Number(merged.weekStartDay)
      : 1;
    merged.activeWeekGoal = Number(merged.activeWeekGoal) > 0 ? Number(merged.activeWeekGoal) : merged.weeklyTarget;

    if (!merged.userName || !String(merged.userName).trim()) {
      merged.userName = DEFAULT_USER_NAME;
    }

    syncWeeklyCycle(merged);
    return merged;
  } catch (e) {
    const fresh = cloneDefaultState();
    syncWeeklyCycle(fresh);
    return fresh;
  }
}

function saveState() {
  syncWeeklyCycle(state);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (e) {
    showToast('Não foi possível salvar no armazenamento local');
  }
  renderAll();
}

function showToast(msg) {
  const toast = document.getElementById('toast');
  if (!toast) return;
  toast.textContent = msg;
  toast.classList.add('show');
  clearTimeout(showToast._timer);
  showToast._timer = setTimeout(() => toast.classList.remove('show'), 2200);
}

function askConfirm(message, title = 'Confirmar') {
  return new Promise(resolve => {
    const modal = document.getElementById('confirm-modal');
    const titleEl = document.getElementById('confirm-title');
    const msgEl = document.getElementById('confirm-message');
    const yesBtn = document.getElementById('confirm-yes-btn');
    const noBtn = document.getElementById('confirm-no-btn');

    if (!modal || !yesBtn || !noBtn) {
      resolve(window.confirm(message));
      return;
    }

    if (titleEl) titleEl.textContent = title;
    if (msgEl) msgEl.textContent = message;
    modal.classList.add('open');

    function cleanup(result) {
      modal.classList.remove('open');
      yesBtn.removeEventListener('click', onYes);
      noBtn.removeEventListener('click', onNo);
      resolve(result);
    }

    function onYes() { cleanup(true); }
    function onNo() { cleanup(false); }

    yesBtn.addEventListener('click', onYes);
    noBtn.addEventListener('click', onNo);
  });
}

function formatDate() {
  const now = new Date();
  return now.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }) +
    ' às ' + now.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
}

function clearReorderMode() {
  if (reorderingState.type || reorderingState.id) {
    reorderingState = { type: null, id: null };
    renderTasks();
    renderShop();
  }
}

function canRevertHistoryEntry(entry) {
  if (!entry || entry.type !== 'earn') return false;
  if (entry.kind === 'task') return true;
  if (!entry.kind) {
    return state.tasks.some(t => t.title === entry.title);
  }
  return false;
}

function bindEvents() {
  document.addEventListener('pointerdown', (e) => {
    if (!reorderingState.id) return;
    if (e.target.closest('.task-card.is-reordering') || e.target.closest('.shop-card.is-reordering')) {
      return;
    }
    clearReorderMode();
  });

  document.querySelectorAll('.nav-item').forEach(btn => {
    btn.addEventListener('click', () => {
      clearReorderMode();
      const targetId = btn.dataset.target;
      const targetView = document.getElementById(targetId);
      if (!targetView) return;

      document.querySelectorAll('.nav-item').forEach(b => b.classList.remove('active'));
      document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
      btn.classList.add('active');
      targetView.classList.add('active');

      if (targetId === 'view-history') {
        historyVisibleCount = HISTORY_PAGE_SIZE;
        renderHistory();
        scrollWeeklyChartToCurrent();
      }
    });
  });

  document.querySelectorAll('.filter-chip').forEach(chip => {
    chip.addEventListener('click', () => {
      clearReorderMode();
      document.querySelectorAll('.filter-chip').forEach(c => c.classList.remove('active'));
      chip.classList.add('active');
      currentFilter = chip.dataset.filter;
      renderTasks();
    });
  });

  const taskModal = document.getElementById('task-modal');
  const openTaskBtn = document.getElementById('open-task-modal');
  const quickAddBtn = document.getElementById('btn-quick-add');
  const closeTaskBtn = document.getElementById('close-task-modal');
  const saveTaskBtn = document.getElementById('save-task-btn');

  if (openTaskBtn && taskModal) {
    openTaskBtn.addEventListener('click', () => {
      document.getElementById('task-modal-title').textContent = 'Nova tarefa';
      document.getElementById('task-id').value = '';
      document.getElementById('task-title').value = '';
      document.getElementById('task-points').value = '';
      document.getElementById('task-repeatable').checked = true;
      taskModal.classList.add('open');
    });
  }

  if (quickAddBtn && openTaskBtn) {
    quickAddBtn.addEventListener('click', () => openTaskBtn.click());
  }

  if (closeTaskBtn && taskModal) {
    closeTaskBtn.addEventListener('click', () => taskModal.classList.remove('open'));
  }

  if (saveTaskBtn && taskModal) {
    saveTaskBtn.addEventListener('click', () => {
      const id = document.getElementById('task-id').value;
      const title = document.getElementById('task-title').value.trim();
      const points = parseInt(document.getElementById('task-points').value, 10);
      const repeatable = document.getElementById('task-repeatable').checked;

      if (!title) {
        showToast('Coloque um nome para a tarefa');
        return;
      }
      if (!points || points <= 0) {
        showToast('Atribua uma quantidade válida de tickets');
        return;
      }

      if (id) {
        const existing = state.tasks.find(t => t.id === id);
        if (existing) {
          existing.title = title;
          existing.points = points;
          existing.repeatable = repeatable;
        }
      } else {
        state.tasks.unshift({
          id: 't_' + Date.now(),
          title,
          points,
          repeatable,
          done: false
        });
      }

      taskModal.classList.remove('open');
      saveState();
      showToast('Tarefa salva!');
    });
  }

  const shopModal = document.getElementById('shop-modal');
  const openShopBtn = document.getElementById('open-shop-modal');
  const closeShopBtn = document.getElementById('close-shop-modal');
  const saveShopBtn = document.getElementById('save-shop-btn');

  if (openShopBtn && shopModal) {
    openShopBtn.addEventListener('click', () => {
      document.getElementById('shop-modal-title').textContent = 'Novo item na lojinha';
      document.getElementById('shop-id').value = '';
      document.getElementById('shop-title').value = '';
      document.getElementById('shop-price').value = '';
      shopModal.classList.add('open');
    });
  }

  if (closeShopBtn && shopModal) {
    closeShopBtn.addEventListener('click', () => shopModal.classList.remove('open'));
  }

  if (saveShopBtn && shopModal) {
    saveShopBtn.addEventListener('click', () => {
      const id = document.getElementById('shop-id').value;
      const title = document.getElementById('shop-title').value.trim();
      const price = parseInt(document.getElementById('shop-price').value, 10);

      if (!title) {
        showToast('Coloque o nome do item');
        return;
      }
      if (!price || price <= 0) {
        showToast('Coloque um preço em tickets maior que 0');
        return;
      }

      if (id) {
        const existing = state.shop.find(s => s.id === id);
        if (existing) {
          existing.title = title;
          existing.price = price;
        }
      } else {
        state.shop.unshift({
          id: 's_' + Date.now(),
          title,
          price
        });
      }

      shopModal.classList.remove('open');
      saveState();
      showToast('Item salvo na lojinha!');
    });
  }

  const clearHistoryBtn = document.getElementById('clear-history-btn');
  if (clearHistoryBtn) {
    clearHistoryBtn.addEventListener('click', async () => {
      const ok = await askConfirm('Apagar todo o histórico de movimentações? (Seu saldo atual não muda)', 'Limpar histórico');
      if (!ok) return;
      state.history = [];
      historyVisibleCount = HISTORY_PAGE_SIZE;
      saveState();
      showToast('Histórico limpo');
    });
  }

  const avatarInput = document.getElementById('import-avatar-input');
  if (avatarInput) {
    avatarInput.addEventListener('change', (e) => {
      const file = e.target.files[0];
      if (!file) return;

      if (!file.type.startsWith('image/')) {
        showToast('Escolha um arquivo de imagem válido');
        e.target.value = '';
        return;
      }

      if (file.size > MAX_AVATAR_BYTES) {
        showToast('Imagem maior que o limite de 1 MB');
        e.target.value = '';
        return;
      }

      const reader = new FileReader();
      reader.onload = (ev) => {
        state.avatarData = ev.target.result;
        saveState();
        showToast('Avatar atualizado!');
      };
      reader.readAsDataURL(file);
      e.target.value = '';
    });
  }

  const resetAvatarBtn = document.getElementById('reset-avatar-btn');
  if (resetAvatarBtn) {
    resetAvatarBtn.addEventListener('click', async () => {
      const ok = await askConfirm('Voltar o avatar para o padrão do app?', 'Restaurar avatar');
      if (!ok) return;
      state.avatarData = '';
      saveState();
      showToast('Avatar padrão restaurado!');
    });
  }

  const saveUserNameBtn = document.getElementById('save-user-name-btn');
  if (saveUserNameBtn) {
    saveUserNameBtn.addEventListener('click', () => {
      const name = document.getElementById('input-user-name').value.trim();
      state.userName = name || DEFAULT_USER_NAME;
      saveState();
      showToast('Nome atualizado!');
    });
  }

  const saveTargetBtn = document.getElementById('save-target-btn');
  if (saveTargetBtn) {
    saveTargetBtn.addEventListener('click', () => {
      const val = parseInt(document.getElementById('input-weekly-target').value, 10);
      if (!val || val <= 0) {
        showToast('Digite uma meta válida');
        return;
      }
      state.weeklyTarget = val;
      state.activeWeekGoal = val;
      saveState();
      showToast('Meta semanal atualizada!');
    });
  }

  const weekStartSelect = document.getElementById('select-week-start-day');
  if (weekStartSelect) {
    weekStartSelect.addEventListener('change', (e) => {
      const nextDay = parseInt(e.target.value, 10);
      if (!Number.isInteger(nextDay) || nextDay < 0 || nextDay > 6) return;
      state.weekStartDay = nextDay;
      state.activeWeekKey = formatWeekKey(getCycleStartDate(new Date(), nextDay));
      saveState();
      showToast('Dia inicial da semana atualizado!');
    });
  }

  const exportBtn = document.getElementById('export-data-btn');
  if (exportBtn) {
    exportBtn.addEventListener('click', () => {
      const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `backup-neko-task-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      showToast('Backup exportado!');
    });
  }

  const importInput = document.getElementById('import-data-input');
  if (importInput) {
    importInput.addEventListener('change', (e) => {
      const file = e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = (ev) => {
        try {
          const imported = JSON.parse(ev.target.result);
          state = { ...cloneDefaultState(), ...imported };
          if (!state.userName || !String(state.userName).trim()) {
            state.userName = DEFAULT_USER_NAME;
          }
          syncWeeklyCycle(state);
          saveState();
          showToast('Backup restaurado com sucesso!');
        } catch (err) {
          showToast('Arquivo de backup inválido');
        }
      };
      reader.readAsText(file);
      e.target.value = '';
    });
  }
}

function attachLongPress(el, type, id) {
  let timer = null;
  let startX = 0;
  let startY = 0;

  const cancel = () => {
    if (timer) {
      clearTimeout(timer);
      timer = null;
    }
  };

  el.addEventListener('pointerdown', (e) => {
    if (e.target.closest('button')) return;
    startX = e.clientX;
    startY = e.clientY;
    cancel();

    timer = setTimeout(() => {
      reorderingState = { type, id };
      if (type === 'task') {
        renderTasks();
      } else if (type === 'shop') {
        renderShop();
      }
      showToast('Modo reordenar ativo');
    }, LONG_PRESS_MS);
  });

  el.addEventListener('pointermove', (e) => {
    if (!timer) return;
    if (Math.abs(e.clientX - startX) > 10 || Math.abs(e.clientY - startY) > 10) {
      cancel();
    }
  });

  el.addEventListener('pointerup', cancel);
  el.addEventListener('pointercancel', cancel);
}

window.moveCard = function(type, id, direction) {
  const list = type === 'task' ? state.tasks : state.shop;
  const idx = list.findIndex(item => item.id === id);
  if (idx < 0) return;

  const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
  if (targetIdx < 0 || targetIdx >= list.length) return;

  const [moved] = list.splice(idx, 1);
  list.splice(targetIdx, 0, moved);
  saveState();
};

function renderProfile() {
  const headerNameEl = document.getElementById('header-user-name');
  const inputNameEl = document.getElementById('input-user-name');
  const mascotImgEl = document.getElementById('mascot-img');
  const maxSizeLabelEl = document.getElementById('avatar-max-size-label');
  const activeName = (state.userName && String(state.userName).trim()) || DEFAULT_USER_NAME;

  if (maxSizeLabelEl) {
    maxSizeLabelEl.textContent = `${Math.round(MAX_AVATAR_BYTES / (1024 * 1024))} MB`;
  }

  if (headerNameEl) {
    headerNameEl.textContent = activeName;
  }

  if (inputNameEl && document.activeElement !== inputNameEl) {
    inputNameEl.value = activeName;
  }

  if (mascotImgEl) {
    mascotImgEl.src = state.avatarData || DEFAULT_AVATAR;
  }
}

function renderAll() {
  renderProfile();

  const balanceEl = document.getElementById('wallet-balance');
  const earnedEl = document.getElementById('weekly-earned');
  const targetEl = document.getElementById('weekly-target');
  const inputTargetEl = document.getElementById('input-weekly-target');
  const weekStartSelect = document.getElementById('select-week-start-day');
  const progressEl = document.getElementById('weekly-progress-bar');

  if (balanceEl) balanceEl.textContent = state.balance;
  if (earnedEl) earnedEl.textContent = state.weeklyEarned;
  if (targetEl) targetEl.textContent = state.weeklyTarget;

  if (inputTargetEl && document.activeElement !== inputTargetEl) {
    inputTargetEl.value = state.weeklyTarget;
  }

  if (weekStartSelect && document.activeElement !== weekStartSelect) {
    weekStartSelect.value = String(state.weekStartDay);
  }

  if (progressEl) {
    const pct = Math.min(100, Math.round((state.weeklyEarned / Math.max(1, state.weeklyTarget)) * 100));
    progressEl.style.width = pct + '%';
  }

  renderTasks();
  renderShop();
  renderWeeklyChart();
  renderHistory();
}

function renderTasks() {
  const list = document.getElementById('tasks-list');
  if (!list) return;
  list.innerHTML = '';

  const filtered = state.tasks.filter(t => {
    if (currentFilter === 'pending') return !t.done;
    if (currentFilter === 'done') return t.done;
    return !t.done;
  });

  if (filtered.length === 0) {
    list.innerHTML = '<div class="empty-state">Nenhuma tarefa por aqui ainda.</div>';
    return;
  }

  filtered.forEach(task => {
    const isReordering = reorderingState.type === 'task' && reorderingState.id === task.id;
    const card = document.createElement('div');
    card.className = 'task-card' + (task.done ? ' is-done' : '') + (isReordering ? ' is-reordering' : '');

    const completeBtnLabel = task.repeatable
      ? '+ Pronto'
      : (task.done ? '↩ Reabrir' : 'Pronto');

    const completeHandler = (!task.repeatable && task.done)
      ? `reopenTask('${task.id}')`
      : `completeTask('${task.id}')`;

    card.innerHTML = `
      <div class="task-info">
        <div class="task-title">${escapeHtml(task.title)}</div>
        <div class="task-meta">
          <span class="points-badge">${TICKET_ICON_SVG}<span>+${task.points}</span></span>
          <span>${task.repeatable ? 'Recorrente' : 'Única'}</span>
        </div>
      </div>
      <div class="reorder-controls">
        <button type="button" class="reorder-btn" title="Subir" onclick="moveCard('task', '${task.id}', 'up')">↑</button>
        <button type="button" class="reorder-btn" title="Descer" onclick="moveCard('task', '${task.id}', 'down')">↓</button>
      </div>
      <div class="task-actions">
        <button class="mini-btn complete" onclick="${completeHandler}">
          ${completeBtnLabel}
        </button>
        <button class="mini-btn" title="Editar" onclick="editTask('${task.id}')">✎</button>
        <button class="mini-btn" title="Apagar" onclick="deleteTask('${task.id}')">✕</button>
      </div>
    `;

    attachLongPress(card, 'task', task.id);
    list.appendChild(card);
  });
}

function renderShop() {
  const list = document.getElementById('shop-list');
  if (!list) return;
  list.innerHTML = '';

  if (state.shop.length === 0) {
    list.innerHTML = '<div class="empty-state">Sua lojinha está vazia. Cadastre sua primeira recompensa!</div>';
    return;
  }

  state.shop.forEach(item => {
    const canAfford = state.balance >= item.price;
    const isReordering = reorderingState.type === 'shop' && reorderingState.id === item.id;
    const card = document.createElement('div');
    card.className = 'shop-card' + (isReordering ? ' is-reordering' : '');

    card.innerHTML = `
      <div class="shop-row-main">
        <div class="shop-item-title">${escapeHtml(item.title)}</div>
        <div class="shop-row-actions">
          <div class="reorder-controls">
            <button type="button" class="reorder-btn" title="Subir" onclick="moveCard('shop', '${item.id}', 'up')">↑</button>
            <button type="button" class="reorder-btn" title="Descer" onclick="moveCard('shop', '${item.id}', 'down')">↓</button>
          </div>
          <button class="mini-btn" style="width:26px;height:26px;font-size:0.75rem;" title="Editar" onclick="editShopItem('${item.id}')">✎</button>
          <button class="mini-btn" style="width:26px;height:26px;font-size:0.75rem;" title="Apagar" onclick="deleteShopItem('${item.id}')">✕</button>
        </div>
      </div>
      <div class="shop-card-footer">
        <div class="shop-price-pill">${TICKET_ICON_SVG}<span>${item.price}</span></div>
        <button class="pill-btn ${canAfford ? 'peach' : 'outline'} small" onclick="redeemItem('${item.id}')">
          ${canAfford ? 'Resgatar' : `Faltam ${TICKET_ICON_SVG}<span>${item.price - state.balance}</span>`}
        </button>
      </div>
    `;

    attachLongPress(card, 'shop', item.id);
    list.appendChild(card);
  });
}

function scrollWeeklyChartToCurrent() {
  const scroller = document.getElementById('weekly-chart-scroller');
  if (scroller) {
    scroller.scrollLeft = scroller.scrollWidth;
  }
}

function renderWeeklyChart() {
  const barsContainer = document.getElementById('weekly-chart-bars');
  const summaryEl = document.getElementById('weekly-current-label');
  if (!barsContainer) return;

  const pastWeeks = (Array.isArray(state.weeklyHistory) ? state.weeklyHistory : [])
    .filter(w => w.key !== state.activeWeekKey);

  const currentWeek = {
    key: state.activeWeekKey,
    earned: Number(state.weeklyEarned) || 0,
    goal: Number(state.weeklyTarget) || 100,
    isCurrent: true
  };

  const weeks = [
    ...pastWeeks.map(w => ({
      key: w.key,
      earned: Number(w.earned) || 0,
      goal: Number(w.goal) > 0 ? Number(w.goal) : Number(state.weeklyTarget) || 100,
      isCurrent: false
    })),
    currentWeek
  ];

  const currentIndex = weeks.length; // Week 1, Week 2...
  if (summaryEl) {
    summaryEl.textContent = `Week ${currentIndex}: ${currentWeek.earned}/${currentWeek.goal}`;
  }

  const maxScale = Math.max(
    1,
    ...weeks.map(w => Math.max(Number(w.goal) || 0, Number(w.earned) || 0))
  );

  const maxBarPx = 108;
  barsContainer.innerHTML = '';

  weeks.forEach((week, idx) => {
    const goalHeightPx = Math.max(8, Math.round(((Number(week.goal) || 0) / maxScale) * maxBarPx));
    const earnedRawPx = Math.round(((Number(week.earned) || 0) / maxScale) * maxBarPx);
    const earnedHeightPx = week.earned > 0 ? Math.max(8, earnedRawPx) : 0;
    const isExceeded = week.earned > week.goal;

    const col = document.createElement('div');
    col.className = 'week-bar-column' + (week.isCurrent ? ' is-current' : '');

    col.innerHTML = `
      <div class="week-bar-value">${week.earned}/${week.goal}${isExceeded ? ' ★' : ''}</div>
      <div class="week-bar-stage">
        <div class="week-goal-bar" style="height: ${goalHeightPx}px;"></div>
        <div class="week-earned-bar ${isExceeded ? 'is-exceeded' : ''}" style="height: ${earnedHeightPx}px;"></div>
      </div>
      <div class="week-bar-label">Week ${idx + 1}</div>
    `;

    barsContainer.appendChild(col);
  });

  requestAnimationFrame(scrollWeeklyChartToCurrent);
}

window.loadMoreHistory = function() {
  historyVisibleCount += HISTORY_PAGE_SIZE;
  renderHistory();
};

function renderHistory() {
  const list = document.getElementById('history-list');
  if (!list) return;
  list.innerHTML = '';

  if (state.history.length === 0) {
    list.innerHTML = '<div class="empty-state">Nenhuma movimentação registrada ainda.</div>';
    return;
  }

  const visibleEntries = state.history.slice(0, historyVisibleCount);

  visibleEntries.forEach(entry => {
    const card = document.createElement('div');
    card.className = 'history-card';
    const isPlus = entry.type === 'earn';
    const showRevertBtn = canRevertHistoryEntry(entry);

    card.innerHTML = `
      <div>
        <div class="history-title">${escapeHtml(entry.title)}</div>
        <div class="history-date">${entry.date}</div>
      </div>
      <div class="history-right">
        <div class="history-amount ${isPlus ? 'plus' : 'minus'}">
          ${isPlus ? '+' : '-'}${entry.amount}
        </div>
        ${showRevertBtn
          ? `<button class="mini-btn" style="width:28px;height:28px;font-size:0.82rem;" title="Reverter conclusão" onclick="revertHistoryTask('${entry.id}')">↩</button>`
          : ''
        }
        <button class="mini-btn" style="width:28px;height:28px;font-size:0.75rem;" title="Apagar registro" onclick="deleteHistoryItem('${entry.id}')">✕</button>
      </div>
    `;
    list.appendChild(card);
  });

  if (state.history.length > visibleEntries.length) {
    const remaining = state.history.length - visibleEntries.length;
    const moreWrap = document.createElement('div');
    moreWrap.style.display = 'flex';
    moreWrap.style.justifyContent = 'center';
    moreWrap.style.marginTop = '10px';
    moreWrap.innerHTML = `
      <button type="button" class="pill-btn outline small" onclick="loadMoreHistory()">
        Carregar mais (${remaining} restantes)
      </button>
    `;
    list.appendChild(moreWrap);
  }
}

window.completeTask = function(id) {
  const task = state.tasks.find(t => t.id === id);
  if (!task) return;
  if (!task.repeatable && task.done) {
    showToast('Essa tarefa única já foi concluída!');
    return;
  }

  if (!task.repeatable) {
    task.done = true;
  }

  state.balance += task.points;
  state.weeklyEarned += task.points;
  state.history.unshift({
    id: 'h_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
    type: 'earn',
    kind: 'task',
    taskId: task.id,
    title: task.title,
    amount: task.points,
    date: formatDate()
  });

  saveState();
  showToast(`+${task.points} tickets na carteira!`);
};

window.reopenTask = async function(id) {
  const task = state.tasks.find(t => t.id === id);
  if (!task || !task.done) return;

  const ok = await askConfirm(`Reabrir "${task.title}" e estornar ${task.points} tickets?`, 'Reabrir tarefa');
  if (!ok) return;

  task.done = false;
  state.balance = Math.max(0, state.balance - task.points);
  state.weeklyEarned = Math.max(0, state.weeklyEarned - task.points);

  let histIdx = state.history.findIndex(
    h => h.type === 'earn' && h.kind === 'task' && h.taskId === id
  );

  if (histIdx < 0) {
    histIdx = state.history.findIndex(
      h => h.type === 'earn' && h.title === task.title && Number(h.amount) === Number(task.points)
    );
  }

  if (histIdx >= 0) {
    state.history.splice(histIdx, 1);
  }

  saveState();
  showToast(`Tarefa reaberta (-${task.points} tickets)`);
};

window.revertHistoryTask = async function(historyId) {
  const idx = state.history.findIndex(h => h.id === historyId && h.type === 'earn');
  if (idx < 0) return;

  const entry = state.history[idx];
  const ok = await askConfirm(
    `Reverter "${entry.title}" e remover +${entry.amount} tickets?`,
    'Reverter tarefa'
  );
  if (!ok) return;

  state.balance = Math.max(0, state.balance - entry.amount);
  state.weeklyEarned = Math.max(0, state.weeklyEarned - entry.amount);

  if (entry.taskId) {
    const task = state.tasks.find(t => t.id === entry.taskId);
    if (task && !task.repeatable) {
      task.done = false;
    }
  } else {
    const taskByTitle = state.tasks.find(t => t.title === entry.title && !t.repeatable && t.done);
    if (taskByTitle) {
      taskByTitle.done = false;
    }
  }

  state.history.splice(idx, 1);
  saveState();
  showToast(`Conclusão revertida (-${entry.amount} tickets)`);
};

window.editTask = function(id) {
  const task = state.tasks.find(t => t.id === id);
  if (!task) return;
  document.getElementById('task-modal-title').textContent = 'Editar tarefa';
  document.getElementById('task-id').value = task.id;
  document.getElementById('task-title').value = task.title;
  document.getElementById('task-points').value = task.points;
  document.getElementById('task-repeatable').checked = task.repeatable;
  document.getElementById('task-modal').classList.add('open');
};

window.deleteTask = async function(id) {
  const ok = await askConfirm('Apagar esta tarefa?', 'Apagar tarefa');
  if (!ok) return;
  state.tasks = state.tasks.filter(t => t.id !== id);
  saveState();
  showToast('Tarefa apagada');
};

window.redeemItem = async function(id) {
  const item = state.shop.find(s => s.id === id);
  if (!item) return;

  if (state.balance < item.price) {
    showToast(`Faltam ${item.price - state.balance} tickets!`);
    return;
  }

  const ok = await askConfirm(`Resgatar "${item.title}" por ${item.price} tickets?`, 'Resgatar item');
  if (!ok) return;

  state.balance -= item.price;
  state.history.unshift({
    id: 'h_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
    type: 'spend',
    kind: 'shop',
    title: 'Resgate: ' + item.title,
    amount: item.price,
    date: formatDate()
  });

  saveState();
  showToast('Recompensa resgatada!');
};

window.editShopItem = function(id) {
  const item = state.shop.find(s => s.id === id);
  if (!item) return;
  document.getElementById('shop-modal-title').textContent = 'Editar item';
  document.getElementById('shop-id').value = item.id;
  document.getElementById('shop-title').value = item.title;
  document.getElementById('shop-price').value = item.price;
  document.getElementById('shop-modal').classList.add('open');
};

window.deleteShopItem = async function(id) {
  const ok = await askConfirm('Remover este item da lojinha?', 'Remover item');
  if (!ok) return;
  state.shop = state.shop.filter(s => s.id !== id);
  saveState();
  showToast('Item removido');
};

window.deleteHistoryItem = async function(id) {
  const ok = await askConfirm('Apagar apenas este registro do histórico? (Seu saldo atual não muda)', 'Apagar registro');
  if (!ok) return;
  state.history = state.history.filter(h => h.id !== id);
  saveState();
  showToast('Registro apagado');
};

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

document.addEventListener('DOMContentLoaded', () => {
  try {
    bindEvents();
    renderAll();
  } catch (err) {
    document.body.innerHTML = '<div style="padding:24px;color:#fff;font-family:sans-serif;">Erro ao iniciar: ' + err.message + '</div>';
  }
});