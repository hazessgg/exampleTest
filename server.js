require('dotenv').config();

const express = require('express');
const mysql = require('mysql2/promise');
const multer = require('multer');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const path = require('path');
const fs = require('fs');
const ExcelJS = require('exceljs');
let serverless = null;
try { serverless = require('serverless-http'); } catch { /* chỉ cần khi deploy Netlify */ }

const { extract, parseText } = require('./parser');
const G = require('./grader');

const SECRET = process.env.JWT_SECRET;
if (!SECRET) throw new Error('Missing JWT_SECRET');
if (!process.env.DB_HOST || !process.env.DB_USER || process.env.DB_PASSWORD === undefined || !process.env.DB_NAME) {
  throw new Error('Missing database environment variables: DB_HOST, DB_USER, DB_PASSWORD, DB_NAME');
}

let db;
let dbInitPromise;

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 20 * 1024 * 1024 }
});
const app = express();
app.use(express.json({ limit: '10mb' }));
const CLIENT_DIST = path.join(__dirname, 'client', 'dist');
if (fs.existsSync(CLIENT_DIST)) app.use(express.static(CLIENT_DIST));
app.use(express.static(path.join(__dirname, 'public')));


const Q = async (sql, p) => (await db.query(sql, p))[0];
const J = s => (typeof s === 'string' ? JSON.parse(s) : s || null);
const fail = (code, msg) => Object.assign(new Error(msg), { code });
const wrap = f => (req, res) => f(req, res).catch(e => { if (e.code > 0 && e.code < 600) return res.status(e.code).json({ error: e.message }); console.error(e); res.status(500).json({ error: e.message }); });
const auth = roles => (req, res, next) => {
  try {
    const header = req.headers.authorization || '';
    if (!header.startsWith('Bearer ')) return res.status(401).json({ error: 'Chưa đăng nhập' });
    req.user = jwt.verify(header.slice(7), SECRET);
    if (roles && !roles.includes(req.user.role)) return res.status(403).json({ error: 'Không đủ quyền' });
    next();
  } catch { res.status(401).json({ error: 'Chưa đăng nhập' }); }
};
const T = auth(['teacher']), S = auth(['student']), ANY = auth(['admin', 'teacher', 'student']);

