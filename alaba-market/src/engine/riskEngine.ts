/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * ZACKS XAUUSD RISK ENGINE & LEVEL SPECIFICATION
 * Deterministic lot sizing, commission/slippage subtraction, and exact tick rounding.
 */

import { AccountRiskConfig, InstrumentSpecs, SetupLevels } from '../types/trading';
import { roundToTick } from './indicators';

export const DEFAULT_GOLD_SPECS: InstrumentSpecs = {
  symbol: 'XAUUSD',
  displayName: 'Gold / US Dollar Spot',
  tickSize: 0.01,
  pointSize: 0.01,
  pipSize: 0.10,
  contractSize: 100, // 100 troy ounces per 1 standard lot
  minLotSize: 0.01,
  maxLotSize: 100.0,
  lotStep: 0.01,
  commissionPerLot: 7.0, // $7.00 per round turn per lot
  defaultSlippage: 0.15, // $0.15/oz estimated realistic slippage
  maxAllowedSpread: 0.35, // $0.35/oz max normal spread
  quoteCurrency: 'USD',
};

export const DEFAULT_RISK_CONFIG: AccountRiskConfig = {
  balance: 10000,
  maxRiskPerTradePercent: 1.0, // 1.0% risk per trade = $100 on $10k account
  maxOpenPositions: 2,
  maxDailyDrawdownPercent: 4.0, // 4.0% daily max loss
  minNetRewardRisk: 1.5, // Minimum 1.5R net after costs
  maxAllowedSpreadUSD: 0.35,
  maxChaseAtrFraction: 0.50,
  leverage: 100, // 1:100 leverage
  enableLiveExecutionLock: false, // Default is paper trading
};

/**
 * Validates and calculates mathematically precise setup levels.
 * Guarantees that:
 * 1. Entry, SL, TP1, TP2, TP3 are on exact 0.01 tick multiples.
 * 2. Stop loss direction is strictly correct (BUY: SL < Entry; SELL: SL > Entry).
 * 3. Net reward-to-risk accounts for spread, $7/lot commission, and realistic slippage.
 */
