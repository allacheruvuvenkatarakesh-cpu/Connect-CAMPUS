import { z } from 'zod';
import { ROLE_VALUES } from '../config/constants.js';

export const emailSchema = z
  .string({ required_error: 'Email is required', invalid_type_error: 'Email must be text' })
  .trim()
  .toLowerCase()
  .min(1, 'Email is required')
  .max(254, 'Email is too long')
  .email('Enter a valid email address');

// Complexity rules are applied in controllers with utils/passwordPolicy.js (they need the
// user's email/name). Here we only bound the size.
const passwordInput = z
  .string({ required_error: 'Password is required', invalid_type_error: 'Password must be text' })
  .min(1, 'Password is required')
  .max(200, 'Password is too long');

const objectId = z.string().regex(/^[a-f0-9]{24}$/i, 'Invalid id');
const name = z.string().trim().min(2, 'Name must be at least 2 characters').max(100, 'Name is too long');
const phone = z
  .string()
  .trim()
  .max(20, 'Phone number is too long')
  .regex(/^[+\d][\d\s-]*$|^$/, 'Phone may contain digits, spaces, "-" and a leading "+"');

export const loginSchema = z.object({ email: emailSchema, password: passwordInput }).strict();

/** Student self sign-up. Role is NOT accepted from the client: it is always "student". */
export const registerSchema = z
  .object({ name, email: emailSchema, password: passwordInput, department: objectId.optional() })
  .strict();

export const updateProfileSchema = z
  .object({ name: name.optional(), phone: phone.optional() })
  .strict()
  .refine((v) => Object.keys(v).length > 0, { message: 'Nothing to update' });

export const changePasswordSchema = z
  .object({ currentPassword: passwordInput, newPassword: passwordInput })
  .strict();

export const createUserSchema = z
  .object({
    name,
    email: emailSchema,
    role: z.enum(ROLE_VALUES, { errorMap: () => ({ message: 'Choose a valid role' }) }),
    password: passwordInput,
    phone: phone.optional(),
    department: objectId.nullable().optional(),
    campus: objectId.nullable().optional(),
    mustChangePassword: z.boolean().optional().default(true),
  })
  .strict();

export const updateUserSchema = z
  .object({
    name: name.optional(),
    email: emailSchema.optional(),
    role: z.enum(ROLE_VALUES, { errorMap: () => ({ message: 'Choose a valid role' }) }).optional(),
    phone: phone.optional(),
    department: objectId.nullable().optional(),
    campus: objectId.nullable().optional(),
    isActive: z.boolean().optional(),
    // Phase 4: approval authorisation for Super Admin accounts
    canApproveAnnouncements: z.boolean().optional(),
  })
  .strict()
  .refine((v) => Object.keys(v).length > 0, { message: 'Nothing to update' });

export const resetPasswordSchema = z.object({ newPassword: passwordInput }).strict();