async function initDb() {
  if (db) return db;
  if (dbInitPromise) return dbInitPromise;

  dbInitPromise = (async () => {
    const cfg = {
      host: process.env.DB_HOST,
      port: Number(process.env.DB_PORT || 3306),
      user: process.env.DB_USER,
      password: process.env.DB_PASSWORD,
      database: process.env.DB_NAME,
      charset: 'utf8mb4',
      waitForConnections: true,
      connectionLimit: 5,
      queueLimit: 0,
      ssl: process.env.DB_SSL === 'false' ? undefined : { rejectUnauthorized: false },
      connectTimeout: Number(process.env.DB_CONNECT_TIMEOUT_MS || 10000)
    };

    db = mysql.createPool(cfg);
  const tables = [
    `users(id INT AUTO_INCREMENT PRIMARY KEY, name VARCHAR(120) NOT NULL, email VARCHAR(190) NOT NULL UNIQUE, pass VARCHAR(100) NOT NULL, role ENUM('admin','teacher','student') NOT NULL)`,
    `classes(id INT AUTO_INCREMENT PRIMARY KEY, teacher_id INT NOT NULL, name VARCHAR(150) NOT NULL, code VARCHAR(12) NOT NULL UNIQUE)`,
    `class_members(class_id INT NOT NULL, user_id INT NOT NULL, PRIMARY KEY(class_id,user_id))`,
    `exams(id INT AUTO_INCREMENT PRIMARY KEY, teacher_id INT NOT NULL, class_id INT NULL, title VARCHAR(200) NOT NULL, duration_min INT NOT NULL DEFAULT 45, status ENUM('draft','published') NOT NULL DEFAULT 'draft', show_result TINYINT NOT NULL DEFAULT 1, bank LONGTEXT NOT NULL, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP)`,
    `variants(id INT AUTO_INCREMENT PRIMARY KEY, exam_id INT NOT NULL, code VARCHAR(10) NOT NULL, hash CHAR(40) NOT NULL, data LONGTEXT NOT NULL, UNIQUE(exam_id,hash), INDEX(exam_id))`,
    `exam_raw(exam_id INT PRIMARY KEY, raw LONGTEXT)`,
    `attempts(id INT AUTO_INCREMENT PRIMARY KEY, exam_id INT NOT NULL, student_id INT NOT NULL, variant_id INT NOT NULL, started_at DATETIME NOT NULL, submitted_at DATETIME NULL, answers LONGTEXT, detail LONGTEXT, total DECIMAL(5,2) DEFAULT 0, earned DECIMAL(7,2) DEFAULT 0, max_total DECIMAL(7,2) DEFAULT 0, status ENUM('doing','grading','pending','graded') NOT NULL DEFAULT 'doing', UNIQUE(exam_id,student_id))`
    ,`question_bank(id INT AUTO_INCREMENT PRIMARY KEY, teacher_id INT NOT NULL, subject VARCHAR(120) NOT NULL, grade_level VARCHAR(30), topic VARCHAR(150), difficulty ENUM('recognition','comprehension','application') NOT NULL DEFAULT 'comprehension', type ENUM('mcq','tf','short','essay') NOT NULL, text LONGTEXT NOT NULL, options LONGTEXT, answer JSON NULL, statements LONGTEXT, tf_answers JSON NULL, points DECIMAL(5,2) NOT NULL DEFAULT 1, rubric LONGTEXT, sample LONGTEXT, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP, INDEX(teacher_id,subject,topic))`
    ,`grade_history(id BIGINT AUTO_INCREMENT PRIMARY KEY, attempt_id INT NOT NULL, position INT NOT NULL, source ENUM('ai','manual','regrade') NOT NULL, scores JSON NOT NULL, feedback TEXT NULL, changed_by INT NOT NULL, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP, INDEX(attempt_id,created_at))`
    ,`courses(id INT AUTO_INCREMENT PRIMARY KEY, teacher_id INT NOT NULL, title VARCHAR(200) NOT NULL, subject VARCHAR(120), description TEXT, published TINYINT NOT NULL DEFAULT 0, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP, INDEX(teacher_id,published))`
    ,`course_lessons(id INT AUTO_INCREMENT PRIMARY KEY, course_id INT NOT NULL, title VARCHAR(200) NOT NULL, content MEDIUMTEXT, position INT NOT NULL DEFAULT 1, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP, INDEX(course_id,position))`
    ,`course_enrollments(course_id INT NOT NULL, student_id INT NOT NULL, enrolled_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY(course_id,student_id))`
    ,`lesson_progress(student_id INT NOT NULL, lesson_id INT NOT NULL, completed_at DATETIME NULL, updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP, PRIMARY KEY(student_id,lesson_id))`
  ];
    for (const t of tables) {
      await db.query('CREATE TABLE IF NOT EXISTS ' + t + ' ENGINE=InnoDB DEFAULT CHARSET=utf8mb4');
    }
    await db.query("ALTER TABLE users MODIFY role ENUM('admin','teacher','student') NOT NULL");
    await db.query('ALTER TABLE exams ADD COLUMN IF NOT EXISTS opens_at DATETIME NULL');
    await db.query('ALTER TABLE exams ADD COLUMN IF NOT EXISTS closes_at DATETIME NULL');
    await db.query('ALTER TABLE exams ADD COLUMN IF NOT EXISTS max_attempts INT NOT NULL DEFAULT 1');
    await db.query('ALTER TABLE exams ADD COLUMN IF NOT EXISTS monitoring_enabled TINYINT NOT NULL DEFAULT 0');
    await db.query('ALTER TABLE exams ADD COLUMN IF NOT EXISTS max_tab_leaves INT NOT NULL DEFAULT 3');
    await db.query(`CREATE TABLE IF NOT EXISTS attempt_events(
      id BIGINT AUTO_INCREMENT PRIMARY KEY,
      attempt_id INT NOT NULL,
      event_type VARCHAR(60) NOT NULL,
      details JSON NULL,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      INDEX(attempt_id,created_at)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
    const [attemptIndexes] = await db.query(`SELECT DISTINCT INDEX_NAME
      FROM information_schema.STATISTICS
      WHERE TABLE_SCHEMA=? AND TABLE_NAME='attempts' AND NON_UNIQUE=0`, [process.env.DB_NAME]);
    for (const row of attemptIndexes) {
      const [columns] = await db.query(`SELECT COLUMN_NAME FROM information_schema.STATISTICS
        WHERE TABLE_SCHEMA=? AND TABLE_NAME='attempts' AND INDEX_NAME=? ORDER BY SEQ_IN_INDEX`, [process.env.DB_NAME, row.INDEX_NAME]);
      const names = columns.map(c => c.COLUMN_NAME);
      if (names.length === 2 && names[0] === 'exam_id' && names[1] === 'student_id') {
        await db.query('ALTER TABLE attempts DROP INDEX `' + row.INDEX_NAME.replace(/`/g, '') + '`');
      }
    }
    return db;
  })();

  try {
    return await dbInitPromise;
  } catch (err) {
    dbInitPromise = null;
    db = null;
    throw err;
  }
}

/* ---------- Tài khoản ---------- */
const sign = u => jwt.sign({ id: u.id, role: u.role, name: u.name }, SECRET, { expiresIn: '12h' });
app.post('/api/register', wrap(async (req, res) => {
  const { name, email, password, role, teacherCode } = req.body;
  if (!name || !email || !password || password.length < 6) throw fail(400, 'Nhập đủ họ tên, email, mật khẩu (≥ 6 ký tự)');
  if (role === 'teacher' && (!process.env.TEACHER_CODE || teacherCode !== process.env.TEACHER_CODE)) throw fail(403, 'Mã giáo viên không đúng');
  if (role === 'admin' && (!process.env.ADMIN_CODE || req.body.adminCode !== process.env.ADMIN_CODE)) throw fail(403, 'Mã quản trị không đúng');
  const accountRole = ['admin', 'teacher', 'student'].includes(role) ? role : 'student';
  const normalizedEmail = email.trim().toLowerCase();
  if ((await Q('SELECT id FROM users WHERE email=?', [normalizedEmail])).length) throw fail(409, 'Email đã được đăng ký');
  const r = await Q('INSERT INTO users(name,email,pass,role) VALUES(?,?,?,?)', [name.trim(), email.trim().toLowerCase(), await bcrypt.hash(password, 10), accountRole]);
  const u = { id: r.insertId, name: name.trim(), role: accountRole };
  res.json({ token: sign(u), user: u });
}));
app.post('/api/login', wrap(async (req, res) => {
  const [u] = await Q('SELECT * FROM users WHERE email=?', [String(req.body.email || '').trim().toLowerCase()]);
  if (!u || !(await bcrypt.compare(req.body.password || '', u.pass))) throw fail(401, 'Sai email hoặc mật khẩu');
  res.json({ token: sign(u), user: { id: u.id, name: u.name, role: u.role } });
}));

app.get('/api/health', wrap(async (req, res) => {
  await initDb();
  await db.query('SELECT 1');
  res.json({ ok: true, service: 'auto-exam', database: 'up' });
}));

/* ---------- Lớp học ---------- */
app.get('/api/classes', ANY, wrap(async (req, res) => {
  res.json(req.user.role === 'teacher'
    ? await Q('SELECT c.*,(SELECT COUNT(*) FROM class_members m WHERE m.class_id=c.id) members FROM classes c WHERE teacher_id=? ORDER BY id DESC', [req.user.id])
    : await Q('SELECT c.id,c.name FROM classes c JOIN class_members m ON m.class_id=c.id WHERE m.user_id=?', [req.user.id]));
}));
app.post('/api/classes', T, wrap(async (req, res) => {
  if (!req.body.name) throw fail(400, 'Nhập tên lớp');
  for (let i = 0; i < 5; i++) {
    const code = Math.random().toString(36).slice(2, 8).toUpperCase();
    try { const r = await Q('INSERT INTO classes(teacher_id,name,code) VALUES(?,?,?)', [req.user.id, req.body.name, code]); return res.json({ id: r.insertId, code }); } catch (e) { if (e.code !== 'ER_DUP_ENTRY') throw e; }
  }
  throw fail(500, 'Không tạo được mã lớp');
}));
app.get('/api/classes/:id/members', T, wrap(async (req, res) => {
  res.json(await Q('SELECT u.id,u.name,u.email FROM users u JOIN class_members m ON m.user_id=u.id JOIN classes c ON c.id=m.class_id WHERE c.id=? AND c.teacher_id=? ORDER BY u.name', [req.params.id, req.user.id]));
}));
app.delete('/api/classes/:id/members/:uid', T, wrap(async (req, res) => {
  await Q('DELETE m FROM class_members m JOIN classes c ON c.id=m.class_id WHERE c.id=? AND c.teacher_id=? AND m.user_id=?', [req.params.id, req.user.id, req.params.uid]);
  res.json({ ok: true });
}));
app.post('/api/join', S, wrap(async (req, res) => {
  const [c] = await Q('SELECT id,name FROM classes WHERE code=?', [String(req.body.code || '').trim().toUpperCase()]);
  if (!c) throw fail(404, 'Mã lớp không tồn tại');
  await Q('INSERT IGNORE INTO class_members VALUES(?,?)', [c.id, req.user.id]);
  res.json(c);
}));

/* ---------- Đề thi ---------- */
async function myExam(id, user) {
  const [e] = await Q('SELECT * FROM exams WHERE id=? AND teacher_id=?', [id, user.id]);
  if (!e) throw fail(404, 'Không tìm thấy đề');
  return e;
}
const examOut = e => ({
  id: e.id, title: e.title, duration_min: e.duration_min, status: e.status,
  class_id: e.class_id, show_result: e.show_result, opens_at: e.opens_at,
  closes_at: e.closes_at, max_attempts: e.max_attempts,
  monitoring_enabled: e.monitoring_enabled, max_tab_leaves: e.max_tab_leaves
});

app.get('/api/exams', ANY, wrap(async (req, res) => {
  if (req.user.role === 'teacher') return res.json(await Q(`SELECT e.id,e.title,e.duration_min,e.status,e.class_id,c.name class_name,
    (SELECT COUNT(*) FROM variants v WHERE v.exam_id=e.id) variants,(SELECT COUNT(*) FROM attempts a WHERE a.exam_id=e.id AND a.submitted_at IS NOT NULL) submitted
    FROM exams e LEFT JOIN classes c ON c.id=e.class_id WHERE e.teacher_id=? ORDER BY e.id DESC`, [req.user.id]));
  res.json(await Q(`SELECT e.id,e.title,e.duration_min,e.opens_at,e.closes_at,e.max_attempts,c.name class_name,
    a.id attempt_id,a.status,a.submitted_at,a.total,
    (SELECT COUNT(*) FROM attempts x WHERE x.exam_id=e.id AND x.student_id=?) attempts_used
    FROM exams e JOIN class_members m ON m.class_id=e.class_id AND m.user_id=? LEFT JOIN classes c ON c.id=e.class_id
    LEFT JOIN attempts a ON a.id=(SELECT x.id FROM attempts x WHERE x.exam_id=e.id AND x.student_id=? ORDER BY x.id DESC LIMIT 1)
    WHERE e.status='published' ORDER BY e.id DESC`,
  [req.user.id, req.user.id, req.user.id]));
}));

app.post('/api/exams/upload', T, upload.single('file'), wrap(async (req, res) => {
  if (!req.file) throw fail(400, 'Chưa chọn file');
  req.file.originalname = Buffer.from(req.file.originalname, 'latin1').toString('utf8');
  const raw = await extract(req.file), bank = parseText(raw);
  if (!bank.length) throw fail(422, 'Không nhận diện được câu hỏi nào. Đề cần bắt đầu mỗi câu bằng "Câu 1.", "Câu 2."… Nếu là PDF scan ảnh, hãy dùng bản DOCX/PDF có chữ.');
  let ai = null;
  if (process.env.AI_KEY && bank.some(G.missing)) { try { ai = await G.aiFillAnswers(bank, raw, false); } catch (err) { console.error('AI fill', err.message); } } // tầng 1 chạy tự động
  const r = await Q('INSERT INTO exams(teacher_id,class_id,title,duration_min,bank) VALUES(?,?,?,?,?)', [req.user.id, req.body.class_id || null, req.body.title || req.file.originalname.replace(/\.\w+$/, ''), +req.body.duration || 45, JSON.stringify(bank)]);
  await Q('INSERT INTO exam_raw VALUES(?,?)', [r.insertId, raw.slice(0, 500000)]);
  res.json({ id: r.insertId, count: bank.length, aiFound: ai?.found || 0 });
}));

app.get('/api/exams/:id', T, wrap(async (req, res) => {
  const e = await myExam(req.params.id, req.user);
  res.json({ ...examOut(e), bank: J(e.bank), variants: await Q('SELECT id,code FROM variants WHERE exam_id=? ORDER BY code', [e.id]) });
}));
app.put('/api/exams/:id', T, wrap(async (req, res) => {
  const e = await myExam(req.params.id, req.user), b = req.body;
  const newBank = b.bank ? JSON.stringify(b.bank) : e.bank, changed = newBank !== e.bank; // chỉ coi là "sửa đề" khi nội dung đề thật sự đổi
  if (changed && (await Q('SELECT 1 FROM attempts WHERE exam_id=? LIMIT 1', [e.id])).length) throw fail(409, 'Đã có học sinh làm bài, không thể sửa nội dung đề');
  if (changed) await Q('DELETE FROM variants WHERE exam_id=?', [e.id]); // sửa đề => phải sinh lại mã đề
  const opensAt = b.opens_at === undefined ? e.opens_at : b.opens_at || null;
  const closesAt = b.closes_at === undefined ? e.closes_at : b.closes_at || null;
  const maxAttempts = Math.min(Math.max(+b.max_attempts || 1, 1), 10);
  const maxLeaves = Math.min(Math.max(+b.max_tab_leaves || 0, 0), 20);
  await Q(`UPDATE exams SET title=?,duration_min=?,class_id=?,show_result=?,bank=?,opens_at=?,closes_at=?,
    max_attempts=?,monitoring_enabled=?,max_tab_leaves=? WHERE id=?`,
  [b.title ?? e.title, +b.duration_min || e.duration_min, b.class_id === undefined ? e.class_id : b.class_id || null,
    b.show_result ?? e.show_result, newBank, opensAt, closesAt, maxAttempts,
    b.monitoring_enabled ? 1 : 0, maxLeaves, e.id]);
  res.json({ ok: true, variantsReset: changed });
}));
app.delete('/api/exams/:id', T, wrap(async (req, res) => {
  const e = await myExam(req.params.id, req.user);
  await Q('DELETE FROM attempts WHERE exam_id=?', [e.id]); await Q('DELETE FROM variants WHERE exam_id=?', [e.id]); await Q('DELETE FROM exam_raw WHERE exam_id=?', [e.id]); await Q('DELETE FROM exams WHERE id=?', [e.id]);
  res.json({ ok: true });
}));

function validateBank(bank) {
  const errs = [];
  bank.forEach((q, i) => {
    if (q.type === 'mcq' && q.answer == null) errs.push(`Câu ${i + 1}: chưa có đáp án`);
    if (q.type === 'tf' && !q.tfAnswers) errs.push(`Câu ${i + 1}: chưa có đáp án Đúng/Sai`);
    if (q.type === 'short' && !String(q.answer || '').trim()) errs.push(`Câu ${i + 1}: chưa có đáp án`);
  });
  return errs;
}
app.post('/api/exams/:id/variants', T, wrap(async (req, res) => {
  const e = await myExam(req.params.id, req.user);
  if ((await Q('SELECT 1 FROM attempts WHERE exam_id=? LIMIT 1', [e.id])).length) throw fail(409, 'Đã có học sinh làm bài, không thể sinh lại mã đề');
  const bank = J(e.bank), errs = validateBank(bank);
  if (errs.length) throw fail(422, errs.slice(0, 5).join('; '));
  const count = Math.min(Math.max(+req.body.count || 4, 1), 100), vs = G.makeVariants(bank, count);
  await Q('DELETE FROM variants WHERE exam_id=?', [e.id]);
  for (const v of vs) await Q('INSERT INTO variants(exam_id,code,hash,data) VALUES(?,?,?,?)', [e.id, v.code, v.hash, JSON.stringify({ items: v.items })]);
  res.json({ created: vs.length, requested: count, note: vs.length < count ? 'Đề quá ít câu nên chỉ tạo được ' + vs.length + ' mã khác nhau hoàn toàn' : null });
}));

app.post('/api/exams/:id/from-question-bank', T, wrap(async (req, res) => {
  const e = await myExam(req.params.id, req.user);
  if ((await Q('SELECT 1 FROM attempts WHERE exam_id=? LIMIT 1', [e.id])).length) throw fail(409, 'Đã có học sinh làm bài, không thể thay đổi đề');
  const ids = [...new Set((req.body.ids || []).map(Number).filter(Number.isInteger))];
  if (!ids.length) throw fail(400, 'Chọn ít nhất một câu hỏi');
  const placeholders = ids.map(() => '?').join(',');
  const rows = await Q(`SELECT type,text,options,answer,statements,tf_answers,points,rubric,sample
    FROM question_bank WHERE teacher_id=? AND id IN (${placeholders})`, [req.user.id, ...ids]);
  if (!rows.length) throw fail(404, 'Không tìm thấy câu hỏi');
  const bank = J(e.bank);
  for (const row of rows) bank.push({
    type: row.type,
    text: row.text,
    options: J(row.options),
    answer: J(row.answer),
    statements: J(row.statements),
    tfAnswers: J(row.tf_answers),
    points: +row.points,
    rubric: J(row.rubric),
    sample: row.sample,
    warn: []
  });
  await Q('UPDATE exams SET bank=? WHERE id=?', [JSON.stringify(bank), e.id]);
  await Q('DELETE FROM variants WHERE exam_id=?', [e.id]);
  res.json({ added: rows.length, total: bank.length });
}));
app.post('/api/exams/:id/ai-rubric', T, wrap(async (req, res) => {
  const e = await myExam(req.params.id, req.user), bank = J(e.bank);
  if (!process.env.AI_KEY) throw fail(400, 'Chưa cấu hình AI_KEY trong file .env');
  let n = 0;
  for (const q of bank) if (q.type === 'essay' && !q.rubric?.length) { const r = await G.genRubricAI(q); if (r) { q.rubric = r; q.warn = (q.warn || []).filter(w => !/thang điểm/.test(w)); n++; } }
  await Q('UPDATE exams SET bank=? WHERE id=?', [JSON.stringify(bank), e.id]);
  res.json({ updated: n, bank });
}));
app.post('/api/exams/:id/ai-answers', T, wrap(async (req, res) => {
  const e = await myExam(req.params.id, req.user), bank = J(e.bank);
  if (!process.env.AI_KEY) throw fail(400, 'Chưa cấu hình AI_KEY trong file .env');
  if ((await Q('SELECT 1 FROM attempts WHERE exam_id=? LIMIT 1', [e.id])).length) throw fail(409, 'Đã có học sinh làm bài, không thể sửa đề');
  const [r] = await Q('SELECT raw FROM exam_raw WHERE exam_id=?', [e.id]);
  const out = await G.aiFillAnswers(bank, r?.raw, true);
  await Q('UPDATE exams SET bank=? WHERE id=?', [JSON.stringify(bank), e.id]);
  await Q('DELETE FROM variants WHERE exam_id=?', [e.id]);
  res.json(out);
}));
app.post('/api/exams/:id/ai-format', T, wrap(async (req, res) => {
  const e = await myExam(req.params.id, req.user);
  if (!process.env.AI_KEY) throw fail(400, 'Chưa cấu hình AI_KEY trong file .env');
  res.json({ changes: await G.aiFormat(J(e.bank)) }); // chỉ đề xuất, chưa lưu gì
}));
app.post('/api/exams/:id/publish', T, wrap(async (req, res) => {
  const e = await myExam(req.params.id, req.user), pub = !!req.body.publish;
  if (pub) {
    const unconfirmed = J(e.bank).filter(q => q.aiGuess).length;
    if (unconfirmed) throw fail(422, unconfirmed + ' câu có đáp án do AI đề xuất chưa được xác nhận. Hãy kiểm tra và bấm "Xác nhận" ở từng câu');
    if (!e.class_id) throw fail(400, 'Hãy chọn lớp cho đề thi trước khi công bố');
    if (!(await Q('SELECT 1 FROM variants WHERE exam_id=? LIMIT 1', [e.id])).length) throw fail(400, 'Chưa có mã đề. Hãy tạo mã đề trước');
  }
  await Q('UPDATE exams SET status=? WHERE id=?', [pub ? 'published' : 'draft', e.id]);
  res.json({ ok: true });
}));

/* ---------- Làm bài ---------- */
const REMAIN = 'TIMESTAMPDIFF(SECOND,NOW(),DATE_ADD(a.started_at,INTERVAL e.duration_min MINUTE))';
async function sweep(examId) {
  const rows = await Q(`SELECT a.id FROM attempts a JOIN exams e ON e.id=a.exam_id WHERE a.exam_id=? AND a.submitted_at IS NULL AND ${REMAIN}<-30`, [examId]);
  for (const r of rows) await finish(r.id);
}
app.post('/api/exams/:id/start', S, wrap(async (req, res) => {
  const [e] = await Q(`SELECT e.* FROM exams e JOIN class_members m ON m.class_id=e.class_id AND m.user_id=? WHERE e.id=? AND e.status='published'`, [req.user.id, req.params.id]);
  if (!e) throw fail(404, 'Đề thi không tồn tại hoặc bạn không thuộc lớp');
  const now = new Date();
  if (e.opens_at && now < new Date(e.opens_at)) throw fail(409, 'Đề thi chưa mở');
  if (e.closes_at && now > new Date(e.closes_at)) throw fail(409, 'Đề thi đã đóng');
  const attempts = await Q('SELECT * FROM attempts WHERE exam_id=? AND student_id=? ORDER BY id DESC', [e.id, req.user.id]);
  const submitted = attempts.filter(a => a.submitted_at);
  let a = attempts.find(x => !x.submitted_at);
  if (!a && submitted.length >= (e.max_attempts || 1)) throw fail(409, 'Bạn đã hết số lần làm bài');
  if (!a) {
    const [v] = await Q('SELECT v.id FROM variants v WHERE v.exam_id=? ORDER BY (SELECT COUNT(*) FROM attempts x WHERE x.variant_id=v.id), RAND() LIMIT 1', [e.id]); // chia đều mã đề
    if (!v) throw fail(409, 'Đề thi chưa có mã đề');
    const r = await Q('INSERT INTO attempts(exam_id,student_id,variant_id,started_at,answers) VALUES(?,?,?,NOW(),?)', [e.id, req.user.id, v.id, '{}']);
    [a] = await Q('SELECT * FROM attempts WHERE id=?', [r.insertId]);
  }
  const [{ remain }] = await Q(`SELECT ${REMAIN} remain FROM attempts a JOIN exams e ON e.id=a.exam_id WHERE a.id=?`, [a.id]);
  if (remain <= 0) { await finish(a.id); throw fail(409, 'Đã hết giờ làm bài'); }
  const [v] = await Q('SELECT code,data FROM variants WHERE id=?', [a.variant_id]);
  res.json({
    attempt_id: a.id, remain, title: e.title, code: v.code,
    paper: G.buildPaper(J(e.bank), J(v.data)), answers: J(a.answers) || {},
    monitoring: { enabled: !!e.monitoring_enabled, maxTabLeaves: e.max_tab_leaves || 0 }
  });
}));

app.post('/api/attempts/:id/events', S, wrap(async (req, res) => {
  const a = await myAttempt(req.params.id, req.user.id);
  const allowed = ['tab_hidden', 'fullscreen_exit', 'window_blur'];
  if (!allowed.includes(req.body.type)) throw fail(400, 'Loại sự kiện không hợp lệ');
  await Q('INSERT INTO attempt_events(attempt_id,event_type,details) VALUES(?,?,?)',
    [a.id, req.body.type, JSON.stringify({ occurred_at: new Date().toISOString(), userAgent: req.headers['user-agent'] || null })]);
  res.json({ ok: true });
}));
async function myAttempt(id, uid) {
  const [a] = await Q(`SELECT a.*,${REMAIN} remain FROM attempts a JOIN exams e ON e.id=a.exam_id WHERE a.id=? AND a.student_id=?`, [id, uid]);
  if (!a) throw fail(404, 'Không tìm thấy bài làm');
  if (a.submitted_at) throw fail(409, 'Bài đã nộp');
  return a;
}
app.put('/api/attempts/:id/save', S, wrap(async (req, res) => {
  const a = await myAttempt(req.params.id, req.user.id);
  if (a.remain < -30) { await finish(a.id); throw fail(409, 'Đã hết giờ, bài được nộp tự động'); }
  await Q('UPDATE attempts SET answers=? WHERE id=?', [JSON.stringify(req.body.answers || {}), a.id]);
  res.json({ ok: true, remain: a.remain });
}));
app.post('/api/attempts/:id/submit', S, wrap(async (req, res) => {
  const a = await myAttempt(req.params.id, req.user.id);
  if (a.remain >= -30 && req.body.answers) await Q('UPDATE attempts SET answers=? WHERE id=?', [JSON.stringify(req.body.answers), a.id]);
  await finish(a.id);
  res.json({ ok: true });
}));

async function loadCtx(attemptId) {
  const [a] = await Q('SELECT * FROM attempts WHERE id=?', [attemptId]);
  const [e] = await Q('SELECT * FROM exams WHERE id=?', [a.exam_id]);
  const [v] = await Q('SELECT data,code FROM variants WHERE id=?', [a.variant_id]);
  return { a, e, bank: J(e.bank), v: J(v.data), code: v.code, ans: J(a.answers) || {}, items: J(a.detail) };
}
async function saveItems(id, items, submit) {
  const s = G.summarize(items);
  await Q(`UPDATE attempts SET detail=?,total=?,earned=?,max_total=?,status=? ${submit ? ',submitted_at=NOW()' : ''} WHERE id=?`, [JSON.stringify(items), s.total, s.earned, s.max, s.pending ? 'grading' : 'graded', id]);
}
async function finish(id) {
  const reserve = await Q('UPDATE attempts SET submitted_at=NOW() WHERE id=? AND submitted_at IS NULL', [id]);
  if (!reserve.affectedRows) return;
  const c = await loadCtx(id);
  await saveItems(id, G.gradeObjective(c.bank, c.v, c.ans), false);
  aiGrade(id).catch(err => console.error('AI grade', id, err.message));
}
async function aiGrade(id, force) {
  const c = await loadCtx(id);
  for (const it of c.items) {
    if (it.type !== 'essay' || (!force && it.earned != null) || it.manual) continue;
    const q = c.bank[it.qi], text = String(c.ans[it.pos] ?? '').trim();
    if (!text) { it.earned = 0; it.feedback = 'Chưa làm bài'; it.criteria = (q.rubric || []).map(r => ({ text: r.text, max: r.points, score: 0, comment: '' })); continue; }
    try { const r = await G.gradeEssayAI(q, text); if (r) Object.assign(it, r, { ai: true }); } catch (err) { console.error('AI essay', err.message); }
  }
  await saveItems(id, c.items, false);
  await Q("UPDATE attempts SET status='pending' WHERE id=? AND status='grading'", [id]); // còn câu chưa chấm => chờ giáo viên
}

/* ---------- Xem bài / chấm tay ---------- */
function review(c, showKey) {
  return c.items.map(it => {
    const q = c.bank[it.qi], vi = c.v.items[it.pos], a = c.ans[it.pos], o = { ...it, text: q.text, answer: a ?? null };
    if (q.type === 'mcq') { o.options = vi.o.map(i => q.options[i]); if (showKey) o.correct = vi.o.indexOf(q.answer); }
    if (q.type === 'tf') { o.statements = vi.s.map(i => q.statements[i]); if (showKey) o.correct = vi.s.map(i => q.tfAnswers[i]); }
    if (q.type === 'short' && showKey) o.correct = q.answer;
    if (q.type === 'essay' && showKey) { o.sample = q.sample; o.rubric = q.rubric; }
    return o;
  });
}
app.get('/api/attempts/:id', ANY, wrap(async (req, res) => {
  const [a0] = await Q('SELECT a.student_id,e.teacher_id,e.show_result,a.submitted_at FROM attempts a JOIN exams e ON e.id=a.exam_id WHERE a.id=?', [req.params.id]);
  if (!a0) throw fail(404, 'Không tìm thấy');
  const teacher = req.user.role === 'teacher' && a0.teacher_id === req.user.id;
  if (!teacher && a0.student_id !== req.user.id) throw fail(403, 'Không có quyền xem');
  if (!a0.submitted_at) throw fail(409, 'Bài chưa nộp');
  const c = await loadCtx(req.params.id), [u] = await Q('SELECT name,email FROM users WHERE id=?', [c.a.student_id]);
  const base = { id: c.a.id, exam: c.e.title, code: c.code, student: u, status: c.a.status, total: c.a.total, earned: c.a.earned, max: c.a.max_total, submitted_at: c.a.submitted_at, teacher };
  if (!teacher && !c.e.show_result) return res.json({ ...base, hidden: true });
  res.json({ ...base, items: review(c, true) });
}));
app.put('/api/attempts/:id/essay', T, wrap(async (req, res) => {
  const [a0] = await Q('SELECT a.id FROM attempts a JOIN exams e ON e.id=a.exam_id WHERE a.id=? AND e.teacher_id=? AND a.submitted_at IS NOT NULL', [req.params.id, req.user.id]);
  if (!a0) throw fail(404, 'Không tìm thấy bài');
  const c = await loadCtx(a0.id), it = c.items.find(i => i.pos === +req.body.pos && i.type === 'essay');
  if (!it) throw fail(400, 'Không phải câu tự luận');
  const q = c.bank[it.qi], rub = q.rubric?.length ? q.rubric : [{ text: 'Điểm câu', points: q.points }];
  it.criteria = rub.map((r, i) => ({ text: r.text, max: r.points, score: G.round(G.clamp(req.body.scores?.[i], 0, r.points)), comment: it.criteria?.[i]?.comment || '' }));
  it.earned = G.round(it.criteria.reduce((s, x) => s + x.score, 0)); it.manual = true; it.ai = false;
  if (req.body.feedback != null) it.feedback = String(req.body.feedback).slice(0, 800);
  await Q('INSERT INTO grade_history(attempt_id,position,source,scores,feedback,changed_by) VALUES(?,?,?,?,?,?)',
    [a0.id, it.pos, 'manual', JSON.stringify(it.criteria), it.feedback || null, req.user.id]);
  await saveItems(a0.id, c.items, false);
  res.json({ ok: true, earned: it.earned });
}));

app.get('/api/attempts/:id/events', T, wrap(async (req, res) => {
  const [a] = await Q(`SELECT a.id FROM attempts a JOIN exams e ON e.id=a.exam_id
    WHERE a.id=? AND e.teacher_id=?`, [req.params.id, req.user.id]);
  if (!a) throw fail(404, 'Không tìm thấy bài');
  res.json(await Q('SELECT event_type,details,created_at FROM attempt_events WHERE attempt_id=? ORDER BY created_at', [a.id]));
}));
app.post('/api/attempts/:id/regrade', T, wrap(async (req, res) => {
  const [a0] = await Q('SELECT a.id FROM attempts a JOIN exams e ON e.id=a.exam_id WHERE a.id=? AND e.teacher_id=? AND a.submitted_at IS NOT NULL', [req.params.id, req.user.id]);
  if (!a0) throw fail(404, 'Không tìm thấy bài');
  if (!process.env.AI_KEY) throw fail(400, 'Chưa cấu hình AI_KEY');
  const c = await loadCtx(a0.id);
  const essayItems = c.items.filter(i => i.type === 'essay');
  for (const it of essayItems) await Q('INSERT INTO grade_history(attempt_id,position,source,scores,feedback,changed_by) VALUES(?,?,?,?,?,?)',
    [a0.id, it.pos, 'regrade', JSON.stringify(it.criteria || []), it.feedback || null, req.user.id]);
  await aiGrade(a0.id, true);
  res.json({ ok: true });
}));

/* ---------- Kết quả, thống kê, Excel ---------- */
async function results(examId) {
  await sweep(examId);
  const rows = await Q(`SELECT a.id,a.status,a.total,a.earned,a.max_total,a.submitted_at,a.detail,u.name,u.email,v.code FROM attempts a JOIN users u ON u.id=a.student_id JOIN variants v ON v.id=a.variant_id WHERE a.exam_id=? ORDER BY u.name`, [examId]);
  return rows.map(r => ({ ...r, items: J(r.detail) || [] }));
}
function stats(rows, bank, enrolled) {
  const done = rows.filter(r => r.submitted_at), t = done.map(r => +r.total);
  const dist = Array(5).fill(0); t.forEach(x => dist[Math.min(4, Math.floor(x / 2))]++);
  return {
    enrolled, submitted: done.length, avg: t.length ? G.round(t.reduce((a, b) => a + b, 0) / t.length) : null, max: t.length ? Math.max(...t) : null, min: t.length ? Math.min(...t) : null,
    dist: ['0–<2', '2–<4', '4–<6', '6–<8', '8–10'].map((l, i) => ({ label: l, n: dist[i] })),
    questions: bank.map((q, i) => { const e = done.flatMap(r => r.items.filter(x => x.qi === i && x.earned != null)); return { n: i + 1, type: q.type, rate: e.length ? G.round(e.reduce((s, x) => s + x.earned / x.max, 0) / e.length) : null }; })
  };
}
app.get('/api/exams/:id/results', T, wrap(async (req, res) => {
  const e = await myExam(req.params.id, req.user), rows = await results(e.id);
  const [{ n }] = await Q('SELECT COUNT(*) n FROM class_members WHERE class_id=?', [e.class_id || 0]);
  res.json({ title: e.title, stats: stats(rows, J(e.bank), n), attempts: rows.map(({ items, detail, ...r }) => r) });
}));
app.get('/api/exams/:id/export', T, wrap(async (req, res) => {
  const e = await myExam(req.params.id, req.user), bank = J(e.bank), rows = await results(e.id), st = stats(rows, bank, 0);
  const wb = new ExcelJS.Workbook(), ws = wb.addWorksheet('Kết quả');
  ws.columns = [{ header: 'STT', width: 6 }, { header: 'Họ tên', width: 26 }, { header: 'Email', width: 28 }, { header: 'Mã đề', width: 8 }, { header: 'Điểm (thang 10)', width: 15 }, { header: 'Điểm thô', width: 10 }, { header: 'Tối đa', width: 9 }, { header: 'Trạng thái', width: 14 }, { header: 'Nộp lúc', width: 20 }, ...bank.map((_, i) => ({ header: 'Câu ' + (i + 1), width: 8 }))];
  const ST = { doing: 'Đang làm', grading: 'Đang chấm', pending: 'Chờ GV chấm', graded: 'Đã chấm' };
  rows.forEach((r, i) => ws.addRow([i + 1, r.name, r.email, r.code, r.submitted_at ? +r.total : null, +r.earned, +r.max_total, ST[r.status], r.submitted_at, ...bank.map((_, k) => r.items.find(x => x.qi === k)?.earned ?? null)]));
  ws.getRow(1).font = { bold: true };
  const w2 = wb.addWorksheet('Thống kê');
  [['Đã nộp', st.submitted], ['Điểm trung bình', st.avg], ['Cao nhất', st.max], ['Thấp nhất', st.min], [], ['Phổ điểm'], ...st.dist.map(d => [d.label, d.n]), [], ['Câu', 'Loại', 'Tỉ lệ đạt (0-1)'], ...st.questions.map(q => [q.n, q.type, q.rate])].forEach(r => w2.addRow(r));
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', "attachment; filename*=UTF-8''" + encodeURIComponent(e.title + '.xlsx'));
  await wb.xlsx.write(res); res.end();
}));

app.get('/api/summary', T, wrap(async (req, res) => {
  const [s] = await Q(`SELECT COUNT(*) submitted, SUM(a.status='graded') graded, SUM(a.status IN ('pending','grading')) waiting, ROUND(AVG(CASE WHEN a.status='graded' THEN a.total END),2) avg FROM attempts a JOIN exams e ON e.id=a.exam_id WHERE e.teacher_id=? AND a.submitted_at IS NOT NULL`, [req.user.id]);
  const [st] = await Q('SELECT COUNT(DISTINCT m.user_id) students FROM class_members m JOIN classes c ON c.id=m.class_id WHERE c.teacher_id=?', [req.user.id]);
  const [lv] = await Q(`SELECT COUNT(*) live FROM exams WHERE teacher_id=? AND status='published'`, [req.user.id]);
  res.json({ submitted: +s.submitted || 0, graded: +s.graded || 0, waiting: +s.waiting || 0, avg: s.avg == null ? null : +s.avg, students: +st.students || 0, live: +lv.live || 0 });
}));

/* ---------- Ngân hàng câu hỏi ---------- */
app.get('/api/question-bank', T, wrap(async (req, res) => {
  const where = ['teacher_id=?'];
  const params = [req.user.id];
  if (req.query.subject) { where.push('subject=?'); params.push(req.query.subject); }
  if (req.query.topic) { where.push('topic LIKE ?'); params.push('%' + req.query.topic + '%'); }
  if (req.query.search) { where.push('text LIKE ?'); params.push('%' + req.query.search + '%'); }
  res.json(await Q(`SELECT id,subject,grade_level,topic,difficulty,type,text,options,answer,statements,tf_answers,points,rubric,sample
    FROM question_bank WHERE ${where.join(' AND ')} ORDER BY id DESC`, params));
}));

app.post('/api/question-bank', T, wrap(async (req, res) => {
  const q = req.body;
  const required = ['subject', 'type', 'text'];
  if (required.some(k => !String(q[k] || '').trim())) throw fail(400, 'Nhập môn, dạng câu hỏi và nội dung');
  const normalized = String(q.text).trim().replace(/\s+/g, ' ');
  const [duplicate] = await Q('SELECT id FROM question_bank WHERE teacher_id=? AND LOWER(TRIM(text))=? LIMIT 1',
    [req.user.id, normalized.toLowerCase()]);
  if (duplicate) throw fail(409, 'Câu hỏi trùng với câu #' + duplicate.id);
  const r = await Q(`INSERT INTO question_bank
    (teacher_id,subject,grade_level,topic,difficulty,type,text,options,answer,statements,tf_answers,points,rubric,sample)
    VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
  [req.user.id, q.subject, q.grade_level || null, q.topic || null, q.difficulty || 'comprehension', q.type,
    q.text, JSON.stringify(q.options || null), JSON.stringify(q.answer ?? null), JSON.stringify(q.statements || null),
    JSON.stringify(q.tf_answers || null), +q.points || 1, JSON.stringify(q.rubric || null), q.sample || null]);
  res.status(201).json({ id: r.insertId });
}));