export function calculatePreciseSetupLevels(
  direction: 'BUY' | 'SELL',
  rawEntry: number,
  rawStopLoss: number,
  currentSpread: number,
  riskConfig: AccountRiskConfig,
  specs: InstrumentSpecs = DEFAULT_GOLD_SPECS,
  tpMultipliers?: { tp1: number; tp2: number; tp3: number }
): SetupLevels {
  // 1. Tick round all inputs
  const entryPrice = roundToTick(rawEntry, specs.tickSize);
  const stopLossPrice = roundToTick(rawStopLoss, specs.tickSize);

  // Directional sanity check
  if (direction === 'BUY' && stopLossPrice >= entryPrice) {
    throw new Error(`Invalid BUY Stop Loss: SL (${stopLossPrice}) must be strictly below Entry (${entryPrice})`);
  }
  if (direction === 'SELL' && stopLossPrice <= entryPrice) {
    throw new Error(`Invalid SELL Stop Loss: SL (${stopLossPrice}) must be strictly above Entry (${entryPrice})`);
  }

  const riskDistanceDollars = roundToTick(Math.abs(entryPrice - stopLossPrice), specs.tickSize);
  const riskDistancePoints = Math.round(riskDistanceDollars / specs.pointSize);

  if (riskDistanceDollars <= 0) {
    throw new Error(`Zero or negative risk distance: entry=${entryPrice}, stopLoss=${stopLossPrice}`);
  }

  // Calculate Target Price Coordinates
  let tp1Price = 0;
  let tp2Price = 0;
  let tp3Price = 0;

  // Target multipliers (supports First-Passage high-hit-rate scalp geometry when passed explicitly)
  const tp1Mult = tpMultipliers?.tp1 ?? 1.90;
  const tp2Mult = tpMultipliers?.tp2 ?? 2.65;
  const tp3Mult = tpMultipliers?.tp3 ?? 3.60;

  if (direction === 'BUY') {
    tp1Price = roundToTick(entryPrice + (riskDistanceDollars * tp1Mult), specs.tickSize);
    tp2Price = roundToTick(entryPrice + (riskDistanceDollars * tp2Mult), specs.tickSize);
    tp3Price = roundToTick(entryPrice + (riskDistanceDollars * tp3Mult), specs.tickSize);
  } else {
    tp1Price = roundToTick(entryPrice - (riskDistanceDollars * tp1Mult), specs.tickSize);
    tp2Price = roundToTick(entryPrice - (riskDistanceDollars * tp2Mult), specs.tickSize);
    tp3Price = roundToTick(entryPrice - (riskDistanceDollars * tp3Mult), specs.tickSize);
  }

  const rewardDistanceTP1 = roundToTick(Math.abs(tp1Price - entryPrice), specs.tickSize);
  const rewardDistanceTP2 = roundToTick(Math.abs(tp2Price - entryPrice), specs.tickSize);
  const rewardDistanceTP3 = roundToTick(Math.abs(tp3Price - entryPrice), specs.tickSize);

  // Calculate Position Sizing
  // Dollar amount to risk:
  const targetRiskDollars = (Math.min(riskConfig.balance,riskConfig.equity ?? riskConfig.balance) * riskConfig.maxRiskPerTradePercent) / 100;

  // Cost per 1.00 lot:
  // Move of $1.00 = $100 per lot (contractSize = 100)
  const priceRiskPerLot = riskDistanceDollars * specs.contractSize;
  const spreadCostPerLot = currentSpread * specs.contractSize;
  const slippageCostPerLot = specs.defaultSlippage * specs.contractSize;
  const commissionCostPerLot = specs.commissionPerLot;

  const totalCostPerLot = priceRiskPerLot + spreadCostPerLot + slippageCostPerLot + commissionCostPerLot;

  // Raw lot calculation
  let rawLots = Math.min(riskConfig.lotCap ?? specs.maxLotSize,targetRiskDollars / totalCostPerLot);

  // Step constraint & clamp
  rawLots = Math.floor(rawLots / specs.lotStep + 1e-9) * specs.lotStep;
  rawLots = rawLots < specs.minLotSize ? 0 : Math.min(specs.maxLotSize, rawLots);
  const positionSizeLots = Number(rawLots.toFixed(6));

  // Effective actual costs for this position size
  const actualPriceRiskDollars = riskDistanceDollars * specs.contractSize * positionSizeLots;
  const effectiveSpreadCost = currentSpread * specs.contractSize * positionSizeLots;
  const effectiveCommissionCost = specs.commissionPerLot * positionSizeLots;
  const effectiveSlippageCost = specs.defaultSlippage * specs.contractSize * positionSizeLots;

  const totalEffectiveRiskDollars = roundToTick(
    actualPriceRiskDollars + effectiveSpreadCost + effectiveCommissionCost + effectiveSlippageCost
  );

  // Effective net reward at TP1
  const grossRewardTP1 = rewardDistanceTP1 * specs.contractSize * positionSizeLots;
  const netRewardTP1 = grossRewardTP1 - effectiveSpreadCost - effectiveCommissionCost - effectiveSlippageCost;

  const grossRR = Math.round((rewardDistanceTP1 / riskDistanceDollars) * 100) / 100;
  const netRR = totalEffectiveRiskDollars > 0
    ? Math.round((netRewardTP1 / totalEffectiveRiskDollars) * 100) / 100
    : 0;

  // Required Margin Calculation: (Price * ContractSize * Lots) / Leverage
  const notionalValue = entryPrice * specs.contractSize * positionSizeLots;
  const requiredMarginDollars = roundToTick(notionalValue / riskConfig.leverage);

  return {
    direction,
    entryPrice,
    stopLossPrice,
    tp1Price,
    tp2Price,
    tp3Price,
    invalidationPrice: stopLossPrice,
    riskDistanceDollars,
    riskDistancePoints,
    rewardDistanceTP1,
    rewardDistanceTP2,
    rewardDistanceTP3,
    grossRR,
    netRR,
    positionSizeLots,
    riskDollars: totalEffectiveRiskDollars,
    requiredMarginDollars,
    effectiveSpreadCost: roundToTick(effectiveSpreadCost),
    effectiveCommissionCost: roundToTick(effectiveCommissionCost),
    effectiveSlippageCost: roundToTick(effectiveSlippageCost),
  };
}
