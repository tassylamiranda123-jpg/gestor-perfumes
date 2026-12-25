/**
 * Main entry point and controller for Essência Gestor PWA.
 */

import {
  createDemoData,
  createEmptyStore,
  exportBackupJSON,
  loadStore,
  parseBackupJSON,
  saveStore,
} from './db.js';
import {
  formatBRL,
  formatDateTimeBR,
  formatInputNumber,
  formatPercent,
  generateId,
  getDefaultDateForMonth,
  getMonthKeyFromDate,
  parseBRLInput,
  parseMonthKey,
} from './format.js';
import {
  renderEstoqueTab,
  renderMonthPickerGrid,
  renderResumoTab,
  renderRifasTab,
  showToast,
} from './ui.js';

const $ = (id) => document.getElementById(id);

const now = new Date();
const viewState = {
  activeTab: 'estoque',
  year: now.getFullYear(),
  monthIndex: now.getMonth(),
  pickerYear: now.getFullYear(),
  statusFilter: 'all',
  searchQuery: '',
  summaryScope: 'month',
};

let store = createEmptyStore();
let pendingConfirmAction = null;
let pendingBackupImport = null;
let deferredInstallPrompt = null;

const TAB_SUBTITLES = {
  estoque: 'Estoque & Vendas',
  rifas: 'Rifas Digitais',
  resumo: 'Resumo & Backup',
};

/* ==========================================================================
   Rendering & Persistence Helpers
   ========================================================================== */

function renderAll() {
  renderEstoqueTab(store, viewState);
  renderRifasTab(store, viewState);
  renderResumoTab(store, viewState);
}

async function persistAndRender() {
  store = await saveStore(store);
  renderAll();
}

function setActiveTab(tabName) {
  viewState.activeTab = tabName;
  $('header-subtitle').textContent = TAB_SUBTITLES[tabName] || 'Gestão de Perfumes';

  document.querySelectorAll('.tab-view').forEach((panel) => {
    const isTarget = panel.id === `tab-${tabName}`;
    panel.hidden = !isTarget;
    panel.classList.toggle('active', isTarget);
  });

  document.querySelectorAll('.bottom-nav .nav-item').forEach((btn) => {
    const isTarget = btn.dataset.tab === tabName;
    btn.classList.toggle('active', isTarget);
    btn.setAttribute('aria-selected', String(isTarget));
  });

  window.scrollTo({ top: 0, behavior: 'instant' });
  renderAll();
}

function shiftMonth(delta) {
  const next = new Date(viewState.year, viewState.monthIndex + delta, 1);
  viewState.year = next.getFullYear();
  viewState.monthIndex = next.getMonth();
  renderAll();
}

/* ==========================================================================
   Bottom Sheet Helpers
   ========================================================================== */

function openSheet(sheetId) {
  const el = $(sheetId);
  if (!el) return;
  el.hidden = false;
  document.body.style.overflow = 'hidden';
}

function closeSheet(sheetId) {
  const el = $(sheetId);
  if (!el) return;
  el.hidden = true;
  const anyOpen = Array.from(document.querySelectorAll('.sheet-backdrop')).some((s) => !s.hidden);
  if (!anyOpen) {
    document.body.style.overflow = '';
  }
}

function openConfirmSheet({ title, message, confirmLabel = 'Confirmar', onConfirm }) {
  $('confirm-sheet-title').textContent = title;
  $('confirm-sheet-message').textContent = message;
  $('btn-confirm-action').textContent = confirmLabel;
  pendingConfirmAction = onConfirm;
  openSheet('confirm-sheet');
}

/* ==========================================================================
   Perfume Form & Actions
   ========================================================================== */

function updatePerfumeLivePreview() {
  const cost = parseBRLInput($('perfume-cost').value);
  const price = parseBRLInput($('perfume-price').value);
  const validCost = Number.isFinite(cost) ? cost : 0;
  const validPrice = Number.isFinite(price) ? price : 0;
  const profit = validPrice - validCost;
  const margin = validPrice > 0 ? (profit / validPrice) * 100 : 0;

  $('perfume-preview-profit').textContent = formatBRL(profit);
  $('perfume-preview-margin').textContent = formatPercent(margin);
  $('perfume-live-calc').classList.toggle('is-loss', profit < 0);
}

