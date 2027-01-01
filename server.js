require('dotenv').config();

const express = require('express');
const mongoose = require('mongoose');
const multer = require('multer');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const path = require('path');
const fs = require('fs');
const ExcelJS = require('exceljs');
const { extract, parseText } = require('./parser');
const G = require('./grader');

const app = express();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 20 * 1024 * 1024 } });
const SECRET = process.env.JWT_SECRET;
if (!SECRET) throw new Error('Missing JWT_SECRET');
if (!process.env.MONGODB_URI) throw new Error('Missing MONGODB_URI');

app.use(express.json({ limit: '10mb' }));
const CLIENT_DIST = path.join(__dirname, 'client', 'dist');
if (fs.existsSync(CLIENT_DIST)) app.use(express.static(CLIENT_DIST));
app.use(express.static(path.join(__dirname, 'public')));

const { ObjectId } = mongoose.Types;
const id = v => ObjectId.isValid(v) ? v : null;
const fail = (code, msg) => Object.assign(new Error(msg), { code });
const wrap = fn => (req, res) => fn(req, res).catch(e => {
  if (e.code > 0 && e.code < 600) return res.status(e.code).json({ error: e.message });
  console.error(e);
  res.status(500).json({ error: e.message });
});

const User = mongoose.model('User', new mongoose.Schema({
  name: { type: String, required: true },
  email: { type: String, required: true, unique: true },
  pass: { type: String, required: true },
  role: { type: String, enum: ['admin', 'teacher', 'student'], required: true }
}, { timestamps: true }));
const Class = mongoose.model('Class', new mongoose.Schema({
  teacherId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  name: { type: String, required: true },
  code: { type: String, required: true, unique: true },
  systemClass: { type: Boolean, default: false },
  ownerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null }
}));
const ClassMember = mongoose.model('ClassMember', new mongoose.Schema({
  classId: { type: mongoose.Schema.Types.ObjectId, ref: 'Class', required: true },
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true }
}));
ClassMember.schema.index({ classId: 1, userId: 1 }, { unique: true });
const Exam = mongoose.model('Exam', new mongoose.Schema({
  teacherId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  classId: { type: mongoose.Schema.Types.ObjectId, ref: 'Class', default: null },
  title: { type: String, required: true },
  durationMin: { type: Number, default: 45 },
  status: { type: String, enum: ['draft', 'published'], default: 'draft' },
  showResult: { type: Boolean, default: true },
  bank: { type: mongoose.Schema.Types.Mixed, required: true },
  opensAt: Date,
  closesAt: Date,
  maxAttempts: { type: Number, default: 1 },
  monitoringEnabled: { type: Boolean, default: false },
  maxTabLeaves: { type: Number, default: 3 }
}, { timestamps: true }));
const Variant = mongoose.model('Variant', new mongoose.Schema({
  examId: { type: mongoose.Schema.Types.ObjectId, ref: 'Exam', required: true },
  code: String,
  hash: String,
  data: mongoose.Schema.Types.Mixed
}));
Variant.schema.index({ examId: 1, hash: 1 }, { unique: true });
const ExamRaw = mongoose.model('ExamRaw', new mongoose.Schema({ examId: { type: mongoose.Schema.Types.ObjectId, unique: true }, raw: String }));
const Attempt = mongoose.model('Attempt', new mongoose.Schema({
  examId: { type: mongoose.Schema.Types.ObjectId, ref: 'Exam', required: true },
  studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  variantId: { type: mongoose.Schema.Types.ObjectId, ref: 'Variant', required: true },
  startedAt: { type: Date, required: true },
  submittedAt: Date,
  answers: { type: mongoose.Schema.Types.Mixed, default: {} },
  detail: mongoose.Schema.Types.Mixed,
  total: { type: Number, default: 0 },
  earned: { type: Number, default: 0 },
  maxTotal: { type: Number, default: 0 },
  status: { type: String, enum: ['doing', 'grading', 'pending', 'graded'], default: 'doing' }
}));
Attempt.schema.index({ examId: 1, studentId: 1, submittedAt: 1 });
const AttemptEvent = mongoose.model('AttemptEvent', new mongoose.Schema({
  attemptId: { type: mongoose.Schema.Types.ObjectId, ref: 'Attempt', required: true },
  eventType: String,
  details: mongoose.Schema.Types.Mixed
}, { timestamps: true }));
const Question = mongoose.model('Question', new mongoose.Schema({
  teacherId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  subject: { type: String, required: true },
  gradeLevel: String,
  topic: String,
  difficulty: { type: String, enum: ['recognition', 'comprehension', 'application'], default: 'comprehension' },
  type: { type: String, enum: ['mcq', 'tf', 'short', 'essay'], required: true },
  text: { type: String, required: true },
  options: [String],
  answer: mongoose.Schema.Types.Mixed,
  statements: [String],
  tfAnswers: [Boolean],
  points: { type: Number, default: 1 },
  rubric: mongoose.Schema.Types.Mixed,
  sample: String
}, { timestamps: true }));
const GradeHistory = mongoose.model('GradeHistory', new mongoose.Schema({
  attemptId: mongoose.Schema.Types.ObjectId,
  position: Number,
  source: { type: String, enum: ['ai', 'manual', 'regrade'] },
  scores: mongoose.Schema.Types.Mixed,
  feedback: String,
  changedBy: mongoose.Schema.Types.ObjectId
}, { timestamps: true }));
const Course = mongoose.model('Course', new mongoose.Schema({
  teacherId: mongoose.Schema.Types.ObjectId,
  title: { type: String, required: true },
  subject: String,
  description: String,
  published: { type: Boolean, default: false }
}, { timestamps: true }));
const CourseLesson = mongoose.model('CourseLesson', new mongoose.Schema({
  courseId: mongoose.Schema.Types.ObjectId,
  title: { type: String, required: true },
  content: String,
  position: { type: Number, default: 1 }
}, { timestamps: true }));
const CourseEnrollment = mongoose.model('CourseEnrollment', new mongoose.Schema({
  courseId: mongoose.Schema.Types.ObjectId,
  studentId: mongoose.Schema.Types.ObjectId
}));
CourseEnrollment.schema.index({ courseId: 1, studentId: 1 }, { unique: true });
const LessonProgress = mongoose.model('LessonProgress', new mongoose.Schema({
  studentId: mongoose.Schema.Types.ObjectId,
  lessonId: mongoose.Schema.Types.ObjectId,
  completedAt: Date
}));
LessonProgress.schema.index({ studentId: 1, lessonId: 1 }, { unique: true });

