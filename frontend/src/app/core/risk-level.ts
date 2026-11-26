import { RiskLevel, TaskPrediction } from './services/task.service';

export type RiskFilter = 'all' | RiskLevel;

export const RISK_BOUNDARIES = {
  veryHigh: 0.6720226014610423,
  high: 0.47028575870349404,
  medium: 0.237057370700807,
  low: 0.11865540902281878,
} as const;

export function riskLevelForScore(score: number): RiskLevel {
  if (score < RISK_BOUNDARIES.low) return 'very_low';
  if (score < RISK_BOUNDARIES.medium) return 'low';
  if (score < RISK_BOUNDARIES.high) return 'medium';
  if (score < RISK_BOUNDARIES.veryHigh) return 'high';
  return 'very_high';
}

export function riskLabel(level: RiskLevel | null | undefined): string {
  switch (level) {
    case 'very_high': return '极高风险';
    case 'high': return '高风险';
    case 'medium': return '中风险';
    case 'low': return '低风险';
    case 'very_low': return '极低风险';
    default: return '待分析';
  }
}

export function predictionLabel(prediction: TaskPrediction | null): string {
  switch (prediction) {
    case 'generated': return '疑似 AI 生成';
    case 'original': return '疑似真实';
    case 'not_applicable': return '不适用';
    default: return '无判定';
  }
}

export function riskBackground(level: RiskLevel | null | undefined): string {
  switch (level) {
    case 'very_high': return '#ffcdd2';
    case 'high': return '#fff3e0';
    case 'medium': return '#fff9c4';
    case 'low': return '#c8e6c9';
    case 'very_low': return '#e8f5e9';
    default: return '#f5f5f5';
  }
}

export function riskForeground(level: RiskLevel | null | undefined): string {
  switch (level) {
    case 'very_high': return '#d32f2f';
    case 'high': return '#f57c00';
    case 'medium': return '#f9a825';
    case 'low': return '#66bb6a';
    case 'very_low': return '#388e3c';
    default: return '#9e9e9e';
  }
}