function openPerfumeSheet(perfume = null) {
  const form = $('perfume-form');
  form.reset();

  if (perfume) {
    $('perfume-sheet-title').textContent = 'Editar Perfume';
    $('btn-save-perfume').textContent = 'Salvar Alterações';
    $('perfume-id').value = perfume.id;
    $('perfume-name').value = perfume.name;
    $('perfume-brand').value = perfume.brand || '';
    $('perfume-date').value = perfume.date;
    $('perfume-cost').value = formatInputNumber(perfume.cost);
    $('perfume-price').value = formatInputNumber(perfume.price);
    $('status-sold').checked = perfume.status === 'sold';
    $('status-in-stock').checked = perfume.status !== 'sold';
  } else {
    $('perfume-sheet-title').textContent = 'Cadastrar Perfume';
    $('btn-save-perfume').textContent = 'Salvar Perfume';
    $('perfume-id').value = '';
    $('perfume-date').value = getDefaultDateForMonth(viewState.year, viewState.monthIndex);
    $('status-in-stock').checked = true;
  }

  updatePerfumeLivePreview();
  openSheet('perfume-sheet');
  setTimeout(() => $('perfume-name').focus(), 120);
}

async function handlePerfumeSubmit(event) {
  event.preventDefault();

  const id = $('perfume-id').value.trim();
  const name = $('perfume-name').value.trim();
  const brand = $('perfume-brand').value.trim();
  const date = $('perfume-date').value;
  const cost = parseBRLInput($('perfume-cost').value);
  const price = parseBRLInput($('perfume-price').value);
  const status = $('status-sold').checked ? 'sold' : 'in_stock';

  if (!name) {
    showToast('Informe o nome do perfume.', { isError: true });
    $('perfume-name').focus();
    return;
  }
  if (!date) {
    showToast('Informe a data de entrada.', { isError: true });
    $('perfume-date').focus();
    return;
  }
  if (!Number.isFinite(cost) || cost < 0) {
    showToast('Informe um valor de atacado válido.', { isError: true });
    $('perfume-cost').focus();
    return;
  }
  if (!Number.isFinite(price) || price < 0) {
    showToast('Informe um valor de venda válido.', { isError: true });
    $('perfume-price').focus();
    return;
  }

  if (id) {
    const idx = store.perfumes.findIndex((p) => p.id === id);
    if (idx !== -1) {
      const existing = store.perfumes[idx];
      store.perfumes[idx] = {
        ...existing,
        name,
        brand,
        date,
        cost,
        price,
        status,
        soldAt: status === 'sold' ? (existing.soldAt || new Date().toISOString()) : null,
      };
    }
    showToast('Perfume atualizado com sucesso!');
  } else {
    store.perfumes.push({
      id: generateId('perf'),
      name,
      brand,
      date,
      cost,
      price,
      status,
      createdAt: new Date().toISOString(),
      soldAt: status === 'sold' ? new Date().toISOString() : null,
    });
    showToast('Perfume cadastrado no estoque!');
  }

  // Jump to the item's month so user immediately sees it
  const { year, monthIndex } = parseMonthKey(getMonthKeyFromDate(date));
  viewState.year = year;
  viewState.monthIndex = monthIndex;

  closeSheet('perfume-sheet');
  await persistAndRender();
}

async function togglePerfumeSold(perfumeId) {
  const idx = store.perfumes.findIndex((p) => p.id === perfumeId);
  if (idx === -1) return;

  const prevStatus = store.perfumes[idx].status;
  const nextStatus = prevStatus === 'sold' ? 'in_stock' : 'sold';
  store.perfumes[idx] = {
    ...store.perfumes[idx],
    status: nextStatus,
    soldAt: nextStatus === 'sold' ? new Date().toISOString() : null,
  };

  await persistAndRender();

  showToast(
    nextStatus === 'sold' ? 'Perfume marcado como vendido!' : 'Perfume voltou para o estoque.',
    {
      undoLabel: 'Desfazer',
      onUndo: async () => {
        const currentIdx = store.perfumes.findIndex((p) => p.id === perfumeId);
        if (currentIdx !== -1) {
          store.perfumes[currentIdx].status = prevStatus;
          store.perfumes[currentIdx].soldAt = prevStatus === 'sold' ? new Date().toISOString() : null;
          await persistAndRender();
        }
      },
    }
  );
}

