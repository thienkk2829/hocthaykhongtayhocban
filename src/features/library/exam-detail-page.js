(function (QP) {
  'use strict';

  const { SoundFX } = QP;

  let currentExamId = null;
  let currentTab = 'history'; // 'history' | 'content'
  let searchFilter = '';
    let previousViewId = 'view-home';
  (function injectEdpFilterMobileStyle() {
    if (document.getElementById('qp-edp-filter-mobile-style')) return;
    const st = document.createElement('style');
    st.id = 'qp-edp-filter-mobile-style';
    st.textContent = `
      @media (max-width: 768px) {
        #qp-edp-user-filter-menu {
          left: 0 !important;
          right: auto !important;
          min-width: 190px !important;
          max-width: calc(100vw - 56px) !important;
        }
        #qp-edp-user-filter-menu button {
          overflow: hidden !important;
          text-overflow: ellipsis !important;
        }
      }
    `;
    document.head.appendChild(st);
  })();

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function normalizeText(str) {
    return String(str || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[đĐ]/g, 'd')
      .toLowerCase()
      .trim();
  }

  function formatDateTime(ts) {
    if (!ts) return '—';
    const d = new Date(Number(ts));
    if (isNaN(d.getTime())) return '—';
    const pad = n => String(n).padStart(2, '0');
    return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  function formatDuration(sec) {
    const s = Math.max(0, Math.floor(Number(sec) || 0));
    const m = Math.floor(s / 60);
    const r = s % 60;
    if (m >= 60) {
      const h = Math.floor(m / 60);
      return `${h} giờ ${m % 60} phút`;
    }
    if (m > 0) return `${m} phút ${r} giây`;
    return `${r} giây`;
  }

  function getAllExamsRaw() {
    const store = QP.store || {};
    const st = store.state || {};
    if (typeof store.getExams === 'function') return store.getExams() || [];
    if (typeof store.listExams === 'function') return store.listExams() || [];
    const candidates = [st.exams, st.library, st.sets, st.quizzes, st.decks, st.items];
    for (const arr of candidates) {
      if (Array.isArray(arr) && arr.length > 0) return arr;
    }
    for (const k of Object.keys(st)) {
      const v = st[k];
      if (Array.isArray(v) && v.length > 0 && v[0] && typeof v[0] === 'object' && ('title' in v[0] || 'sections' in v[0] || 'rawText' in v[0])) {
        return v;
      }
    }
    return [];
  }

  function findExamById(id) {
    if (!id) return null;
    const store = QP.store || {};
    let found = null;
    if (typeof store.getExamById === 'function') {
      found = store.getExamById(id);
    }
    if (!found) {
      found = getAllExamsRaw().find(e => e && String(e.id) === String(id)) || null;
    }
    if (!found) {
      try {
        const rawS = sessionStorage.getItem('qp_guest_shared_exam_' + id);
        if (rawS) {
          const d = JSON.parse(rawS);
          if (d && d.r) {
            found = {
              id: String(id),
              title: d.t || 'B\u1ed9 \u0111\u1ec1 chia s\u1ebb',
              rawText: d.r,
              examSettings: d.s || {},
              questionExtras: d.x || {},
              updatedAt: d.updatedAt || Date.now(),
              ownerId: d.ownerId || '',
              ownerDisplayName: d.ownerDisplayName || '',
              isSharedReadOnly: true,
              attempts: Array.isArray(d.attempts) ? d.attempts : []
            };
          }
        }
      } catch (_) {}
    }
    if (found && store && typeof store.mergeSharedAttemptsIntoExam === 'function') {
      store.mergeSharedAttemptsIntoExam(found);
    }
    return found;
  }

  function parseSectionsFromRaw(rawText) {
    const text = String(rawText || '').replace(/\r\n/g, '\n');
    if (!text.trim()) return [];

    const lines = text.split('\n');
    const sections = [];
    let curSec = null;
    let curQ = null;

    const ensureSec = () => {
      if (!curSec) {
        curSec = { title: 'Phần I', questions: [] };
        sections.push(curSec);
      }
    };

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line) continue;

      if (/^Phần\s+(?:[IVXLCDM]+|\d+)/i.test(line)) {
        curSec = { title: line, questions: [] };
        sections.push(curSec);
        curQ = null;
        continue;
      }

      const qMatch = line.match(/^Câu\s+\d+\s*[:\.\)]\s*(.*)$/i);
      if (qMatch) {
        ensureSec();
        curQ = { text: qMatch[1] || line, options: [] };
        curSec.questions.push(curQ);
        continue;
      }

      const optMatch = line.match(/^(\*?)([A-Ha-h])\s*[\.\)]\s*(.+)$/);
      if (optMatch && curQ) {
        curQ.options.push({
          key: optMatch[2].toUpperCase(),
          text: optMatch[3],
          isCorrect: optMatch[1] === '*'
        });
        continue;
      }

      /* qp_edp_order_parse */
      const ansLineMatch = line.match(/^(?:đáp\s*án|dap\s*an|trả\s*lời|tra\s*loi|answer|ans|tl)\s*[:=]\s*(.+)$/i);
      if (curQ && ansLineMatch) {
        const rawAns = ansLineMatch[1].trim();
        if (curQ.options.length >= 2) {
          let parts = rawAns.split(/[\s–—\-→>,;]+/).map(s => s.trim().toUpperCase()).filter(Boolean);
          if (parts.length === 1 && /^[A-Z]{2,}$/.test(parts[0])) parts = parts[0].split('');
          const validKeys = new Set(curQ.options.map(o => o.key));
          if (parts.length >= 1 && parts.every(p => validKeys.has(p))) {
            curQ.orderAnswer = parts;
          }
        } else if (rawAns && rawAns !== '-' && rawAns !== '—') {
          curQ.shortAnswer = rawAns;
        }
        continue;
      }

      if (curQ && curQ.options.length === 0) {
        curQ.text += (curQ.text ? ' ' : '') + line;
      }
    }

    return sections;
  }

  function getExamSections(exam) {
    if (!exam) return [];
    if (Array.isArray(exam.sections) && exam.sections.length > 0) {
      return exam.sections.map((s, idx) => ({
        title: s.title || s.name || `Phần ${idx + 1}`,
        questions: Array.isArray(s.questions)
          ? s.questions.map(q => ({
              text: q.text || q.question || q.prompt || '',
              options: Array.isArray(q.options)
                ? q.options.map((o, oi) => {
                    if (typeof o === 'string') {
                      const isCorrect = Array.isArray(q.correctIndexes)
                        ? q.correctIndexes.includes(oi)
                        : q.correctIndex === oi || q.answer === oi;
                      return { key: String.fromCharCode(65 + oi), text: o, isCorrect };
                    }
                    return {
                      key: o.key || String.fromCharCode(65 + oi),
                      text: o.text || o.label || '',
                      isCorrect: Boolean(o.isCorrect || o.correct)
                    };
                  })
                : []
            }))
          : []
      }));
    }
    return parseSectionsFromRaw(exam.rawText || exam.text || exam.content || '');
  }

  function getExamHistory(exam) {
    if (!exam) return [];
    const direct = exam.history || exam.attempts || exam.results || exam.sessions;
    if (Array.isArray(direct)) return direct;

    const st = (QP.store && QP.store.state) || {};
    const globalHist = st.history || st.attempts || st.results || [];
    if (Array.isArray(globalHist)) {
      return globalHist.filter(h => h && String(h.examId) === String(exam.id));
    }
    return [];
  }

  function getActiveUserName() {
    const u = QP.store && typeof QP.store.getActiveUser === 'function' ? QP.store.getActiveUser() : null;
    if (u) return u.displayName || u.name || u.username || QP.tAddon('you');
    try {
      const gn = String(window.__qpGuestName || sessionStorage.getItem('qp_guest_name') || '').trim();
      if (gn) return gn;
    } catch (_) {}
    return QP.tAddon('you');
  }

  // Gọi chính xác các nút chức năng sẵn có của web từ thẻ đề tương ứng
  function getCardTitleText(card) {
    if (!card) return '';
    const titleEl = card.querySelector('h3, h4, .font-bold, [class*="font-semibold"]');
    if (!titleEl) return '';
    // Bỏ chữ badge "Đang mở" nếu nằm chung trong thẻ tiêu đề
    const clone = titleEl.cloneNode(true);
    clone.querySelectorAll('span').forEach(sp => {
      if (/Đang mở|当前打开|Otevřeno/i.test(sp.textContent || '')) sp.remove();
    });
    return (clone.textContent || '').trim();
  }

  function resolveExamIdFromCard(card) {
    if (!card) return '';

    const activeExams = getAllExamsRaw().filter(e => e && !e.deletedAt && !e.inTrash && !e.trashedAt);
    const idSet = new Set(activeExams.map(e => String(e.id)));

    // 1. Quét mọi thuộc tính data-* trên thẻ và các phần tử con xem có khớp ID đề nào không
    const nodesToScan = [card, ...Array.from(card.querySelectorAll('*'))];
    for (const node of nodesToScan) {
      if (!node.dataset) continue;
      for (const val of Object.values(node.dataset)) {
        if (val && idSet.has(String(val))) return String(val);
      }
    }

    // 2. Lấy phần chữ của thẻ (bỏ toàn bộ chữ trong các nút bấm) rồi so khớp theo tên đề dài nhất trước
    const clone = card.cloneNode(true);
    clone.querySelectorAll('button').forEach(b => b.remove());
    const cardTextNorm = normalizeText(clone.textContent || '');

    if (cardTextNorm) {
      const sortedByLen = [...activeExams].sort((a, b) =>
        normalizeText(b.title || 'Bộ đề chưa đặt tên').length -
        normalizeText(a.title || 'Bộ đề chưa đặt tên').length
      );
      for (const ex of sortedByLen) {
        const tNorm = normalizeText(ex.title || 'Bộ đề chưa đặt tên');
        if (tNorm && cardTextNorm.includes(tNorm)) {
          return String(ex.id);
        }
      }
    }

    // 3. Dự phòng theo thứ tự thẻ trong danh sách cha
    if (card.parentElement) {
      const siblingCards = Array.from(card.parentElement.children).filter(el => {
        const btns = el.querySelectorAll('button');
        return btns.length >= 2 && btns.length <= 6;
      });
      const idx = siblingCards.indexOf(card);
      if (idx >= 0 && activeExams[idx] && activeExams[idx].id) {
        return String(activeExams[idx].id);
      }
    }

    return '';
  }

  function findHomeCard(examId) {
    if (!examId) return null;
    const exam = findExamById(examId);
    const targetTitle = exam ? (exam.title || 'Bộ đề chưa đặt tên').trim() : '';

    for (const vid of ['view-home', 'view-library']) {
      const view = document.getElementById(vid);
      if (!view) continue;

      const byAttr = view.querySelector(`[data-exam-id="${CSS.escape(examId)}"]`) ||
        Array.from(view.querySelectorAll('[data-id], [data-exam]')).find(el => (el.dataset.id || el.dataset.exam) === examId);
      if (byAttr) {
        let node = byAttr;
        while (node && node !== view && node.querySelectorAll('button').length < 2) {
          node = node.parentElement;
        }
        return node && node !== view ? node : byAttr;
      }

      if (targetTitle) {
        const candidates = Array.from(view.querySelectorAll('div, article, li')).filter(el => {
          const btns = el.querySelectorAll('button');
          return btns.length >= 2 && btns.length <= 6 && getCardTitleText(el) === targetTitle;
        });
        if (candidates.length > 0) return candidates[candidates.length - 1];
      }
    }
    return null;
  }

  function triggerExistingAction(examId, action) {
    const card = findHomeCard(examId);

    if (action === 'delete') {
      const store = QP.store || {};
      const trashFn = ['trashExam', 'moveToTrash', 'softDeleteExam', 'deleteExam', 'removeExam']
        .map(k => store[k])
        .find(fn => typeof fn === 'function');

      if (action === 'edit' && typeof QP.openExamInEditor === 'function') {
      QP._returnToDetailFromEditor = examId;
      closeDetailPage(false);
      QP.openExamInEditor(examId);
      return;
    }

    if (card) {
        const delBtn = card.querySelector('[data-action="delete"], [data-action="trash"], .btn-delete-exam, button[title*="Xóa"], button[title*="删除"], button[title*="Smazat"]');
        if (delBtn) {
          closeDetailPage(true);
          delBtn.click();
          return;
        }
      }

      if (trashFn) {
        if (!window.confirm(QP.tAddon('confirm_trash'))) return;
        trashFn.call(store, examId);
        closeDetailPage(true);
        if (QP.home && typeof QP.home.render === 'function') QP.home.render();
        if (QP.library && typeof QP.library.render === 'function') QP.library.render();
        return;
      }
    }

    if (action === 'edit' && typeof QP.openExamInEditor === 'function') {
      QP._returnToDetailFromEditor = examId;
      closeDetailPage(false);
      QP.openExamInEditor(examId);
      return;
    }

    if (card) {
      const buttons = Array.from(card.querySelectorAll('button'));
      const selectorMap = {
        play:     '[data-action="play"], .btn-play-exam, button[class*="btn-kahoot-primary"]',
        edit:     '[data-action="edit"], .btn-edit-exam',
        share:    '[data-action="share"], .btn-share-exam, button[title*="Chia sẻ"], button[title*="分享"], button[title*="Sdílet"]',
        settings: '[data-action="settings"], .btn-settings-exam, button[title*="Cài đặt"], button[title*="设置"], button[title*="Nastavení"]',
        detail:   '[data-action="detail"], [data-action="stats"], .btn-detail-exam, button[title*="Chi tiết"], button[title*="详情"], button[title*="Detail"]'
      };

      let btn = card.querySelector(selectorMap[action]);

      // Nếu là nút Cài đặt: ưu tiên mở trực tiếp API cài đặt nếu có, hoặc dò đúng nút bánh răng (loại trừ nút Chia sẻ)
      if (action === 'settings' && QP.examSettings) {
        const openFn = QP.examSettings.open || QP.examSettings.openModal || QP.examSettings.show;
        if (typeof openFn === 'function') {
          openFn.call(QP.examSettings, examId);
          return;
        }
      }

      if (!btn && action === 'settings') {
        const isShareBtn = (b) => {
          const meta = `${b.getAttribute('title') || ''} ${b.getAttribute('aria-label') || ''} ${b.dataset.action || ''} ${b.className || ''}`.toLowerCase();
          if (/share|chia sẻ|分享|sdílet/.test(meta)) return true;
          const svg = b.querySelector('svg');
          return svg ? svg.querySelectorAll('circle').length >= 3 : false;
        };

        btn = buttons.find(b => {
          if (isShareBtn(b)) return false;
          const meta = `${b.getAttribute('title') || ''} ${b.getAttribute('aria-label') || ''} ${b.dataset.action || ''} ${b.className || ''}`.toLowerCase();
          if (/setting|config|gear|option|cài đặt|cấu hình|tùy chọn|设置|nastaven/.test(meta)) return true;
          const svg = b.querySelector('svg');
          if (!svg) return false;
          return svg.querySelectorAll('circle').length === 1 && /<path/i.test(svg.innerHTML || '');
        });
      }

      // Dự phòng theo vị trí từ phải sang trái trên thẻ Home: [..., Chi tiết, Chia sẻ, Cài đặt, Soạn, Luyện đề]
      if (!btn && buttons.length >= 5) {
        const fromRightMap = { play: 1, edit: 2, settings: 3, share: 4, detail: 5 };
        if (action in fromRightMap) btn = buttons[buttons.length - fromRightMap[action]];
      }

      if (btn) {
        if (action === 'play') QP._returnToDetailExamId = examId;
        if (action === 'play' || action === 'edit') {
          closeDetailPage(false);
        }
        btn.click();
        return;
      }
    }

    // Dự phòng gọi API nội bộ nếu có
    if (QP.store && typeof QP.store.setActiveExam === 'function') {
      QP.store.setActiveExam(examId);
    }
    if (action === 'play') {
      QP._returnToDetailExamId = examId;
      const lib = (QP.store && QP.store.state && Array.isArray(QP.store.state.library)) ? QP.store.state.library : [];
      const entry = lib.find(item => String(item.id) === String(examId));
      closeDetailPage(false);
      if (entry && QP.store && typeof QP.store.loadExamIntoWorkspace === 'function') {
        QP.store.loadExamIntoWorkspace(entry, true, true);
      }
      const navLobby = document.querySelector('.nav-tab[data-view="lobby"]');
      if (navLobby) navLobby.click();
      const launchBtn = document.getElementById('btn-launch-quiz');
      if (launchBtn) {
        setTimeout(() => { launchBtn.click(); }, 60);
      }
      return;
    }
    if (action === 'play' && QP.play && typeof QP.play.openLobby === 'function') {
      closeDetailPage(false);
      QP.play.openLobby(examId);
    } else if (action === 'edit') {
      const lib = (QP.store && QP.store.state && Array.isArray(QP.store.state.library)) ? QP.store.state.library : [];
      const entry = lib.find(item => String(item.id) === String(examId));
      closeDetailPage(false);
      if (entry && QP.store && typeof QP.store.loadExamIntoWorkspace === 'function') {
        QP.store.loadExamIntoWorkspace(entry, true, true);
        const st = QP.store.state;
        const domEl = QP.dom && QP.dom.el;
        if (domEl && domEl.examTitleInput) domEl.examTitleInput.value = st.examTitle || '';
        if (domEl && domEl.editorTextarea) domEl.editorTextarea.value = st.rawText || '';
        if (QP.editor) {
          if (typeof QP.editor.syncEditorBackdrop === 'function') QP.editor.syncEditorBackdrop();
          if (typeof QP.editor.updateParsedPreview === 'function') QP.editor.updateParsedPreview(true);
          if (typeof QP.editor.setEditorSubView === 'function') QP.editor.setEditorSubView('split');
        }
      }
      const backToEditorBtn = document.getElementById('btn-back-to-editor');
      if (backToEditorBtn) {
        backToEditorBtn.click();
      } else {
        window.location.hash = '#editor';
      }
      return;
    } else if (false) {
      closeDetailPage(false);
      QP.editor.openExam(examId);
    } else if (action === 'share' && QP.share && typeof QP.share.open === 'function') {
      QP.share.open(examId);
    }
  }

  function ensureDetailView() {
    let view = document.getElementById('view-exam-detail');
    if (view) return view;

    const homeView = document.getElementById('view-home');
    const host = (homeView && homeView.parentElement) || document.querySelector('main') || document.body;

    view = document.createElement('section');
    view.id = 'view-exam-detail';
    view.className = 'hidden qp-edp-view';
    host.appendChild(view);

    // Tự ẩn trang tổng quan nếu người dùng chuyển sang view khác từ sidebar
    const siblingViews = Array.from(host.children).filter(el => el.id && el.id.startsWith('view-') && el.id !== 'view-exam-detail');
    siblingViews.forEach(sv => {
      const obs = new MutationObserver(() => {
        if (!sv.classList.contains('hidden') && !view.classList.contains('hidden')) {
          view.classList.add('hidden');
        }
      });
      obs.observe(sv, { attributes: true, attributeFilter: ['class'] });
    });

    return view;
  }

  function closeDetailPage(restorePrevious = true) {
    const view = document.getElementById('view-exam-detail');
    if (view) view.classList.add('hidden');

    if (restorePrevious) {
      const target = document.getElementById(previousViewId) || document.getElementById('view-home');
      if (target) target.classList.remove('hidden');
    }
  }

  function renderRightPanel(exam, sections, history) {
    const qNorm = normalizeText(searchFilter);

    if (currentTab === 'settings') {
      return `<div id="edp-settings-mount" class="space-y-4"></div>`;
    }

    if (currentTab === 'content') {
      const totalQ = sections.reduce((sum, s) => sum + s.questions.length, 0);
      const filteredSections = sections
        .map(s => ({
          title: s.title,
          questions: qNorm
            ? s.questions.filter(q =>
                normalizeText(q.text).includes(qNorm) ||
                q.options.some(o => normalizeText(o.text).includes(qNorm))
              )
            : s.questions
        }))
        .filter(s => !qNorm || s.questions.length > 0 || normalizeText(s.title).includes(qNorm));

      if (totalQ === 0) {
        return `
          <div class="qp-edp-empty">
            <p>${QP.tAddon('no_questions')}</p>
            <button type="button" class="btn-kahoot-primary h-9 px-4 rounded-xl text-xs font-bold mt-2" data-edp-act="edit">${QP.tAddon('compose_now')}</button>
          </div>`;
      }

      if (filteredSections.length === 0) {
        return `<div class="qp-edp-empty">${QP.tAddon('no_q_match', { q: escapeHtml(searchFilter) })}</div>`;
      }

      let qCounter = 0;
      return `
        <div class="qp-edp-content-list">
          ${filteredSections.map(sec => `
            <div class="qp-edp-sec-block">
              <div class="qp-edp-sec-head">
                <span>${escapeHtml(sec.title)}</span>
                <span class="qp-edp-pill">${QP.tAddon('q_pill', { n: sec.questions.length })}</span>
              </div>
              <div class="qp-edp-q-list">
                ${sec.questions.map(q => {
                  qCounter++;
                  let qDisplay = String(q.text || '');
                  let shortAnsText = '';
                  const ansMatch = qDisplay.match(/\s*(?:Đáp án|Đáp số|Answer|Ans|Key)\s*[:：]\s*(.+)$/i);
                  if (ansMatch) {
                    qDisplay = qDisplay.slice(0, ansMatch.index).trim();
                    shortAnsText = ansMatch[1].trim();
                  }
                  return `
                    <div class="qp-edp-q-card">
                      <div class="qp-edp-q-title">
                        <span class="qp-edp-q-num">${QP.tAddon('q_num', { n: qCounter })}</span>
                        <span>${escapeHtml(qDisplay)}</span>
                      </div>
                      ${shortAnsText ? `
                        <div style="margin-top:8px;display:inline-flex;align-items:center;gap:6px;padding:6px 12px;border-radius:10px;background:#ECFDF5;border:1px solid #A7F3D0;color:#065F46;font-size:13px;font-weight:700;">
                          <span style="color:#059669;">✓ Đáp án:</span>
                          <span>${escapeHtml(shortAnsText)}</span>
                        </div>` : ''}
                      ${q.options.length > 0 ? `
                        <div class="qp-edp-opt-grid">
                          ${q.options.map(o => {
                            const ordIdx = Array.isArray(q.orderAnswer) ? q.orderAnswer.indexOf(o.key) : -1;
                            return `
                            <div class="qp-edp-opt ${o.isCorrect || ordIdx >= 0 ? 'is-correct' : ''}">
                              ${ordIdx >= 0 ? `<span class="inline-flex items-center justify-center w-5 h-5 rounded-full bg-indigo-600 text-white text-[11px] font-black shrink-0">${ordIdx + 1}</span>` : ''}
                              <span class="qp-edp-opt-key">${escapeHtml(o.key)}</span>
                              <span class="truncate">${escapeHtml(o.text)}</span>
                            </div>`;
                          }).join('')}
                        </div>
                        ${Array.isArray(q.orderAnswer) && q.orderAnswer.length > 0 ? `
                        <div class="mt-2 text-xs font-bold text-indigo-700 bg-indigo-50 border border-indigo-200 rounded-lg px-2.5 py-1.5 inline-flex items-center gap-1.5">
                          <span>Thứ tự đúng:</span>
                          <span class="text-pink-600">${escapeHtml(q.orderAnswer.join(' → '))}</span>
                        </div>` : ''}` : (q.shortAnswer ? `
                        <div class="mt-1 text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-2.5 py-1.5 inline-flex items-center gap-1.5">
                          <span>Đáp án:</span>
                          <span>${escapeHtml(q.shortAnswer)}</span>
                        </div>` : '')}
                    </div>`;
                }).join('')}
              </div>
            </div>
          `).join('')}
        </div>`;
    }

    // Tab mặc định: Lịch sử làm bài (giống khung Danh sách đã thi của ảnh mẫu)
        /* qp_edp_progress_stats */
    if (!window.__qpEdpUserFilterBound) {
      window.__qpEdpUserFilterBound = true;
      document.addEventListener('click', (e) => {
        const trigger = e.target && e.target.closest('#qp-edp-user-filter-btn');
        const menu = document.getElementById('qp-edp-user-filter-menu');
        if (trigger && menu) {
          e.stopPropagation();
          menu.style.display = (menu.style.display === 'block') ? 'none' : 'block';
          return;
        }
        const opt = e.target && e.target.closest('[data-edp-user-opt]');
        if (opt) {
          window.__qpEdpSelectedUser = opt.getAttribute('data-edp-user-opt') || '__ALL__';
          if (typeof renderDetailView === 'function') renderDetailView();
          return;
        }
        if (menu && menu.style.display === 'block') {
          menu.style.display = 'none';
        }
      });
    }

    const getAttemptPlayerName = (h) => String((h && (h.playerName || h.guestName)) || getActiveUserName() || 'Khách').trim();
    const sortedAll = [...history].sort((a, b) => (b.completedAt || b.finishedAt || b.createdAt || b.date || 0) - (a.completedAt || a.finishedAt || a.createdAt || a.date || 0));

    const playerCounts = new Map();
    sortedAll.forEach((h) => {
      const pName = getAttemptPlayerName(h);
      playerCounts.set(pName, (playerCounts.get(pName) || 0) + 1);
    });
    const uniquePlayers = Array.from(playerCounts.keys());

    let selectedUser = window.__qpEdpSelectedUser || '__ALL__';
    if (selectedUser !== '__ALL__' && !playerCounts.has(selectedUser)) {
      selectedUser = '__ALL__';
      window.__qpEdpSelectedUser = '__ALL__';
    }

    const sorted = (selectedUser === '__ALL__')
      ? sortedAll
      : sortedAll.filter((h) => getAttemptPlayerName(h) === selectedUser);

    const buildProgressSummaryHtml = (list) => {
      if (!Array.isArray(list) || list.length === 0) return '';
      const chrono = [...list].sort((a, b) => (a.completedAt || a.finishedAt || a.createdAt || a.date || 0) - (b.completedAt || b.finishedAt || b.createdAt || b.date || 0));
      const count = chrono.length;
      const getAcc = (x) => {
        if (typeof x.accuracy === 'number') return Math.round(x.accuracy);
        const tot = Number(x.total || x.totalQuestions || 0);
        const cor = Number(x.correct || x.correctCount || 0);
        return tot > 0 ? Math.round((cor / tot) * 100) : 0;
      };
      const accs = chrono.map(getAcc);
      const best = Math.max(...accs);
      const avg = Math.round(accs.reduce((s, v) => s + v, 0) / count);
      const latest = accs[count - 1];
      const diff = count > 1 ? (latest - accs[0]) : 0;
      const trendText = count === 1 ? 'Lượt đầu tiên' : (diff > 0 ? `+${diff}%` : diff < 0 ? `${diff}%` : 'Ổn định (0%)');
      const trendColor = diff > 0 ? '#16A34A' : diff < 0 ? '#E11D48' : '#7A4E61';

      const W = 560, H = 140, padX = 32, padY = 20;
      const innerW = W - padX * 2, innerH = H - padY * 2;
      const pts = chrono.map((item, i) => {
        const x = count === 1 ? (W / 2) : (padX + (i / (count - 1)) * innerW);
        const acc = accs[i];
        const y = padY + innerH - (acc / 100) * innerH;
        return { x: Math.round(x), y: Math.round(y), acc, label: `Lần ${i + 1}` };
      });
      const polyPoints = pts.map(p => `${p.x},${p.y}`).join(' ');
      const dotsSvg = pts.map(p => `
        <g>
          <circle cx="${p.x}" cy="${p.y}" r="5" fill="#E11D74" stroke="#FFFFFF" stroke-width="2"></circle>
          <text x="${p.x}" y="${Math.max(12, p.y - 10)}" text-anchor="middle" font-size="11" font-weight="700" fill="#9D174D">${p.acc}%</text>
          <text x="${p.x}" y="${H - 4}" text-anchor="middle" font-size="10" font-weight="600" fill="#8A6B80">${p.label}</text>
        </g>`).join('');

      const selectedLabelName = selectedUser === '__ALL__' ? 'Tất cả' : selectedUser;
      const selectedLabelCount = selectedUser === '__ALL__' ? `(${uniquePlayers.length} người)` : `(${playerCounts.get(selectedUser) || 0} lượt)`;
      const userFilterHtml = uniquePlayers.length >= 2 ? `
        <div style="position:relative;display:inline-block;">
          <button type="button" id="qp-edp-user-filter-btn" title="${escapeHtml(selectedLabelName)} ${selectedLabelCount}" style="display:inline-flex;align-items:center;gap:4px;max-width:210px;padding:5px 10px;border-radius:12px;border:1px solid #F5DCE7;background:#FFF9FB;color:#3A2436;font-size:12px;font-weight:700;cursor:pointer;">
            <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0;">${escapeHtml(selectedLabelName)}</span>
            <span style="flex-shrink:0;white-space:nowrap;">${selectedLabelCount}</span>
            <svg style="flex-shrink:0;margin-left:2px;" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>
          </button>
          <div id="qp-edp-user-filter-menu" style="display:none;position:absolute;right:0;top:calc(100% + 4px);min-width:220px;max-width:320px;background:#FFFFFF;border:1px solid #F5DCE7;border-radius:12px;box-shadow:0 10px 25px rgba(58,36,54,0.12);padding:4px;z-index:50;">
            <button type="button" data-edp-user-opt="__ALL__" style="width:100%;text-align:left;padding:7px 10px;border:none;border-radius:8px;font-size:12px;font-weight:${selectedUser === '__ALL__' ? '800' : '600'};background:${selectedUser === '__ALL__' ? '#FDF2F8' : 'transparent'};color:${selectedUser === '__ALL__' ? '#BE123C' : '#3A2436'};cursor:pointer;white-space:nowrap;">
              Tất cả (${uniquePlayers.length} người)
            </button>
            ${uniquePlayers.map(p => `
              <button type="button" data-edp-user-opt="${escapeHtml(p)}" style="width:100%;text-align:left;padding:7px 10px;border:none;border-radius:8px;font-size:12px;font-weight:${selectedUser === p ? '800' : '600'};background:${selectedUser === p ? '#FDF2F8' : 'transparent'};color:${selectedUser === p ? '#BE123C' : '#3A2436'};cursor:pointer;white-space:nowrap;">
                ${escapeHtml(p)} (${playerCounts.get(p)} lượt)
              </button>
            `).join('')}
          </div>
        </div>
      ` : '';
      return `
        <div class="mb-5 space-y-3">
          <div class="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div class="rounded-2xl border border-[#F5DCE7] bg-[#FFF9FB] p-3">
              <div class="text-[11px] font-semibold text-[#8A6B80]">Tổng lượt làm</div>
              <div class="text-xl font-black text-[#3A2436] mt-0.5">${count} lần</div>
            </div>
            <div class="rounded-2xl border border-[#F5DCE7] bg-[#FFF9FB] p-3">
              <div class="text-[11px] font-semibold text-[#8A6B80]">Cao nhất</div>
              <div class="text-xl font-black text-[#E11D74] mt-0.5">${best}%</div>
            </div>
            <div class="rounded-2xl border border-[#F5DCE7] bg-[#FFF9FB] p-3">
              <div class="text-[11px] font-semibold text-[#8A6B80]">Trung bình</div>
              <div class="text-xl font-black text-[#3A2436] mt-0.5">${avg}%</div>
            </div>
            <div class="rounded-2xl border border-[#F5DCE7] bg-[#FFF9FB] p-3">
              <div class="text-[11px] font-semibold text-[#8A6B80]">Tiến bộ</div>
              <div class="text-sm font-extrabold mt-1.5" style="color:${trendColor};">${trendText}</div>
            </div>
          </div>
          <div class="rounded-2xl border border-[#F5DCE7] bg-white p-3.5" style="padding:14px;overflow:hidden;">
            <div class="flex items-center justify-between gap-2 flex-wrap mb-2">
              <div class="text-xs font-bold text-[#3A2436]">Biểu đồ tiến bộ theo từng lượt làm${selectedUser !== '__ALL__' ? ` • ${escapeHtml(selectedUser)}` : ''}</div>
              ${userFilterHtml}
            </div>
            <svg viewBox="0 0 ${W} ${H}" class="w-full h-36 overflow-visible">
              <line x1="${padX}" y1="${padY}" x2="${W - padX}" y2="${padY}" stroke="#F5DCE7" stroke-dasharray="4 4"/>
              <line x1="${padX}" y1="${padY + innerH / 2}" x2="${W - padX}" y2="${padY + innerH / 2}" stroke="#F5DCE7" stroke-dasharray="4 4"/>
              <line x1="${padX}" y1="${padY + innerH}" x2="${W - padX}" y2="${padY + innerH}" stroke="#F5DCE7"/>
              ${count > 1 ? `<polyline fill="none" stroke="#E11D74" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" points="${polyPoints}"/>` : ''}
              ${dotsSvg}
            </svg>
          </div>
        </div>
      `;
    };

    const filtered = qNorm
      ? sorted.filter((h, idx) => {
          const text = `lan ${sorted.length - idx} ${formatDateTime(h.completedAt || h.finishedAt || h.createdAt || h.date)} ${h.score ?? ''} ${h.playerName || h.guestName || getActiveUserName()} ${h.isGuest ? 'khach' : ''}`;
          return normalizeText(text).includes(qNorm);
        })
      : sorted;

    if (sortedAll.length === 0) {
      return `
        <div class="qp-edp-empty">
          <div class="qp-edp-empty-icon">
            <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#C93B76" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><polygon points="6 4 20 12 6 20 6 4"/></svg>
          </div>
          <div class="font-bold text-sm text-[#3A2436]">${QP.tAddon('no_attempts_title')}</div>
          <div class="text-xs text-[#8A6B80] mt-1">${QP.tAddon('no_attempts_desc')}</div>
          <button type="button" class="btn-kahoot-primary h-9 px-5 rounded-xl text-xs font-bold mt-3" data-edp-act="play">${QP.tAddon('play_now')}</button>
        </div>`;
    }
    const userName = getActiveUserName();
    const initials = userName.slice(0, 2).toUpperCase();

    return `${buildProgressSummaryHtml(sorted)}<div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
        ${filtered.map((h, i) => {
          const total = Number(h.total || h.totalQuestions || 0);
          const correct = Number(h.correct ?? h.correctCount ?? 0);
          const acc = typeof h.accuracy === 'number'
            ? Math.round(h.accuracy)
            : (total > 0 ? Math.round((correct / total) * 100) : 0);
          const dur = h.durationSec ?? h.duration ?? h.elapsedSec ?? 0;
          const ts = h.completedAt || h.finishedAt || h.createdAt || h.date || 0;
          const attemptNo = sorted.length - sorted.indexOf(h);
          const attName = String(h.playerName || h.guestName || userName || 'Kh\u00e1ch').trim();
          const attParts = attName.split(/\s+/).filter(Boolean);
          const attInitials = attParts.length >= 2
            ? (attParts[0][0] + attParts[attParts.length - 1][0]).toUpperCase()
            : attName.slice(0, 2).toUpperCase();
          const guestBadge = h.isGuest
            ? '<span class="ml-1 inline-block px-1.5 py-0.5 rounded-md text-[10px] font-bold bg-[#FCE7F3] text-[#BE185D] align-middle">Kh\u00e1ch</span>'
            : '';

          return `
            <div class="qp-edp-attempt-card">
              <div class="flex items-center justify-between gap-2">
                <div class="flex items-center gap-2.5 min-w-0">
                  <div class="qp-edp-avatar">${escapeHtml(attInitials)}</div>
                  <div class="min-w-0">
                    <div class="font-bold text-xs text-[#3A2436] truncate">${escapeHtml(attName)}${guestBadge} &bull; ${QP.tAddon('attempt_n', { n: attemptNo })}</div>
                    <div class="text-[11px] font-semibold ${acc >= 80 ? 'text-emerald-600' : acc >= 50 ? 'text-amber-600' : 'text-[#C93B76]'}">
                      ${total > 0 ? QP.tAddon('correct_acc', { c: correct, t: total, acc }) : QP.tAddon('acc_only', { acc })}
                    </div>
                  </div>
                </div>
                ${typeof h.score === 'number' ? `<span class="qp-edp-score-badge">${QP.tAddon('score_unit', { n: h.score })}</span>` : ''}
              </div>
              <div class="qp-edp-attempt-meta" style="display:flex;width:100%;align-items:center;justify-content:space-between;gap:12px;">
                <span>${QP.tAddon('duration_label')}</span>
                <strong class="text-[#3A2436]">${dur ? formatDuration(dur) : '—'}</strong>
              </div>
              <div class="qp-edp-attempt-meta" style="display:flex;width:100%;align-items:center;justify-content:space-between;gap:12px;">
                <span style="white-space:nowrap;flex-shrink:0;">${QP.tAddon('timestamp_label')}</span>
                <strong style="font-weight:500;margin-left:auto;text-align:right;white-space:nowrap;flex:0 0 auto;">${formatDateTime(ts)}</strong>
              </div>
            </div>`;
        }).join('')}
      </div>`;
  }

  function renderDetailView() {
    const view = ensureDetailView();
    const exam = findExamById(currentExamId);
    if (!exam) {
      if (document.body && document.body.dataset && document.body.dataset.page === 'exam') {
        return;
      }
      closeDetailPage(true);
      return;
    }

    const sections = getExamSections(exam);
    const totalQ = sections.reduce((sum, s) => sum + s.questions.length, 0) || exam.questionCount || 0;
    const secCount = sections.length || exam.sectionCount || 0;
    const history = getExamHistory(exam);
    const userName = getActiveUserName();
    const updatedTs = exam.updatedAt || exam.createdAt || exam.lastOpenedAt || 0;
    const ownerLabel = exam.ownerDisplayName || userName;
    const _activeU = (QP.store && typeof QP.store.getActiveUser === 'function') ? QP.store.getActiveUser() : null;
    const _normName = (s) => String(s || '').trim().toLowerCase();
    let isOwner = false;
    if (_activeU && !exam.isSharedReadOnly) {
      if (exam.ownerId) {
        isOwner = String(exam.ownerId) === String(_activeU.id);
      } else if (exam.ownerDisplayName) {
        const oName = _normName(exam.ownerDisplayName);
        isOwner = (oName === _normName(_activeU.displayName) || oName === _normName(_activeU.username));
      } else {
        const lib = (QP.store && QP.store.state && Array.isArray(QP.store.state.library)) ? QP.store.state.library : [];
        isOwner = lib.some(x => String(x.id) === String(exam.id));
      }
    }
    if (!isOwner && currentTab === 'settings') currentTab = 'history';
    const guestAttempts = history.filter(h => h && h.isGuest);
    const guestNames = Array.from(new Set(guestAttempts.map(h => String(h.playerName || h.guestName || 'Kh\u00e1ch').trim()).filter(Boolean)));
    const guestInfoMetaHtml = guestAttempts.length > 0
      ? `<div class="qp-edp-meta-row" data-qp-tag="qp_guest_info_meta">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>
          <span>Kh\u00e1ch l\u00e0m b\u00e0i: <strong>${guestNames.length}</strong> (${escapeHtml(guestNames.slice(0, 4).join(', '))}${guestNames.length > 4 ? ', ...' : ''}) &bull; ${guestAttempts.length} l\u01b0\u1ee3t</span>
        </div>`
      : '';
    if (!exam.__qpRemoteSynced && QP.store && typeof QP.store.syncSharedAttemptsFromRemote === 'function') {
      exam.__qpRemoteSynced = true;
      QP.store.syncSharedAttemptsFromRemote(exam).then((changed) => {
        if (changed && String(currentExamId) === String(exam.id)) renderDetailView();
      }).catch(() => {});
    }

    view.innerHTML = `
      <div class="qp-edp-shell" data-is-owner="${isOwner ? '1' : '0'}"><style>.qp-edp-shell[data-is-owner="0"] [data-edp-act="edit"], .qp-edp-shell[data-is-owner="0"] [data-edp-act="delete"], .qp-edp-shell[data-is-owner="0"] [data-edp-tab="settings"] { display: none !important; } .qp-edp-left-card { align-self: start !important; height: fit-content !important; } .qp-edp-right-head { display: none !important; } .qp-edp-share-btn { margin-top: 10px !important; } .qp-edp-attempt-meta { display: flex !important; width: 100% !important; align-items: center !important; justify-content: space-between !important; gap: 12px !important; } .qp-edp-attempt-meta > span:first-child { white-space: nowrap !important; flex-shrink: 0 !important; } .qp-edp-attempt-meta > span:last-child, .qp-edp-attempt-meta > strong:last-child { margin-left: auto !important; text-align: right !important; white-space: nowrap !important; }</style>
        <!-- Thanh trên cùng -->
        <div class="qp-edp-topbar">
          <button type="button" id="btn-edp-back" class="qp-edp-back-btn">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 18 9 12 15 6"/></svg>
            <span>${QP.tAddon('back')}</span>
          </button>
          <div class="flex items-center gap-2">
            <button type="button" class="qp-edp-top-btn" data-edp-act="edit">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 1 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg>
              <span>${QP.tAddon('edit')}</span>
            </button>
            <button type="button" class="btn-kahoot-primary h-9 px-4 rounded-xl text-xs font-bold inline-flex items-center gap-1.5" data-edp-act="play">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor"><polygon points="6 4 20 12 6 20 6 4"/></svg>
              <span>${QP.tAddon('play_exam')}</span>
            </button>
          </div>
        </div>

        <!-- Bố cục 2 cột giống ảnh mẫu -->
        <div class="qp-edp-grid">
          <!-- Cột trái -->
          <aside class="qp-edp-left-card">
            <div class="flex items-start gap-2.5">
              <div class="qp-edp-doc-icon">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#C93B76" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>
              </div>
              <div class="min-w-0 flex-1">
                <h1 class="qp-edp-title">${escapeHtml(exam.title || 'Bộ đề chưa đặt tên')}</h1>
              </div>
            </div>

            <div class="qp-edp-meta-list">
              <div class="qp-edp-meta-row">
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>
                <span>${formatDateTime(updatedTs)} • ${escapeHtml(ownerLabel)}</span>
              </div>
              <div class="qp-edp-meta-row">
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>
                <span>${QP.tAddon('sec_q_att_meta', { sec: secCount, q: totalQ, att: history.length })}</span>
              </div>
              ${guestInfoMetaHtml}
            </div>

            <div class="mt-3">
              <button type="button" class="qp-edp-share-btn" data-edp-act="share">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.59" y1="13.51" x2="15.42" y2="17.49"/><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"/></svg>
                <span>${QP.tAddon('share')}</span>
              </button>
            </div>

            <div class="qp-edp-divider"></div>

            <nav class="qp-edp-menu">
              <button type="button" class="qp-edp-menu-item ${currentTab === 'settings' ? 'is-active' : ''}" data-edp-tab="settings">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.604.852.997 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>
                <span>${QP.tAddon('settings_title')}</span>
              </button>
              <button type="button" class="qp-edp-menu-item ${currentTab === 'history' ? 'is-active' : ''}" data-edp-tab="history">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/></svg>
                <span>${QP.tAddon('stats_history')}</span>
              </button>
              <button type="button" class="qp-edp-menu-item ${currentTab === 'content' ? 'is-active' : ''}" data-edp-tab="content">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/></svg>
                <span>${QP.tAddon('exam_detail')}</span>
              </button>
            </nav>

            <div class="qp-edp-divider"></div>

            <button type="button" class="qp-edp-menu-item is-danger" data-edp-act="delete">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/></svg>
              <span>${QP.tAddon('delete_btn')}</span>
            </button>
          </aside>

          <!-- Cột phải -->
          <div class="qp-edp-right-card">
            <div class="qp-edp-right-head">
              <div class="qp-edp-tabs">
                <button type="button" class="qp-edp-tab ${currentTab === 'history' ? 'is-active' : ''}" data-edp-tab="history">
                  ${QP.tAddon('tab_history', { n: history.length })}
                </button>
                <button type="button" class="qp-edp-tab ${currentTab === 'content' ? 'is-active' : ''}" data-edp-tab="content">
                  ${QP.tAddon('tab_content', { n: totalQ })}
                </button>
                <button type="button" class="qp-edp-tab ${currentTab === 'settings' ? 'is-active' : ''}" data-edp-tab="settings">
                  ${QP.tAddon('settings_title')}
                </button>
              </div>
              <div class="qp-edp-filter-box ${currentTab === 'settings' ? 'hidden' : ''}">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#8A6B80" stroke-width="2.1" stroke-linecap="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
                <input id="edp-right-search" type="text" value="${escapeHtml(searchFilter)}" placeholder="${currentTab === 'history' ? QP.tAddon('filter_history') : QP.tAddon('filter_questions')}" />
              </div>
            </div>
            <div id="edp-right-body" class="qp-edp-right-body">
              ${renderRightPanel(exam, sections, history)}
            </div>
          </div>
        </div>
      </div>
    `;

    view.querySelector('#btn-edp-back').addEventListener('click', () => {
      if (SoundFX && SoundFX.click) SoundFX.click();
      closeDetailPage(true);
    });

    view.querySelectorAll('[data-edp-act]').forEach(btn => {
      btn.addEventListener('click', () => {
        if (SoundFX && SoundFX.click) SoundFX.click();
        triggerExistingAction(exam.id, btn.dataset.edpAct);
      });
    });

    view.querySelectorAll('[data-edp-tab]').forEach(btn => {
      btn.addEventListener('click', () => {
        if (SoundFX && SoundFX.click) SoundFX.click();
        currentTab = btn.dataset.edpTab;
        searchFilter = '';
        renderDetailView();
      });
    });

    if (currentTab === 'settings') {
      const mount = view.querySelector('#edp-settings-mount');
      if (mount && QP.examSettings && typeof QP.examSettings.renderExamSettingsInto === 'function') {
        if (QP.store && typeof QP.store.setActiveExam === 'function') {
          try { QP.store.setActiveExam(exam.id); } catch {}
        }
        QP.examSettings.renderExamSettingsInto(mount);
      }
    }

    view.querySelectorAll('[data-edp-act="share"], #edp-btn-share, .qp-edp-share-btn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (QP.SoundFX && QP.SoundFX.click) QP.SoundFX.click();
        triggerExamShare(exam);
      });
    });

    const filterInput = view.querySelector('#edp-right-search');
    if (filterInput) {
      filterInput.addEventListener('input', () => {
        searchFilter = filterInput.value;
        const body = view.querySelector('#edp-right-body');
        if (body) body.innerHTML = renderRightPanel(exam, sections, history);
      });
    }
  }

  function openDetailPage(examId) {
    if (examId) window.dispatchEvent(new CustomEvent('qp:exam-detail-opened', { detail: { examId: examId } }));
    if (!examId) return;
    const view = ensureDetailView();

    // Lưu view đang mở để nút Quay lại trả về đúng chỗ
    const host = view.parentElement;
    if (host) {
      const visibleSibling = Array.from(host.children).find(el => el.id && el.id.startsWith('view-') && el.id !== 'view-exam-detail' && !el.classList.contains('hidden'));
      if (visibleSibling) previousViewId = visibleSibling.id;

      Array.from(host.children).forEach(el => {
        if (el.id && el.id.startsWith('view-') && el.id !== 'view-exam-detail') {
          el.classList.add('hidden');
        }
      });
    }

    /* qp_redirect_to_exam_html */
    if (examId && document.body && document.body.dataset && document.body.dataset.page !== 'exam') {
      const fromUrl = window.location.pathname + window.location.search;
      window.location.href = `/exam.html?id=${encodeURIComponent(examId)}&from=${encodeURIComponent(fromUrl)}`;
      return;
    }
    currentExamId = examId;
    currentTab = 'history';
    searchFilter = '';
    view.classList.remove('hidden');
    renderDetailView();
    window.scrollTo({ top: 0, behavior: 'instant' });
  }

  // Bắt sự kiện bấm vào phần thân thẻ bộ đề (không bấm vào nút) ở Trang chủ & Kho đề
  function findExamCardFromTarget(target, container) {
    let el = target;
    while (el && el !== container && el !== document.body) {
      const btns = el.querySelectorAll('button');
      // Thẻ bộ đề luôn có cụm nút hành động (từ 2 đến 6 nút) và không phải là lưới chứa nhiều thẻ
      if (btns.length >= 2 && btns.length <= 6) {
        const hasActionText = Array.from(btns).some(b => /Luyện đề|Soạn|Luyện|Sửa|练习|编辑|Procvičit|Upravit/i.test(b.textContent || ''));
        if (hasActionText) return el;
      }
      el = el.parentElement;
    }
    return null;
  }

  function bindCardBodyClicks() {
    ['view-home', 'view-library'].forEach(vid => {
      const container = document.getElementById(vid);
      if (!container || container.dataset.edpCardClickBound === '1') return;
      container.dataset.edpCardClickBound = '1';

      container.addEventListener('click', (e) => {
        if (e.target.closest('button, a, input, select, textarea')) return;

        const card = findExamCardFromTarget(e.target, container);
        if (!card) return;

        const examId = resolveExamIdFromCard(card);
        if (!examId) return;

        if (SoundFX && SoundFX.click) SoundFX.click();
        openDetailPage(examId);
      }, true);

      // Hiện con trỏ bàn tay khi rê chuột vào vùng trống của thẻ bộ đề
      container.addEventListener('mousemove', (e) => {
        if (e.target.closest('button, a, input, select, textarea')) return;
        const card = findExamCardFromTarget(e.target, container);
        if (card && card.style.cursor !== 'pointer') {
          card.style.cursor = 'pointer';
        }
      });
    });
  }

  function stripActiveExamHighlight() {
    ['view-home', 'view-library'].forEach(vid => {
      const container = document.getElementById(vid);
      if (!container) return;

      // Gắn class hover viền hồng đồng bộ cho tất cả các thẻ bộ đề
      container.querySelectorAll('button').forEach(btn => {
        if (/Luyện đề|Soạn|Luyện|Sửa|练习|编辑|Procvičit|Upravit/i.test(btn.textContent || '')) {
          const card = findExamCardFromTarget(btn, container);
          if (card) card.classList.add('qp-exam-card-hover');
        }
      });

      // Ẩn nhãn "Đang mở" và gỡ highlight cố định trên thẻ đang mở
      container.querySelectorAll('span, div').forEach(el => {
        if (el.children.length > 0) return;
        const txt = (el.textContent || '').trim();
        if (/^(Đang mở|当前打开|Otevřeno)$/i.test(txt)) {
          el.classList.add('qp-hide-active-badge');
          const card = findExamCardFromTarget(el, container);
          if (card) card.classList.add('qp-unhighlight-card');
        }
      });
    });
  }

  function triggerExamShare(exam) {
    if (!exam) return;
    if (QP.shareLink && typeof QP.shareLink.openShareModalForExam === 'function') {
      QP.shareLink.openShareModalForExam(exam.id);
      return;
    }
    const shareUrl = `${window.location.origin}/exam/${encodeURIComponent(exam.id)}`;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(shareUrl).catch(() => {});
    }
    if (QP.dom && typeof QP.dom.showToast === 'function') {
      QP.dom.showToast(`Đã sao chép liên kết: ${shareUrl}`, 'success');
    }
  }

  function init() {
    ensureDetailView();
    bindCardBodyClicks();
    stripActiveExamHighlight();
    ['view-home', 'view-library'].forEach(vid => {
      const c = document.getElementById(vid);
      if (c) new MutationObserver(stripActiveExamHighlight).observe(c, { childList: true, subtree: true });
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  // qp_editor_return_to_detail: Quay lai trang Chi tiet bo de khi bam < / Huy tu trinh soan thao
  function triggerReturnToDetailFromEditor() {
    const returnId = QP._returnToDetailFromEditor || null;
    if (!returnId) return;
    QP._returnToDetailFromEditor = null;
    setTimeout(() => {
      if (QP.examDetailPage && typeof QP.examDetailPage.open === 'function') {
        QP.examDetailPage.open(returnId);
      }
    }, 80);
  }

  document.addEventListener('click', (e) => {
    if (!QP._returnToDetailFromEditor) return;

    // Neu nguoi dung chu dong chuyen sang tab khac (Kho de, Thung rac, Luyen de...) thi huy co quay lai
    if (e.target && e.target.closest && e.target.closest('.nav-tab, #btn-launch-quiz, #btn-editor-continue')) {
      QP._returnToDetailFromEditor = null;
      return;
    }

    const btn = e.target && e.target.closest ? e.target.closest('#view-editor button') : null;
    if (!btn) return;

    const id = (btn.id || '').toLowerCase();
    const txt = (btn.textContent || '').trim();
    const title = ((btn.getAttribute('title') || '') + ' ' + (btn.getAttribute('aria-label') || '')).toLowerCase();
    const isCancelOrBack =
      id === 'btn-cancel-editor' ||
      id.includes('back') ||
      txt === '<' ||
      txt === 'Hủy' ||
      /quay lại|trở lại|back/.test(title) ||
      btn === document.querySelector('#view-editor header button, #view-editor > div:first-child button');

    if (isCancelOrBack) {
      triggerReturnToDetailFromEditor();
    }
  }, true);

  window.addEventListener('popstate', () => {
    if (QP._returnToDetailFromEditor && window.location.hash !== '#editor') {
      triggerReturnToDetailFromEditor();
    }
  });
  QP.examDetailPage = {
    open: openDetailPage,
    close: closeDetailPage,
    refresh: () => { const v = document.getElementById('view-exam-detail'); if (v && !v.classList.contains('hidden')) renderDetailView(); }
  };
})((window.QuizPop = window.QuizPop || {}));