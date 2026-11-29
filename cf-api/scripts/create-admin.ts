import { randomUUID } from 'node:crypto';
import { createInterface } from 'node:readline/promises';
import { stdin, stdout } from 'node:process';
import { parseArgs } from 'node:util';
import { hashPassword } from '../src/crypto.js';
import { validateEmail, validatePassword } from '../src/db.js';

function sqlString(value: string): string {
  return `'${value.replace(/'/g, "''")}'`;
}

const { values } = parseArgs({
  options: {
    email: { type: 'string' },
    'display-name': { type: 'string' },
    role: { type: 'string', default: 'admin' },
  },
});

const rl = createInterface({ input: stdin, output: stdout });
try {
  const email = validateEmail(values.email ?? await rl.question('账号邮箱: '));
  const displayName = (values['display-name'] ?? await rl.question('显示名称 (可回车使用邮箱前缀): ')).trim() || email.split('@')[0];
  const role = values.role === 'tester' ? 'tester' : 'admin';
  if (values.role && values.role !== 'admin' && values.role !== 'tester') {
    throw new Error('role 仅支持 admin 或 tester');
  }
  const password = validatePassword(await rl.question('密码 (至少 10 位): '));

  const id = randomUUID();
  const now = new Date().toISOString();
  const passwordHash = await hashPassword(password);

  const sql = `INSERT INTO admins (id, email, password_hash, display_name, role, created_at, updated_at)
VALUES (${sqlString(id)}, ${sqlString(email)}, ${sqlString(passwordHash)}, ${sqlString(displayName)}, ${sqlString(role)}, ${sqlString(now)}, ${sqlString(now)})
ON CONFLICT(email) DO UPDATE SET
  password_hash = excluded.password_hash,
  display_name = excluded.display_name,
  role = excluded.role,
  updated_at = excluded.updated_at;`;

  console.log('\n将以下 SQL 写入临时文件并通过 wrangler d1 execute 执行（切勿提交到 Git）：\n');
  console.log(sql);
} finally {
  rl.close();
}