function requestDeletePerfume(perfumeId) {
  const target = store.perfumes.find((p) => p.id === perfumeId);
  if (!target) return;

  openConfirmSheet({
    title: 'Excluir perfume?',
    message: `Deseja remover "${target.name}" do seu controle mensal?`,
    confirmLabel: 'Excluir',
    onConfirm: async () => {
      const backupItem = { ...target };
      store.perfumes = store.perfumes.filter((p) => p.id !== perfumeId);
      await persistAndRender();
      showToast('Perfume excluído.', {
        undoLabel: 'Desfazer',
        onUndo: async () => {
          store.perfumes.push(backupItem);
          await persistAndRender();
        },
      });
    },
  });
}

/* ==========================================================================
   Raffle Form & Actions
   ========================================================================== */

function updateRaffleLivePreview() {
  const cost = parseBRLInput($('raffle-cost').value);
  const earned = parseBRLInput($('raffle-earned').value);
  const shipping = parseBRLInput($('raffle-shipping').value);

  const validCost = Number.isFinite(cost) ? cost : 0;
  const validEarned = Number.isFinite(earned) ? earned : 0;
  const validShipping = Number.isFinite(shipping) ? shipping : 0;

  const netProfit = validEarned - validCost - validShipping;
  $('raffle-preview-profit').textContent = formatBRL(netProfit);
  $('raffle-live-calc').classList.toggle('is-loss', netProfit < 0);
}

function openRaffleSheet(raffle = null) {
  const form = $('raffle-form');
  form.reset();

  if (raffle) {
    $('raffle-sheet-title').textContent = 'Editar Rifa Digital';
    $('btn-save-raffle').textContent = 'Salvar Alterações';
    $('raffle-id').value = raffle.id;
    $('raffle-name').value = raffle.name;
    $('raffle-date').value = raffle.date;
    $('raffle-cost').value = formatInputNumber(raffle.cost);
    $('raffle-earned').value = formatInputNumber(raffle.earned);
    $('raffle-shipping').value = formatInputNumber(raffle.shipping);
    $('raffle-notes').value = raffle.notes || '';
  } else {
    $('raffle-sheet-title').textContent = 'Registrar Rifa Digital';
    $('btn-save-raffle').textContent = 'Salvar Rifa';
    $('raffle-id').value = '';
    $('raffle-date').value = getDefaultDateForMonth(viewState.year, viewState.monthIndex);
    $('raffle-shipping').value = '0,00';
  }

  updateRaffleLivePreview();
  openSheet('raffle-sheet');
  setTimeout(() => $('raffle-name').focus(), 120);
}

async function handleRaffleSubmit(event) {
  event.preventDefault();

  const id = $('raffle-id').value.trim();
  const name = $('raffle-name').value.trim();
  const date = $('raffle-date').value;
  const cost = parseBRLInput($('raffle-cost').value);
  const earned = parseBRLInput($('raffle-earned').value);
  const shippingRaw = $('raffle-shipping').value.trim();
  const shipping = shippingRaw ? parseBRLInput(shippingRaw) : 0;
  const notes = $('raffle-notes').value.trim();

  if (!name) {
    showToast('Informe o nome do perfume da rifa.', { isError: true });
    $('raffle-name').focus();
    return;
  }
  if (!date) {
    showToast('Informe a data do sorteio ou saída.', { isError: true });
    $('raffle-date').focus();
    return;
  }
  if (!Number.isFinite(cost) || cost < 0) {
    showToast('Informe o custo do perfume (atacado).', { isError: true });
    $('raffle-cost').focus();
    return;
  }
  if (!Number.isFinite(earned) || earned < 0) {
    showToast('Informe o valor arrecadado na rifa.', { isError: true });
    $('raffle-earned').focus();
    return;
  }
  if (!Number.isFinite(shipping) || shipping < 0) {
    showToast('Informe um valor de frete válido (ou 0).', { isError: true });
    $('raffle-shipping').focus();
    return;
  }

  if (id) {
    const idx = store.raffles.findIndex((r) => r.id === id);
    if (idx !== -1) {
      store.raffles[idx] = {
        ...store.raffles[idx],
        name,
        date,
        cost,
        earned,
        shipping,
        notes,
      };
    }
    showToast('Rifa atualizada com sucesso!');
  } else {
    store.raffles.push({
      id: generateId('rifa'),
      name,
      date,
      cost,
      earned,
      shipping,
      notes,
      createdAt: new Date().toISOString(),
    });
    showToast('Rifa digital registrada!');
  }

  const { year, monthIndex } = parseMonthKey(getMonthKeyFromDate(date));
  viewState.year = year;
  viewState.monthIndex = monthIndex;

  closeSheet('raffle-sheet');
  await persistAndRender();
}

