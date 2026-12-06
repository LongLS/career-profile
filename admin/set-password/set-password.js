'use strict';

const params = new URLSearchParams(location.hash.slice(1));
const token = params.get('token_hash');
const type = params.get('type');
history.replaceState(null, '', location.pathname);
const status = document.getElementById('status');
const form = document.getElementById('password-form');
const password = document.getElementById('password');
const confirmation = document.getElementById('confirm');
const submit = form.querySelector('button');

if (!token || !/^[a-f0-9]{64}$/i.test(token) || !['invite', 'recovery'].includes(type)) {
  status.textContent = 'Liên kết thiếu thông tin hoặc không hợp lệ. Vui lòng yêu cầu liên kết mới.';
} else {
  const auth = supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  }).auth;
  let verified = false;
  form.hidden = false;
  status.textContent = 'Chọn mật khẩu mới có ít nhất 12 ký tự.';

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (submit.disabled) return;
    if (password.value !== confirmation.value) {
      status.textContent = 'Hai mật khẩu chưa khớp.';
      return;
    }
    submit.disabled = true;
    try {
      if (!verified) {
        const { data, error } = await auth.verifyOtp({ token_hash: token, type });
        if (error || !data.session) {
          form.hidden = true;
          status.textContent = 'Liên kết không còn dùng được. Vui lòng yêu cầu liên kết mới.';
          return;
        }
        verified = true;
      }
      const { error } = await auth.updateUser({ password: password.value });
      if (error) throw error;
      form.reset();
      form.hidden = true;
      status.textContent = 'Đã lưu mật khẩu mới.';
      await auth.signOut({ scope: 'local' });
    } catch {
      status.textContent = 'Không thể hoàn tất lúc này. Vui lòng thử lại.';
    } finally {
      form.reset();
      submit.disabled = false;
    }
  });
}