const sign = u => jwt.sign({ id: u.id, role: u.role, name: u.name }, SECRET, { expiresIn: '12h' });
const auth = roles => (req, res, next) => {
  try {
    const h = req.headers.authorization || '';
    if (!h.startsWith('Bearer ')) return res.status(401).json({ error: 'Chưa đăng nhập' });
    req.user = jwt.verify(h.slice(7), SECRET);
    if (roles && !roles.includes(req.user.role)) return res.status(403).json({ error: 'Không đủ quyền' });
    next();
  } catch { res.status(401).json({ error: 'Chưa đăng nhập' }); }
};
const T = auth(['teacher']), S = auth(['student']), A = auth(['admin']), ANY = auth(['admin', 'teacher', 'student']);
const ownedExam = async (examId, user) => {
  const e = await Exam.findOne({ _id: id(examId), teacherId: user.id });
  if (!e) throw fail(404, 'Không tìm thấy đề');
  return e;
};
const examOut = e => ({
  id: e.id, title: e.title, duration_min: e.durationMin, status: e.status,
  class_id: e.classId, show_result: e.showResult, opens_at: e.opensAt,
  closes_at: e.closesAt, max_attempts: e.maxAttempts,
  monitoring_enabled: e.monitoringEnabled, max_tab_leaves: e.maxTabLeaves
});

app.get('/api/health', wrap(async (req, res) => {
  await mongoose.connection.db.admin().ping();
  res.json({ ok: true, service: 'auto-exam', database: 'up', provider: 'mongodb' });
}));

app.post('/api/register', wrap(async (req, res) => {
  const { name, email, password, role, teacherCode, adminCode } = req.body;
  if (!name || !email || !password || password.length < 6) throw fail(400, 'Nhập đủ họ tên, email, mật khẩu (≥ 6 ký tự)');
  if (role === 'teacher' && (!process.env.TEACHER_CODE || teacherCode !== process.env.TEACHER_CODE)) throw fail(403, 'Mã giáo viên không đúng');
  if (role === 'admin' && (!process.env.ADMIN_CODE || adminCode !== process.env.ADMIN_CODE)) throw fail(403, 'Mã quản trị không đúng');
  const normalized = String(email).trim().toLowerCase();
  if (await User.exists({ email: normalized })) throw fail(409, 'Email đã được đăng ký');
  const accountRole = ['admin', 'teacher', 'student'].includes(role) ? role : 'student';
  const u = await User.create({ name: name.trim(), email: normalized, pass: await bcrypt.hash(password, 10), role: accountRole });
  const user = { id: u.id, name: u.name, role: u.role };
  res.json({ token: sign(user), user });
}));
app.post('/api/login', wrap(async (req, res) => {
  const u = await User.findOne({ email: String(req.body.email || '').trim().toLowerCase() });
  if (!u || !(await bcrypt.compare(req.body.password || '', u.pass))) throw fail(401, 'Sai email hoặc mật khẩu');
  const user = { id: u.id, name: u.name, role: u.role };
  res.json({ token: sign(user), user });
}));

app.get('/api/classes', ANY, wrap(async (req, res) => {
  if (req.user.role === 'admin') {
    const rows = await Class.find({ systemClass: true }).sort({ name: 1 });
    return res.json(rows.map(c => ({ id: c.id, name: c.name, code: c.code, system_class: true, members: 0 })));
  }
  if (req.user.role === 'teacher') {
    const rows = await Class.find({
      $or: [{ teacherId: req.user.id }, { systemClass: true }]
    }).sort({ systemClass: -1, name: 1 });
    const out = [];
    for (const c of rows) out.push({ id: c.id, name: c.name, code: c.code, system_class: !!c.systemClass, members: await ClassMember.countDocuments({ classId: c.id }) });
    return res.json(out);
  }
  const members = await ClassMember.find({ userId: req.user.id });
  const classes = await Class.find({ _id: { $in: members.map(m => m.classId) } });
  res.json(classes.map(c => ({ id: c.id, name: c.name })));
}));
app.post('/api/classes', T, wrap(async (req, res) => {
  if (!req.body.name) throw fail(400, 'Nhập tên lớp');
  for (let i = 0; i < 5; i++) {
    const code = Math.random().toString(36).slice(2, 8).toUpperCase();
    try { const c = await Class.create({ teacherId: req.user.id, name: req.body.name, code }); return res.json({ id: c.id, code }); }
    catch (e) { if (e.code !== 11000) throw e; }
  }
  throw fail(500, 'Không tạo được mã lớp');
}));
app.post('/api/admin/classes/seed', A, wrap(async (req, res) => {
  const names = [];
  for (let grade = 10; grade <= 12; grade++) {
    for (let n = 1; n <= 15; n++) names.push(`${grade}A${n}`);
  }
  let created = 0;
  for (const name of names) {
    const code = `C${name.replace('A', '')}`;
    const exists = await Class.exists({ name, systemClass: true });
    if (exists) continue;
    await Class.create({ teacherId: req.user.id, ownerId: req.user.id, name, code, systemClass: true });
    created++;
  }
  res.json({ created, total: names.length });
}));
app.delete('/api/admin/classes/:id', A, wrap(async (req, res) => {
  const c = await Class.findOne({ _id: id(req.params.id), systemClass: true, ownerId: req.user.id });
  if (!c) throw fail(404, 'Chỉ owner mới được xóa lớp hệ thống');
  await ClassMember.deleteMany({ classId: c.id });
  await c.deleteOne();
  res.json({ ok: true });
}));
app.post('/api/admin/classes/:id/recreate', A, wrap(async (req, res) => {
  const c = await Class.findOne({ _id: id(req.params.id), systemClass: true, ownerId: req.user.id });
  if (!c) throw fail(404, 'Chỉ owner mới được tạo lại lớp hệ thống');
  await ClassMember.deleteMany({ classId: c.id });
  c.code = `C${c.name.replace('A', '')}-${Math.random().toString(36).slice(2, 5).toUpperCase()}`;
  await c.save();
  res.json({ id: c.id, code: c.code });
}));
app.get('/api/classes/:id/members', T, wrap(async (req, res) => {
  const c = await Class.findOne({
    _id: id(req.params.id),
    $or: [{ teacherId: req.user.id }, { systemClass: true }]
  });
  if (!c) throw fail(404, 'Không tìm thấy lớp');
  const members = await ClassMember.find({ classId: c.id });
  const users = await User.find({ _id: { $in: members.map(m => m.userId) } }).sort({ name: 1 });
  res.json(users.map(u => ({ id: u.id, name: u.name, email: u.email })));
}));
app.delete('/api/classes/:id/members/:uid', T, wrap(async (req, res) => {
  const c = await Class.findOne({
    _id: id(req.params.id),
    $or: [{ teacherId: req.user.id }, { systemClass: true }]
  });
  if (!c) throw fail(404, 'Không tìm thấy lớp');
  await ClassMember.deleteOne({ classId: c.id, userId: id(req.params.uid) });
  res.json({ ok: true });
}));
app.post('/api/join', S, wrap(async (req, res) => {
  const c = await Class.findOne({ code: String(req.body.code || '').trim().toUpperCase() });
  if (!c) throw fail(404, 'Mã lớp không tồn tại');
  await ClassMember.updateOne({ classId: c.id, userId: req.user.id }, { $setOnInsert: { classId: c.id, userId: req.user.id } }, { upsert: true });
  res.json({ id: c.id, name: c.name });
}));

