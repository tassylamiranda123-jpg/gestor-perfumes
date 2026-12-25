/**
 * DOM rendering functions for all tabs, cards, month picker, and toasts.
 */

import {
  MONTH_SHORT_PT,
  escapeHTML,
  formatBRL,
  formatDateBR,
  formatDateTimeBR,
  formatMonthKeyLabel,
  formatMonthYear,
  formatPercent,
  makeMonthKey,
} from './format.js';
import {
  calcDirectSummary,
  calcMonthlyHistory,
  calcPerfumeMetrics,
  calcRaffleMetrics,
  calcRaffleSummary,
  filterByMonth,
} from './state.js';
import { collectActiveMonths } from './db.js';

const $ = (id) => document.getElementById(id);

export function renderEstoqueTab(store, viewState) {
  const monthKey = makeMonthKey(viewState.year, viewState.monthIndex);
  const monthLabel = formatMonthYear(viewState.year, viewState.monthIndex);
  $('estoque-month-label').textContent = monthLabel;

  const monthPerfumes = filterByMonth(store.perfumes, monthKey);
  const summary = calcDirectSummary(monthPerfumes);

  // Hero KPIs
  const netEl = $('estoque-net-profit');
  netEl.textContent = formatBRL(summary.netProfit);
  netEl.classList.toggle('is-negative', summary.netProfit < 0);

  $('estoque-avg-margin').textContent = `Margem ${formatPercent(summary.avgMargin)}`;
  $('estoque-total-invested').textContent = formatBRL(summary.totalInvested);
  $('estoque-total-revenue').textContent = formatBRL(summary.totalRevenue);

  const soldWord = summary.soldCount === 1 ? 'vendido' : 'vendidos';
  $('estoque-hero-foot').firstElementChild.textContent = `${summary.soldCount} ${soldWord} · ${summary.inStockCount} em estoque`;
  $('estoque-potential-profit').textContent = `Potencial: ${formatBRL(summary.potentialProfit)}`;

  // Apply filter & search
  const query = viewState.searchQuery.trim().toLowerCase();
  const filtered = monthPerfumes.filter((item) => {
    if (viewState.statusFilter !== 'all' && item.status !== viewState.statusFilter) {
      return false;
    }
    if (query) {
      const hay = `${item.name} ${item.brand}`.toLowerCase();
      return hay.includes(query);
    }
    return true;
  });

  const itemWord = filtered.length === 1 ? 'item' : 'itens';
  $('estoque-list-count').textContent = `${filtered.length} ${itemWord}`;

  const container = $('perfumes-list');
  if (filtered.length === 0) {
    const isFiltering = Boolean(query) || viewState.statusFilter !== 'all';
    container.innerHTML = `
      <div class="empty-state">
        <div class="empty-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
            <path d="M9 3h6v3H9z"/><path d="M10 6h4v2h-4z"/><rect x="6" y="8" width="12" height="13" rx="3"/>
          </svg>
        </div>
        <h3 class="empty-title">${isFiltering ? 'Nenhum perfume encontrado' : `Sem perfumes em ${escapeHTML(monthLabel)}`}</h3>
        <p class="empty-desc">
          ${
            isFiltering
              ? 'Tente limpar a busca ou mudar o filtro de status.'
              : 'Cadastre seus perfumes deste mês para acompanhar atacado, faturamento e lucro líquido automaticamente.'
          }
        </p>
        ${
          !isFiltering
            ? `<button type="button" class="btn btn-primary" data-action="open-add-perfume">Cadastrar primeiro perfume</button>`
            : ''
        }
      </div>
    `;
    return;
  }

  container.innerHTML = filtered
    .map((item) => {
      const { cost, price, profit, margin } = calcPerfumeMetrics(item);
      const isSold = item.status === 'sold';
      const isLoss = profit < 0;

      return `
        <article class="item-card ${isSold ? 'is-sold' : ''}" data-perfume-id="${escapeHTML(item.id)}">
          <div class="item-card-top">
            <div class="item-title-block">
              <h3 class="item-name">${escapeHTML(item.name)}</h3>
              <div class="item-meta">
                <span>${escapeHTML(item.brand || 'Sem marca/ml')}</span>
                <span class="item-meta-date">Entrada: ${formatDateBR(item.date)}</span>
              </div>
            </div>
            <span class="status-badge ${isSold ? 'badge-sold' : 'badge-stock'}">
              ${isSold ? 'Vendido' : 'Em estoque'}
            </span>
          </div>

          <div class="item-numbers-grid">
            <div class="item-stat">
              <span class="item-stat-label">Atacado</span>
              <span class="item-stat-value tabular">${formatBRL(cost)}</span>
            </div>
            <div class="item-stat">
              <span class="item-stat-label">Venda</span>
              <span class="item-stat-value tabular">${formatBRL(price)}</span>
            </div>
            <div class="item-stat">
              <span class="item-stat-label">Margem</span>
              <span class="item-stat-value tabular ${isLoss ? 'text-danger' : 'text-positive'}">${formatPercent(margin)}</span>
            </div>
          </div>

          <div class="item-profit-strip ${isLoss ? 'is-loss' : ''}">
            <div class="profit-strip-main">
              <span class="profit-strip-label">${isLoss ? 'Prejuízo:' : 'Lucro:'}</span>
              <strong class="profit-strip-value tabular">${formatBRL(profit)}</strong>
            </div>
            <span class="margin-tag tabular">${isSold ? 'Realizado' : 'Estimado'}</span>
          </div>

          <div class="item-actions">
            <button
              type="button"
              class="btn-quick-status ${isSold ? 'is-sold' : ''}"
              data-action="toggle-sold"
              data-id="${escapeHTML(item.id)}"
            >
              ${
                isSold
                  ? `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="1 4 1 10 7 10"/><path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10"/></svg><span>Voltar p/ estoque</span>`
                  : `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg><span>Marcar vendido</span>`
              }
            </button>
            <button
              type="button"
              class="btn-card-action"
              data-action="edit-perfume"
              data-id="${escapeHTML(item.id)}"
              aria-label="Editar ${escapeHTML(item.name)}"
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
              <span>Editar</span>
            </button>
            <button
              type="button"
              class="btn-card-action action-delete"
              data-action="delete-perfume"
              data-id="${escapeHTML(item.id)}"
              aria-label="Excluir ${escapeHTML(item.name)}"
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg>
            </button>
          </div>
        </article>
      `;
    })
    .join('');
}

export function renderRifasTab(store, viewState) {
  const monthKey = makeMonthKey(viewState.year, viewState.monthIndex);
  const monthLabel = formatMonthYear(viewState.year, viewState.monthIndex);
  $('rifas-month-label').textContent = monthLabel;

  const monthRaffles = filterByMonth(store.raffles, monthKey);
  const summary = calcRaffleSummary(monthRaffles);

  const netEl = $('rifas-net-profit');
  netEl.textContent = formatBRL(summary.netProfit);
  netEl.classList.toggle('is-negative', summary.netProfit < 0);

  const rifaWord = summary.count === 1 ? 'rifa' : 'rifas';
  $('rifas-count-pill').textContent = `${summary.count} ${rifaWord}`;
  $('rifas-total-count').textContent = String(summary.count);
  $('rifas-total-shipping').textContent = formatBRL(summary.totalShipping);
  $('rifas-total-earned').textContent = `Arrecadado: ${formatBRL(summary.totalEarned)}`;
  $('rifas-total-cost').textContent = `Custo: ${formatBRL(summary.totalCost)}`;
  $('rifas-list-count').textContent = `${summary.count} ${rifaWord}`;

  const container = $('raffles-list');
  if (monthRaffles.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <div class="empty-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
            <path d="M2 9a3 3 0 0 1 0 6v2a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-2a3 3 0 0 1 0-6V7a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2Z"/>
          </svg>
        </div>
        <h3 class="empty-title">Nenhuma rifa em ${escapeHTML(monthLabel)}</h3>
        <p class="empty-desc">Registre os perfumes que saíram em rifas digitais com valor ganho, custo e frete para ver o lucro líquido real.</p>
        <button type="button" class="btn btn-primary" data-action="open-add-raffle">Registrar primeira rifa</button>
      </div>
    `;
    return;
  }

  container.innerHTML = monthRaffles
    .map((raffle) => {
      const { cost, earned, shipping, netProfit } = calcRaffleMetrics(raffle);
      const isLoss = netProfit < 0;

      return `
        <article class="item-card" data-raffle-id="${escapeHTML(raffle.id)}">
          <div class="item-card-top">
            <div class="item-title-block">
              <h3 class="item-name">${escapeHTML(raffle.name)}</h3>
              <div class="item-meta">
                <span>Sorteio/Saída: ${formatDateBR(raffle.date)}</span>
              </div>
            </div>
            <span class="status-badge badge-raffle">Rifa Digital</span>
          </div>

          ${
            raffle.notes
              ? `<div class="raffle-note">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
                  <span>${escapeHTML(raffle.notes)}</span>
                </div>`
              : ''
          }

          <div class="item-numbers-grid">
            <div class="item-stat">
              <span class="item-stat-label">Arrecadado</span>
              <span class="item-stat-value tabular">${formatBRL(earned)}</span>
            </div>
            <div class="item-stat">
              <span class="item-stat-label">Custo</span>
              <span class="item-stat-value tabular">${formatBRL(cost)}</span>
            </div>
            <div class="item-stat">
              <span class="item-stat-label">Frete</span>
              <span class="item-stat-value tabular text-danger">${formatBRL(shipping)}</span>
            </div>
          </div>

          <div class="item-profit-strip ${isLoss ? 'is-loss' : ''}">
            <div class="profit-strip-main">
              <span class="profit-strip-label">Lucro Líquido Real:</span>
              <strong class="profit-strip-value tabular">${formatBRL(netProfit)}</strong>
            </div>
          </div>

          <div class="item-actions">
            <button
              type="button"
              class="btn-card-action btn-card-action-grow"
              data-action="edit-raffle"
              data-id="${escapeHTML(raffle.id)}"
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
              <span>Editar</span>
            </button>
            <button
              type="button"
              class="btn-card-action action-delete btn-card-action-grow"
              data-action="delete-raffle"
              data-id="${escapeHTML(raffle.id)}"
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg>
              <span>Excluir</span>
            </button>
          </div>
        </article>
      `;
    })
    .join('');
}

