/**
 * Formatting, parsing, date, and safety utilities for Essência Gestor.
 */

export const MONTH_NAMES_PT = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
];

export const MONTH_SHORT_PT = [
  'Jan',
  'Fev',
  'Mar',
  'Abr',
  'Mai',
  'Jun',
  'Jul',
  'Ago',
  'Set',
  'Out',
  'Nov',
  'Dez',
];

const brlFormatter = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const percentFormatter = new Intl.NumberFormat('pt-BR', {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

export function formatBRL(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return brlFormatter.format(0);
  // Normalize -0 to 0
  return brlFormatter.format(Math.abs(num) < 0.005 ? 0 : num);
}

export function formatPercent(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return '0,0%';
  return `${percentFormatter.format(num)}%`;
}

/**
 * Parses Brazilian or standard decimal currency input (e.g. "280,50", "1.250,90", "280.50", "R$ 150").
 */
export function parseBRLInput(raw) {
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : NaN;
  if (!raw || typeof raw !== 'string') return NaN;

  const cleaned = raw.replace(/[R$\s]/g, '').trim();
  if (!cleaned) return NaN;

  let normalized = cleaned;
  const hasComma = cleaned.includes(',');
  const hasDot = cleaned.includes('.');

  if (hasComma && hasDot) {
    // Determine which separator appears last (decimal separator)
    if (cleaned.lastIndexOf(',') > cleaned.lastIndexOf('.')) {
      normalized = cleaned.replace(/\./g, '').replace(',', '.');
    } else {
      normalized = cleaned.replace(/,/g, '');
    }
  } else if (hasComma) {
    normalized = cleaned.replace(',', '.');
  } else if (hasDot) {
    // If multiple dots, treat as thousand separators
    const parts = cleaned.split('.');
    if (parts.length > 2) {
      normalized = parts.join('');
    }
  }

  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? Math.round(parsed * 100) / 100 : NaN;
}

export function formatInputNumber(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return '';
  return num.toFixed(2).replace('.', ',');
}

export function getTodayISO() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getDefaultDateForMonth(year, monthIndex) {
  const now = new Date();
  if (now.getFullYear() === year && now.getMonth() === monthIndex) {
    return getTodayISO();
  }
  const m = String(monthIndex + 1).padStart(2, '0');
  return `${year}-${m}-01`;
}

export function makeMonthKey(year, monthIndex) {
  return `${year}-${String(monthIndex + 1).padStart(2, '0')}`;
}

export function parseMonthKey(monthKey) {
  const [yStr, mStr] = String(monthKey || '').split('-');
  const year = Number(yStr);
  const monthIndex = Number(mStr) - 1;
  if (!Number.isInteger(year) || !Number.isInteger(monthIndex) || monthIndex < 0 || monthIndex > 11) {
    const now = new Date();
    return { year: now.getFullYear(), monthIndex: now.getMonth() };
  }
  return { year, monthIndex };
}

export function getMonthKeyFromDate(isoDate) {
  if (!isoDate || typeof isoDate !== 'string' || isoDate.length < 7) {
    const now = new Date();
    return makeMonthKey(now.getFullYear(), now.getMonth());
  }
  return isoDate.slice(0, 7);
}

export function formatMonthYear(year, monthIndex) {
  return `${MONTH_NAMES_PT[monthIndex] || ''} / ${year}`;
}

export function formatMonthKeyLabel(monthKey) {
  const { year, monthIndex } = parseMonthKey(monthKey);
  return formatMonthYear(year, monthIndex);
}

export function formatDateBR(isoDate) {
  if (!isoDate || typeof isoDate !== 'string') return '—';
  const parts = isoDate.slice(0, 10).split('-');
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

export function formatDateTimeBR(isoTimestamp) {
  if (!isoTimestamp) return 'Nenhum ainda';
  const date = new Date(isoTimestamp);
  if (Number.isNaN(date.getTime())) return 'Nenhum ainda';
  const d = String(date.getDate()).padStart(2, '0');
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const y = date.getFullYear();
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  return `${d}/${m}/${y} às ${hh}:${mm}`;
}

export function escapeHTML(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function generateId(prefix = 'id') {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}