app.get('/api/exams', ANY, wrap(async (req, res) => {
  if (req.user.role === 'teacher') {
    const exams = await Exam.find({ teacherId: req.user.id }).sort({ _id: -1 });
    const out = [];
    for (const e of exams) {
      const cls = e.classId ? await Class.findById(e.classId) : null;
      out.push({ ...examOut(e), class_name: cls?.name || null, variants: await Variant.countDocuments({ examId: e.id }), submitted: await Attempt.countDocuments({ examId: e.id, submittedAt: { $ne: null } }) });
    }
    return res.json(out);
  }
  const members = await ClassMember.find({ userId: req.user.id });
  const exams = await Exam.find({ status: 'published', classId: { $in: members.map(m => m.classId) } }).sort({ _id: -1 });
  const out = [];
  for (const e of exams) {
    const cls = e.classId ? await Class.findById(e.classId) : null;
    const attempt = await Attempt.findOne({ examId: e.id, studentId: req.user.id }).sort({ _id: -1 });
    out.push({ ...examOut(e), class_name: cls?.name || null, attempt_id: attempt?.id || null, status: attempt?.status || 'available', submitted_at: attempt?.submittedAt || null, total: attempt?.total ?? null });
  }
  res.json(out);
}));
app.post('/api/exams/upload', T, upload.single('file'), wrap(async (req, res) => {
  if (!req.file) throw fail(400, 'Chưa chọn file');
  req.file.originalname = Buffer.from(req.file.originalname, 'latin1').toString('utf8');
  const raw = await extract(req.file), bank = parseText(raw);
  if (!bank.length) throw fail(422, 'Không nhận diện được câu hỏi nào');
  let ai = null;
  if (process.env.AI_KEY && bank.some(G.missing)) { try { ai = await G.aiFillAnswers(bank, raw, false); } catch (e) { console.error(e.message); } }
  const e = await Exam.create({ teacherId: req.user.id, classId: id(req.body.class_id), title: req.body.title || req.file.originalname.replace(/\.\w+$/, ''), durationMin: +req.body.duration || 45, bank });
  await ExamRaw.create({ examId: e.id, raw: raw.slice(0, 500000) });
  res.json({ id: e.id, count: bank.length, aiFound: ai?.found || 0 });
}));
app.post('/api/exams/manual', T, wrap(async (req, res) => {
  const bank = Array.isArray(req.body.bank) ? req.body.bank : [];
  if (!String(req.body.title || '').trim()) throw fail(400, 'Nhập tên đề');
  if (!bank.length) throw fail(400, 'Thêm ít nhất một câu hỏi');
  const normalized = bank.map((q, i) => {
    const type = ['mcq', 'tf', 'short', 'essay'].includes(q.type) ? q.type : 'mcq';
    const out = { n: i + 1, type, text: String(q.text || '').trim(), points: Math.max(+q.points || 1, 0.05), warn: [] };
    if (type === 'mcq') {
      out.options = (q.options || []).slice(0, 4).map(x => String(x || '').trim());
      out.answer = Number.isInteger(+q.answer) ? +q.answer : null;
      if (out.options.length !== 4 || out.answer == null) out.warn.push('Câu trắc nghiệm cần đủ 4 đáp án và đáp án đúng');
    } else if (type === 'tf') {
      out.statements = (q.statements || []).slice(0, 4).map(x => String(x || '').trim());
      out.tfAnswers = Array.isArray(q.tfAnswers) ? q.tfAnswers.map(Boolean) : [];
      if (!out.statements.length || out.tfAnswers.length !== out.statements.length) out.warn.push('Câu đúng/sai cần đáp án cho mọi ý');
    } else if (type === 'short') {
      out.answer = String(q.answer || '').trim();
      if (!out.answer) out.warn.push('Cần đáp án');
    } else {
      out.sample = String(q.sample || '').trim();
      out.rubric = Array.isArray(q.rubric) ? q.rubric : [];
    }
    return out;
  });
  const e = await Exam.create({
    teacherId: req.user.id,
    classId: id(req.body.class_id),
    title: req.body.title.trim(),
    durationMin: Math.min(Math.max(+req.body.duration || 45, 1), 300),
    bank: normalized,
    opensAt: req.body.opens_at || null,
    closesAt: req.body.closes_at || null,
    maxAttempts: Math.min(Math.max(+req.body.max_attempts || 1, 1), 10),
    monitoringEnabled: !!req.body.monitoring_enabled,
    maxTabLeaves: Math.min(Math.max(+req.body.max_tab_leaves || 3, 0), 20)
  });
  res.status(201).json({ id: e.id, count: normalized.length });
}));
app.get('/api/exams/:id', T, wrap(async (req, res) => {
  const e = await ownedExam(req.params.id, req.user);
  const variants = await Variant.find({ examId: e.id }).sort({ code: 1 });
  res.json({ ...examOut(e), bank: e.bank, variants: variants.map(v => ({ id: v.id, code: v.code })) });
}));
app.put('/api/exams/:id', T, wrap(async (req, res) => {
  const e = await ownedExam(req.params.id, req.user), b = req.body;
  const changed = b.bank && JSON.stringify(b.bank) !== JSON.stringify(e.bank);
  if (changed && await Attempt.exists({ examId: e.id })) throw fail(409, 'Đã có học sinh làm bài, không thể sửa nội dung');
  if (changed) await Variant.deleteMany({ examId: e.id });
  e.title = b.title ?? e.title;
  e.durationMin = +b.duration_min || e.durationMin;
  e.classId = b.class_id === undefined ? e.classId : b.class_id || null;
  e.showResult = b.show_result === undefined ? e.showResult : !!b.show_result;
  e.bank = b.bank ? b.bank : e.bank;
  e.opensAt = b.opens_at === undefined ? e.opensAt : b.opens_at || null;
  e.closesAt = b.closes_at === undefined ? e.closesAt : b.closes_at || null;
  e.maxAttempts = Math.min(Math.max(+b.max_attempts || 1, 1), 10);
  e.monitoringEnabled = !!b.monitoring_enabled;
  e.maxTabLeaves = Math.min(Math.max(+b.max_tab_leaves || 0, 0), 20);
  await e.save();
  res.json({ ok: true, variantsReset: changed });
}));
app.delete('/api/exams/:id', T, wrap(async (req, res) => {
  const e = await ownedExam(req.params.id, req.user);
  await Attempt.deleteMany({ examId: e.id });
  await Variant.deleteMany({ examId: e.id });
  await ExamRaw.deleteMany({ examId: e.id });
  await e.deleteOne();
  res.json({ ok: true });
}));
const validateBank = bank => bank.flatMap((q, i) => {
  const errs = [];
  if (q.type === 'mcq' && q.answer == null) errs.push(`Câu ${i + 1}: chưa có đáp án`);
  if (q.type === 'tf' && !q.tfAnswers) errs.push(`Câu ${i + 1}: chưa có đáp án Đúng/Sai`);
  if (q.type === 'short' && !String(q.answer || '').trim()) errs.push(`Câu ${i + 1}: chưa có đáp án`);
  return errs;
});
app.post('/api/exams/:id/variants', T, wrap(async (req, res) => {
  const e = await ownedExam(req.params.id, req.user);
  if (await Attempt.exists({ examId: e.id })) throw fail(409, 'Đã có học sinh làm bài');
  const errs = validateBank(e.bank);
  if (errs.length) throw fail(422, errs.slice(0, 5).join('; '));
  const count = Math.min(Math.max(+req.body.count || 4, 1), 100), vs = G.makeVariants(e.bank, count);
  await Variant.deleteMany({ examId: e.id });
  await Variant.insertMany(vs.map(v => ({ examId: e.id, code: v.code, hash: v.hash, data: { items: v.items } })));
  res.json({ created: vs.length, requested: count });
}));
app.post('/api/exams/:id/publish', T, wrap(async (req, res) => {
  const e = await ownedExam(req.params.id, req.user), pub = !!req.body.publish;
  if (pub) {
    if (e.bank.some(q => q.aiGuess)) throw fail(422, 'Còn đáp án AI chưa được xác nhận');
    if (!e.classId) throw fail(400, 'Chọn lớp trước khi công bố');
    if (!(await Variant.exists({ examId: e.id }))) throw fail(400, 'Chưa có mã đề');
  }
  e.status = pub ? 'published' : 'draft'; await e.save(); res.json({ ok: true });
}));
app.post('/api/exams/:id/ai-rubric', T, wrap(async (req, res) => {
  const e = await ownedExam(req.params.id, req.user);
  if (!process.env.AI_KEY) throw fail(400, 'Chưa cấu hình AI_KEY');
  let n = 0;
  for (const q of e.bank) if (q.type === 'essay' && !q.rubric?.length) {
    const r = await G.genRubricAI(q); if (r) { q.rubric = r; n++; }
  }
  e.markModified('bank'); await e.save(); res.json({ updated: n, bank: e.bank });
}));
app.post('/api/exams/:id/ai-answers', T, wrap(async (req, res) => {
  const e = await ownedExam(req.params.id, req.user);
  if (!process.env.AI_KEY) throw fail(400, 'Chưa cấu hình AI_KEY');
  if (await Attempt.exists({ examId: e.id })) throw fail(409, 'Đã có học sinh làm bài');
  const raw = await ExamRaw.findOne({ examId: e.id });
  const out = await G.aiFillAnswers(e.bank, raw?.raw, true);
  e.markModified('bank'); await e.save(); await Variant.deleteMany({ examId: e.id }); res.json(out);
}));
app.post('/api/exams/:id/ai-format', T, wrap(async (req, res) => {
  const e = await ownedExam(req.params.id, req.user);
  if (!process.env.AI_KEY) throw fail(400, 'Chưa cấu hình AI_KEY');
  res.json({ changes: await G.aiFormat(e.bank) });
}));
app.post('/api/exams/:id/from-question-bank', T, wrap(async (req, res) => {
  const e = await ownedExam(req.params.id, req.user);
  if (await Attempt.exists({ examId: e.id })) throw fail(409, 'Đã có học sinh làm bài');
  const rows = await Question.find({ _id: { $in: (req.body.ids || []).filter(id) }, teacherId: req.user.id });
  for (const q of rows) e.bank.push({
    type: q.type, text: q.text, options: q.options, answer: q.answer,
    statements: q.statements, tfAnswers: q.tfAnswers, points: q.points, rubric: q.rubric, sample: q.sample, warn: []
  });
  e.markModified('bank'); await e.save(); await Variant.deleteMany({ examId: e.id });
  res.json({ added: rows.length, total: e.bank.length });
}));