export function renderResumoTab(store, viewState) {
  const monthKey = makeMonthKey(viewState.year, viewState.monthIndex);
  const monthLabel = formatMonthYear(viewState.year, viewState.monthIndex);
  const isMonthScope = viewState.summaryScope === 'month';

  const scopedPerfumes = isMonthScope ? filterByMonth(store.perfumes, monthKey) : store.perfumes;
  const scopedRaffles = isMonthScope ? filterByMonth(store.raffles, monthKey) : store.raffles;

  const direct = calcDirectSummary(scopedPerfumes);
  const raffle = calcRaffleSummary(scopedRaffles);
  const totalProfit = Math.round((direct.netProfit + raffle.netProfit) * 100) / 100;

  $('resumo-period-label').textContent = isMonthScope
    ? `Lucro Consolidado · ${monthLabel}`
    : 'Lucro Consolidado · Geral (Todos os Meses)';

  const totalEl = $('resumo-total-profit');
  totalEl.textContent = formatBRL(totalProfit);
  totalEl.classList.toggle('is-negative', totalProfit < 0);

  // Stacked profit split bar
  const posDirect = Math.max(0, direct.netProfit);
  const posRaffle = Math.max(0, raffle.netProfit);
  const posSum = posDirect + posRaffle;
  const directPct = posSum > 0 ? (posDirect / posSum) * 100 : 50;
  const rafflePct = posSum > 0 ? (posRaffle / posSum) * 100 : 50;

  $('resumo-bar-direct').style.width = `${directPct.toFixed(1)}%`;
  $('resumo-bar-raffle').style.width = `${rafflePct.toFixed(1)}%`;
  $('resumo-direct-profit-short').textContent = formatBRL(direct.netProfit);
  $('resumo-raffle-profit-short').textContent = formatBRL(raffle.netProfit);

  // Direct breakdown panel
  $('resumo-direct-count').textContent = `${direct.soldCount} ${direct.soldCount === 1 ? 'vendido' : 'vendidos'}`;
  $('resumo-direct-invested').textContent = formatBRL(direct.totalInvested);
  $('resumo-direct-revenue').textContent = formatBRL(direct.totalRevenue);
  const directProfitEl = $('resumo-direct-profit');
  directProfitEl.textContent = formatBRL(direct.netProfit);
  directProfitEl.className = `tabular ${direct.netProfit < 0 ? 'text-danger' : 'text-positive'}`;
  $('resumo-direct-stock').textContent = `${direct.inStockCount} unid.`;

  // Raffle breakdown panel
  $('resumo-raffle-count').textContent = `${raffle.count} ${raffle.count === 1 ? 'rifa' : 'rifas'}`;
  $('resumo-raffle-earned').textContent = formatBRL(raffle.totalEarned);
  $('resumo-raffle-cost').textContent = formatBRL(raffle.totalCost);
  $('resumo-raffle-shipping').textContent = formatBRL(raffle.totalShipping);
  const raffleProfitEl = $('resumo-raffle-profit');
  raffleProfitEl.textContent = formatBRL(raffle.netProfit);
  raffleProfitEl.className = `tabular ${raffle.netProfit < 0 ? 'text-danger' : 'text-positive'}`;

  // Monthly History list
  const history = calcMonthlyHistory(store.perfumes, store.raffles);
  const historyContainer = $('monthly-history-list');
  if (history.length === 0) {
    historyContainer.innerHTML = `<p class="card-desc">Os meses com perfumes ou rifas cadastrados aparecerão aqui automaticamente.</p>`;
  } else {
    historyContainer.innerHTML = history
      .map((row) => {
        const profitClass = row.totalProfit < 0 ? 'text-danger' : 'text-positive';
        return `
          <button type="button" class="history-row" data-action="jump-month" data-month="${escapeHTML(row.monthKey)}">
            <div>
              <span class="history-month-title">${escapeHTML(formatMonthKeyLabel(row.monthKey))}</span>
              <span class="history-month-sub">
                Vendas: ${formatBRL(row.direct.netProfit)} · Rifas: ${formatBRL(row.raffle.netProfit)}
              </span>
            </div>
            <span class="history-month-profit tabular ${profitClass}">${formatBRL(row.totalProfit)}</span>
          </button>
        `;
      })
      .join('');
  }

  // Backup metadata strip
  const pWord = store.perfumes.length === 1 ? 'perfume' : 'perfumes';
  const rWord = store.raffles.length === 1 ? 'rifa' : 'rifas';
  $('backup-records-summary').textContent = `${store.perfumes.length} ${pWord} · ${store.raffles.length} ${rWord}`;
  $('backup-last-date').textContent = formatDateTimeBR(store.meta?.lastBackupAt);
}

