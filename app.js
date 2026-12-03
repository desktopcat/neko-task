const STORAGE_KEY = 'neko_task_app_v1';
const LEGACY_STORAGE_KEY = 'evie_tickets_app_v1';
const DEFAULT_AVATAR = 'avatar.png';
const DEFAULT_USER_NAME = 'Neko';
const MAX_AVATAR_BYTES = 1 * 1024 * 1024; // 1 MB

const TICKET_ICON_SVG = `<svg class="ticket-icon inline-ticket-icon" viewBox="0 0 24 24" fill="#F5AF88" stroke="#171622" stroke-width="1.8" aria-hidden="true"><path d="M3 9a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v1a2 2 0 0 0 0 4v1a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-1a2 2 0 0 0 0-4V9z"/></svg>`;

const defaultState = {
  userName: DEFAULT_USER_NAME,
  avatarData: '',
  balance: 0,
  weeklyEarned: 0,
  weeklyTarget: 100,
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

function cloneDefaultState() {
  return JSON.parse(JSON.stringify(defaultState));
}

function loadState() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY) || localStorage.getItem(LEGACY_STORAGE_KEY);
    if (!saved) return cloneDefaultState();

    const parsed = JSON.parse(saved);
    if (!parsed || typeof parsed !== 'object') return cloneDefaultState();

    const merged = {
      ...cloneDefaultState(),
      ...parsed,
      tasks: Array.isArray(parsed.tasks) ? parsed.tasks : cloneDefaultState().tasks,
      shop: Array.isArray(parsed.shop) ? parsed.shop : cloneDefaultState().shop,
      history: Array.isArray(parsed.history) ? parsed.history : []
    };

    merged.balance = Number.isFinite(Number(merged.balance)) ? Number(merged.balance) : 0;
    merged.weeklyEarned = Number.isFinite(Number(merged.weeklyEarned)) ? Number(merged.weeklyEarned) : 0;
    merged.weeklyTarget = Number(merged.weeklyTarget) > 0 ? Number(merged.weeklyTarget) : 100;

    if (!merged.userName || !String(merged.userName).trim()) {
      merged.userName = DEFAULT_USER_NAME;
    }

    return merged;
  } catch (e) {
    return cloneDefaultState();
  }
}

function saveState() {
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

function bindEvents() {
  document.querySelectorAll('.nav-item').forEach(btn => {
    btn.addEventListener('click', () => {
      const targetId = btn.dataset.target;
      const targetView = document.getElementById(targetId);
      if (!targetView) return;

      document.querySelectorAll('.nav-item').forEach(b => b.classList.remove('active'));
      document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
      btn.classList.add('active');
      targetView.classList.add('active');
    });
  });

  document.querySelectorAll('.filter-chip').forEach(chip => {
    chip.addEventListener('click', () => {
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
      saveState();
      showToast('Meta semanal atualizada!');
    });
  }

  const resetWeekBtn = document.getElementById('reset-week-btn');
  if (resetWeekBtn) {
    resetWeekBtn.addEventListener('click', async () => {
      const ok = await askConfirm('Zerar o contador da meta semanal? (Seu saldo da carteira continua intacto)', 'Nova semana');
      if (!ok) return;
      state.weeklyEarned = 0;
      saveState();
      showToast('Nova semana iniciada!');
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
  const progressEl = document.getElementById('weekly-progress-bar');

  if (balanceEl) balanceEl.textContent = state.balance;
  if (earnedEl) earnedEl.textContent = state.weeklyEarned;
  if (targetEl) targetEl.textContent = state.weeklyTarget;
  if (inputTargetEl && document.activeElement !== inputTargetEl) {
    inputTargetEl.value = state.weeklyTarget;
  }

  if (progressEl) {
    const pct = Math.min(100, Math.round((state.weeklyEarned / Math.max(1, state.weeklyTarget)) * 100));
    progressEl.style.width = pct + '%';
  }

  renderTasks();
  renderShop();
  renderHistory();
}

function renderTasks() {
  const list = document.getElementById('tasks-list');
  if (!list) return;
  list.innerHTML = '';

  const filtered = state.tasks.filter(t => {
    if (currentFilter === 'pending') return !t.done;
    if (currentFilter === 'done') return t.done;
    return true;
  });

  if (filtered.length === 0) {
    list.innerHTML = '<div class="empty-state">Nenhuma tarefa por aqui ainda.</div>';
    return;
  }

  filtered.forEach(task => {
    const card = document.createElement('div');
    card.className = 'task-card' + (task.done ? ' is-done' : '');

    card.innerHTML = `
      <div class="task-info">
        <div class="task-title">${escapeHtml(task.title)}</div>
        <div class="task-meta">
          <span class="points-badge">${TICKET_ICON_SVG}<span>+${task.points}</span></span>
          <span>${task.repeatable ? 'Recorrente' : 'Única'}</span>
        </div>
      </div>
      <div class="task-actions">
        <button class="mini-btn complete" onclick="completeTask('${task.id}')">
          ${task.repeatable ? '+ Pronto' : (task.done ? 'Feito' : 'Pronto')}
        </button>
        <button class="mini-btn" title="Editar" onclick="editTask('${task.id}')">✎</button>
        <button class="mini-btn" title="Apagar" onclick="deleteTask('${task.id}')">✕</button>
      </div>
    `;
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
    const card = document.createElement('div');
    card.className = 'shop-card';

    card.innerHTML = `
      <div class="shop-row-main">
        <div class="shop-item-title">${escapeHtml(item.title)}</div>
        <div class="shop-row-actions">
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
    list.appendChild(card);
  });
}

function renderHistory() {
  const list = document.getElementById('history-list');
  if (!list) return;
  list.innerHTML = '';

  if (state.history.length === 0) {
    list.innerHTML = '<div class="empty-state">Nenhuma movimentação registrada ainda.</div>';
    return;
  }

  state.history.forEach(entry => {
    const card = document.createElement('div');
    card.className = 'history-card';
    const isPlus = entry.type === 'earn';

    card.innerHTML = `
      <div>
        <div class="history-title">${escapeHtml(entry.title)}</div>
        <div class="history-date">${entry.date}</div>
      </div>
      <div class="history-right">
        <div class="history-amount ${isPlus ? 'plus' : 'minus'}">
          ${isPlus ? '+' : '-'}${entry.amount}
        </div>
        <button class="mini-btn" style="width:28px;height:28px;font-size:0.75rem;" title="Apagar registro" onclick="deleteHistoryItem('${entry.id}')">✕</button>
      </div>
    `;
    list.appendChild(card);
  });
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
    title: task.title,
    amount: task.points,
    date: formatDate()
  });

  saveState();
  showToast(`+${task.points} tickets na carteira!`);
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