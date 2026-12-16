/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * ZACKS XAUUSD ZERO-COMPROMISE SETUP VALIDATION ENGINE
 * Confirmed Setup Lifecycle & Stability Manager
 *
 * MISSION:
 * 1. Eliminate setup flickering, UI jitter, and sudden coordinate vanishing.
 * 2. Prevent conflicting setup displays (single source of truth for confirmed vs provisional).
 * 3. Preserve locked entry, stop loss, and target contracts until terminal exit or invalidation.
 */

import {
  ConfirmedSetup,
  ConfirmedSetupLifecycle,
  MarketQuote,
  ValidatedCandidate,
} from '../types/trading';

/**
 * Creates a rock-solid, locked ConfirmedSetup from a fully qualified candidate.
 * Fails if candidate did not pass all 12 hard rejection gates or lacks precise levels.
 */
export function createConfirmedSetup(candidate: ValidatedCandidate): ConfirmedSetup | null {
  if (candidate.status !== 'BUY QUALIFIED' && candidate.status !== 'SELL QUALIFIED') {
    return null;
  }

  if (!candidate.levels || !candidate.zone) {
    return null;
  }

  const levels = candidate.levels;
  const isBuy = levels.direction === 'BUY';

  // Sanity check coordinates
  if (
    isNaN(levels.entryPrice) ||
    isNaN(levels.stopLossPrice) ||
    isNaN(levels.tp1Price) ||
    levels.entryPrice <= 0 ||
    levels.stopLossPrice <= 0
  ) {
    return null;
  }

  // Directional sanity check
  if (isBuy && levels.stopLossPrice >= levels.entryPrice) return null;
  if (!isBuy && levels.stopLossPrice <= levels.entryPrice) return null;

  const now = Date.now();

  return {
    id: `CONFIRMED_${levels.direction}_${now}`,
    direction: levels.direction,
    lifecycle: 'PENDING_ENTRY',
    confirmedAt: now,
    entryPrice: levels.entryPrice,
    stopLossPrice: levels.stopLossPrice,
    tp1Price: levels.tp1Price,
    tp2Price: levels.tp2Price,
    tp3Price: levels.tp3Price,
    invalidationPrice: levels.invalidationPrice,
    netRR: levels.netRR,
    grossRR: levels.grossRR,
    riskDistanceDollars: levels.riskDistanceDollars,
    riskDistancePoints: levels.riskDistancePoints,
    rewardDistanceTP1: levels.rewardDistanceTP1,
    rewardDistanceTP2: levels.rewardDistanceTP2,
    rewardDistanceTP3: levels.rewardDistanceTP3,
    positionSizeLots: levels.positionSizeLots,
    riskDollars: levels.riskDollars,
    requiredMarginDollars: levels.requiredMarginDollars,
    zone: candidate.zone,
    confluenceScore: candidate.confidenceConfluenceCount,
    htfBias: candidate.htfBias,
    quoteAtConfirmation: candidate.quoteSnapshot,
    barsActive: 0,
    maxBarsValid: 16, // Up to 16 M5 bars (~80 min) to trigger or fill
    lockReason: 'ALL 12 GATES PASSED & BAR CLOSE STRUCTURALLY CONFIRMED',
    isScalpSetup: candidate.isScalpSetup ?? true,
    scalpForecast: candidate.scalpForecast ?? null,
    reversalRiskPrice: candidate.reversalRiskPrice,
    reversalZone: candidate.reversalZone,
  };
}

/**
 * Progresses the lifecycle of an active confirmed setup as live market quotes arrive.
 * Keeps levels completely immutable and evaluates trigger, target, stop, or risk suspension.
 */
