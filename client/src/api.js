const TOKEN_KEY = 'token';
const USER_KEY = 'user';

export const session = {
  get token() { return localStorage.getItem(TOKEN_KEY); },
  get user() { return JSON.parse(localStorage.getItem(USER_KEY) || 'null'); },
  set({ token, user }) { localStorage.setItem(TOKEN_KEY, token); localStorage.setItem(USER_KEY, JSON.stringify(user)); },
  clear() { localStorage.removeItem(TOKEN_KEY); localStorage.removeItem(USER_KEY); }
};

export async function api(url, { method = 'GET', body } = {}) {
  const isForm = body instanceof FormData;
  const headers = {};
  if (session.token) headers.Authorization = 'Bearer ' + session.token;
  if (body && !isForm) headers['Content-Type'] = 'application/json';
  const res = await fetch('/api' + url, {
    method,
    headers,
    body: isForm ? body : body ? JSON.stringify(body) : undefined
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && session.token) {
    session.clear();
    window.location.href = '/';
    throw new Error('Phiên đăng nhập đã hết hạn');
  }
  if (!res.ok) throw new Error(data.error || 'Lỗi ' + res.status);
  return data;
}

export const TYPE_LABEL = { mcq: 'Trắc nghiệm', tf: 'Đúng/Sai', short: 'Trả lời ngắn', essay: 'Tự luận' };
export const STATUS_LABEL = { doing: 'Đang làm', grading: 'Đang chấm', pending: 'Chờ GV chấm', graded: 'Đã chấm' };
export const STATUS_TONE = { doing: 'amber', grading: 'amber', pending: 'amber', graded: 'emerald' };
export const fmtDate = d => (d ? new Date(d).toLocaleString('vi-VN') : '—');