function requestDeleteRaffle(raffleId) {
  const target = store.raffles.find((r) => r.id === raffleId);
  if (!target) return;

  openConfirmSheet({
    title: 'Excluir rifa?',
    message: `Deseja remover a rifa "${target.name}"?`,
    confirmLabel: 'Excluir',
    onConfirm: async () => {
      const backupItem = { ...target };
      store.raffles = store.raffles.filter((r) => r.id !== raffleId);
      await persistAndRender();
      showToast('Rifa excluída.', {
        undoLabel: 'Desfazer',
        onUndo: async () => {
          store.raffles.push(backupItem);
          await persistAndRender();
        },
      });
    },
  });
}

/* ==========================================================================
   Backup Export & Restore Flow
   ========================================================================== */

async function handleExportBackup() {
  const { filename, exportedAt } = exportBackupJSON(store);
  store.meta = {
    ...store.meta,
    lastBackupAt: exportedAt,
  };
  await persistAndRender();
  showToast(`Backup salvo: ${filename}`);
}

function handleImportFileSelected(event) {
  const file = event.target.files?.[0];
  event.target.value = ''; // Allow selecting same file again
  if (!file) return;

  const reader = new FileReader();
  reader.onload = () => {
    const result = parseBackupJSON(String(reader.result || ''));
    if (!result.valid) {
      showToast(result.error, { isError: true, duration: 4800 });
      return;
    }

    pendingBackupImport = result;
    const monthsCount = result.months.length;
    const exportDateLine = result.exportedAt
      ? `Exportado em ${formatDateTimeBR(result.exportedAt)}`
      : 'Arquivo de backup válido';

    $('restore-preview-content').innerHTML = `
      <strong>Backup pronto para restaurar</strong>
      <div>${result.perfumes.length} perfumes · ${result.raffles.length} rifas · ${monthsCount} ${monthsCount === 1 ? 'mês' : 'meses'}</div>
      <div style="margin-top:4px;opacity:0.8;">${exportDateLine}</div>
    `;

    // Default to replace
    const replaceRadio = document.querySelector('input[name="restore-mode"][value="replace"]');
    if (replaceRadio) replaceRadio.checked = true;

    openSheet('restore-sheet');
  };
  reader.onerror = () => {
    showToast('Não foi possível ler o arquivo selecionado.', { isError: true });
  };
  reader.readAsText(file, 'utf-8');
}

async function handleConfirmRestore() {
  if (!pendingBackupImport) return;
  const mode = document.querySelector('input[name="restore-mode"]:checked')?.value || 'replace';

  if (mode === 'replace') {
    store.perfumes = [...pendingBackupImport.perfumes];
    store.raffles = [...pendingBackupImport.raffles];
  } else {
    const existingPerfumeIds = new Set(store.perfumes.map((p) => p.id));
    for (const p of pendingBackupImport.perfumes) {
      if (!existingPerfumeIds.has(p.id)) {
        store.perfumes.push(p);
      }
    }
    const existingRaffleIds = new Set(store.raffles.map((r) => r.id));
    for (const r of pendingBackupImport.raffles) {
      if (!existingRaffleIds.has(r.id)) {
        store.raffles.push(r);
      }
    }
  }

  // Navigate to latest month from backup if available
  if (pendingBackupImport.months.length > 0) {
    const { year, monthIndex } = parseMonthKey(pendingBackupImport.months[0]);
    viewState.year = year;
    viewState.monthIndex = monthIndex;
  }

  pendingBackupImport = null;
  closeSheet('restore-sheet');
  await persistAndRender();
  showToast('Backup restaurado com sucesso!');
}

/* ==========================================================================
   PWA Lifecycle & Connectivity
   ========================================================================== */