app.delete('/api/question-bank/:id', T, wrap(async (req, res) => {
  const r = await Q('DELETE FROM question_bank WHERE id=? AND teacher_id=?', [req.params.id, req.user.id]);
  if (!r.affectedRows) throw fail(404, 'Không tìm thấy câu hỏi');
  res.json({ ok: true });
}));

/* ---------- Khóa học, bài học và tiến độ ---------- */
app.get('/api/courses', ANY, wrap(async (req, res) => {
  if (req.user.role === 'student') {
    return res.json(await Q(`SELECT c.*,u.name teacher_name,
      (SELECT COUNT(*) FROM course_lessons l WHERE l.course_id=c.id) lesson_count,
      (SELECT COUNT(*) FROM course_enrollments e WHERE e.course_id=c.id AND e.student_id=? AND e.course_id=c.id) enrolled,
      (SELECT COUNT(*) FROM lesson_progress p JOIN course_lessons l ON l.id=p.lesson_id
       WHERE l.course_id=c.id AND p.student_id=? AND p.completed_at IS NOT NULL) completed
      FROM courses c JOIN users u ON u.id=c.teacher_id
      WHERE c.published=1 ORDER BY c.id DESC`, [req.user.id, req.user.id]));
  }
  if (req.user.role === 'teacher') {
    return res.json(await Q(`SELECT c.*,
      (SELECT COUNT(*) FROM course_lessons l WHERE l.course_id=c.id) lesson_count,
      (SELECT COUNT(*) FROM course_enrollments e WHERE e.course_id=c.id) student_count
      FROM courses c WHERE c.teacher_id=? ORDER BY c.id DESC`, [req.user.id]));
  }
  return res.json(await Q(`SELECT c.*,u.name teacher_name,
    (SELECT COUNT(*) FROM course_lessons l WHERE l.course_id=c.id) lesson_count
    FROM courses c JOIN users u ON u.id=c.teacher_id ORDER BY c.id DESC`));
}));

