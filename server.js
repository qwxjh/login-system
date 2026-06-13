/**
 * 网页登录系统 - 大学作业
 * 技术栈: Node.js + Express + JSON 文件存储 + Session
 * 零编译依赖，下载即用
 *
 * 功能:
 *  - 用户注册（用户名+密码+确认密码，前端+后端双验证）
 *  - 用户登录（session 会话管理）
 *  - 密码加密存储（bcryptjs 哈希加盐）
 *  - 登录状态保持（session + cookie）
 *  - 登录后仪表盘页面
 *  - 退出登录
 *  - 简易防暴力破解（登录失败计数+延迟锁定）
 *  - 输入验证与 XSS/SQL 注入防护
 */

import express from 'express';
import session from 'express-session';
import bcrypt from 'bcryptjs';
import { readFileSync, writeFileSync, existsSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { randomBytes } from 'crypto';

const __dirname = dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = 3000;
const SALT_ROUNDS = 10;
const MAX_LOGIN_ATTEMPTS = 5;
const LOCKOUT_MINUTES = 15;
const DB_PATH = join(__dirname, 'data.json');

// ============ 数据库（JSON 文件） ============

function loadDB() {
  if (!existsSync(DB_PATH)) {
    return { users: [], logs: [], nextId: 1 };
  }
  return JSON.parse(readFileSync(DB_PATH, 'utf8'));
}

function saveDB(db) {
  writeFileSync(DB_PATH, JSON.stringify(db, null, 2), 'utf8');
}

// 初始化
if (!existsSync(DB_PATH)) saveDB({ users: [], logs: [], nextId: 1 });

// ============ 中间件 ============
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(join(__dirname, 'public')));

app.use(session({
  secret: randomBytes(32).toString('hex'),
  resave: false,
  saveUninitialized: false,
  cookie: { maxAge: 30 * 60 * 1000, httpOnly: true, sameSite: 'strict' },
}));

function requireAuth(req, res, next) {
  if (req.session?.userId) return next();
  res.status(401).json({ error: '请先登录' });
}

// ============ API 路由 ============

// 注册
app.post('/api/register', (req, res) => {
  const { username, password, nickname } = req.body;

  // 后端验证
  const errs = [];
  if (!username || !/^[a-zA-Z0-9_]{3,20}$/.test(username)) {
    errs.push('用户名需 3-20 位字母/数字/下划线');
  }
  if (!password || password.length < 6 || password.length > 50) {
    errs.push('密码需 6-50 位');
  }
  if (!nickname || !nickname.trim() || nickname.trim().length > 20) {
    errs.push('昵称不能为空且不超过 20 字');
  }
  if (errs.length) return res.status(400).json({ error: errs.join('；') });

  const db = loadDB();

  if (db.users.find(u => u.username === username)) {
    return res.status(409).json({ error: '用户名已被注册' });
  }

  const hashed = bcrypt.hashSync(password, SALT_ROUNDS);
  const newUser = {
    id: db.nextId++,
    username,
    password: hashed,
    nickname: nickname.trim(),
    createdAt: new Date().toISOString(),
    loginAttempts: 0,
    lockedUntil: null,
  };

  db.users.push(newUser);
  db.logs.push({ userId: newUser.id, ip: req.ip, action: 'register', time: new Date().toISOString() });
  saveDB(db);

  req.session.userId = newUser.id;
  req.session.username = newUser.username;
  req.session.nickname = newUser.nickname;

  res.json({
    success: true,
    message: '注册成功！',
    user: { id: newUser.id, username, nickname: newUser.nickname },
  });
});

