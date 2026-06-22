/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import express, { Request, Response, NextFunction } from "express";
import cookieParser from "cookie-parser";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import path from "path";
import { createServer as createViteServer } from "vite";

interface DbUser {
  id: string;
  email: string;
  passwordHash: string;
  role: 'admin' | 'moderator' | 'user';
  createdAt: string;
}

interface ServerLog {
  id: string;
  timestamp: string;
  type: 'login' | 'logout' | 'signup' | 'refresh_success' | 'refresh_failed' | 'api_success' | 'api_denied' | 'token_expired' | 'debug';
  method: string;
  path: string;
  status: number;
  message: string;
  authToken?: string;
}

// Global In-Memory Stateful DB
const users: DbUser[] = [];
const refreshTokensStore = new Set<string>();
const serverLogs: ServerLog[] = [];

// Secrets - fallback configurations
const ACCESS_TOKEN_SECRET = process.env.ACCESS_TOKEN_SECRET || "access_sec_99182312_development_fallback_secret_key";
const REFRESH_TOKEN_SECRET = process.env.REFRESH_TOKEN_SECRET || "refresh_sec_88471239_development_fallback_secret_key";

// Helper to push server logs
const addServerLog = (
  type: ServerLog['type'],
  method: string,
  path: string,
  status: number,
  message: string,
  authToken?: string
) => {
  const newLog: ServerLog = {
    id: "log_" + Math.random().toString(36).substring(2, 9),
    timestamp: new Date().toISOString(),
    type,
    method,
    path,
    status,
    message,
    authToken: authToken ? `${authToken.substring(0, 15)}...${authToken.substring(authToken.length - 12)}` : undefined
  };
  serverLogs.unshift(newLog);
  if (serverLogs.length > 50) {
    serverLogs.pop();
  }
};

// Seed Users on initialization
const seedUsers = async () => {
  try {
    const seedData = [
      { email: "admin@system.com", password: "admin123", role: "admin" as const },
      { email: "moderator@system.com", password: "mod123", role: "moderator" as const },
      { email: "user@system.com", password: "user123", role: "user" as const },
    ];

    for (const item of seedData) {
      const passwordHash = await bcrypt.hash(item.password, 10);
      users.push({
        id: "u_" + Math.random().toString(36).substring(2, 9),
        email: item.email,
        passwordHash,
        role: item.role,
        createdAt: new Date().toISOString(),
      });
    }
    console.log("Database seeded successfully with users:", users.map(u => `${u.email} (${u.role})`));
  } catch (error) {
    console.error("Error seeding users:", error);
  }
};

// Types for auth-extended Request
export interface AuthRequest extends Request {
  user?: {
    id: string;
    email: string;
    role: 'admin' | 'moderator' | 'user';
  };
}

// Authentication Middleware for Access Tokens
const authenticateToken = (req: AuthRequest, res: Response, next: NextFunction): void => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];

  if (!token) {
    addServerLog('api_denied', req.method, req.originalUrl, 401, 'Unauthorized: Access Token missing');
    res.status(401).json({ error: "Access token required" });
    return;
  }

  jwt.verify(token, ACCESS_TOKEN_SECRET, (err: any, decoded: any) => {
    if (err) {
      if (err.name === 'TokenExpiredError') {
        addServerLog('token_expired', req.method, req.originalUrl, 401, 'Unauthorized: Access Token expired', token);
        res.status(401).json({ code: "TOKEN_EXPIRED", error: "Access token expired" });
        return;
      }
      addServerLog('api_denied', req.method, req.originalUrl, 403, 'Forbidden: Invalid Access Token', token);
      res.status(403).json({ error: "Invalid access token" });
      return;
    }

    req.user = {
      id: decoded.sub,
      email: decoded.email,
      role: decoded.role
    };
    next();
  });
};