app.post('/api/exams/:id/start', S, wrap(async (req, res) => {
  const e = await Exam.findOne({ _id: id(req.params.id), status: 'published' });
  if (!e || !await ClassMember.exists({ classId: e.classId, userId: req.user.id })) throw fail(404, 'Đề thi không tồn tại hoặc bạn không thuộc lớp');
  const now = new Date();
  if (e.opensAt && now < e.opensAt) throw fail(409, 'Đề thi chưa mở');
  if (e.closesAt && now > e.closesAt) throw fail(409, 'Đề thi đã đóng');
  let a = await Attempt.findOne({ examId: e.id, studentId: req.user.id, submittedAt: null }).sort({ _id: -1 });
  const used = await Attempt.countDocuments({ examId: e.id, studentId: req.user.id, submittedAt: { $ne: null } });
  if (!a && used >= e.maxAttempts) throw fail(409, 'Bạn đã hết số lần làm bài');
  if (!a) {
    const variants = await Variant.find({ examId: e.id });
    if (!variants.length) throw fail(409, 'Đề thi chưa có mã đề');
    const counts = await Promise.all(variants.map(v => Attempt.countDocuments({ variantId: v.id })));
    const v = variants[counts.indexOf(Math.min(...counts))];
    a = await Attempt.create({ examId: e.id, studentId: req.user.id, variantId: v.id, startedAt: new Date(), answers: {} });
  }
  const remain = Math.ceil(e.durationMin * 60 - (Date.now() - a.startedAt.getTime()) / 1000);
  if (remain <= 0) { await finish(a.id); throw fail(409, 'Đã hết giờ làm bài'); }
  const v = await Variant.findById(a.variantId);
  res.json({ attempt_id: a.id, remain, title: e.title, code: v.code, paper: G.buildPaper(e.bank, v.data), answers: a.answers || {}, monitoring: { enabled: e.monitoringEnabled, maxTabLeaves: e.maxTabLeaves } });
}));
async function finish(attemptId) {
  const a = await Attempt.findOneAndUpdate({ _id: attemptId, submittedAt: null }, { $set: { submittedAt: new Date() } }, { new: true });
  if (!a) return;
  const e = await Exam.findById(a.examId), v = await Variant.findById(a.variantId);
  const items = G.gradeObjective(e.bank, v.data, a.answers || {});
  const s = G.summarize(items);
  await Attempt.updateOne({ _id: attemptId }, { $set: { detail: items, total: s.total, earned: s.earned, maxTotal: s.max, status: s.pending ? 'grading' : 'graded' } });
  aiGrade(attemptId).catch(e => console.error('AI grade', attemptId, e.message));
}
async function aiGrade(attemptId, force) {
  const a = await Attempt.findById(attemptId), e = await Exam.findById(a.examId);
  const items = a.detail || [];
  for (const it of items) {
    if (it.type !== 'essay' || (!force && it.earned != null) || it.manual) continue;
    const q = e.bank[it.qi], text = String((a.answers || {})[it.pos] || '').trim();
    if (!text) { it.earned = 0; it.feedback = 'Chưa làm bài'; continue; }
    try { const r = await G.gradeEssayAI(q, text); if (r) Object.assign(it, r, { ai: true }); } catch (err) { console.error(err.message); }
  }
  const s = G.summarize(items);
  await Attempt.updateOne({ _id: attemptId }, { $set: { detail: items, total: s.total, earned: s.earned, maxTotal: s.max, status: s.pending ? 'pending' : 'graded' } });
}
app.put('/api/attempts/:id/save', S, wrap(async (req, res) => {
  const a = await Attempt.findOne({ _id: id(req.params.id), studentId: req.user.id, submittedAt: null });
  if (!a) throw fail(404, 'Không tìm thấy bài làm');
  const e = await Exam.findById(a.examId);
  if (Date.now() - a.startedAt.getTime() > e.durationMin * 60000 + 30000) { await finish(a.id); throw fail(409, 'Đã hết giờ'); }
  await Attempt.updateOne({ _id: a.id }, { $set: { answers: req.body.answers || {} } });
  res.json({ ok: true });
}));
app.post('/api/attempts/:id/submit', S, wrap(async (req, res) => {
  const a = await Attempt.findOne({ _id: id(req.params.id), studentId: req.user.id, submittedAt: null });
  if (!a) throw fail(409, 'Bài đã nộp');
  if (req.body.answers) await Attempt.updateOne({ _id: a.id }, { $set: { answers: req.body.answers } });
  await finish(a.id); res.json({ ok: true });
}));
app.post('/api/attempts/:id/events', S, wrap(async (req, res) => {
  const a = await Attempt.findOne({ _id: id(req.params.id), studentId: req.user.id, submittedAt: null });
  if (!a) throw fail(404, 'Không tìm thấy bài làm');
  if (!['tab_hidden', 'fullscreen_exit', 'window_blur'].includes(req.body.type)) throw fail(400, 'Loại sự kiện không hợp lệ');
  await AttemptEvent.create({ attemptId: a.id, eventType: req.body.type, details: { occurred_at: new Date(), userAgent: req.headers['user-agent'] || null } });
  res.json({ ok: true });
}));
app.get('/api/attempts/:id/events', T, wrap(async (req, res) => {
  const a = await Attempt.findById(id(req.params.id));
  if (!a) throw fail(404, 'Không tìm thấy bài');
  const e = await Exam.findOne({ _id: a.examId, teacherId: req.user.id });
  if (!e) throw fail(404, 'Không tìm thấy bài');
  const events = await AttemptEvent.find({ attemptId: a.id }).sort({ createdAt: 1 });
  res.json(events.map(x => ({ event_type: x.eventType, details: x.details, created_at: x.createdAt })));
}));
app.get('/api/attempts/:id', ANY, wrap(async (req, res) => {
  const a = await Attempt.findById(id(req.params.id));
  if (!a) throw fail(404, 'Không tìm thấy bài');
  const e = await Exam.findById(a.examId);
  const teacher = req.user.role === 'teacher' && String(e.teacherId) === req.user.id;
  if (!teacher && String(a.studentId) !== req.user.id) throw fail(403, 'Không có quyền xem');
  if (!a.submittedAt) throw fail(409, 'Bài chưa nộp');
  const u = await User.findById(a.studentId);
  const base = { id: a.id, exam: e.title, code: (await Variant.findById(a.variantId)).code, student: { name: u.name, email: u.email }, status: a.status, total: a.total, earned: a.earned, max: a.maxTotal, submitted_at: a.submittedAt, teacher };
  if (!teacher && !e.showResult) return res.json({ ...base, hidden: true });
  const v = await Variant.findById(a.variantId);
  const items = (a.detail || []).map(it => {
    const q = e.bank[it.qi], vi = v.data.items[it.pos], x = { ...it, text: q.text, answer: (a.answers || {})[it.pos] ?? null };
    if (q.type === 'mcq') { x.options = vi.o.map(i => q.options[i]); x.correct = vi.o.indexOf(q.answer); }
    if (q.type === 'tf') { x.statements = vi.s.map(i => q.statements[i]); x.correct = vi.s.map(i => q.tfAnswers[i]); }
    if (q.type === 'short') x.correct = q.answer;
    if (q.type === 'essay') { x.sample = q.sample; x.rubric = q.rubric; }
    return x;
  });
  res.json({ ...base, items });
}));
app.put('/api/attempts/:id/essay', T, wrap(async (req, res) => {
  const a = await Attempt.findById(id(req.params.id));
  if (!a) throw fail(404, 'Không tìm thấy bài');
  const e = await Exam.findOne({ _id: a.examId, teacherId: req.user.id });
  if (!e) throw fail(404, 'Không tìm thấy bài');
  const it = (a.detail || []).find(x => x.pos === +req.body.pos && x.type === 'essay');
  if (!it) throw fail(400, 'Không phải câu tự luận');
  const q = e.bank[it.qi], rub = q.rubric?.length ? q.rubric : [{ text: 'Điểm câu', points: q.points }];
  it.criteria = rub.map((r, i) => ({ text: r.text, max: r.points, score: G.round(G.clamp(req.body.scores?.[i], 0, r.points)), comment: it.criteria?.[i]?.comment || '' }));
  it.earned = G.round(it.criteria.reduce((s, x) => s + x.score, 0)); it.manual = true; it.ai = false;
  await GradeHistory.create({ attemptId: a.id, position: it.pos, source: 'manual', scores: it.criteria, feedback: req.body.feedback || null, changedBy: req.user.id });
  const s = G.summarize(a.detail);
  await Attempt.updateOne({ _id: a.id }, { $set: { detail: a.detail, earned: s.earned, total: s.total, status: s.pending ? 'pending' : 'graded' } });
  res.json({ ok: true, earned: it.earned });
}));
app.post('/api/attempts/:id/regrade', T, wrap(async (req, res) => {
  const a = await Attempt.findById(id(req.params.id));
  const e = a && await Exam.findOne({ _id: a.examId, teacherId: req.user.id });
  if (!e) throw fail(404, 'Không tìm thấy bài');
  if (!process.env.AI_KEY) throw fail(400, 'Chưa cấu hình AI_KEY');
  await aiGrade(a.id, true); res.json({ ok: true });
}));