function updateConnectionStatus() {
  const chip = $('connection-status');
  const label = $('connection-label');
  if (navigator.onLine) {
    chip.classList.remove('is-offline');
    label.textContent = 'Offline pronto';
  } else {
    chip.classList.add('is-offline');
    label.textContent = 'Modo Offline';
  }
}

function setupPWA() {
  updateConnectionStatus();
  window.addEventListener('online', updateConnectionStatus);
  window.addEventListener('offline', updateConnectionStatus);

  // Register Service Worker
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch(() => {
        // Silent fail if running in non-SW context
      });
    });
  }

  // Capture Android/Chromium install prompt
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredInstallPrompt = e;
    const installBtn = $('btn-install-pwa');
    if (installBtn) installBtn.hidden = false;
  });

  window.addEventListener('appinstalled', () => {
    deferredInstallPrompt = null;
    const installBtn = $('btn-install-pwa');
    if (installBtn) installBtn.hidden = true;
    showToast('Clube da Perfumaria instalado na tela inicial!');
  });

  $('btn-install-pwa').addEventListener('click', async () => {
    if (!deferredInstallPrompt) return;
    deferredInstallPrompt.prompt();
    await deferredInstallPrompt.userChoice;
    deferredInstallPrompt = null;
    $('btn-install-pwa').hidden = true;
  });
}

/* ==========================================================================
   Event Wiring
   ========================================================================== */

