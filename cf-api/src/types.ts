import type { Context } from 'hono';

export interface WorkerSecrets {
  SESSION_SECRET?: string;
  API_KEY?: string;
  CF_DEPLOY_HOOK_URL?: string;
  GITHUB_TOKEN?: string;
}

export type WorkerBindings = Env & WorkerSecrets;

export interface AuthenticatedAdmin {
  id: string;
  email: string;
  displayName: string;
}

export interface AppVariables {
  requestId: string;
  authMode?: 'session' | 'api-key';
  admin?: AuthenticatedAdmin;
  csrfToken?: string;
  sessionId?: string;
}

export type AppEnv = {
  Bindings: WorkerBindings;
  Variables: AppVariables;
};

export type AppContext = Context<AppEnv>;