app.get('/api/exams/:id/results', T, wrap(async (req, res) => {
  const e = await ownedExam(req.params.id, req.user);
  const attempts = await Attempt.find({ examId: e.id }).populate('studentId', 'name email').populate('variantId', 'code');
  const done = attempts.filter(a => a.submittedAt);
  const dist = Array(5).fill(0); done.forEach(a => dist[Math.min(4, Math.floor(a.total / 2))]++);
  const avg = done.length ? G.round(done.reduce((s, a) => s + a.total, 0) / done.length) : null;
  res.json({
    title: e.title,
    stats: { enrolled: await ClassMember.countDocuments({ classId: e.classId }), submitted: done.length, avg, max: done.length ? Math.max(...done.map(a => a.total)) : null, min: done.length ? Math.min(...done.map(a => a.total)) : null, dist: ['0–<2', '2–<4', '4–<6', '6–<8', '8–10'].map((label, i) => ({ label, n: dist[i] })) },
    attempts: attempts.map(a => ({ id: a.id, status: a.status, total: a.total, earned: a.earned, max_total: a.maxTotal, submitted_at: a.submittedAt, name: a.studentId?.name, email: a.studentId?.email, code: a.variantId?.code }))
  });
}));
app.get('/api/exams/:id/export', T, wrap(async (req, res) => {
  const e = await ownedExam(req.params.id, req.user);
  const attempts = await Attempt.find({ examId: e.id }).populate('studentId', 'name email').populate('variantId', 'code');
  const wb = new ExcelJS.Workbook(), ws = wb.addWorksheet('Kết quả');
  ws.columns = [{ header: 'STT', width: 6 }, { header: 'Họ tên', width: 26 }, { header: 'Email', width: 28 }, { header: 'Mã đề', width: 8 }, { header: 'Điểm', width: 12 }, { header: 'Trạng thái', width: 14 }, ...e.bank.map((_, i) => ({ header: 'Câu ' + (i + 1), width: 8 }))];
  attempts.forEach((a, i) => ws.addRow([i + 1, a.studentId?.name, a.studentId?.email, a.variantId?.code, a.total, a.status, ...e.bank.map((_, k) => (a.detail || []).find(x => x.qi === k)?.earned ?? null)]));
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', "attachment; filename*=UTF-8''" + encodeURIComponent(e.title + '.xlsx'));
  await wb.xlsx.write(res); res.end();
}));
app.get('/api/summary', T, wrap(async (req, res) => {
  const attempts = await Attempt.find({ examId: { $in: await Exam.find({ teacherId: req.user.id }).distinct('_id') }, submittedAt: { $ne: null } });
  const classes = await Class.find({ teacherId: req.user.id }).distinct('_id');
  res.json({ submitted: attempts.length, graded: attempts.filter(a => a.status === 'graded').length, waiting: attempts.filter(a => ['pending', 'grading'].includes(a.status)).length, avg: attempts.length ? G.round(attempts.reduce((s, a) => s + a.total, 0) / attempts.length) : null, students: await ClassMember.countDocuments({ classId: { $in: classes } }), live: await Exam.countDocuments({ teacherId: req.user.id, status: 'published' }) });
}));

