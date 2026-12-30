(function (QP) {
  'use strict';

  const { state } = QP.store;
  const { SoundFX } = QP;
  const { showToast } = QP.dom;

  const SHARE_PREFIX = '#share=';
  const SHORT_PREFIX = '#s=';
  let initialShareHash = ((window.location.hash || '').startsWith(SHARE_PREFIX) || (window.location.hash || '').startsWith(SHORT_PREFIX)) ? window.location.hash : '';

  function bytesToBase64Url(bytes) {
    let bin = '';
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) {
      bin += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
    }
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  function base64UrlToBytes(b64url) {
    let b64 = b64url.replace(/-/g, '+').replace(/_/g, '/');
    while (b64.length % 4) b64 += '=';
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return bytes;
  }

  async function compressText(str) {
    const bytes = new TextEncoder().encode(str);
    if (typeof CompressionStream === 'function') {
      const cs = new CompressionStream('deflate-raw');
      const writer = cs.writable.getWriter();
      writer.write(bytes);
      writer.close();
      const buf = await new Response(cs.readable).arrayBuffer();
      return 'z.' + bytesToBase64Url(new Uint8Array(buf));
    }
    return 'u.' + bytesToBase64Url(bytes);
  }

  async function decompressText(token) {
    if (token.startsWith('z.') && typeof DecompressionStream === 'function') {
      const bytes = base64UrlToBytes(token.slice(2));
      const ds = new DecompressionStream('deflate-raw');
      const writer = ds.writable.getWriter();
      writer.write(bytes);
      writer.close();
      const buf = await new Response(ds.readable).arrayBuffer();
      return new TextDecoder().decode(buf);
    }
    const raw = token.startsWith('u.') ? token.slice(2) : token;
    return new TextDecoder().decode(base64UrlToBytes(raw));
  }

  function sanitizeExtrasForLink(extras) {
    const clean = {};
    let omittedImages = 0;
    if (!extras || typeof extras !== 'object') return { clean, omittedImages };
    for (const [k, v] of Object.entries(extras)) {
      if (!v || typeof v !== 'object') continue;
      const item = { ...v };
      if (item.image && String(item.image).length > 1500) {
        delete item.image;
        omittedImages++;
      }
      if (Object.keys(item).length > 0) clean[k] = item;
    }
    return { clean, omittedImages };
  }

  async function buildShareUrl(examObj) {
    const { clean, omittedImages } = sanitizeExtrasForLink(examObj.questionExtras);
    const examKey = String((examObj && examObj.id) || state.currentExamId || '');
    const payload = {
      v: 1,
      id: examKey || undefined,
      t: examObj.title || 'Bộ đề luyện tập',
      r: examObj.rawText || '',
      s: examObj.examSettings || {}
    };
    if (Object.keys(clean).length > 0) payload.x = clean;

    const baseUrl = window.location.protocol === 'file:'
      ? window.location.href.split('#')[0]
      : `${window.location.origin}/play.html`;

    if (window.qpCloud && window.qpCloud.enabled) {
      try {
        const libEntry = examKey && Array.isArray(state.library)
          ? state.library.find(item => String(item.id) === examKey)
          : null;
        let fixedId = examKey || (libEntry && libEntry.shareId) || (examObj && examObj.shareId) || null;
        if (!fixedId && examKey) {
          try {
            const map = JSON.parse(localStorage.getItem('qp_fixed_share_ids') || '{}');
            if (map[examKey]) fixedId = map[examKey];
          } catch (_) {}
        }

        const shortId = await window.qpCloud.createShortShare(payload, fixedId);
        if (shortId) {
          if (examObj) examObj.shareId = shortId;
          if (libEntry && libEntry.shareId !== shortId) {
            libEntry.shareId = shortId;
            if (QP.store && typeof QP.store.persistLibrary === 'function') {
              QP.store.persistLibrary();
            }
          }
          if (examKey) {
            try {
              const map = JSON.parse(localStorage.getItem('qp_fixed_share_ids') || '{}');
              map[examKey] = shortId;
              localStorage.setItem('qp_fixed_share_ids', JSON.stringify(map));
            } catch (_) {}
          }
          return { url: `${baseUrl}?exam=${encodeURIComponent(shortId)}`, omittedImages };
        }
      } catch (e) { console.warn('Supabase share failed:', e); }
    }

    if (window.location.protocol !== 'file:') {
      try {
        const res = await fetch(`${window.location.origin}/share.php`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        if (res.ok) {
          const ct = res.headers.get('content-type') || '';
          if (ct.includes('application/json')) {
            const json = await res.json();
            if (json && json.id) {
              return { url: `${baseUrl}?exam=${encodeURIComponent(json.id)}`, omittedImages };
            }
          }
        }
      } catch {}
    }

    const encoded = await compressText(JSON.stringify(payload));
    return {
      url: `${baseUrl}${SHARE_PREFIX}${encoded}`,
      omittedImages
    };
  }

  function getExamDataById(examId) {
    if (examId) {
      const found = state.library.find(e => e.id === examId);
      if (found) return found;
    }
    return {
      id: state.currentExamId || 'draft',
      title: state.examTitle || 'Bộ đề chưa đặt tên',
      rawText: state.rawText || '',
      examSettings: state.examSettings || {},
      questionExtras: state.questionExtras || {}
    };
  }

  function ensureShareModal() {
    let modal = document.getElementById('modal-share-link');
    if (modal) return modal;

    modal = document.createElement('div');
    modal.id = 'modal-share-link';
    modal.className = 'hidden fixed inset-0 z-50 flex items-center justify-center p-4';
    modal.innerHTML = `
      <div class="share-modal-card w-full max-w-lg rounded-2xl bg-white border border-[#F5DCE7] overflow-hidden">
        <div class="px-5 py-3.5 border-b border-[#F5DCE7] flex items-center justify-between gap-3" style="background:linear-gradient(90deg,#FFF3F8 0%,#FFF9FC 100%);">
          <div class="flex items-center gap-2 font-bold text-base" style="color:#C93B76;">
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.59" y1="13.51" x2="15.42" y2="17.49"/><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"/></svg>
            <span>Chia sẻ liên kết làm bài</span>
          </div>
          <button id="btn-close-share-modal" type="button" class="w-8 h-8 rounded-lg border border-[#F5DCE7] bg-white text-[#8A6B80] hover:text-[#C93B76] hover:bg-[#FFF0F6] flex items-center justify-center transition">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
          </button>
        </div>

        <div class="p-5 space-y-4">
          <div>
            <div id="share-exam-title" class="font-bold text-base text-[#3A2436] truncate"></div>
            <div id="share-exam-meta" class="text-xs text-[#8A6B80] mt-0.5"></div>
          </div>

          <div class="space-y-1.5">
            <label for="share-url-input" class="text-xs font-bold text-[#8A6B80]">Liên kết gửi cho người làm bài</label>
            <div class="flex items-center gap-2">
              <input id="share-url-input" type="text" readonly class="flex-1 h-10 px-3 rounded-xl border border-[#F5DCE7] bg-[#FFF8FB] text-xs text-[#3A2436] font-mono focus:outline-none focus:border-[#C93B76]" />
              <button id="btn-copy-share-url" type="button" class="btn-kahoot-primary h-10 px-4 rounded-xl font-bold text-xs shrink-0 inline-flex items-center gap-1.5">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
                <span>Sao chép</span>
              </button>
            </div>
          </div>

          <div id="share-notice-box" class="hidden text-xs px-3 py-2.5 rounded-xl border border-[#F5DCE7] bg-[#FFF8FB] text-[#8A6B80] space-y-1"></div>

          <div class="flex items-center justify-end gap-2 pt-1">
            <button id="btn-preview-share-url" type="button" class="h-9 px-3.5 rounded-xl border border-[#E59BBC] bg-white text-[#C93B76] hover:bg-[#FFF0F6] font-bold text-xs transition inline-flex items-center gap-1.5">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>
              <span>Mở thử liên kết</span>
            </button>
            <button id="btn-done-share-modal" type="button" class="h-9 px-4 rounded-xl border border-[#F5DCE7] bg-[#FFF8FB] text-[#3A2436] hover:bg-[#FCE3EF] font-bold text-xs transition">Đóng</button>
          </div>
        </div>
      </div>
    `;

    document.body.appendChild(modal);

    const close = () => modal.classList.add('hidden');
    modal.querySelector('#btn-close-share-modal').addEventListener('click', () => { SoundFX.click(); close(); });
    modal.querySelector('#btn-done-share-modal').addEventListener('click', () => { SoundFX.click(); close(); });
    modal.addEventListener('click', (e) => { if (e.target === modal) close(); });

    modal.querySelector('#btn-copy-share-url').addEventListener('click', async () => {
      const inp = modal.querySelector('#share-url-input');
      const url = inp.value;
      if (!url) return;
      SoundFX.click();
      try {
        await navigator.clipboard.writeText(url);
      } catch {
        inp.select();
        document.execCommand('copy');
      }
      const btnSpan = modal.querySelector('#btn-copy-share-url span');
      btnSpan.textContent = 'Đã sao chép!';
      if (typeof showToast === 'function') showToast('Đã sao chép liên kết làm bài', 'success');
      setTimeout(() => { btnSpan.textContent = 'Sao chép'; }, 1800);
    });

    modal.querySelector('#btn-preview-share-url').addEventListener('click', () => {
      const url = modal.querySelector('#share-url-input').value;
      if (!url) return;
      SoundFX.click();
      window.open(url, '_blank', 'noopener');
    });

    return modal;
  }

  async function openShareModalForExam(examId) {
    const exam = getExamDataById(examId);
    const parsed = QP.parser.parseExamText(exam.rawText || '');
    if (!parsed || parsed.validCount === 0) {
      if (typeof showToast === 'function') showToast('Bộ đề chưa có câu hỏi hợp lệ để chia sẻ', 'error');
      return;
    }

    const modal = ensureShareModal();
    const { url, omittedImages } = await buildShareUrl(exam);

    modal.querySelector('#share-exam-title').textContent = exam.title || 'Bộ đề chưa đặt tên';
    modal.querySelector('#share-exam-meta').textContent = `${parsed.sections.length} phần • ${parsed.validCount} câu hợp lệ`;
    modal.querySelector('#share-url-input').value = url;

    const notices = [];
    if (omittedImages > 0) {
      notices.push(`• Đã tạm bỏ qua ${omittedImages} ảnh dung lượng lớn để giữ liên kết gọn, không bị lỗi độ dài URL.`);
    }

    const noticeBox = modal.querySelector('#share-notice-box');
    if (notices.length > 0) {
      noticeBox.innerHTML = notices.map(n => `<div>${n}</div>`).join('');
      noticeBox.classList.remove('hidden');
    } else {
      noticeBox.classList.add('hidden');
    }

    modal.classList.remove('hidden');
  }

  const SHARE_SVG = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.59" y1="13.51" x2="15.42" y2="17.49"/><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"/></svg>';

  function injectShareButtons() {
    // 1. The bo de o Man hinh chinh
    document.querySelectorAll('[data-home-detail]').forEach(detailBtn => {
      const parent = detailBtn.parentElement;
      if (!parent || parent.querySelector('[data-share-exam]')) return;
      const examId = detailBtn.dataset.homeDetail;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.dataset.shareExam = examId;
      btn.title = 'Tạo liên kết gửi cho người làm';
      btn.className = 'h-9 px-3 rounded-xl border border-[var(--border,#E5E7EB)] bg-[var(--background,#F6F7FB)] text-xs font-bold transition inline-flex items-center gap-1.5';
      btn.innerHTML = `${SHARE_SVG}<span>Chia sẻ</span>`;
      btn.addEventListener('click', () => {
        SoundFX.click();
        openShareModalForExam(examId);
      });
      detailBtn.insertAdjacentElement('afterend', btn);
    });

    // 2. The bo de o Kho de
    document.querySelectorAll('[data-lib-detail]').forEach(detailBtn => {
      const parent = detailBtn.parentElement;
      if (!parent || parent.querySelector('[data-share-exam]')) return;
      const examId = detailBtn.dataset.libDetail;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.dataset.shareExam = examId;
      btn.title = 'Tạo liên kết gửi cho người làm';
      btn.className = detailBtn.className;
      btn.innerHTML = `${SHARE_SVG}<span>Chia sẻ</span>`;
      btn.addEventListener('click', () => {
        SoundFX.click();
        openShareModalForExam(examId);
      });
      detailBtn.insertAdjacentElement('afterend', btn);
    });

    // 3. Thanh cong cu Soan de
    const cancelBtn = document.getElementById('btn-cancel-editor');
    if (cancelBtn && cancelBtn.parentElement && !document.getElementById('btn-editor-share')) {
      const btn = document.createElement('button');
      btn.id = 'btn-editor-share';
      btn.type = 'button';
      btn.title = 'Tạo liên kết gửi cho người làm';
      btn.className = 'h-8 px-3 rounded-lg border border-[var(--border,#E5E7EB)] bg-white text-slate-700 font-bold text-xs transition inline-flex items-center gap-1.5';
      btn.innerHTML = `${SHARE_SVG}<span>Chia sẻ</span>`;
      btn.addEventListener('click', () => {
        SoundFX.click();
        openShareModalForExam(state.currentExamId || null);
      });
      cancelBtn.insertAdjacentElement('beforebegin', btn);
    }
  }

  async function tryBootSharedLink() {
    const curHash = window.location.hash || '';
    const hash = (curHash.startsWith(SHARE_PREFIX) || curHash.startsWith(SHORT_PREFIX))
      ? curHash
      : initialShareHash;
    initialShareHash = '';

    const isShort = hash.startsWith(SHORT_PREFIX);
    const isLong = hash.startsWith(SHARE_PREFIX);
    if (!isShort && !isLong) return false;

    const token = hash.slice(isShort ? SHORT_PREFIX.length : SHARE_PREFIX.length).trim();
    if (!token) return false;

    document.body.classList.add('is-shared-mode');
    try {
      let data;
      if (isShort) {
        if (window.qpCloud && window.qpCloud.enabled) {
          try { data = await window.qpCloud.getShortShare(token); } catch {}
        }
        if (!data) {
          const res = await fetch(`${window.location.origin}/share.php?id=${encodeURIComponent(token)}`);
          if (!res.ok) throw new Error('Khong tai duoc de chia se');
          data = await res.json();
        }
      } else {
        const jsonStr = await decompressText(token);
        data = JSON.parse(jsonStr);
      }
      if (!data || typeof data.r !== 'string') throw new Error('Invalid share payload');

      document.body.classList.add('is-shared-mode');
      if (QP.examDetailPage && typeof QP.examDetailPage.close === 'function') {
        try { QP.examDetailPage.close(false); } catch {}
      }

      // An modal dang nhap neu co
      const authModal = document.getElementById('modal-auth');
      if (authModal) authModal.classList.add('hidden');

      state.currentExamId = 'shared-' + Date.now();
      state.examTitle = data.t || 'Bộ đề được chia sẻ';
      state.rawText = data.r;
      state.examSettings = { ...(state.examSettings || {}), ...(data.s || {}), showSectionIntros: true };
      state.questionExtras = data.x && typeof data.x === 'object' ? data.x : {};
      state.selectedSectionIds = new Set();
      state.parsed = QP.parser.parseExamText(state.rawText);

      // An nut Quay lai o trang gioi thieu phan trong che do chia se
      const backBtn = document.getElementById('btn-intro-back');
      if (backBtn) backBtn.classList.remove('hidden');

      // Nap sảnh ngầm rồi tự động bấm Bắt đầu để vào thẳng màn hình Giới thiệu phần (#sectionIntro)
      const lobbyTitle = document.getElementById('lobby-exam-title');
      if (lobbyTitle) lobbyTitle.textContent = state.examTitle;

      const origSfx = SoundFX.click;
      SoundFX.click = () => {};
      try {
        /* qp_share_redirect_play_html */
        let targetExamId = state.currentExamId;
        const existingExam = Array.isArray(state.library)
          ? state.library.find(x =>
              (data && data.id && String(x.id) === String(data.id)) ||
              ((x.rawText || '').trim() === (state.rawText || '').trim() && (x.title || '') === (state.examTitle || ''))
            )
          : null;
        if (existingExam) {
          targetExamId = existingExam.id;
          state.currentExamId = existingExam.id;
        } else if (QP.store && typeof QP.store.saveCurrentExamToLibrary === 'function') {
          const saved = QP.store.saveCurrentExamToLibrary(true);
          if (saved && saved.id) targetExamId = saved.id;
        }
        try {
          if (targetExamId && state.examSettings) {
            localStorage.setItem('qp_exam_settings_' + targetExamId, JSON.stringify({ ...state.examSettings, showSectionIntros: true }));
          }
        } catch (_) {}
        if (!targetExamId || targetExamId.startsWith('shared-')) {
          if (data && data.id) targetExamId = String(data.id);
          else if (isShort && token) targetExamId = String(token);
        }
        try {
          if (targetExamId && data) {
            sessionStorage.setItem('qp_guest_shared_exam_' + targetExamId, JSON.stringify({
              id: targetExamId,
              t: data.t || state.examTitle || '',
              r: data.r || state.rawText || '',
              s: data.s || state.examSettings || {},
              x: data.x || state.questionExtras || {}
            }));
          }
        } catch (_) {}
        if (targetExamId) {
          window.location.replace('/play.html?exam=' + encodeURIComponent(targetExamId));
          return;
        }
        const launchBtn = document.getElementById('btn-launch-quiz');
        if (launchBtn) {
          setTimeout(() => {
            const sfx2 = SoundFX.click;
            SoundFX.click = () => {};
            try { launchBtn.click(); } finally { SoundFX.click = sfx2; }
          }, 60);
        }
      } finally {
        SoundFX.click = origSfx;
      }
      return true;
    } catch (err) {
      console.error('Khong giai ma duoc lien ket chia se:', err);
      if (typeof showToast === 'function') showToast('Liên kết bài làm không hợp lệ hoặc đã bị cắt bớt', 'error');
      return false;
    }
  }

  // Theo doi DOM de tu gan nut Chia se moi khi danh sach de render lai
  const observer = new MutationObserver(() => injectShareButtons());
  observer.observe(document.body, { childList: true, subtree: true });
  injectShareButtons();

  // Kiem tra link chia se sau khi app khoi dong xong
  setTimeout(() => {
    tryBootSharedLink();
  }, 180);

  window.addEventListener('hashchange', () => {
    if ((window.location.hash || '').startsWith(SHARE_PREFIX) || (window.location.hash || '').startsWith(SHORT_PREFIX)) {
      tryBootSharedLink();
    }
  });

  // qp_shared_exit_intercept: Popup xac nhan thoat giua man hinh
  function openExitConfirmModal(onConfirm) {
    let overlay = document.getElementById('qp-exit-confirm-overlay');
    if (overlay) overlay.remove();

    overlay = document.createElement('div');
    overlay.id = 'qp-exit-confirm-overlay';
    overlay.className = 'qp-exit-overlay';
    overlay.innerHTML = `
      <div class="qp-exit-modal" role="dialog" aria-modal="true">
        <div class="qp-exit-body">
          <span class="qp-exit-icon" aria-hidden="true">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">
              <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/>
              <line x1="12" y1="9" x2="12" y2="13"/>
              <line x1="12" y1="17" x2="12.01" y2="17"/>
            </svg>
          </span>
          <div class="qp-exit-title">Bạn có chắc chắn muốn thoát bài thi ?</div>
        </div>
        <div class="qp-exit-footer">
          <button type="button" class="qp-exit-btn-cancel">Đóng</button>
          <button type="button" class="qp-exit-btn-ok">Xác nhận</button>
        </div>
      </div>
    `;

    const close = () => {
      document.removeEventListener('keydown', onKey);
      overlay.remove();
    };
    const onKey = (ev) => {
      if (ev.key === 'Escape') close();
    };

    overlay.addEventListener('click', (ev) => {
      if (ev.target === overlay) close();
    });
    overlay.querySelector('.qp-exit-btn-cancel').addEventListener('click', () => {
      if (typeof SoundFX !== 'undefined' && SoundFX.click) SoundFX.click();
      close();
    });
    overlay.querySelector('.qp-exit-btn-ok').addEventListener('click', () => {
      close();
      if (typeof onConfirm === 'function') onConfirm();
    });

    document.addEventListener('keydown', onKey);
    document.body.appendChild(overlay);
  }

  document.addEventListener('click', (e) => {
    const exitBtn = e.target && e.target.closest ? e.target.closest('#btn-exit-play') : null;
    if (!exitBtn || !document.body.classList.contains('is-shared-mode')) return;

    e.preventDefault();
    e.stopImmediatePropagation();

    openExitConfirmModal(() => {
      if (typeof SoundFX !== 'undefined' && SoundFX.click) SoundFX.click();
      const launchBtn = document.getElementById('btn-launch-quiz');
      if (launchBtn) {
        const origSfx = SoundFX.click;
        SoundFX.click = () => {};
        try { launchBtn.click(); } finally { SoundFX.click = origSfx; }
      }
    });
  }, true);
  QP.shareLink = {
    openShareModalForExam,
    buildShareUrl
  };
})((window.QuizPop = window.QuizPop || {}));