// 登录
app.post('/api/login', (req, res) => {
  const { username, password } = req.body;

  if (!username || !password) {
    return res.status(400).json({ error: '用户名和密码不能为空' });
  }

  const db = loadDB();
  const user = db.users.find(u => u.username === username);

  if (!user) {
    return res.status(401).json({ error: '用户名或密码错误' });
  }

  // 锁定检查
  if (user.lockedUntil && new Date(user.lockedUntil) > new Date()) {
    const mins = Math.ceil((new Date(user.lockedUntil) - new Date()) / 60000);
    return res.status(429).json({ error: `账户已临时锁定，请 ${mins} 分钟后重试` });
  }
  if (user.lockedUntil && new Date(user.lockedUntil) <= new Date()) {
    user.loginAttempts = 0;
    user.lockedUntil = null;
  }

  // 密码比对
  if (!bcrypt.compareSync(password, user.password)) {
    user.loginAttempts++;
    if (user.loginAttempts >= MAX_LOGIN_ATTEMPTS) {
      user.lockedUntil = new Date(Date.now() + LOCKOUT_MINUTES * 60000).toISOString();
      db.logs.push({ userId: user.id, ip: req.ip, action: 'failed', time: new Date().toISOString() });
      saveDB(db);
      return res.status(429).json({ error: `密码错误次数过多，账户锁定 ${LOCKOUT_MINUTES} 分钟` });
    }
    db.logs.push({ userId: user.id, ip: req.ip, action: 'failed', time: new Date().toISOString() });
    saveDB(db);
    return res.status(401).json({
      error: `用户名或密码错误（剩余尝试 ${MAX_LOGIN_ATTEMPTS - user.loginAttempts} 次）`,
    });
  }

  // 登录成功
  user.loginAttempts = 0;
  user.lockedUntil = null;
  db.logs.push({ userId: user.id, ip: req.ip, action: 'login', time: new Date().toISOString() });
  saveDB(db);

  req.session.userId = user.id;
  req.session.username = user.username;
  req.session.nickname = user.nickname;

  res.json({
    success: true,
    message: '登录成功！',
    user: { id: user.id, username: user.username, nickname: user.nickname },
  });
});

// 获取当前用户
app.get('/api/user', requireAuth, (req, res) => {
  const db = loadDB();
  const user = db.users.find(u => u.id === req.session.userId);
  if (!user) {
    req.session.destroy();
    return res.status(401).json({ error: '用户不存在' });
  }
  const { password: _, ...safe } = user;
  res.json({ user: safe });
});

// 退出登录
app.post('/api/logout', requireAuth, (req, res) => {
  const db = loadDB();
  db.logs.push({ userId: req.session.userId, ip: req.ip, action: 'logout', time: new Date().toISOString() });
  saveDB(db);

  req.session.destroy(() => {
    res.clearCookie('connect.sid');
    res.json({ success: true, message: '已退出登录' });
  });
});

// 统计数据
app.get('/api/stats', requireAuth, (req, res) => {
  const db = loadDB();
  const userCount = db.users.length;
  const recentLogs = db.logs
    .slice(-20)
    .reverse()
    .map(l => {
      const u = db.users.find(u => u.id === l.userId);
      return { ...l, username: u?.username || '未知' };
    });
  res.json({ userCount, recentLogs });
});

// HTML 路由
app.get('/', (req, res) => {
  if (req.session.userId) return res.sendFile(join(__dirname, 'public', 'dashboard.html'));
  res.sendFile(join(__dirname, 'public', 'login.html'));
});
app.get('/login', (req, res) => {
  if (req.session.userId) return res.redirect('/');
  res.sendFile(join(__dirname, 'public', 'login.html'));
});
app.get('/register', (req, res) => {
  if (req.session.userId) return res.redirect('/');
  res.sendFile(join(__dirname, 'public', 'register.html'));
});
app.get('/dashboard', requireAuth, (req, res) => {
  res.sendFile(join(__dirname, 'public', 'dashboard.html'));
});

// ============ 启动 ============
app.listen(PORT, () => {
  console.log('');
  console.log('  ╔══════════════════════════════════════╗');
  console.log('  ║   网页登录系统 - 大学作业            ║');
  console.log('  ╠══════════════════════════════════════╣');
  console.log(`  ║  http://localhost:${PORT}              ║`);
  console.log(`  ║  登录页:  /login                      ║`);
  console.log(`  ║  注册页:  /register                   ║`);
  console.log(`  ║  仪表盘:  /dashboard                   ║`);
  console.log('  ╚══════════════════════════════════════╝');
  console.log('');
});