app.get('/api/question-bank', T, wrap(async (req, res) => {
  const filter = { teacherId: req.user.id };
  if (req.query.subject) filter.subject = req.query.subject;
  if (req.query.topic) filter.topic = new RegExp(req.query.topic, 'i');
  if (req.query.search) filter.text = new RegExp(req.query.search, 'i');
  res.json((await Question.find(filter).sort({ _id: -1 })).map(q => ({ id: q.id, subject: q.subject, grade_level: q.gradeLevel, topic: q.topic, difficulty: q.difficulty, type: q.type, text: q.text, options: q.options, answer: q.answer, statements: q.statements, tf_answers: q.tfAnswers, points: q.points, rubric: q.rubric, sample: q.sample })));
}));
app.post('/api/question-bank', T, wrap(async (req, res) => {
  const q = req.body;
  if (!q.subject || !q.type || !q.text) throw fail(400, 'Nhập môn, dạng câu hỏi và nội dung');
  if (await Question.exists({ teacherId: req.user.id, text: String(q.text).trim().replace(/\s+/g, ' ') })) throw fail(409, 'Câu hỏi trùng');
  const x = await Question.create({ teacherId: req.user.id, subject: q.subject, gradeLevel: q.grade_level, topic: q.topic, difficulty: q.difficulty, type: q.type, text: q.text, options: q.options, answer: q.answer, statements: q.statements, tfAnswers: q.tf_answers, points: q.points, rubric: q.rubric, sample: q.sample });
  res.status(201).json({ id: x.id });
}));
app.delete('/api/question-bank/:id', T, wrap(async (req, res) => {
  const r = await Question.deleteOne({ _id: id(req.params.id), teacherId: req.user.id });
  if (!r.deletedCount) throw fail(404, 'Không tìm thấy câu hỏi');
  res.json({ ok: true });
}));