app.post('/api/courses', T, wrap(async (req, res) => {
  if (!String(req.body.title || '').trim()) throw fail(400, 'Nhập tên khóa học');
  const r = await Q('INSERT INTO courses(teacher_id,title,subject,description,published) VALUES(?,?,?,?,?)',
    [req.user.id, req.body.title.trim(), req.body.subject || null, req.body.description || null, req.body.published ? 1 : 0]);
  res.status(201).json({ id: r.insertId });
}));

app.put('/api/courses/:id', T, wrap(async (req, res) => {
  const [course] = await Q('SELECT id FROM courses WHERE id=? AND teacher_id=?', [req.params.id, req.user.id]);
  if (!course) throw fail(404, 'Không tìm thấy khóa học');
  await Q('UPDATE courses SET title=?,subject=?,description=?,published=? WHERE id=?',
    [req.body.title, req.body.subject || null, req.body.description || null, req.body.published ? 1 : 0, req.params.id]);
  res.json({ ok: true });
}));

app.delete('/api/courses/:id', T, wrap(async (req, res) => {
  const [course] = await Q('SELECT id FROM courses WHERE id=? AND teacher_id=?', [req.params.id, req.user.id]);
  if (!course) throw fail(404, 'Không tìm thấy khóa học');
  await Q('DELETE FROM lesson_progress WHERE lesson_id IN (SELECT id FROM course_lessons WHERE course_id=?)', [req.params.id]);
  await Q('DELETE FROM course_lessons WHERE course_id=?', [req.params.id]);
  await Q('DELETE FROM course_enrollments WHERE course_id=?', [req.params.id]);
  await Q('DELETE FROM courses WHERE id=?', [req.params.id]);
  res.json({ ok: true });
}));

