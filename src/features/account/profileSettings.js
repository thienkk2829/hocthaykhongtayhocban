(function () {
  const COLORS = ['#46178F', '#DB2777', '#E11D48', '#EA580C', '#16A34A', '#0284C7', '#7C3AED', '#111827'];

  function getActiveUserSafe() {
    const QP = window.QuizPop;
    return QP && QP.store && typeof QP.store.getActiveUser === 'function' ? QP.store.getActiveUser() : null;
  }

  function applyAvatarToElement(el, user) {
    if (!el || !user) return;
    if (user.avatarDataUrl) {
      if (el.dataset.qpAvtApplied === user.avatarDataUrl && el.style.backgroundImage && el.style.backgroundImage !== 'none') {
        return;
      }
      el.dataset.qpAvtApplied = user.avatarDataUrl;
      el.style.backgroundImage = `url("${user.avatarDataUrl}")`;
      el.style.backgroundSize = 'cover';
      el.style.backgroundPosition = 'center';
      el.style.color = 'transparent';
    } else {
      delete el.dataset.qpAvtApplied;
      el.style.backgroundImage = '';
      el.style.color = '#FFFFFF';
      if (user.avatarColor) el.style.backgroundColor = user.avatarColor;
    }
  }

  function formatBirthday(iso) {
    if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return '';
    const [y, m, d] = iso.split('-');
    return `${d}/${m}/${y}`;
  }

  function syncProfileVisuals() {
    const user = getActiveUserSafe();
    if (!user) return;

    // Avatar lon tren trang tai khoan
    const largeAvt = document.getElementById('acc-avatar-large');
    if (largeAvt) applyAvatarToElement(largeAvt, user);

    // Avatar nho o goc duoi sidebar (moi trang)
    document.querySelectorAll('#header-user-avatar, .qp-sidebar-avatar, a[href*="account.html"] div').forEach((node) => {
      if (node.offsetWidth >= 28 && node.offsetWidth <= 48 && node.offsetHeight >= 28 && node.offsetHeight <= 48) {
        applyAvatarToElement(node, user);
      }
    });

    // Avatar trong cac the lich su lam bai (exam.html, modal chi tiet...)
    const uname = (user.username || '').trim().toLowerCase();
    const dname = (user.displayName || '').trim().toLowerCase();
    const initSet = new Set([
      (user.displayName || '').trim().slice(0, 2).toUpperCase(),
      (user.username || '').trim().slice(0, 2).toUpperCase()
    ].filter(Boolean));

    document.querySelectorAll('div, span').forEach((node) => {
      if (node.children.length > 0) return;
      const txt = (node.textContent || '').trim().toUpperCase();
      if (!txt || txt.length > 3 || !initSet.has(txt)) return;
      const rect = node.getBoundingClientRect();
      if (rect.width < 22 || rect.width > 56 || Math.abs(rect.width - rect.height) > 6) return;
      const br = parseFloat(getComputedStyle(node).borderRadius) || 0;
      if (br < 8) return;

      // Kiem tra toi da 3 cap cha xem co ten user khong
      let p = node.parentElement;
      let matched = false;
      for (let i = 0; i < 3 && p; i++) {
        const pt = (p.textContent || '').toLowerCase();
        if ((dname && pt.includes(dname)) || (uname && pt.includes(uname))) {
          matched = true;
          break;
        }
        p = p.parentElement;
      }
      if (matched) applyAvatarToElement(node, user);
    });
    // Hien thi ngay sinh canh @username
    const unameEl = document.getElementById('acc-username');
    if (unameEl) {
      let bBadge = document.getElementById('qp-acc-birthday-badge');
      const bStr = formatBirthday(user.birthday);
      if (bStr) {
        if (!bBadge) {
          bBadge = document.createElement('span');
          bBadge.id = 'qp-acc-birthday-badge';
          bBadge.style.cssText = 'margin-left:8px;font-size:12px;color:#DB2777;font-weight:700;';
          unameEl.appendChild(bBadge);
        }
        bBadge.textContent = `• 🎂 ${bStr}`;
      } else if (bBadge) {
        bBadge.remove();
      }
    }
  }

  function resizeImageToDataUrl(file, maxSize) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = reject;
      reader.onload = () => {
        const img = new Image();
        img.onerror = reject;
        img.onload = () => {
          const canvas = document.createElement('canvas');
          const ratio = Math.min(maxSize / img.width, maxSize / img.height, 1);
          const w = Math.round(img.width * ratio);
          const h = Math.round(img.height * ratio);
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, w, h);
          resolve(canvas.toDataURL('image/jpeg', 0.85));
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  function openProfileSettingsModal() {
    const user = getActiveUserSafe();
    if (!user) return;

    const existing = document.getElementById('qp-profile-settings-modal');
    if (existing) existing.remove();

    let draftColor = user.avatarColor || '#16A34A';
    let draftAvatarUrl = user.avatarDataUrl || '';

    const overlay = document.createElement('div');
    overlay.id = 'qp-profile-settings-modal';
    overlay.style.cssText = 'position:fixed;inset:0;z-index:9999;background:rgba(15,23,42,0.45);backdrop-filter:blur(3px);display:flex;align-items:center;justify-content:center;padding:16px;';

    const initials = (user.displayName || user.username || 'U').trim().slice(0, 2).toUpperCase();

    overlay.innerHTML = `
      <div style="background:#fff;border-radius:20px;width:100%;max-width:400px;padding:20px;box-shadow:0 20px 50px rgba(0,0,0,0.18);border:1px solid #F5DCE7;font-family:inherit;">
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:16px;">
          <h3 style="margin:0;font-size:16px;font-weight:800;color:#1E1B4B;">Cài đặt hồ sơ</h3>
          <button type="button" id="qp-ps-close" style="border:none;background:#FDF2F8;color:#DB2777;width:30px;height:30px;border-radius:10px;cursor:pointer;font-weight:800;">✕</button>
        </div>

        <div style="display:flex;align-items:center;gap:14px;margin-bottom:14px;">
          <div id="qp-ps-preview" style="width:60px;height:60px;border-radius:16px;display:flex;align-items:center;justify-content:center;font-weight:900;font-size:20px;color:#fff;flex-shrink:0;background:${draftColor};">${initials}</div>
          <div style="display:flex;flex-direction:column;gap:6px;flex:1;">
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              <label style="padding:6px 12px;border-radius:10px;background:#FDF2F8;color:#DB2777;font-size:12px;font-weight:700;cursor:pointer;border:1px solid #FBCFE8;">
                Đổi ảnh đại diện
                <input id="qp-ps-file" type="file" accept="image/*" style="display:none;" />
              </label>
              <button type="button" id="qp-ps-clear-img" style="padding:6px 10px;border-radius:10px;background:#F8FAFC;color:#64748B;font-size:12px;font-weight:700;cursor:pointer;border:1px solid #E2E8F0;">Dùng chữ</button>
            </div>
            <div id="qp-ps-colors" style="display:flex;gap:6px;flex-wrap:wrap;margin-top:2px;"></div>
          </div>
        </div>

        <div style="margin-bottom:12px;">
          <label style="display:block;font-size:12px;font-weight:700;color:#64748B;margin-bottom:5px;">Tên hiển thị</label>
          <input id="qp-ps-name" type="text" value="${(user.displayName || '').replace(/"/g, '&quot;')}" style="width:100%;box-sizing:border-box;padding:9px 12px;border-radius:12px;border:1px solid #E2E8F0;font-size:14px;font-weight:600;outline:none;" />
        </div>

        <div style="margin-bottom:18px;">
          <label style="display:block;font-size:12px;font-weight:700;color:#64748B;margin-bottom:5px;">Ngày sinh</label>
          <input id="qp-ps-birthday" type="date" value="${user.birthday || ''}" style="width:100%;box-sizing:border-box;padding:9px 12px;border-radius:12px;border:1px solid #E2E8F0;font-size:14px;font-weight:600;outline:none;" />
        </div>

        <div style="display:flex;gap:8px;justify-content:flex-end;">
          <button type="button" id="qp-ps-cancel" style="padding:9px 16px;border-radius:12px;border:1px solid #E2E8F0;background:#fff;color:#475569;font-size:13px;font-weight:700;cursor:pointer;">Hủy</button>
          <button type="button" id="qp-ps-save" style="padding:9px 18px;border-radius:12px;border:none;background:#E11D74;color:#fff;font-size:13px;font-weight:800;cursor:pointer;">Lưu thay đổi</button>
        </div>
      </div>
    `;

    document.body.appendChild(overlay);

    const preview = overlay.querySelector('#qp-ps-preview');
    const colorsWrap = overlay.querySelector('#qp-ps-colors');

    function renderPreview() {
      preview.style.backgroundColor = draftColor;
      if (draftAvatarUrl) {
        preview.style.backgroundImage = `url("${draftAvatarUrl}")`;
        preview.style.backgroundSize = 'cover';
        preview.style.backgroundPosition = 'center';
        preview.style.color = 'transparent';
      } else {
        preview.style.backgroundImage = '';
        preview.style.color = '#fff';
      }
      colorsWrap.innerHTML = COLORS.map(c =>
        `<button type="button" data-c="${c}" style="width:20px;height:20px;border-radius:999px;border:none;cursor:pointer;background:${c};${(!draftAvatarUrl && draftColor === c) ? 'box-shadow:0 0 0 2px #fff, 0 0 0 4px #111827;' : ''}"></button>`
      ).join('');
      colorsWrap.querySelectorAll('button').forEach(btn => {
        btn.addEventListener('click', () => {
          draftColor = btn.dataset.c;
          draftAvatarUrl = '';
          renderPreview();
        });
      });
    }
    renderPreview();

    overlay.querySelector('#qp-ps-file').addEventListener('change', async (e) => {
      const f = e.target.files && e.target.files[0];
      if (!f) return;
      try {
        draftAvatarUrl = await resizeImageToDataUrl(f, 180);
        renderPreview();
      } catch (_) {}
    });

    overlay.querySelector('#qp-ps-clear-img').addEventListener('click', () => {
      draftAvatarUrl = '';
      renderPreview();
    });

    const close = () => overlay.remove();
    overlay.querySelector('#qp-ps-close').addEventListener('click', close);
    overlay.querySelector('#qp-ps-cancel').addEventListener('click', close);
    overlay.addEventListener('click', (e) => { if (e.target === overlay) close(); });

    overlay.querySelector('#qp-ps-save').addEventListener('click', async () => {
      const newName = overlay.querySelector('#qp-ps-name').value.trim();
      const newBirthday = overlay.querySelector('#qp-ps-birthday').value;
      const QP = window.QuizPop;
      if (!QP || !QP.store || !QP.store.updateActiveUserProfile) return;
      const res = await QP.store.updateActiveUserProfile({
        displayName: newName,
        avatarColor: draftColor,
        avatarDataUrl: draftAvatarUrl,
        birthday: newBirthday
      });
      if (!res.ok) {
        if (QP.dom && QP.dom.showToast) QP.dom.showToast(res.error || 'Lỗi lưu hồ sơ', 'error');
        return;
      }
      if (QP.dom && QP.dom.showToast) QP.dom.showToast('Đã cập nhật hồ sơ!', 'success');
      const nameHeading = document.getElementById('acc-display-name');
      if (nameHeading) nameHeading.textContent = res.user.displayName;
      if (QP.accountView && typeof QP.accountView.renderAccountView === 'function') {
        QP.accountView.renderAccountView();
      }
      syncProfileVisuals();
      close();
    });
  }

  function mountAccountToolbar() {
    if (!/\/account(?:\.html)?\/?$/i.test(window.location.pathname)) return;
    if (document.getElementById('qp-outside-logout-btn')) return;

    // Tim nut banh rang (gear) trong the Ho so
    const headings = Array.from(document.querySelectorAll('h2, h3, div, span')).filter(el => el.textContent && /^(Hồ sơ|个人资料|Profil|Profile)$/i.test(el.textContent.trim()));
    let gearBtn = null;
    for (const h of headings) {
      const row = h.parentElement;
      if (!row) continue;
      const btn = row.querySelector('button');
      if (btn && btn.querySelector('svg')) {
        gearBtn = btn;
        break;
      }
    }
    if (!gearBtn) return;

    // Boc nut banh rang va them nut Dang xuat ben ngoai ngay ben canh
    const wrap = document.createElement('div');
    wrap.style.cssText = 'display:inline-flex;align-items:center;gap:8px;';
    gearBtn.parentNode.insertBefore(wrap, gearBtn);

    const logoutBtn = document.createElement('button');
    logoutBtn.id = 'qp-outside-logout-btn';
    logoutBtn.type = 'button';
    logoutBtn.title = 'Đăng xuất';
    logoutBtn.style.cssText = 'display:inline-flex;align-items:center;gap:6px;padding:7px 12px;border-radius:12px;border:1px solid #FBCFE8;background:#FFF1F2;color:#BE123C;font-size:12px;font-weight:700;cursor:pointer;transition:opacity .15s;';
    logoutBtn.innerHTML = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg><span>Đăng xuất</span>`;
    logoutBtn.addEventListener('click', async () => {
      const origLogout = document.getElementById('acc-logout-btn');
      if (origLogout) {
        origLogout.click();
      } else if (window.QuizPop && window.QuizPop.store && window.QuizPop.store.logoutUser) {
        await window.QuizPop.store.logoutUser();
        window.location.href = '/index.html';
      }
    });

    gearBtn.title = 'Cài đặt hồ sơ (Avatar, Tên, Ngày sinh)';
    gearBtn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopImmediatePropagation();
      openProfileSettingsModal();
    }, true);

    wrap.appendChild(logoutBtn);
    wrap.appendChild(gearBtn);
  }


  function guardEditorOwnership() {
    if (!/\/(create|editor)(?:\.html)?\/?$/i.test(window.location.pathname)) return;
    const examId = new URLSearchParams(window.location.search).get('exam');
    if (!examId) return;
    const QP = window.QuizPop;
    if (!QP || !QP.store || !QP.store.state) return;
    const u = typeof QP.store.getActiveUser === 'function' ? QP.store.getActiveUser() : null;
    if (!u) return;
    const lib = Array.isArray(QP.store.state.library) ? QP.store.state.library : [];
    const exam = lib.find(x => String(x.id) === String(examId));
    if (!exam) return;
    const norm = (s) => String(s || '').trim().toLowerCase();
    let ok = true;
    if (exam.ownerId) ok = String(exam.ownerId) === String(u.id);
    else if (exam.ownerDisplayName) {
      const o = norm(exam.ownerDisplayName);
      ok = (o === norm(u.displayName) || o === norm(u.username));
    }
    if (!ok) {
      if (QP.dom && QP.dom.showToast) QP.dom.showToast('Chỉ người tạo đề mới có quyền chỉnh sửa!', 'error');
      window.location.replace('/exam.html?id=' + encodeURIComponent(examId));
    }
  }
  function boot() {
    guardEditorOwnership();
    syncProfileVisuals();
    mountAccountToolbar();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => setTimeout(boot, 180));
  } else {
    setTimeout(boot, 180);
  }
  setInterval(boot, 800);
})();