app.get('/api/courses', ANY, wrap(async (req, res) => {
  const filter = req.user.role === 'teacher' ? { teacherId: req.user.id } : { published: true };
  const rows = await Course.find(filter).sort({ _id: -1 });
  const out = [];
  for (const c of rows) {
    const lessons = await CourseLesson.countDocuments({ courseId: c.id });
    let enrolled = 0, completed = 0;
    if (req.user.role === 'student') enrolled = await CourseEnrollment.countDocuments({ courseId: c.id, studentId: req.user.id });
    if (req.user.role === 'student') completed = await LessonProgress.countDocuments({ studentId: req.user.id, completedAt: { $ne: null }, lessonId: { $in: await CourseLesson.find({ courseId: c.id }).distinct('_id') } });
    out.push({ id: c.id, title: c.title, subject: c.subject, description: c.description, published: c.published, lesson_count: lessons, enrolled: !!enrolled, completed, student_count: await CourseEnrollment.countDocuments({ courseId: c.id }) });
  }
  res.json(out);
}));
app.post('/api/courses', T, wrap(async (req, res) => {
  if (!String(req.body.title || '').trim()) throw fail(400, 'Nhập tên khóa học');
  const c = await Course.create({ teacherId: req.user.id, title: req.body.title.trim(), subject: req.body.subject, description: req.body.description, published: !!req.body.published });
  res.status(201).json({ id: c.id });
}));
app.put('/api/courses/:id', T, wrap(async (req, res) => {
  const c = await Course.findOneAndUpdate({ _id: id(req.params.id), teacherId: req.user.id }, { $set: { title: req.body.title, subject: req.body.subject, description: req.body.description, published: !!req.body.published } });
  if (!c) throw fail(404, 'Không tìm thấy khóa học');
  res.json({ ok: true });
}));
app.post('/api/courses/:id/enroll', S, wrap(async (req, res) => {
  const c = await Course.findOne({ _id: id(req.params.id), published: true });
  if (!c) throw fail(404, 'Không tìm thấy khóa học');
  await CourseEnrollment.updateOne({ courseId: c.id, studentId: req.user.id }, { $setOnInsert: { courseId: c.id, studentId: req.user.id } }, { upsert: true });
  res.json({ ok: true });
}));
app.get('/api/courses/:id', ANY, wrap(async (req, res) => {
  const c = await Course.findById(id(req.params.id));
  if (!c || (!c.published && req.user.role !== 'admin' && String(c.teacherId) !== req.user.id)) throw fail(404, 'Không tìm thấy khóa học');
  const lessons = await CourseLesson.find({ courseId: c.id }).sort({ position: 1 });
  const progress = req.user.role === 'student' ? await LessonProgress.find({ studentId: req.user.id, lessonId: { $in: lessons.map(l => l.id) } }) : [];
  const done = new Set(progress.filter(p => p.completedAt).map(p => String(p.lessonId)));
  res.json({ id: c.id, title: c.title, subject: c.subject, description: c.description, published: c.published, lessons: lessons.map(l => ({ id: l.id, title: l.title, content: l.content, position: l.position, completed: done.has(l.id) })) });
}));
app.post('/api/courses/:id/lessons', T, wrap(async (req, res) => {
  const c = await Course.findOne({ _id: id(req.params.id), teacherId: req.user.id });
  if (!c) throw fail(404, 'Không tìm thấy khóa học');
  const l = await CourseLesson.create({ courseId: c.id, title: req.body.title, content: req.body.content || '', position: +req.body.position || 1 });
  res.status(201).json({ id: l.id });
}));
app.put('/api/lessons/:id/progress', S, wrap(async (req, res) => {
  const l = await CourseLesson.findById(id(req.params.id));
  if (!l || !await CourseEnrollment.exists({ courseId: l.courseId, studentId: req.user.id })) throw fail(403, 'Bạn chưa tham gia khóa học');
  await LessonProgress.updateOne({ studentId: req.user.id, lessonId: l.id }, { $set: { completedAt: new Date() } }, { upsert: true });
  res.json({ ok: true });
}));
app.get('/api/learning/progress', S, wrap(async (req, res) => {
  const enrollments = await CourseEnrollment.find({ studentId: req.user.id });
  const courses = [];
  for (const e of enrollments) {
    const c = await Course.findById(e.courseId);
    if (!c) continue;
    const lessonIds = await CourseLesson.find({ courseId: c.id }).distinct('_id');
    const completed = await LessonProgress.countDocuments({ studentId: req.user.id, lessonId: { $in: lessonIds }, completedAt: { $ne: null } });
    courses.push({ id: c.id, title: c.title, subject: c.subject, total_lessons: lessonIds.length, completed_lessons: completed });
  }
  const attempts = await Attempt.find({ studentId: req.user.id, submittedAt: { $ne: null } });
  res.json({ summary: { enrolledCourses: enrollments.length, completedLessons: await LessonProgress.countDocuments({ studentId: req.user.id, completedAt: { $ne: null } }), submittedAttempts: attempts.length, averageScore: attempts.length ? G.round(attempts.reduce((s, a) => s + a.total, 0) / attempts.length) : null }, courses });
}));
app.post('/api/learning/ai-tutor', S, wrap(async (req, res) => {
  if (!process.env.AI_KEY) throw fail(400, 'Chưa cấu hình AI_KEY');
  const topic = String(req.body.topic || '').trim(), question = String(req.body.question || '').trim();
  if (!topic || !question) throw fail(400, 'Nhập chủ đề và câu hỏi');
  const out = await G.callAI([
    { role: 'system', content: 'Bạn là gia sư thân thiện. Giải thích từng bước, có ví dụ và câu tự kiểm tra. Chỉ trả JSON: {"explanation":"...","steps":["..."],"example":"...","checkQuestion":"..."}' },
    { role: 'user', content: `Chủ đề: ${topic}\nCâu hỏi: ${question}` }
  ]);
  res.json({ explanation: String(out.explanation || '').slice(0, 4000), steps: (out.steps || []).slice(0, 10).map(String), example: String(out.example || '').slice(0, 2000), checkQuestion: String(out.checkQuestion || '').slice(0, 1000) });
}));
app.post('/api/learning/practice', S, wrap(async (req, res) => {
  if (!process.env.AI_KEY) throw fail(400, 'Chưa cấu hình AI_KEY');
  const topic = String(req.body.topic || '').trim();
  if (!topic) throw fail(400, 'Nhập chủ đề');
  const count = Math.min(Math.max(+req.body.count || 3, 1), 10);
  const out = await G.callAI([{ role: 'system', content: `Tạo ${count} câu luyện tập có đáp án và giải thích. Chỉ trả JSON: {"questions":[{"text":"...","options":["..."],"answer":"...","explanation":"..."}]}` }, { role: 'user', content: `Chủ đề: ${topic}` }]);
  res.json({ questions: (out.questions || []).slice(0, count).map(q => ({ text: String(q.text || ''), options: (q.options || []).slice(0, 4).map(String), answer: String(q.answer || ''), explanation: String(q.explanation || '') })) });
}));

