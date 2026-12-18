import { createContext } from 'react';

/**
 * Value shape:
 * {
 *   status: 'loading' | 'authenticated' | 'anonymous',
 *   user, sessionMessage,
 *   login(email, password), logout(), logoutAll(), setUser(user),
 *   applySession(session), can(permission | permission[])
 * }
 */
export const AuthContext = createContext(null);