app.post('/api/courses/:id/enroll', S, wrap(async (req, res) => {
  const [course] = await Q('SELECT id FROM courses WHERE id=? AND published=1', [req.params.id]);
  if (!course) throw fail(404, 'Không tìm thấy khóa học');
  await Q('INSERT IGNORE INTO course_enrollments(course_id,student_id) VALUES(?,?)', [req.params.id, req.user.id]);
  res.json({ ok: true });
}));

app.get('/api/courses/:id', ANY, wrap(async (req, res) => {
  const [course] = await Q(`SELECT c.*,u.name teacher_name FROM courses c JOIN users u ON u.id=c.teacher_id
    WHERE c.id=? AND (c.published=1 OR c.teacher_id=? OR ?='admin')`, [req.params.id, req.user.id, req.user.role]);
  if (!course) throw fail(404, 'Không tìm thấy khóa học');
  const lessons = await Q(`SELECT l.*,
    CASE WHEN p.completed_at IS NOT NULL THEN 1 ELSE 0 END completed
    FROM course_lessons l LEFT JOIN lesson_progress p ON p.lesson_id=l.id AND p.student_id=?
    WHERE l.course_id=? ORDER BY l.position,l.id`, [req.user.role === 'student' ? req.user.id : 0, req.params.id]);
  res.json({ ...course, lessons });
}));

