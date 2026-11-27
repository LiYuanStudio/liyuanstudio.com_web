// Self-contained, CSP-strict Web Console UI served directly from api.liyuanstudio.com.
// 无内联脚本、无 innerHTML 拼接，所有数据通过 textContent 与 DOM API 安全渲染。

export function consoleHtml(siteOrigin: string): string {
  const safeOrigin = siteOrigin.replace(/["<>]/g, '');
  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta name="robots" content="noindex, nofollow">
  <title>LiYuan Studio API 控制台</title>
  <link rel="stylesheet" href="/console.css">
</head>
<body data-site-origin="${safeOrigin}">
  <div id="app" class="shell">
    <header class="topbar">
      <div class="brand">
        <strong>LiYuan Studio</strong>
        <span class="badge">CF Workers + D1 控制台</span>
      </div>
      <div id="topbar-actions" class="topbar-actions"></div>
    </header>
    <div id="notice" class="notice hidden" role="status" aria-live="polite"></div>
    <main id="main" class="main"></main>
  </div>
  <script src="/console.js" defer></script>
</body>
</html>`;
}

export const consoleCss = `
:root {
  color-scheme: dark;
  --bg: #0a0b0e;
  --surface: #12141a;
  --surface-2: #181b24;
  --border: #262b38;
  --text: #f3f5f8;
  --muted: #98a2b3;
  --accent: #3b82f6;
  --accent-hover: #2563eb;
  --danger: #ef4444;
  --ok: #22c55e;
  --radius: 12px;
}
* { box-sizing: border-box; }
body {
  margin: 0;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif;
  background: var(--bg);
  color: var(--text);
  line-height: 1.5;
}
.shell { max-width: 1120px; margin: 0 auto; padding: 24px 20px 64px; }
.topbar {
  display: flex; align-items: center; justify-content: space-between; gap: 16px;
  padding-bottom: 18px; border-bottom: 1px solid var(--border); margin-bottom: 24px;
}
.brand { display: flex; align-items: center; gap: 12px; font-size: 18px; }
.badge {
  font-size: 12px; color: var(--muted); border: 1px solid var(--border);
  background: var(--surface); padding: 3px 10px; border-radius: 999px;
}
.topbar-actions { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
.notice {
  margin-bottom: 20px; padding: 12px 16px; border-radius: var(--radius);
  border: 1px solid var(--border); background: var(--surface-2); font-size: 14px;
}
.notice.ok { border-color: rgba(34, 197, 94, 0.45); color: #86efac; }
.notice.error { border-color: rgba(239, 68, 68, 0.45); color: #fca5a5; }
.hidden { display: none !important; }
.card {
  background: var(--surface); border: 1px solid var(--border);
  border-radius: var(--radius); padding: 20px; margin-bottom: 20px;
}
.login-card { max-width: 420px; margin: 64px auto; }
h1, h2, h3 { margin: 0 0 12px; font-weight: 600; }
h1 { font-size: 22px; }
h2 { font-size: 17px; }
p.muted { margin: 0 0 16px; color: var(--muted); font-size: 14px; }
.tabs { display: flex; gap: 8px; flex-wrap: wrap; margin-bottom: 20px; }
.tab {
  background: var(--surface); color: var(--muted); border: 1px solid var(--border);
  padding: 8px 16px; border-radius: 999px; cursor: pointer; font-size: 14px;
}
.tab.active { background: var(--text); color: #0a0b0e; border-color: var(--text); font-weight: 600; }
.grid-2 { display: grid; grid-template-columns: minmax(0, 1.1fr) minmax(0, 1fr); gap: 20px; }
@media (max-width: 860px) { .grid-2 { grid-template-columns: 1fr; } }
label { display: block; font-size: 13px; color: var(--muted); margin-bottom: 6px; }
input, textarea, select {
  width: 100%; background: var(--bg); color: var(--text);
  border: 1px solid var(--border); border-radius: 8px;
  padding: 10px 12px; font-size: 14px; font-family: inherit; margin-bottom: 14px;
}
textarea { min-height: 150px; resize: vertical; font-family: ui-monospace, SFMono-Regular, Consolas, monospace; }
.row { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
@media (max-width: 600px) { .row { grid-template-columns: 1fr; } }
button {
  background: var(--accent); color: #fff; border: 0; border-radius: 8px;
  padding: 9px 16px; font-size: 14px; font-weight: 500; cursor: pointer;
}
button:hover { background: var(--accent-hover); }
button.secondary {
  background: var(--surface-2); color: var(--text); border: 1px solid var(--border);
}
button.secondary:hover { border-color: #4b5563; }
button.danger { background: transparent; color: #fca5a5; border: 1px solid rgba(239, 68, 68, 0.45); }
button.danger:hover { background: rgba(239, 68, 68, 0.14); }
.actions { display: flex; gap: 10px; flex-wrap: wrap; align-items: center; }
.list { display: flex; flex-direction: column; gap: 12px; }
.item {
  border: 1px solid var(--border); background: var(--surface-2);
  border-radius: 10px; padding: 14px; display: flex; justify-content: space-between;
  align-items: flex-start; gap: 12px;
}
.item-meta { font-size: 12px; color: var(--muted); margin-top: 4px; }
.item-title { font-size: 15px; font-weight: 600; word-break: break-word; }
.endpoints { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 10px; }
.endpoint-pill {
  display: block; padding: 10px 12px; border-radius: 8px; border: 1px solid var(--border);
  background: var(--surface-2); color: var(--text); text-decoration: none; font-size: 13px;
}
.endpoint-pill code { color: #93c5fd; display: block; margin-top: 4px; }
`;

export const consoleJs = `(() => {
  const main = document.getElementById('main');
  const topbarActions = document.getElementById('topbar-actions');
  const notice = document.getElementById('notice');
  const siteOrigin = document.body.dataset.siteOrigin || 'https://www.liyuanstudio.com';

  const state = {
    admin: null,
    csrfToken: '',
    tab: 'news',
    news: [],
    posts: [],
    authors: [],
    admins: [],
    editingNewsSlug: null,
    editingBlogId: null,
    editingAuthorUsername: null,
  };

  function el(tag, attrs = {}, children = []) {
    const node = document.createElement(tag);
    for (const [key, val] of Object.entries(attrs)) {
      if (key === 'className') node.className = val;
      else if (key === 'text') node.textContent = val;
      else if (key.startsWith('on') && typeof val === 'function') {
        node.addEventListener(key.slice(2).toLowerCase(), val);
      } else if (val !== undefined && val !== null) {
        node.setAttribute(key, String(val));
      }
    }
    for (const child of children) {
      if (child === null || child === undefined) continue;
      node.appendChild(typeof child === 'string' ? document.createTextNode(child) : child);
    }
    return node;
  }

  function showNotice(text, kind = 'ok') {
    notice.textContent = text;
    notice.className = 'notice ' + kind;
  }

  function clearNotice() {
    notice.textContent = '';
    notice.className = 'notice hidden';
  }

  async function api(path, options = {}) {
    const headers = { ...(options.headers || {}) };
    if (options.body !== undefined) headers['Content-Type'] = 'application/json';
    if (state.csrfToken && options.method && options.method !== 'GET') {
      headers['X-CSRF-Token'] = state.csrfToken;
    }
    const res = await fetch(path, {
      credentials: 'same-origin',
      ...options,
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || data.message || ('请求失败 (HTTP ' + res.status + ')'));
    }
    return data;
  }

  async function loadAll() {
    const [newsRes, blogRes, authorsRes, adminsRes] = await Promise.all([
      api('/api/admin/news'),
      api('/api/admin/blog'),
      api('/api/admin/authors'),
      api('/api/admin/admins'),
    ]);
    state.news = newsRes.news || [];
    state.posts = blogRes.posts || [];
    state.authors = authorsRes.authors || [];
    state.admins = adminsRes.admins || [];
  }

  function renderTopbar() {
    topbarActions.replaceChildren();
    const siteLink = el('a', {
      href: siteOrigin,
      target: '_blank',
      rel: 'noopener noreferrer',
      className: 'badge',
      text: '访问官网 ↗',
    });
    topbarActions.appendChild(siteLink);
    if (!state.admin) return;
    topbarActions.appendChild(el('span', { className: 'badge', text: state.admin.displayName + ' (' + state.admin.email + ')' }));
    topbarActions.appendChild(el('button', {
      type: 'button',
      text: '发布静态官网',
      onClick: async () => {
        clearNotice();
        try {
          const result = await api('/api/admin/publish', { method: 'POST', body: {} });
          showNotice(result.message || '已触发静态发布', result.ok ? 'ok' : 'error');
        } catch (err) {
          showNotice(err.message, 'error');
        }
      },
    }));
    topbarActions.appendChild(el('button', {
      type: 'button',
      className: 'secondary',
      text: '退出登录',
      onClick: async () => {
        try {
          await api('/api/auth/logout', { method: 'POST', body: {} });
        } catch {}
        state.admin = null;
        state.csrfToken = '';
        render();
      },
    }));
  }

  function renderLogin() {
    const emailInput = el('input', { type: 'email', name: 'email', required: '', autocomplete: 'username', placeholder: 'admin@liyuanstudio.com' });
    const passInput = el('input', { type: 'password', name: 'password', required: '', autocomplete: 'current-password' });
    const form = el('form', {
      onSubmit: async (e) => {
        e.preventDefault();
        clearNotice();
        try {
          const res = await api('/api/auth/login', {
            method: 'POST',
            body: { email: emailInput.value.trim(), password: passInput.value },
          });
          state.admin = res.admin;
          state.csrfToken = res.csrfToken || '';
          await loadAll();
          showNotice('登录成功');
          render();
        } catch (err) {
          showNotice(err.message, 'error');
        }
      },
    }, [
      el('h1', { text: '管理员登录' }),
      el('p', { className: 'muted', text: '仅用于管理 LiYuan Studio 官网静态内容（动态、博客、作者）与发布。' }),
      el('label', { text: '管理员邮箱' }),
      emailInput,
      el('label', { text: '密码' }),
      passInput,
      el('button', { type: 'submit', text: '登录控制台' }),
    ]);
    main.replaceChildren(el('section', { className: 'card login-card' }, [form]));
  }

  function field(labelText, inputNode) {
    return el('div', {}, [el('label', { text: labelText }), inputNode]);
  }

  function renderNewsTab() {
    const editing = state.news.find((n) => n.slug === state.editingNewsSlug) || null;
    const title = el('input', { value: editing?.title || '', required: '' });
    const slug = el('input', { value: editing?.slug || '', placeholder: '留空自动生成，如 papyrus-2-0-3' });
    const tag = el('input', { value: editing?.tag || '产品动态' });
    const date = el('input', { value: editing?.date || new Date().toISOString().slice(0, 10) });
    const image = el('input', { value: editing?.image || '', placeholder: '可选，HTTPS 或 /images/...' });
    const desc = el('input', { value: editing?.description || '', placeholder: '一句话摘要' });
    const content = el('textarea', {});
    content.value = editing?.content || '';

    const form = el('form', {
      className: 'card',
      onSubmit: async (e) => {
        e.preventDefault();
        clearNotice();
        const payload = {
          title: title.value,
          slug: slug.value || undefined,
          tag: tag.value,
          date: date.value,
          image: image.value || undefined,
          description: desc.value,
          content: content.value,
        };
        try {
          if (editing) {
            await api('/api/admin/news/' + encodeURIComponent(editing.slug), { method: 'PATCH', body: payload });
            showNotice('动态已更新');
          } else {
            await api('/api/admin/news', { method: 'POST', body: payload });
            showNotice('动态已创建');
          }
          state.editingNewsSlug = null;
          await loadAll();
          render();
        } catch (err) {
          showNotice(err.message, 'error');
        }
      },
    }, [
      el('h2', { text: editing ? ('编辑动态：' + editing.slug) : '发布新动态' }),
      field('标题', title),
      el('div', { className: 'row' }, [field('Slug（网址后缀）', slug), field('标签', tag)]),
      el('div', { className: 'row' }, [field('发布日期', date), field('封面图（可选）', image)]),
      field('摘要', desc),
      field('正文（Markdown）', content),
      el('div', { className: 'actions' }, [
        el('button', { type: 'submit', text: editing ? '保存修改' : '保存动态' }),
        editing ? el('button', {
          type: 'button',
          className: 'secondary',
          text: '取消编辑',
          onClick: () => { state.editingNewsSlug = null; render(); },
        }) : null,
      ]),
    ]);

    const listNodes = state.news.map((item) => el('div', { className: 'item' }, [
      el('div', {}, [
        el('div', { className: 'item-title', text: item.title }),
        el('div', { className: 'item-meta', text: item.date + ' · ' + (item.tag || '动态') + ' · /release/' + item.slug + '/' }),
      ]),
      el('div', { className: 'actions' }, [
        el('button', {
          type: 'button',
          className: 'secondary',
          text: '编辑',
          onClick: () => { state.editingNewsSlug = item.slug; render(); },
        }),
        el('button', {
          type: 'button',
          className: 'danger',
          text: '删除',
          onClick: async () => {
            if (!confirm('确认删除动态「' + item.title + '」？')) return;
            try {
              await api('/api/admin/news/' + encodeURIComponent(item.slug), { method: 'DELETE' });
              if (state.editingNewsSlug === item.slug) state.editingNewsSlug = null;
              await loadAll();
              showNotice('动态已删除');
              render();
            } catch (err) {
              showNotice(err.message, 'error');
            }
          },
        }),
      ]),
    ]));

    const listCard = el('section', { className: 'card' }, [
      el('h2', { text: '动态列表 (' + state.news.length + ')' }),
      listNodes.length ? el('div', { className: 'list' }, listNodes) : el('p', { className: 'muted', text: '暂无动态。' }),
    ]);

    return el('div', { className: 'grid-2' }, [form, listCard]);
  }

  function renderBlogTab() {
    const editing = state.posts.find((p) => p.id === state.editingBlogId) || null;
    const title = el('input', { value: editing?.title || '', required: '' });
    const slug = el('input', { value: editing?.slug || '', placeholder: '留空自动生成' });
    const authorSelect = el('select', {});
    for (const author of state.authors) {
      const opt = el('option', { value: author.username, text: author.displayName + ' (@' + author.username + ')' });
      if ((editing?.authorUsername || state.authors[0]?.username) === author.username) opt.selected = true;
      authorSelect.appendChild(opt);
    }
    const category = el('input', { value: editing?.category || '随笔' });
    const tags = el('input', { value: (editing?.tags || []).join(', '), placeholder: '逗号分隔，如 技术, 产品' });
    const status = el('select', {}, [
      el('option', { value: 'published', text: '已发布 (published)' }),
      el('option', { value: 'draft', text: '草稿 (draft)' }),
    ]);
    status.value = editing?.status || 'published';
    const visibility = el('select', {}, [
      el('option', { value: 'public', text: '公开 (public)' }),
      el('option', { value: 'unlisted', text: '不公开列出 (unlisted)' }),
    ]);
    visibility.value = editing?.visibility || 'public';
    const excerpt = el('input', { value: editing?.excerpt || '', placeholder: '留空自动截取正文摘要' });
    const content = el('textarea', {});
    content.value = editing?.content || '';

    const form = el('form', {
      className: 'card',
      onSubmit: async (e) => {
        e.preventDefault();
        clearNotice();
        const payload = {
          title: title.value,
          slug: slug.value || undefined,
          authorUsername: authorSelect.value,
          category: category.value,
          tags: tags.value,
          status: status.value,
          visibility: visibility.value,
          excerpt: excerpt.value,
          content: content.value,
        };
        try {
          if (editing) {
            await api('/api/admin/blog/' + encodeURIComponent(editing.id), { method: 'PATCH', body: payload });
            showNotice('博客文章已更新');
          } else {
            await api('/api/admin/blog', { method: 'POST', body: payload });
            showNotice('博客文章已创建');
          }
          state.editingBlogId = null;
          await loadAll();
          render();
        } catch (err) {
          showNotice(err.message, 'error');
        }
      },
    }, [
      el('h2', { text: editing ? ('编辑文章 #' + editing.blogNumber) : '撰写博客文章' }),
      state.authors.length === 0
        ? el('p', { className: 'muted', text: '请先在「作者管理」中创建至少一位作者。' })
        : null,
      field('标题', title),
      el('div', { className: 'row' }, [field('作者', authorSelect), field('Slug', slug)]),
      el('div', { className: 'row' }, [field('分类', category), field('标签', tags)]),
      el('div', { className: 'row' }, [field('状态', status), field('可见性', visibility)]),
      field('摘要（可选）', excerpt),
      field('正文（Markdown）', content),
      el('div', { className: 'actions' }, [
        el('button', { type: 'submit', text: editing ? '保存修改' : '保存文章' }),
        editing ? el('button', {
          type: 'button',
          className: 'secondary',
          text: '取消编辑',
          onClick: () => { state.editingBlogId = null; render(); },
        }) : null,
      ]),
    ]);

    const listNodes = state.posts.map((post) => el('div', { className: 'item' }, [
      el('div', {}, [
        el('div', { className: 'item-title', text: '#' + post.blogNumber + ' ' + post.title }),
        el('div', { className: 'item-meta', text: post.authorDisplayName + ' · ' + post.status + '/' + post.visibility + ' · /' + post.authorUsername + '/' + post.blogNumber + '/' }),
      ]),
      el('div', { className: 'actions' }, [
        el('button', {
          type: 'button',
          className: 'secondary',
          text: '编辑',
          onClick: () => { state.editingBlogId = post.id; render(); },
        }),
        el('button', {
          type: 'button',
          className: 'danger',
          text: '删除',
          onClick: async () => {
            if (!confirm('确认删除文章「' + post.title + '」？')) return;
            try {
              await api('/api/admin/blog/' + encodeURIComponent(post.id), { method: 'DELETE' });
              if (state.editingBlogId === post.id) state.editingBlogId = null;
              await loadAll();
              showNotice('文章已删除');
              render();
            } catch (err) {
              showNotice(err.message, 'error');
            }
          },
        }),
      ]),
    ]));

    const listCard = el('section', { className: 'card' }, [
      el('h2', { text: '博客文章 (' + state.posts.length + ')' }),
      listNodes.length ? el('div', { className: 'list' }, listNodes) : el('p', { className: 'muted', text: '暂无文章。' }),
    ]);

    return el('div', { className: 'grid-2' }, [form, listCard]);
  }

  function renderAuthorsTab() {
    const editing = state.authors.find((a) => a.username === state.editingAuthorUsername) || null;
    const username = el('input', { value: editing?.username || '', required: '', placeholder: '字母/数字/下划线，如 liyuan' });
    if (editing) username.disabled = true;
    const displayName = el('input', { value: editing?.displayName || '', required: '' });
    const avatar = el('input', { value: editing?.avatar || '', placeholder: '可选，HTTPS 或 /brand/...' });
    const bio = el('input', { value: editing?.bio || '', placeholder: '一句话简介' });

    const form = el('form', {
      className: 'card',
      onSubmit: async (e) => {
        e.preventDefault();
        clearNotice();
        try {
          if (editing) {
            await api('/api/admin/authors/' + encodeURIComponent(editing.username), {
              method: 'PATCH',
              body: { displayName: displayName.value, avatar: avatar.value, bio: bio.value },
            });
            showNotice('作者信息已更新');
          } else {
            await api('/api/admin/authors', {
              method: 'POST',
              body: { username: username.value, displayName: displayName.value, avatar: avatar.value, bio: bio.value },
            });
            showNotice('作者已创建');
          }
          state.editingAuthorUsername = null;
          await loadAll();
          render();
        } catch (err) {
          showNotice(err.message, 'error');
        }
      },
    }, [
      el('h2', { text: editing ? ('编辑作者 @' + editing.username) : '新增公开作者' }),
      field('用户名（用于静态路径 /<username>/）', username),
      field('显示名称', displayName),
      field('头像地址（可选）', avatar),
      field('简介', bio),
      el('div', { className: 'actions' }, [
        el('button', { type: 'submit', text: editing ? '保存修改' : '创建作者' }),
        editing ? el('button', {
          type: 'button',
          className: 'secondary',
          text: '取消',
          onClick: () => { state.editingAuthorUsername = null; render(); },
        }) : null,
      ]),
    ]);

    const listNodes = state.authors.map((author) => el('div', { className: 'item' }, [
      el('div', {}, [
        el('div', { className: 'item-title', text: author.displayName + ' (@' + author.username + ')' }),
        el('div', { className: 'item-meta', text: author.bio || '暂无简介' }),
      ]),
      el('div', { className: 'actions' }, [
        el('button', {
          type: 'button',
          className: 'secondary',
          text: '编辑',
          onClick: () => { state.editingAuthorUsername = author.username; render(); },
        }),
        el('button', {
          type: 'button',
          className: 'danger',
          text: '删除',
          onClick: async () => {
            if (!confirm('确认删除作者 @' + author.username + '？')) return;
            try {
              await api('/api/admin/authors/' + encodeURIComponent(author.username), { method: 'DELETE' });
              await loadAll();
              showNotice('作者已删除');
              render();
            } catch (err) {
              showNotice(err.message, 'error');
            }
          },
        }),
      ]),
    ]));

    return el('div', { className: 'grid-2' }, [
      form,
      el('section', { className: 'card' }, [
        el('h2', { text: '公开作者 (' + state.authors.length + ')' }),
        listNodes.length ? el('div', { className: 'list' }, listNodes) : el('p', { className: 'muted', text: '暂无作者。' }),
      ]),
    ]);
  }

  function renderSystemTab() {
    const newEmail = el('input', { type: 'email', required: '', placeholder: 'member@liyuanstudio.com' });
    const newName = el('input', { required: '', placeholder: '显示名' });
    const newPass = el('input', { type: 'password', required: '', placeholder: '至少 10 位密码' });

    const createAdminForm = el('form', {
      className: 'card',
      onSubmit: async (e) => {
        e.preventDefault();
        clearNotice();
        try {
          await api('/api/admin/admins', {
            method: 'POST',
            body: { email: newEmail.value, displayName: newName.value, password: newPass.value },
          });
          await loadAll();
          showNotice('管理员已添加');
          render();
        } catch (err) {
          showNotice(err.message, 'error');
        }
      },
    }, [
      el('h2', { text: '新增控制台管理员' }),
      field('邮箱', newEmail),
      field('显示名称', newName),
      field('初始密码（至少 10 位）', newPass),
      el('button', { type: 'submit', text: '添加管理员' }),
    ]);

    const currentPassword = el('input', { type: 'password', required: '' });
    const nextPassword = el('input', { type: 'password', required: '', placeholder: '至少 10 位新密码' });
    const pwdForm = el('form', {
      className: 'card',
      onSubmit: async (e) => {
        e.preventDefault();
        clearNotice();
        try {
          await api('/api/auth/password', {
            method: 'POST',
            body: { currentPassword: currentPassword.value, newPassword: nextPassword.value },
          });
          currentPassword.value = '';
          nextPassword.value = '';
          showNotice('密码已修改');
        } catch (err) {
          showNotice(err.message, 'error');
        }
      },
    }, [
      el('h2', { text: '修改当前密码' }),
      field('当前密码', currentPassword),
      field('新密码', nextPassword),
      el('button', { type: 'submit', text: '更新密码' }),
    ]);

    const adminList = state.admins.map((item) => el('div', { className: 'item' }, [
      el('div', {}, [
        el('div', { className: 'item-title', text: item.displayName }),
        el('div', { className: 'item-meta', text: item.email }),
      ]),
      item.id !== state.admin?.id
        ? el('button', {
            type: 'button',
            className: 'danger',
            text: '移除',
            onClick: async () => {
              if (!confirm('确认移除管理员 ' + item.email + '？')) return;
              try {
                await api('/api/admin/admins/' + encodeURIComponent(item.id), { method: 'DELETE' });
                await loadAll();
                showNotice('管理员已移除');
                render();
              } catch (err) {
                showNotice(err.message, 'error');
              }
            },
          })
        : el('span', { className: 'badge', text: '当前登录' }),
    ]));

    const endpointsCard = el('section', { className: 'card' }, [
      el('h2', { text: '公开只读 API 端点（供静态构建同步）' }),
      el('div', { className: 'endpoints' }, [
        el('a', { className: 'endpoint-pill', href: '/api/site-content', target: '_blank' }, [
          el('span', { text: '全量静态快照' }),
          el('code', { text: 'GET /api/site-content' }),
        ]),
        el('a', { className: 'endpoint-pill', href: '/api/news', target: '_blank' }, [
          el('span', { text: '公开动态列表' }),
          el('code', { text: 'GET /api/news' }),
        ]),
        el('a', { className: 'endpoint-pill', href: '/api/blog', target: '_blank' }, [
          el('span', { text: '公开博客列表' }),
          el('code', { text: 'GET /api/blog' }),
        ]),
        el('a', { className: 'endpoint-pill', href: '/api/health', target: '_blank' }, [
          el('span', { text: 'D1 健康检查' }),
          el('code', { text: 'GET /api/health' }),
        ]),
      ]),
    ]);

    return el('div', {}, [
      endpointsCard,
      el('div', { className: 'grid-2' }, [
        el('div', {}, [createAdminForm, pwdForm]),
        el('section', { className: 'card' }, [
          el('h2', { text: '管理员列表 (' + state.admins.length + ')' }),
          el('div', { className: 'list' }, adminList),
        ]),
      ]),
    ]);
  }

  function render() {
    renderTopbar();
    if (!state.admin) {
      renderLogin();
      return;
    }
    const tabs = [
      ['news', '动态管理 (' + state.news.length + ')'],
      ['blog', '博客管理 (' + state.posts.length + ')'],
      ['authors', '作者管理 (' + state.authors.length + ')'],
      ['system', '管理员与发布'],
    ];
    const tabBar = el('div', { className: 'tabs' }, tabs.map(([id, label]) => el('button', {
      type: 'button',
      className: 'tab' + (state.tab === id ? ' active' : ''),
      text: label,
      onClick: () => { state.tab = id; render(); },
    })));

    let contentNode;
    if (state.tab === 'news') contentNode = renderNewsTab();
    else if (state.tab === 'blog') contentNode = renderBlogTab();
    else if (state.tab === 'authors') contentNode = renderAuthorsTab();
    else contentNode = renderSystemTab();

    main.replaceChildren(tabBar, contentNode);
  }

  async function boot() {
    try {
      const me = await api('/api/auth/me');
      if (me.admin) {
        state.admin = me.admin;
        state.csrfToken = me.csrfToken || '';
        await loadAll();
      }
    } catch {}
    render();
  }

  boot();
})();
`;
