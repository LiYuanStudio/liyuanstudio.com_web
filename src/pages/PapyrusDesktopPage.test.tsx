import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { PapyrusDesktopPage } from './PapyrusDesktopPage.js';
import { expectNoAccessibilityViolations } from '../test/accessibility.js';

const RELEASES_API_URL =
  'https://api.github.com/repos/LiYuanStudio/Papyrus_Desktop/releases?per_page=20';

const BA14_ASSET_NAMES = [
  'Papyrus.Desktop-Linux-amd64.deb',
  'Papyrus.Desktop-Linux-x86_64.AppImage',
  'Papyrus.Desktop-macOS-arm64.dmg',
  'Papyrus.Desktop-macOS-x64.dmg',
  'Papyrus.Desktop-Setup.exe',
] as const;

function response(data: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => data,
  } as Response;
}

function release(
  tagName: string,
  publishedAt: string,
  {
    prerelease = true,
    draft = false,
    assetNames = BA14_ASSET_NAMES,
  }: {
    prerelease?: boolean;
    draft?: boolean;
    assetNames?: readonly string[];
  } = {},
) {
  return {
    tag_name: tagName,
    published_at: publishedAt,
    prerelease,
    draft,
    assets: assetNames.map((name) => ({
      name,
      browser_download_url:
        `https://github.com/LiYuanStudio/Papyrus_Desktop/releases/download/${tagName}/${name}`,
    })),
  };
}

function requestUrl(input: RequestInfo | URL): string {
  return typeof input === 'string' ? input : input.toString();
}

