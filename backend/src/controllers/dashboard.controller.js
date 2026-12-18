import { getDbState } from '../config/db.js';
import { ANNOUNCEMENT_STATUS } from '../config/constants.js';
import { Announcement, AuditLog, Gateway, Schedule, Screen } from '../models/index.js';
import { effectiveConnectionStatus } from '../services/screenStatus.js';
import { ok } from '../utils/apiResponse.js';

export async function getDashboardSummary(_req, res) {
  const now = new Date();

  const [screens, gateways, totalAnnouncements, pending, published, scheduled, recentActivity] = await Promise.all([
    Screen.find({ isActive: true }).select('lastHeartbeatAt integrationMode isDemo').lean(),
    Gateway.find({ isActive: true }).select('lastHeartbeatAt isSimulated').lean(),
    Announcement.countDocuments({}),
    Announcement.countDocuments({ status: ANNOUNCEMENT_STATUS.PENDING }),
    Announcement.countDocuments({ status: ANNOUNCEMENT_STATUS.PUBLISHED }),
    Schedule.countDocuments({ isActive: true }),
    AuditLog.find({})
      .sort({ createdAt: -1 })
      .limit(10)
      .populate({ path: 'actor', select: 'name role' })
      .lean(),
  ]);

  const screenCounts = { total: screens.length, online: 0, offline: 0, unknown: 0, simulated: 0, hardware: 0, demo: 0 };
  for (const s of screens) {
    screenCounts[effectiveConnectionStatus(s, now)] += 1;
    screenCounts[s.integrationMode] += 1;
    if (s.isDemo) screenCounts.demo += 1;
  }

  const gatewayCounts = { total: gateways.length, online: 0, offline: 0, unknown: 0 };
  for (const g of gateways) gatewayCounts[effectiveConnectionStatus(g, now)] += 1;

  return ok(res, {
    screens: screenCounts,
    gateways: gatewayCounts,
    announcements: { total: totalAnnouncements, pendingApproval: pending, published },
    schedules: { active: scheduled },
    recentActivity: recentActivity.map((a) => ({
      id: a._id,
      action: a.action,
      entityType: a.entityType,
      message: a.message,
      outcome: a.outcome,
      actor: a.actor ? { name: a.actor.name, role: a.actor.role } : { name: 'System', role: 'system' },
      at: a.createdAt,
    })),
    systemHealth: {
      api: 'up',
      database: getDbState(),
      uptimeSeconds: Math.round(process.uptime()),
    },
    generatedAt: now.toISOString(),
  });
}