app.post('/api/courses/:id/lessons', T, wrap(async (req, res) => {
  const [course] = await Q('SELECT id FROM courses WHERE id=? AND teacher_id=?', [req.params.id, req.user.id]);
  if (!course) throw fail(404, 'Không tìm thấy khóa học');
  if (!String(req.body.title || '').trim()) throw fail(400, 'Nhập tên bài học');
  const r = await Q('INSERT INTO course_lessons(course_id,title,content,position) VALUES(?,?,?,?)',
    [req.params.id, req.body.title.trim(), req.body.content || '', +req.body.position || 1]);
  res.status(201).json({ id: r.insertId });
}));

app.put('/api/lessons/:id/progress', S, wrap(async (req, res) => {
  const [lesson] = await Q(`SELECT l.id FROM course_lessons l JOIN course_enrollments e ON e.course_id=l.course_id
    WHERE l.id=? AND e.student_id=?`, [req.params.id, req.user.id]);
  if (!lesson) throw fail(403, 'Bạn chưa tham gia khóa học');
  await Q(`INSERT INTO lesson_progress(student_id,lesson_id,completed_at)
    VALUES(?,?,NOW()) ON DUPLICATE KEY UPDATE completed_at=NOW()`, [req.user.id, req.params.id]);
  res.json({ ok: true });
}));

