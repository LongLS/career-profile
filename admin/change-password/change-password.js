'use strict';

const byId = (id) => document.getElementById(id);
const form = byId('change-password');
const status = byId('status');
const submit = form.querySelector('button');
const auth = supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
}).auth;

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (submit.disabled) return;
  const email = byId('email').value.trim();
  const current = byId('current').value;
  const next = byId('next').value;
  if (next.length < 12 || next === current || next !== byId('repeat').value) {
    status.textContent = 'Chọn mật khẩu mới ít nhất 12 ký tự, khác mật khẩu hiện tại và nhập lại cho khớp.';
    return;
  }
  submit.disabled = true;
  status.textContent = 'Đang xác minh…';
  try {
    const login = await auth.signInWithPassword({ email, password: current });
    if (login.error || !login.data?.session) {
      status.textContent = 'Email hoặc mật khẩu hiện tại chưa đúng.';
      return;
    }
    const { error } = await auth.updateUser({ password: next, current_password: current });
    if (error) {
      status.textContent = 'Supabase chưa lưu mật khẩu mới. Vui lòng thử lại.';
      return;
    }
    form.hidden = true;
    status.textContent = 'Đã lưu mật khẩu mới. Báo người quản trị để được cấp quyền truy cập.';
  } catch {
    status.textContent = 'Kết nối bị gián đoạn. Vui lòng thử lại.';
  } finally {
    form.reset();
    try { await auth.signOut({ scope: 'local' }); } catch { /* Session is never persisted. */ }
    submit.disabled = false;
  }
});
submit.disabled = false;