app.get('/api/admin/overview', A, wrap(async (req, res) => {
  res.json({
    users: { total: await User.countDocuments(), admins: await User.countDocuments({ role: 'admin' }), teachers: await User.countDocuments({ role: 'teacher' }), students: await User.countDocuments({ role: 'student' }) },
    content: { classes: await Class.countDocuments(), exams: await Exam.countDocuments(), attempts: await Attempt.countDocuments() }
  });
}));
app.get('/api/admin/users', A, wrap(async (req, res) => {
  res.json((await User.find().sort({ role: 1, _id: 1 })).map(u => ({ id: u.id, name: u.name, email: u.email, role: u.role })));
}));
app.put('/api/admin/users/:id', A, wrap(async (req, res) => {
  if (!['admin', 'teacher', 'student'].includes(req.body.role)) throw fail(400, 'Vai trò không hợp lệ');
  if (req.params.id === req.user.id && req.body.role !== 'admin') throw fail(400, 'Không thể tự hạ vai trò quản trị');
  const u = await User.findByIdAndUpdate(id(req.params.id), { $set: { role: req.body.role } });
  if (!u) throw fail(404, 'Không tìm thấy tài khoản');
  res.json({ ok: true });
}));

if (fs.existsSync(CLIENT_DIST)) app.get(/^\/(?!api\/).*/, (req, res) => res.sendFile(path.join(CLIENT_DIST, 'index.html')));

if (require.main === module) {
  async function startServer() {
    try {
      let uri = String(process.env.MONGODB_URI || '').trim();

      // Loại bỏ dấu ngoặc kép nếu vô tình nhập trong Render
      uri = uri.replace(/^["']|["']$/g, '');

      if (!uri) {
        throw new Error('MONGODB_URI đang trống trên Render');
      }

      if (!uri.startsWith('mongodb://') &&
          !uri.startsWith('mongodb+srv://')) {
        throw new Error('MONGODB_URI sai định dạng');
      }

      const parsed = new URL(uri);

      if (!parsed.hostname) {
        throw new Error('MongoDB hostname bị thiếu');
      }

      console.log('MongoDB URI format: valid');
      console.log('MongoDB host:', parsed.hostname);

      await mongoose.connect(uri, {
        serverSelectionTimeoutMS: 15000
      });

      console.log('MongoDB connected successfully');

      const port = Number(process.env.PORT || 3000);

      app.listen(port, () => {
        console.log(`Auto-exam chạy tại port ${port}`);
      });

    } catch (err) {
      console.error('Không kết nối MongoDB:', err.message);
      process.exit(1);
    }
  }

  startServer();
}

module.exports = app;