app.get('/api/learning/progress', S, wrap(async (req, res) => {
  const [summary] = await Q(`SELECT
    (SELECT COUNT(*) FROM course_enrollments WHERE student_id=?) enrolled_courses,
    (SELECT COUNT(*) FROM lesson_progress WHERE student_id=? AND completed_at IS NOT NULL) completed_lessons,
    (SELECT COUNT(*) FROM attempts WHERE student_id=? AND submitted_at IS NOT NULL) submitted_attempts,
    (SELECT ROUND(AVG(total),2) FROM attempts WHERE student_id=? AND submitted_at IS NOT NULL) average_score`,
  [req.user.id, req.user.id, req.user.id, req.user.id]);
  const courses = await Q(`SELECT c.id,c.title,c.subject,
    (SELECT COUNT(*) FROM course_lessons l WHERE l.course_id=c.id) total_lessons,
    (SELECT COUNT(*) FROM lesson_progress p JOIN course_lessons l ON l.id=p.lesson_id
     WHERE l.course_id=c.id AND p.student_id=? AND p.completed_at IS NOT NULL) completed_lessons
    FROM courses c JOIN course_enrollments e ON e.course_id=c.id AND e.student_id=?`,
  [req.user.id, req.user.id]);
  res.json({
    summary: {
      enrolledCourses: +summary.enrolled_courses || 0,
      completedLessons: +summary.completed_lessons || 0,
      submittedAttempts: +summary.submitted_attempts || 0,
      averageScore: summary.average_score == null ? null : +summary.average_score
    },
    courses
  });
}));

