import type { Context } from 'hono';

export interface WorkerSecrets {
  SESSION_SECRET?: string;
  API_KEY?: string;
  CF_DEPLOY_HOOK_URL?: string;
  GITHUB_TOKEN?: string;
}

export type WorkerBindings = Env & WorkerSecrets;

export type AccountRole = 'admin' | 'tester';

export interface AuthenticatedAdmin {
  id: string;
  email: string;
  displayName: string;
  role: AccountRole;
}

export interface AuthenticatedCliToken {
  id: string;
  name: string;
  tokenPrefix: string;
  scopes: string[];
  expiresAt: string;
  createdAt: string;
  lastUsedAt?: string;
}

export interface AppVariables {
  requestId: string;
  authMode?: 'session' | 'api-key' | 'cli-token';
  admin?: AuthenticatedAdmin;
  cliToken?: AuthenticatedCliToken;
  csrfToken?: string;
  sessionId?: string;
}

export type AppEnv = {
  Bindings: WorkerBindings;
  Variables: AppVariables;
};

export type AppContext = Context<AppEnv>;