export function renderMonthPickerGrid(store, pickerYear, selectedYear, selectedMonthIndex) {
  $('picker-year-label').textContent = String(pickerYear);
  const activeMonths = new Set(collectActiveMonths(store.perfumes, store.raffles));

  $('picker-months-grid').innerHTML = MONTH_SHORT_PT.map((shortName, idx) => {
    const key = makeMonthKey(pickerYear, idx);
    const isSelected = pickerYear === selectedYear && idx === selectedMonthIndex;
    const hasData = activeMonths.has(key);
    return `
      <button
        type="button"
        class="month-cell ${isSelected ? 'is-selected' : ''} ${hasData ? 'has-data' : ''}"
        data-pick-month="${idx}"
      >
        ${shortName}
      </button>
    `;
  }).join('');
}

let toastTimer = null;

export function showToast(message, options = {}) {
  const { isError = false, undoLabel = null, onUndo = null, duration = 3600 } = options;
  const container = $('toast-container');

  if (toastTimer) {
    clearTimeout(toastTimer);
    toastTimer = null;
  }

  container.innerHTML = '';
  const toast = document.createElement('div');
  toast.className = `toast ${isError ? 'toast-error' : ''}`;

  const textSpan = document.createElement('span');
  textSpan.textContent = message;
  toast.appendChild(textSpan);

  if (undoLabel && typeof onUndo === 'function') {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'toast-undo';
    btn.textContent = undoLabel;
    btn.addEventListener('click', () => {
      onUndo();
      container.innerHTML = '';
    });
    toast.appendChild(btn);
  }

  container.appendChild(toast);
  toastTimer = setTimeout(() => {
    container.innerHTML = '';
  }, duration);
}