app.post('/api/learning/ai-tutor', S, wrap(async (req, res) => {
  if (!process.env.AI_KEY) throw fail(400, 'Chưa cấu hình AI_KEY');
  const topic = String(req.body.topic || '').trim();
  const question = String(req.body.question || '').trim();
  if (!topic || !question) throw fail(400, 'Nhập chủ đề và câu hỏi');
  const out = await G.callAI([
    { role: 'system', content: 'Bạn là gia sư thân thiện. Giải thích ngắn gọn, từng bước, có ví dụ và câu hỏi tự kiểm tra. Không giả vờ biết thông tin chưa có. Chỉ trả JSON: {"explanation":"...","steps":["..."],"example":"...","checkQuestion":"..."}' },
    { role: 'user', content: `Chủ đề: ${topic}\nCâu hỏi: ${question}` }
  ]);
  if (!out) throw fail(503, 'AI chưa sẵn sàng');
  res.json({
    explanation: String(out.explanation || '').slice(0, 4000),
    steps: Array.isArray(out.steps) ? out.steps.slice(0, 10).map(String) : [],
    example: String(out.example || '').slice(0, 2000),
    checkQuestion: String(out.checkQuestion || '').slice(0, 1000)
  });
}));

app.post('/api/learning/practice', S, wrap(async (req, res) => {
  if (!process.env.AI_KEY) throw fail(400, 'Chưa cấu hình AI_KEY');
  const topic = String(req.body.topic || '').trim();
  if (!topic) throw fail(400, 'Nhập chủ đề');
  const count = Math.min(Math.max(+req.body.count || 3, 1), 10);
  const out = await G.callAI([
    { role: 'system', content: `Tạo ${count} câu luyện tập theo chủ đề, có đáp án và giải thích ngắn. Chỉ trả JSON: {"questions":[{"text":"...","options":["..."],"answer":"...","explanation":"..."}]}` },
    { role: 'user', content: `Chủ đề: ${topic}` }
  ]);
  if (!out?.questions) throw fail(503, 'AI chưa sẵn sàng');
  res.json({ questions: out.questions.slice(0, count).map(q => ({
    text: String(q.text || '').slice(0, 2000),
    options: Array.isArray(q.options) ? q.options.slice(0, 4).map(String) : [],
    answer: String(q.answer || '').slice(0, 500),
    explanation: String(q.explanation || '').slice(0, 2000)
  })) });
}));

/* ---------- Quản trị hệ thống ---------- */
const A = auth(['admin']);

app.get('/api/admin/overview', A, wrap(async (req, res) => {
  const [users] = await Q(`SELECT
    COUNT(*) total,
    SUM(role='admin') admins,
    SUM(role='teacher') teachers,
    SUM(role='student') students
    FROM users`);
  const [content] = await Q(`SELECT
    (SELECT COUNT(*) FROM classes) classes,
    (SELECT COUNT(*) FROM exams) exams,
    (SELECT COUNT(*) FROM attempts) attempts`);
  res.json({
    users: { total: +users.total || 0, admins: +users.admins || 0, teachers: +users.teachers || 0, students: +users.students || 0 },
    content: { classes: +content.classes || 0, exams: +content.exams || 0, attempts: +content.attempts || 0 }
  });
}));

app.get('/api/admin/users', A, wrap(async (req, res) => {
  res.json(await Q('SELECT id,name,email,role FROM users ORDER BY role,id'));
}));

app.put('/api/admin/users/:id', A, wrap(async (req, res) => {
  const role = req.body.role;
  if (!['admin', 'teacher', 'student'].includes(role)) throw fail(400, 'Vai trò không hợp lệ');
  const id = Number(req.params.id);
  if (id === req.user.id && role !== 'admin') throw fail(400, 'Không thể tự hạ vai trò quản trị');
  const r = await Q('UPDATE users SET role=? WHERE id=?', [role, id]);
  if (!r.affectedRows) throw fail(404, 'Không tìm thấy tài khoản');
  res.json({ ok: true });
}));

// Giao diện React: mọi đường dẫn không phải /api đều trả về index.html
if (fs.existsSync(CLIENT_DIST)) app.get(/^\/(?!api\/).*/, (req, res) => res.sendFile(path.join(CLIENT_DIST, 'index.html')));

// Netlify Functions handler; local development still supports: node server.js
if (serverless) {
  const serverlessHandler = serverless(app);
  module.exports.handler = async (event, context) => {
    context.callbackWaitsForEmptyEventLoop = false;
    await initDb();
    return serverlessHandler(event, context);
  };
}

if (require.main === module) {
  initDb()
    .then(() => {
      const port = Number(process.env.PORT || 3000);
      app.listen(port, () => console.log('Auto-exam chạy tại http://localhost:' + port));
    })
    .catch(err => {
      console.error('Không kết nối được MySQL:', err.message);
      process.exit(1);
    });
}
