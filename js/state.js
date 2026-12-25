/**
 * Pure financial calculation and aggregation helpers for Essência Gestor.
 */

import { getMonthKeyFromDate } from './format.js';

export function calcPerfumeMetrics(perfume) {
  const cost = Number(perfume.cost) || 0;
  const price = Number(perfume.price) || 0;
  const profit = Math.round((price - cost) * 100) / 100;
  const margin = price > 0 ? (profit / price) * 100 : 0;
  return { cost, price, profit, margin };
}

export function calcRaffleMetrics(raffle) {
  const cost = Number(raffle.cost) || 0;
  const earned = Number(raffle.earned) || 0;
  const shipping = Number(raffle.shipping) || 0;
  const netProfit = Math.round((earned - cost - shipping) * 100) / 100;
  return { cost, earned, shipping, netProfit };
}

export function filterByMonth(items, monthKey) {
  return items
    .filter((item) => getMonthKeyFromDate(item.date) === monthKey)
    .sort((a, b) => {
      if (a.date !== b.date) return b.date.localeCompare(a.date);
      return (b.createdAt || '').localeCompare(a.createdAt || '');
    });
}

export function calcDirectSummary(perfumes) {
  let totalInvested = 0;
  let totalRevenue = 0;
  let netProfit = 0;
  let potentialProfit = 0;
  let soldCount = 0;
  let inStockCount = 0;

  for (const p of perfumes) {
    const { cost, price, profit } = calcPerfumeMetrics(p);
    totalInvested += cost;
    if (p.status === 'sold') {
      totalRevenue += price;
      netProfit += profit;
      soldCount += 1;
    } else {
      potentialProfit += profit;
      inStockCount += 1;
    }
  }

  const avgMargin = totalRevenue > 0 ? (netProfit / totalRevenue) * 100 : 0;

  return {
    totalInvested: round2(totalInvested),
    totalRevenue: round2(totalRevenue),
    netProfit: round2(netProfit),
    potentialProfit: round2(potentialProfit),
    soldCount,
    inStockCount,
    totalCount: perfumes.length,
    avgMargin,
  };
}

export function calcRaffleSummary(raffles) {
  let totalCost = 0;
  let totalEarned = 0;
  let totalShipping = 0;
  let netProfit = 0;

  for (const r of raffles) {
    const metrics = calcRaffleMetrics(r);
    totalCost += metrics.cost;
    totalEarned += metrics.earned;
    totalShipping += metrics.shipping;
    netProfit += metrics.netProfit;
  }

  return {
    count: raffles.length,
    totalCost: round2(totalCost),
    totalEarned: round2(totalEarned),
    totalShipping: round2(totalShipping),
    netProfit: round2(netProfit),
  };
}

export function calcMonthlyHistory(perfumes, raffles) {
  const monthMap = new Map();

  const ensure = (monthKey) => {
    if (!monthMap.has(monthKey)) {
      monthMap.set(monthKey, { monthKey, perfumes: [], raffles: [] });
    }
    return monthMap.get(monthKey);
  };

  for (const p of perfumes) {
    ensure(getMonthKeyFromDate(p.date)).perfumes.push(p);
  }
  for (const r of raffles) {
    ensure(getMonthKeyFromDate(r.date)).raffles.push(r);
  }

  return Array.from(monthMap.values())
    .sort((a, b) => b.monthKey.localeCompare(a.monthKey))
    .map((entry) => {
      const direct = calcDirectSummary(entry.perfumes);
      const raffle = calcRaffleSummary(entry.raffles);
      return {
        monthKey: entry.monthKey,
        direct,
        raffle,
        totalProfit: round2(direct.netProfit + raffle.netProfit),
      };
    });
}

function round2(n) {
  return Math.round(n * 100) / 100;
}