export function updateConfirmedSetupLifecycle(
  setup: ConfirmedSetup,
  quote: MarketQuote,
  candlesLength: number
): ConfirmedSetup {
  // If already reached terminal state, retain as-is
  if (
    setup.lifecycle === 'TP3_COMPLETED' ||
    setup.lifecycle === 'STOPPED_OUT' ||
    setup.lifecycle === 'STRUCTURALLY_INVALIDATED'
  ) {
    return setup;
  }

  const isBuy = setup.direction === 'BUY';
  let nextLifecycle: ConfirmedSetupLifecycle = setup.lifecycle;
  let currentSL = setup.stopLossPrice;
  let suspensionReason: string | undefined = undefined;

  // 1. Data Integrity & Spread Circuit Breaker Check
  if (quote.isStale || quote.ageMs > 15000) {
    nextLifecycle = 'RISK_SUSPENDED';
    suspensionReason = `Quote Stale (${Math.round(quote.ageMs)}ms) - Execution Paused`;
    return {
      ...setup,
      lifecycle: nextLifecycle,
      suspensionReason,
    };
  }

  if (quote.spread > 0.35) {
    nextLifecycle = 'RISK_SUSPENDED';
    suspensionReason = `Spread Surge ($${quote.spread.toFixed(2)}/oz > $0.35) - Execution Suspended`;
    return {
      ...setup,
      lifecycle: nextLifecycle,
      suspensionReason,
    };
  }

  // If was suspended and market recovered, restore state
  if (setup.lifecycle === 'RISK_SUSPENDED') {
    nextLifecycle = 'PENDING_ENTRY';
    suspensionReason = undefined;
  }

  // 2. Check Stop Loss / Structural Invalidation
  if (isBuy) {
    if (quote.bid <= currentSL) {
      return {
        ...setup,
        lifecycle: 'STOPPED_OUT',
        lockReason: `Stop loss hit at $${quote.bid.toFixed(2)} <= $${currentSL.toFixed(2)}`,
      };
    }
  } else {
    if (quote.ask >= currentSL) {
      return {
        ...setup,
        lifecycle: 'STOPPED_OUT',
        lockReason: `Stop loss hit at $${quote.ask.toFixed(2)} >= $${currentSL.toFixed(2)}`,
      };
    }
  }

  // 3. Check Target Milestones, 1:1R Dynamic Breakeven & Pre-Reversal Protection (Symmetrical BUY & SELL)
  if (isBuy) {
    if (quote.bid >= setup.tp3Price) {
      return {
        ...setup,
        lifecycle: 'TP3_COMPLETED',
        lockReason: `TP3 supply target completed at $${quote.bid.toFixed(2)} (+${setup.rewardDistanceTP3.toFixed(2)} gain)`,
      };
    }
    if (setup.reversalRiskPrice && quote.bid >= setup.reversalRiskPrice) {
      nextLifecycle = 'TAKE_PROFIT_BEFORE_REVERSAL';
      currentSL = Math.max(currentSL, setup.entryPrice);
    } else if (quote.bid >= setup.tp2Price && nextLifecycle !== 'TP2_HIT_SCALED') {
      nextLifecycle = 'TP2_HIT_SCALED';
      currentSL = Math.max(currentSL, setup.entryPrice);
    } else if (quote.bid >= setup.tp1Price) {
      nextLifecycle = 'TP1_HIT_SCALED';
      currentSL = setup.entryPrice;
    } else if (quote.bid - setup.entryPrice >= setup.riskDistanceDollars) {
      // Dynamic 1:1R Breakeven Lock ahead of micro-retracement
      currentSL = Math.max(currentSL, setup.entryPrice);
    }
  } else {
    // SHORT SCALP TARGET & REVERSAL EVALUATION
    if (quote.ask <= setup.tp3Price) {
      return {
        ...setup,
        lifecycle: 'TP3_COMPLETED',
        lockReason: `TP3 demand target completed at $${quote.ask.toFixed(2)} (+${setup.rewardDistanceTP3.toFixed(2)} gain)`,
      };
    }

    // Check Reversal Zone Alert (Before major institutional demand bounce)
    if (setup.reversalRiskPrice && quote.bid <= setup.reversalRiskPrice) {
      nextLifecycle = 'TAKE_PROFIT_BEFORE_REVERSAL';
      currentSL = Math.min(currentSL, setup.entryPrice);
    } else if (quote.ask <= setup.tp2Price && nextLifecycle !== 'TP2_HIT_SCALED') {
      nextLifecycle = 'TP2_HIT_SCALED';
      currentSL = Math.min(currentSL, setup.entryPrice);
    } else if (quote.bid <= setup.tp1Price) {
      nextLifecycle = 'TP1_HIT_SCALED';
      currentSL = setup.entryPrice;
    } else if (setup.entryPrice - quote.ask >= setup.riskDistanceDollars) {
      // Dynamic 1:1R Breakeven Lock ahead of micro-pullback
      currentSL = Math.min(currentSL, setup.entryPrice);
    }
  }

  // 4. Check Entry Trigger (if still pending entry)
  if (nextLifecycle === 'PENDING_ENTRY') {
    const isTriggered = isBuy
      ? quote.ask <= setup.entryPrice + 0.15 && quote.bid >= setup.stopLossPrice
      : quote.bid >= setup.entryPrice - 0.15 && quote.ask <= setup.stopLossPrice;

    if (isTriggered) {
      nextLifecycle = 'TRIGGERED_IN_ZONE';
    }
  }

  if (
    nextLifecycle === setup.lifecycle &&
    currentSL === setup.stopLossPrice &&
    suspensionReason === setup.suspensionReason
  ) {
    return setup;
  }

  return {
    ...setup,
    lifecycle: nextLifecycle,
    stopLossPrice: currentSL,
    suspensionReason,
  };
}
