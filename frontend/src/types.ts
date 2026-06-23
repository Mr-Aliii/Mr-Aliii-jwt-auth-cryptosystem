/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type UserRole = 'admin' | 'moderator' | 'user';

export interface User {
  id: string;
  email: string;
  role: UserRole;
  createdAt: string;
}

export interface AuthResponse {
  accessToken: string;
  user: User;
}

export interface ApiLogEntry {
  id: string;
  timestamp: string;
  type: 'login' | 'logout' | 'signup' | 'refresh_success' | 'refresh_failed' | 'api_success' | 'api_denied' | 'token_expired' | 'debug';
  method: string;
  path: string;
  status: number;
  message: string;
  authToken?: string; // Access Token used or generated
}

export interface JwtDetails {
  raw: string;
  header: any;
  payload: any;
  signature: string;
  isValid: boolean;
  isExpired: boolean;
}