function bindEvents() {
  // Bottom Nav
  document.querySelectorAll('.bottom-nav .nav-item').forEach((btn) => {
    btn.addEventListener('click', () => setActiveTab(btn.dataset.tab));
  });

  // Month Navigation (Tab 1 & Tab 2 synced)
  $('estoque-prev-month').addEventListener('click', () => shiftMonth(-1));
  $('estoque-next-month').addEventListener('click', () => shiftMonth(1));
  $('rifas-prev-month').addEventListener('click', () => shiftMonth(-1));
  $('rifas-next-month').addEventListener('click', () => shiftMonth(1));

  const openMonthPicker = () => {
    viewState.pickerYear = viewState.year;
    renderMonthPickerGrid(store, viewState.pickerYear, viewState.year, viewState.monthIndex);
    openSheet('month-sheet');
  };
  $('estoque-month-trigger').addEventListener('click', openMonthPicker);
  $('rifas-month-trigger').addEventListener('click', openMonthPicker);

  $('picker-prev-year').addEventListener('click', () => {
    viewState.pickerYear -= 1;
    renderMonthPickerGrid(store, viewState.pickerYear, viewState.year, viewState.monthIndex);
  });
  $('picker-next-year').addEventListener('click', () => {
    viewState.pickerYear += 1;
    renderMonthPickerGrid(store, viewState.pickerYear, viewState.year, viewState.monthIndex);
  });
  $('picker-months-grid').addEventListener('click', (e) => {
    const cell = e.target.closest('[data-pick-month]');
    if (!cell) return;
    viewState.year = viewState.pickerYear;
    viewState.monthIndex = Number(cell.dataset.pickMonth);
    closeSheet('month-sheet');
    renderAll();
  });
  $('btn-jump-today').addEventListener('click', () => {
    const today = new Date();
    viewState.year = today.getFullYear();
    viewState.monthIndex = today.getMonth();
    closeSheet('month-sheet');
    renderAll();
  });

  // Tab 1: Add, Search, Filters, Card Actions
  $('btn-add-perfume').addEventListener('click', () => openPerfumeSheet());

  $('estoque-search').addEventListener('input', (e) => {
    viewState.searchQuery = e.target.value;
    renderEstoqueTab(store, viewState);
  });

  document.querySelectorAll('.filter-chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      viewState.statusFilter = chip.dataset.filter;
      document.querySelectorAll('.filter-chip').forEach((c) => {
        c.classList.toggle('active', c === chip);
      });
      renderEstoqueTab(store, viewState);
    });
  });

  $('perfumes-list').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-action]');
    if (!btn) return;
    const action = btn.dataset.action;
    const id = btn.dataset.id;

    if (action === 'open-add-perfume') openPerfumeSheet();
    if (action === 'toggle-sold') togglePerfumeSold(id);
    if (action === 'edit-perfume') {
      const target = store.perfumes.find((p) => p.id === id);
      if (target) openPerfumeSheet(target);
    }
    if (action === 'delete-perfume') requestDeletePerfume(id);
  });

  // Tab 2: Add & Card Actions
  $('btn-add-raffle').addEventListener('click', () => openRaffleSheet());

  $('raffles-list').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-action]');
    if (!btn) return;
    const action = btn.dataset.action;
    const id = btn.dataset.id;

    if (action === 'open-add-raffle') openRaffleSheet();
    if (action === 'edit-raffle') {
      const target = store.raffles.find((r) => r.id === id);
      if (target) openRaffleSheet(target);
    }
    if (action === 'delete-raffle') requestDeleteRaffle(id);
  });

  // Tab 3: Scope switch, History Jump, Backup & Utilities
  document.querySelectorAll('.segment-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      viewState.summaryScope = btn.dataset.scope;
      document.querySelectorAll('.segment-btn').forEach((b) => {
        b.classList.toggle('active', b === btn);
      });
      renderResumoTab(store, viewState);
    });
  });

  $('monthly-history-list').addEventListener('click', (e) => {
    const row = e.target.closest('[data-action="jump-month"]');
    if (!row) return;
    const { year, monthIndex } = parseMonthKey(row.dataset.month);
    viewState.year = year;
    viewState.monthIndex = monthIndex;
    setActiveTab('estoque');
  });

  $('btn-export-backup').addEventListener('click', handleExportBackup);
  $('btn-import-backup').addEventListener('click', () => $('input-import-file').click());
  $('input-import-file').addEventListener('change', handleImportFileSelected);
  $('btn-confirm-restore').addEventListener('click', handleConfirmRestore);

  $('btn-load-demo').addEventListener('click', () => {
    openConfirmSheet({
      title: 'Carregar dados de exemplo?',
      message:
        'Serão adicionados perfumes e rifas fictícios no mês atual e no mês anterior para você testar o aplicativo. Seus dados atuais serão mantidos.',
      confirmLabel: 'Carregar exemplos',
      onConfirm: async () => {
        const demo = createDemoData(viewState.year, viewState.monthIndex);
        store.perfumes.push(...demo.perfumes);
        store.raffles.push(...demo.raffles);
        await persistAndRender();
        showToast('Dados de exemplo carregados!');
        setActiveTab('estoque');
      },
    });
  });

  $('btn-clear-all').addEventListener('click', () => {
    openConfirmSheet({
      title: 'Apagar todos os dados?',
      message:
        'Isso removerá permanentemente todos os perfumes e rifas salvos neste aparelho. Recomendamos exportar um backup (.json) antes de continuar.',
      confirmLabel: 'Sim, apagar tudo',
      onConfirm: async () => {
        store = createEmptyStore();
        await persistAndRender();
        showToast('Todos os dados locais foram apagados.');
      },
    });
  });

  // Forms
  $('perfume-form').addEventListener('submit', handlePerfumeSubmit);
  $('perfume-cost').addEventListener('input', updatePerfumeLivePreview);
  $('perfume-price').addEventListener('input', updatePerfumeLivePreview);

  $('raffle-form').addEventListener('submit', handleRaffleSubmit);
  $('raffle-cost').addEventListener('input', updateRaffleLivePreview);
  $('raffle-earned').addEventListener('input', updateRaffleLivePreview);
  $('raffle-shipping').addEventListener('input', updateRaffleLivePreview);

  // Confirm Sheet
  $('btn-confirm-action').addEventListener('click', async () => {
    const fn = pendingConfirmAction;
    pendingConfirmAction = null;
    closeSheet('confirm-sheet');
    if (typeof fn === 'function') await fn();
  });

  // Close sheet buttons & backdrop click
  document.querySelectorAll('[data-close-sheet]').forEach((btn) => {
    btn.addEventListener('click', () => closeSheet(btn.dataset.closeSheet));
  });

  document.querySelectorAll('.sheet-backdrop').forEach((backdrop) => {
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) closeSheet(backdrop.id);
    });
  });

  // Close sheets on Escape key
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      document.querySelectorAll('.sheet-backdrop').forEach((backdrop) => {
        if (!backdrop.hidden) closeSheet(backdrop.id);
      });
    }
  });
}

/* ==========================================================================
   Bootstrap
   ========================================================================== */

async function init() {
  bindEvents();
  setupPWA();
  store = await loadStore();
  renderAll();
}

init();
