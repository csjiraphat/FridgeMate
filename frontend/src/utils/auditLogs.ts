import type { AuditCategory, AuditLog } from '../services/api';

export const auditCategoryLabels: Record<AuditCategory, string> = {
  ADMIN_ACTIVITY: 'กิจกรรมแอดมิน',
  SECURITY: 'ความปลอดภัย',
  USAGE: 'การใช้งาน/โควตา',
  USER_ACTIVITY: 'กิจกรรมทั่วไป',
};

export const getLogCategory = (log: AuditLog): AuditCategory => log.category ?? 'USER_ACTIVITY';
export const getLogActor = (log: AuditLog) => log.actor_email ?? log.admin_email;
export const getLogTarget = (log: AuditLog) => log.target_email ?? '';
export const getLogRiskLevel = (log: AuditLog) =>
  getLogCategory(log) === 'SECURITY' ? log.severity ?? 'LOW' : 'NONE';
export const isHighRiskSecurityLog = (log: AuditLog) => getLogRiskLevel(log) === 'HIGH';
