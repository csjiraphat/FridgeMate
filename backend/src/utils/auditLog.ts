export type AuditCategory = 'ADMIN_ACTIVITY' | 'SECURITY' | 'USAGE' | 'USER_ACTIVITY';
export type AuditSeverity = 'HIGH' | 'MEDIUM' | 'LOW' | 'NONE';

interface AuditEntry {
  admin_email: string;
  action: string;
  details: string;
  actor_email?: string | null;
  target_email?: string | null;
  category?: AuditCategory;
}

// Use exact action names: UNBAN_USER must never match BAN_USER.
const policies: Record<string, { category: AuditCategory; severity: AuditSeverity }> = {
  BAN_USER: { category: 'ADMIN_ACTIVITY', severity: 'NONE' },
  UNBAN_USER: { category: 'ADMIN_ACTIVITY', severity: 'NONE' },
  DELETE_USER: { category: 'ADMIN_ACTIVITY', severity: 'NONE' },
  CREATE_RECIPE: { category: 'ADMIN_ACTIVITY', severity: 'NONE' },
  EDIT_RECIPE: { category: 'ADMIN_ACTIVITY', severity: 'NONE' },
  DELETE_RECIPE: { category: 'ADMIN_ACTIVITY', severity: 'NONE' },
  ACTIVATE_RECIPE: { category: 'ADMIN_ACTIVITY', severity: 'NONE' },
  DEACTIVATE_RECIPE: { category: 'ADMIN_ACTIVITY', severity: 'NONE' },
  TOGGLE_RECIPE: { category: 'ADMIN_ACTIVITY', severity: 'NONE' },
  LOGIN_LOCKOUT: { category: 'SECURITY', severity: 'HIGH' },
  LOGIN_SPAM_LIMIT: { category: 'SECURITY', severity: 'HIGH' },
  LOGIN_BANNED: { category: 'SECURITY', severity: 'HIGH' },
  LOGIN_FAILED: { category: 'SECURITY', severity: 'LOW' },
  TEMP_PASSWORD_LOGIN: { category: 'SECURITY', severity: 'MEDIUM' },
  SUSPICIOUS_AI_USAGE: { category: 'USAGE', severity: 'NONE' },
  SUSPICIOUS_AI_USAGE_IP: { category: 'USAGE', severity: 'NONE' },
  USER_LOGIN: { category: 'USER_ACTIVITY', severity: 'NONE' },
};

const userManagementActions = new Set(['BAN_USER', 'UNBAN_USER', 'DELETE_USER']);
const emailPattern = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/;
const isSystem = (email: string) => ['system', 'system@fridgemate.com'].includes(email.toLowerCase());

export function normalizeAuditLog<T extends AuditEntry>(log: T) {
  const policy = policies[log.action.toUpperCase()] ?? {
    category: 'USER_ACTIVITY' as const, severity: 'NONE' as const,
  };
  // Infer only old records without a structured target; never guess a user from an IP hash.
  let target = log.target_email;
  if (target === undefined) {
    if (userManagementActions.has(log.action.toUpperCase()) || policy.category === 'SECURITY' ||
        log.action.toUpperCase() === 'SUSPICIOUS_AI_USAGE' || log.action.toUpperCase() === 'USER_LOGIN') {
      target = log.details.match(emailPattern)?.[0] ?? null;
      if (!target && policy.category !== 'ADMIN_ACTIVITY' && !isSystem(log.admin_email)) {
        target = log.admin_email;
      }
    } else {
      target = null;
    }
  }
  return {
    ...log,
    actor_email: log.actor_email ?? log.admin_email,
    target_email: target?.toLowerCase().trim() || null,
    category: policy.category,
    severity: policy.severity,
  };
}