// Role Authorization Middleware
const authorizeRoles = (roles: Array<'admin' | 'moderator' | 'user'>) => {
  return (req: AuthRequest, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }

    if (!roles.includes(req.user.role)) {
      addServerLog('api_denied', req.method, req.originalUrl, 403, `Forbidden: User role '${req.user.role}' lacks permission. Required roles: ${roles.join(', ')}`);
      res.status(403).json({ error: "Access forbidden: insufficient privilege level" });
      return;
    }

    next();
  };
};

// Express initialization
async function startServer() {
  const app = express();
  const PORT = 3000;

  // Setup seed database
  await seedUsers();

  app.use(express.json());
  app.use(cookieParser());

  // API logging middleware
  app.use((req, res, next) => {
    // Intercept finish response for debugging logs if needed
    next();
  });

  // --- PUBLIC ENDPOINTS ---
  app.get("/api/public/data", (req, res) => {
    addServerLog('api_success', 'GET', '/api/public/data', 200, 'Public resource requested and delivered');
    res.json({
      message: "This is public text accessible to anyone worldwide, even unauthenticated clients.",
      timestamp: new Date().toISOString(),
      serverHost: "Express (Node.js)"
    });
  });

  // --- DEBUG ENDPOINTS ---
  app.get("/api/debug/users", (req, res) => {
    // Return sanitized list for active UI display
    const sanitizedUsers = users.map(u => ({
      id: u.id,
      email: u.email,
      role: u.role,
      createdAt: u.createdAt
    }));
    res.json(sanitizedUsers);
  });

  app.get("/api/debug/logs", (req, res) => {
    res.json(serverLogs);
  });

  app.post("/api/debug/reset-db", async (req, res) => {
    users.length = 0;
    refreshTokensStore.clear();
    serverLogs.length = 0;
    await seedUsers();
    addServerLog('debug', 'POST', '/api/debug/reset-db', 200, 'Mock database re-seeded and logs cleared');
    res.json({ message: "Database reinitialized successfully" });
  });

  // --- AUTH ENDPOINTS ---

  // signup
  app.post("/api/auth/register", async (req, res) => {
    const { email, password, role } = req.body;

    if (!email || !password) {
      addServerLog('signup', 'POST', '/api/auth/register', 400, 'Signup failed: Missing email/password');
      res.status(400).json({ error: "Email and password are required" });
      return;
    }

    if (password.length < 6) {
      addServerLog('signup', 'POST', '/api/auth/register', 400, 'Signup failed: Password under 6 characters');
      res.status(400).json({ error: "Password must be at least 6 characters long" });
      return;
    }

    const emailNormalized = email.toLowerCase().trim();
    const userExists = users.some(u => u.email === emailNormalized);
    if (userExists) {
      addServerLog('signup', 'POST', '/api/auth/register', 409, `Signup failed: Email '${emailNormalized}' already in use`);
      res.status(409).json({ error: "User with this email already exists" });
      return;
    }

    const userRole = (role && ['admin', 'moderator', 'user'].includes(role)) ? role : 'user';

    try {
      const passwordHash = await bcrypt.hash(password, 10);
      const newUser: DbUser = {
        id: "u_" + Math.random().toString(36).substring(2, 9),
        email: emailNormalized,
        passwordHash,
        role: userRole,
        createdAt: new Date().toISOString()
      };

      users.push(newUser);

      // Issue tokens immediately
      const tokenExpiresIn = req.body.devMode ? "30s" : "15m";
      const accessToken = jwt.sign(
        { sub: newUser.id, email: newUser.email, role: newUser.role },
        ACCESS_TOKEN_SECRET,
        { expiresIn: tokenExpiresIn }
      );

      const refreshToken = jwt.sign(
        { sub: newUser.id },
        REFRESH_TOKEN_SECRET,
        { expiresIn: "7d" }
      );

      refreshTokensStore.add(refreshToken);

      res.cookie("refreshToken", refreshToken, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        maxAge: 7 * 24 * 60 * 60 * 1000 // 7 days
      });

      addServerLog('signup', 'POST', '/api/auth/register', 201, `Account created for '${newUser.email}' as '${newUser.role}'`, accessToken);

      res.status(201).json({
        accessToken,
        user: {
          id: newUser.id,
          email: newUser.email,
          role: newUser.role,
          createdAt: newUser.createdAt
        }
      });
    } catch (err: any) {
      console.error(err);
      res.status(500).json({ error: "Internal Register Server Error" });
    }
  });

  // login
  app.post("/api/auth/login", async (req, res): Promise<void> => {
    const { email, password, devMode } = req.body;

    if (!email || !password) {
      addServerLog('login', 'POST', '/api/auth/login', 400, 'Login failed: Missing email or password');
      res.status(400).json({ error: "Email and password are required" });
      return;
    }

    const emailNormalized = email.toLowerCase().trim();
    const user = users.find(u => u.email === emailNormalized);

    if (!user) {
      addServerLog('login', 'POST', '/api/auth/login', 401, `Login failed: Account not found for '${emailNormalized}'`);
      res.status(401).json({ error: "Invalid email or password" });
      return;
    }

    const match = await bcrypt.compare(password, user.passwordHash);
    if (!match) {
      addServerLog('login', 'POST', '/api/auth/login', 401, `Login failed: Incorrect password for '${emailNormalized}'`);
      res.status(401).json({ error: "Invalid email or password" });
      return;
    }

    // Token times: devMode = 30 seconds for easy visual testing of expiration & auto-refresh
    const tokenExpiresIn = devMode ? "30s" : "15m";
    const accessToken = jwt.sign(
      { sub: user.id, email: user.email, role: user.role },
      ACCESS_TOKEN_SECRET,
      { expiresIn: tokenExpiresIn }
    );

    const refreshToken = jwt.sign(
      { sub: user.id },
      REFRESH_TOKEN_SECRET,
      { expiresIn: "7d" }
    );

    refreshTokensStore.add(refreshToken);

    res.cookie("refreshToken", refreshToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: 7 * 24 * 60 * 60 * 1000 // 7 days
    });

    addServerLog('login', 'POST', '/api/auth/login', 200, `User '${user.email}' logged in. Access Token (${tokenExpiresIn}) generated.`, accessToken);

    res.status(200).json({
      accessToken,
      user: {
        id: user.id,
        email: user.email,
        role: user.role,
        createdAt: user.createdAt
      }
    });
  });

  // check refresh token / fetch new access token (with rotation)
  app.post("/api/auth/refresh", (req, res): void => {
    const refreshToken = req.cookies.refreshToken;
    const { devMode } = req.body;

    if (!refreshToken) {
      addServerLog('refresh_failed', 'POST', '/api/auth/refresh', 401, 'Token refresh failed: Refresh Token cookie missing');
      res.status(401).json({ error: "Refresh token missing" });
      return;
    }

    if (!refreshTokensStore.has(refreshToken)) {
      addServerLog('refresh_failed', 'POST', '/api/auth/refresh', 403, 'Token refresh failed: Token has been revoked or spent');
      res.status(403).json({ error: "Refresh token is invalid or has been revoked" });
      return;
    }

    jwt.verify(refreshToken, REFRESH_TOKEN_SECRET, (err: any, decoded: any) => {
      if (err) {
        addServerLog('refresh_failed', 'POST', '/api/auth/refresh', 401, 'Token refresh failed: Refresh Token signature invalid/expired');
        refreshTokensStore.delete(refreshToken);
        res.status(401).json({ error: "Refresh token expired or invalid" });
        return;
      }

      const userId = decoded.sub;
      const user = users.find(u => u.id === userId);

      if (!user) {
        addServerLog('refresh_failed', 'POST', '/api/auth/refresh', 401, 'Token refresh failed: Matching user not found');
        refreshTokensStore.delete(refreshToken);
        res.status(401).json({ error: "User associated with token not found" });
        return;
      }

      // Refresh Token Rotation (RTR): Invalidate the old refresh token and issue a new one
      refreshTokensStore.delete(refreshToken);

      const newRefreshToken = jwt.sign(
        { sub: user.id },
        REFRESH_TOKEN_SECRET,
        { expiresIn: "7d" }
      );
      refreshTokensStore.add(newRefreshToken);

      res.cookie("refreshToken", newRefreshToken, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        maxAge: 7 * 24 * 60 * 60 * 1000
      });

      const tokenExpiresIn = devMode ? "30s" : "15m";
      const newAccessToken = jwt.sign(
        { sub: user.id, email: user.email, role: user.role },
        ACCESS_TOKEN_SECRET,
        { expiresIn: tokenExpiresIn }
      );

      addServerLog('refresh_success', 'POST', '/api/auth/refresh', 200, `Refresh successful for '${user.email}'. Rotated Refresh Token & issued new Access Token.`, newAccessToken);

      res.status(200).json({
        accessToken: newAccessToken
      });
    });
  });

  // logout
  app.post("/api/auth/logout", (req, res): void => {
    const refreshToken = req.cookies.refreshToken;
    if (refreshToken) {
      refreshTokensStore.delete(refreshToken);
    }

    res.clearCookie("refreshToken", {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax"
    });

    addServerLog('logout', 'POST', '/api/auth/logout', 200, 'User logged out, cookie removed and refresh whitelist updated');
    res.json({ success: true, message: "Logged out successfully" });
  });

  // check self
  app.get("/api/auth/me", authenticateToken as any, (req: AuthRequest, res) => {
    const user = users.find(u => u.id === req.user?.id);
    if (!user) {
      res.status(404).json({ error: "User not found" });
      return;
    }
    res.json({
      user: {
        id: user.id,
        email: user.email,
        role: user.role,
        createdAt: user.createdAt
      }
    });
  });

  // --- PROTECTED ENDPOINTS (ROLE-BASED STATUS ENDPOINTS) ---

  // User Protected Area
  app.get("/api/protected/user", authenticateToken as any, authorizeRoles(['user', 'moderator', 'admin']), (req: AuthRequest, res) => {
    addServerLog('api_success', 'GET', '/api/protected/user', 200, `User protected area accessed by '${req.user?.email}' (${req.user?.role})`);
    res.json({
      message: `Access granted! Welcome to the User Protected Workspace.`,
      user: req.user,
      featureHighlights: [
        "Interactive token refresh simulation",
        "Encrypted credential verification with bcrypt",
        "Stateless API authorization via claims"
      ],
      serverTimestamp: new Date().toISOString()
    });
  });

  // Moderator Protected Area
  app.get("/api/protected/moderator", authenticateToken as any, authorizeRoles(['moderator', 'admin']), (req: AuthRequest, res) => {
    addServerLog('api_success', 'GET', '/api/protected/moderator', 200, `Moderator protected area accessed by '${req.user?.email}' (${req.user?.role})`);
    res.json({
      message: `Access granted! Welcome to the Moderator Action Center.`,
      user: req.user,
      moderatorTools: [
        "Flag review queue (Idle)",
        "Inspect application parameters",
        "Examine decrypted claims mapping table"
      ],
      serverTimestamp: new Date().toISOString()
    });
  });

  // Admin Protected Area
  app.get("/api/protected/admin", authenticateToken as any, authorizeRoles(['admin']), (req: AuthRequest, res) => {
    addServerLog('api_success', 'GET', '/api/protected/admin', 200, `Admin protected area accessed by '${req.user?.email}' (${req.user?.role})`);
    res.json({
      message: `Access granted! Welcome to the Master Administrative Console.`,
      user: req.user,
      adminPowerActions: [
        "Clear all refresh token whitelists",
        "Cycle cryptographic token signatures",
        "View full backend user schema"
      ],
      activeDbUsersCount: users.length,
      serverTimestamp: new Date().toISOString()
    });
  });


  // --- VITE DEV OR PROD COMPILATION STATIC SERVING ---
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`JWT Server running on http://localhost:${PORT}`);
  });
}

startServer().catch(err => {
  console.error("Failed to start JWT system server:", err);
});
