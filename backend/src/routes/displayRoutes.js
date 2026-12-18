import { Router } from 'express';
import { PERMISSIONS as P } from '../config/permissions.js';
import {
  getBrandingHandler,
  getDeliveries,
  getDisplayFeed,
  publish,
  putBranding,
  removeContent,
  retry,
} from '../controllers/displayController.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { requireDb } from '../middleware/requireDb.js';
import { requireAnyPermission, requirePermission } from '../middleware/roleMiddleware.js';
import { validateBody, validateQuery } from '../middleware/validationMiddleware.js';
import { brandingSchema, deliveriesQuery, publishSchema } from '../validation/screenSchemas.js';

/**
 * Display engine routes.
 *   public  GET  /display/screens/:ident        live display page feed (approved, published content only)
 *   public  GET  /display/branding              college name + logo for display pages
 *   operator POST /display/publish              announcements:publish (LED Operator, Super Admin)
 *   operator POST /display/deliveries/:id/retry announcements:publish
 *   operator DELETE /display/content/:id        announcements:publish
 *   monitor GET  /display/deliveries            screens:monitor or announcements:publish
 *   admin   PUT  /display/branding              settings:manage
 */
const router = Router();
router.use(requireDb);

router.get('/screens/:ident', getDisplayFeed);
router.get('/branding', getBrandingHandler);

const canPublish = [authenticate, requirePermission(P.ANN_PUBLISH)];
router.post('/publish', ...canPublish, validateBody(publishSchema), publish);
router.post('/deliveries/:id/retry', ...canPublish, retry);
router.delete('/content/:id', ...canPublish, removeContent);

router.get('/deliveries', authenticate, requireAnyPermission(P.SCREENS_MONITOR, P.ANN_PUBLISH), validateQuery(deliveriesQuery), getDeliveries);

router.put('/branding', authenticate, requirePermission(P.SETTINGS_MANAGE), validateBody(brandingSchema), putBranding);

export default router;
