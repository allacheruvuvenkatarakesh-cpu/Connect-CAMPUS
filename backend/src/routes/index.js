import { Router } from 'express';
import { PERMISSIONS } from '../config/permissions.js';
import { getDashboardSummary } from '../controllers/dashboard.controller.js';
import { getHealth, getLiveness, getReadiness } from '../controllers/health.controller.js';
import systemRoutes from './systemRoutes.js';
import { getSimulatorContent } from '../controllers/simulator.controller.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { requireDb } from '../middleware/requireDb.js';
import { requirePermission } from '../middleware/roleMiddleware.js';
import aiRoutes from './aiRoutes.js';
import erpRoutes from './erpRoutes.js';
import ledRoutes from './ledRoutes.js';
import mobileRoutes from './mobileRoutes.js';
import announcementRoutes from './announcementRoutes.js';
import approvalRoutes from './approvalRoutes.js';
import authRoutes from './authRoutes.js';
import displayRoutes from './displayRoutes.js';
import emergencyRoutes from './emergencyRoutes.js';
import gatewayRoutes from './gatewayRoutes.js';
import mediaRoutes from './mediaRoutes.js';
import notificationRoutes from './notificationRoutes.js';
import referenceRoutes from './referenceRoutes.js';
import scheduleRoutes from './scheduleRoutes.js';
import screenRoutes from './screenRoutes.js';
import userRoutes from './userRoutes.js';

/**
 * Route protection summary:
 *   /health                         public
 *   /auth/login, /refresh, /logout  public (refresh/logout need the httpOnly cookie + CSRF header)
 *   /display/screens/:ident         public: approved & published content for a display page
 *                                   (optional per-screen display key)
 *   /display/branding (GET)         public: college name + logo
 *   /media/:id/file                 signed URL, or media currently on an active display
 *   /gateways/:id/heartbeat         gateway API key (X-Gateway-Key), no user session
 *   /simulator/screens/:id/content  public, legacy Phase 1 simulator feed (kept for compatibility)
 *   everything else                 authenticate + permission check
 */
const router = Router();

router.get('/health', getHealth);
router.get('/health/live', getLiveness); // Phase 11: container probes
router.get('/health/ready', getReadiness);
router.use('/system', systemRoutes); // Phase 11: monitoring (Super Admin / Principal)

router.use('/auth', authRoutes);
router.use('/users', userRoutes);
router.use('/announcements', announcementRoutes);
router.use('/approvals', approvalRoutes);
router.use('/notifications', notificationRoutes);
router.use('/screens', screenRoutes);
router.use('/display', displayRoutes);
router.use('/gateways', gatewayRoutes);
router.use('/media', mediaRoutes);
router.use('/schedules', scheduleRoutes); // Phase 6
router.use('/emergency', emergencyRoutes); // Phase 6
router.use('/ai', aiRoutes); // Phase 7
router.use('/erp', erpRoutes); // Phase 8
router.use('/led', ledRoutes); // Phase 9
router.use('/mobile', mobileRoutes); // Phase 10
router.use('/', referenceRoutes); // GET /campuses, GET /departments

router.get('/dashboard/summary', requireDb, authenticate, requirePermission(PERMISSIONS.DASHBOARD_READ), getDashboardSummary);

router.get('/simulator/screens/:id/content', requireDb, getSimulatorContent);

export default router;
