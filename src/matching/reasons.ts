import type { Decision, MatchReason, MatchStatus, RuleType } from './types'

export function reason(ruleId: string, ruleType: RuleType, status: MatchStatus,
  messageZh: string, messageEn: string, extra: Partial<MatchReason> = {}): MatchReason {
  return { ...extra, ruleId, ruleType, status, messageZh, messageEn }
}

export function decide(reasons: MatchReason[]): Decision {
  const matchedRules = reasons.filter(r => r.status === 'MATCHED')
  const conflicts = reasons.filter(r => r.status === 'EXCLUDED')
  const pendingChecks = reasons.filter(r => r.status === 'NEEDS_CONFIRMATION')
  return {
    status: conflicts.length ? 'EXCLUDED' : pendingChecks.length ? 'NEEDS_CONFIRMATION' : 'MATCHED',
    matchedRules, conflicts, pendingChecks,
  }
}
