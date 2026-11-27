import type { WorkerBindings } from './types.js';

export interface PublishTriggerResult {
  ok: boolean;
  provider: 'cloudflare-deploy-hook' | 'github-actions' | 'unconfigured';
  message: string;
  status?: number;
}

function isTrustedCloudflareHook(value: string): boolean {
  try {
    const parsed = new URL(value);
    return (
      parsed.protocol === 'https:' &&
      parsed.hostname === 'api.cloudflare.com' &&
      parsed.pathname.startsWith('/client/v4/pages/webhooks/deploy_hooks/')
    );
  } catch {
    return false;
  }
}

export async function triggerStaticPublish(env: WorkerBindings): Promise<PublishTriggerResult> {
  const hookUrl = env.CF_DEPLOY_HOOK_URL?.trim();
  if (hookUrl) {
    if (!isTrustedCloudflareHook(hookUrl)) {
      return {
        ok: false,
        provider: 'cloudflare-deploy-hook',
        message: 'CF_DEPLOY_HOOK_URL 格式无效，必须是 Cloudflare Pages Deploy Hook HTTPS 地址。',
      };
    }
    const response = await fetch(hookUrl, { method: 'POST' });
    if (!response.ok) {
      return {
        ok: false,
        provider: 'cloudflare-deploy-hook',
        status: response.status,
        message: `触发 Cloudflare Pages 构建失败（HTTP ${response.status}）。`,
      };
    }
    return {
      ok: true,
      provider: 'cloudflare-deploy-hook',
      status: response.status,
      message: '已触发 Cloudflare Pages 重新构建与发布。',
    };
  }

  const githubToken = env.GITHUB_TOKEN?.trim();
  if (githubToken && env.GITHUB_OWNER && env.GITHUB_REPO && env.PUBLISH_WORKFLOW) {
    const dispatchUrl = `https://api.github.com/repos/${encodeURIComponent(env.GITHUB_OWNER)}/${encodeURIComponent(env.GITHUB_REPO)}/actions/workflows/${encodeURIComponent(env.PUBLISH_WORKFLOW)}/dispatches`;
    const response = await fetch(dispatchUrl, {
      method: 'POST',
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: `Bearer ${githubToken}`,
        'Content-Type': 'application/json',
        'User-Agent': 'liyuanstudio-cf-api',
        'X-GitHub-Api-Version': '2022-11-28',
      },
      body: JSON.stringify({ ref: 'main' }),
    });
    if (!response.ok) {
      return {
        ok: false,
        provider: 'github-actions',
        status: response.status,
        message: `触发 GitHub Actions 发布工作流失败（HTTP ${response.status}）。`,
      };
    }
    return {
      ok: true,
      provider: 'github-actions',
      status: response.status,
      message: '已触发 GitHub Actions 静态官网发布工作流。',
    };
  }

  return {
    ok: false,
    provider: 'unconfigured',
    message: '尚未配置 CF_DEPLOY_HOOK_URL 或 GITHUB_TOKEN，内容已保存在 D1，可等待定时同步或手动执行静态发布。',
  };
}