function installFetchMock({
  releases = [release('v2.0.0-beta.14', '2026-07-23T17:33:53Z')],
  releaseStatus = 200,
  releaseError,
}: {
  releases?: unknown;
  releaseStatus?: number;
  releaseError?: Error;
} = {}) {
  const fetchMock = vi.fn((input: RequestInfo | URL) => {
    const url = requestUrl(input);
    if (url === RELEASES_API_URL) {
      if (releaseError) return Promise.reject(releaseError);
      return Promise.resolve(response(releases, releaseStatus));
    }
    return Promise.resolve(response({ message: 'Not found' }, 404));
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

describe('PapyrusDesktopPage', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>(() => {})));
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('renders the product sections in order without any account links', () => {
    render(<PapyrusDesktopPage />);

    const headings = within(screen.getByRole('main'))
      .getAllByRole('heading', { level: 2 })
      .map((heading) => heading.textContent);

    expect(headings).toEqual([
      '从记下来，到真正掌握',
      '技术不该抢镜，但应该让人放心。',
      '为你的电脑准备好',
      '保持透明，也保持可塑。',
    ]);
    expect(screen.queryByRole('link', { name: /登录|注册|工作台/ })).not.toBeInTheDocument();
  });

  it('selects the newest prerelease by publication time and renders its actual assets', async () => {
    vi.spyOn(navigator, 'platform', 'get').mockReturnValue('Win32');
    const fetchMock = installFetchMock({
      releases: [
        release('v1.2.4', '2026-07-24T10:00:00Z', { prerelease: false }),
        release('v2.0.0-beta.13', '2026-07-18T17:44:03Z'),
        release('v2.0.0-beta.15-draft', '2026-07-24T11:00:00Z', { draft: true }),
        release('v2.0.0-beta.14', '2026-07-23T17:33:53Z'),
      ],
    });
    const { container } = render(<PapyrusDesktopPage />);

    expect(screen.getByText('正在获取最新测试版…')).toBeInTheDocument();
    expect(await screen.findByText(/当前测试版 v2\.0\.0-beta\.14/)).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith(
      RELEASES_API_URL,
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );
    expect(screen.getByText('Windows 客户端')).toBeInTheDocument();
    expect(screen.getByText('macOS 客户端')).toBeInTheDocument();
    expect(screen.getByText('Apple Silicon / Intel')).toBeInTheDocument();
    expect(screen.getByText('Linux 客户端')).toBeInTheDocument();

    const links = Array.from(container.querySelectorAll<HTMLAnchorElement>('.papyrus-download-link'));
    expect(links.map((link) => link.getAttribute('href'))).toEqual([
      'https://github.com/LiYuanStudio/Papyrus_Desktop/releases/download/v2.0.0-beta.14/Papyrus.Desktop-Setup.exe',
      'https://github.com/LiYuanStudio/Papyrus_Desktop/releases/download/v2.0.0-beta.14/Papyrus.Desktop-macOS-arm64.dmg',
      'https://github.com/LiYuanStudio/Papyrus_Desktop/releases/download/v2.0.0-beta.14/Papyrus.Desktop-macOS-x64.dmg',
      'https://github.com/LiYuanStudio/Papyrus_Desktop/releases/download/v2.0.0-beta.14/Papyrus.Desktop-Linux-amd64.deb',
      'https://github.com/LiYuanStudio/Papyrus_Desktop/releases/download/v2.0.0-beta.14/Papyrus.Desktop-Linux-x86_64.AppImage',
    ]);
  });

  it.each([
    { name: 'network failures', options: { releaseError: new Error('network error') }, message: 'network error' },
    { name: 'non-success responses', options: { releaseStatus: 403 }, message: 'GitHub API 返回 403' },
    {
      name: 'responses without a prerelease',
      options: { releases: [release('v1.2.4', '2026-07-24T10:00:00Z', { prerelease: false })] },
      message: '暂无可用的 Papyrus Desktop 测试版',
    },
    {
      name: 'prereleases without recognized assets',
      options: { releases: [release('v2.0.0-beta.14', '2026-07-23T17:33:53Z', { assetNames: ['checksums.txt'] })] },
      message: '最新测试版暂无可用安装包',
    },
  ])('falls back to the releases page for $name', async ({ options, message }) => {
    installFetchMock(options);
    render(<PapyrusDesktopPage />);

    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '前往 GitHub Releases' })).toHaveAttribute(
      'href',
      'https://github.com/LiYuanStudio/Papyrus_Desktop/releases',
    );
  });

  it('rejects asset download URLs outside the Papyrus Desktop GitHub repository', async () => {
    const payload = release('v2.0.0-beta.14', '2026-07-23T17:33:53Z');
    payload.assets = [{
      name: 'Papyrus.Desktop-Setup.exe',
      browser_download_url: 'https://example.com/Papyrus.Desktop-Setup.exe',
    }];
    installFetchMock({ releases: [payload] });
    render(<PapyrusDesktopPage />);

    expect(await screen.findByText('最新测试版暂无可用安装包')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: '下载安装包' })).not.toBeInTheDocument();
  });

  it('aborts the GitHub release request when the page unmounts', () => {
    let releaseSignal: AbortSignal | undefined;
    vi.stubGlobal('fetch', vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      if (requestUrl(input) === RELEASES_API_URL) {
        releaseSignal = init?.signal ?? undefined;
      }
      return new Promise<Response>(() => {});
    }));

    const { unmount } = render(<PapyrusDesktopPage />);
    expect(releaseSignal?.aborted).toBe(false);
    unmount();
    expect(releaseSignal?.aborted).toBe(true);
  });

  it('recommends and prioritizes the detected operating system', async () => {
    vi.spyOn(navigator, 'platform', 'get').mockReturnValue('MacIntel');
    installFetchMock();
    const { container } = render(<PapyrusDesktopPage />);

    expect(await screen.findByText('适合当前设备')).toBeInTheDocument();
    expect(screen.getByText(/已识别 macOS/)).toBeInTheDocument();
    const cards = Array.from(container.querySelectorAll<HTMLElement>('.papyrus-download-card'));
    expect(cards[0]).toHaveTextContent('macOS 客户端');
    expect(cards[0]).toHaveClass('papyrus-download-card-recommended');
  });

  it('switches interactive workflow scenes by click and keyboard without accessibility violations', async () => {
    installFetchMock();
    const user = userEvent.setup();
    const { container } = render(<PapyrusDesktopPage />);

    const reviewTab = screen.getByRole('tab', { name: '间隔复习' });
    const thinkTab = screen.getByRole('tab', { name: '知识网络' });
    const agentTab = screen.getByRole('tab', { name: '可控智能体' });

    expect(reviewTab).toHaveAttribute('aria-selected', 'true');
    await user.click(screen.getByRole('button', { name: '熟练' }));
    expect(screen.getByText('下次复习：12 天后')).toBeInTheDocument();

    reviewTab.focus();
    await user.keyboard('{ArrowRight}');
    expect(thinkTab).toHaveAttribute('aria-selected', 'true');

    await user.click(agentTab);
    expect(agentTab).toHaveAttribute('aria-selected', 'true');
    await user.click(screen.getByRole('button', { name: '可信流自动审批' }));
    expect(screen.getByText('可信规则自动通过')).toBeInTheDocument();

    await expectNoAccessibilityViolations(container);
  });
});
