import { Router } from 'express';
import { PERMISSIONS } from '../config/permissions.js';
import {
  changePassword,
  getProfile,
  login,
  logout,
  logoutAll,
  refresh,
  register,
  signupConfig,
  updateProfile,
} from '../controllers/authController.js';
import { createUser } from '../controllers/userController.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { loginLimiter, registerLimiter, sensitiveAuthLimiter } from '../middleware/rateLimiters.js';
import { requireDb } from '../middleware/requireDb.js';
import { requirePermission } from '../middleware/roleMiddleware.js';
import { validateBody } from '../middleware/validate.js';
import {
  changePasswordSchema,
  createUserSchema,
  loginSchema,
  registerSchema,
  updateProfileSchema,
} from '../validation/authSchemas.js';

const router = Router();
router.use(requireDb);

// Public
router.post('/login', loginLimiter, validateBody(loginSchema), login);
router.get('/signup-config', signupConfig);
router.post('/signup', registerLimiter, validateBody(registerSchema), register); // student self sign-up (college email only)
router.post('/refresh', sensitiveAuthLimiter, refresh);
router.post('/logout', logout);

// Authenticated
router.post('/logout-all', authenticate, logoutAll);
router.get('/profile', authenticate, getProfile);
router.put('/profile', authenticate, validateBody(updateProfileSchema), updateProfile);
router.put('/password', sensitiveAuthLimiter, authenticate, validateBody(changePasswordSchema), changePassword);

// Admin creates any account here. Students may also use POST /signup (college email only, when enabled).
router.post(
  '/register',
  authenticate,
  requirePermission(PERMISSIONS.USERS_MANAGE),
  validateBody(createUserSchema),
  createUser,
);

export default router;
