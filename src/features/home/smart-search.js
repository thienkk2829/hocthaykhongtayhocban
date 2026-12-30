(function (QP) {
  'use strict';

  const { SoundFX } = QP;

  function normalizeText(str) {
    return String(str || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[đĐ]/g, 'd')
      .toLowerCase()
      .replace(/\s+/g, ' ')
      .trim();
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function formatRelativeTime(ts) {
    if (!ts) return '';
    const diff = Math.max(0, Math.floor((Date.now() - Number(ts)) / 1000));
    if (diff < 10) return QP.tAddon('just_opened');
    if (diff < 60) return QP.tAddon('opened_s', { n: diff });
    const m = Math.floor(diff / 60);
    if (m < 60) return QP.tAddon('opened_m', { n: m });
    const h = Math.floor(m / 60);
    if (h < 24) return QP.tAddon('opened_h', { n: h });
    const d = Math.floor(h / 24);
    return QP.tAddon('opened_d', { n: d });
  }

  function countFromRawText(raw) {
    if (!raw || typeof raw !== 'string') return { secCount: 0, qCount: 0 };
    const qMatches = raw.match(/^\s*Câu\s+\d+/gmi);
    const secMatches = raw.match(/^\s*Phần\s+(?:[IVXLCDM]+|\d+)/gmi);
    const qCount = qMatches ? qMatches.length : 0;
    const secCount = secMatches ? secMatches.length : (qCount > 0 ? 1 : 0);
    return { secCount, qCount };
  }

  function getDomMetaByExamId(id) {
    if (!id) return '';
    const homeView = document.getElementById('view-home');
    if (!homeView) return '';
    const card = homeView.querySelector(`[data-exam-id="${CSS.escape(id)}"]`) ||
      Array.from(homeView.querySelectorAll('[data-id]')).find(el => el.dataset.id === id);
    if (!card) return '';
    const spans = Array.from(card.querySelectorAll('span'))
      .map(s => (s.textContent || '').trim())
      .filter(t => /phần\s*•|部分\s*•|částí\s*•/i.test(t));
    return spans[0] || '';
  }

  function getExamsList() {
    const store = QP.store || {};
    const st = store.state || {};
    let rawList = [];

    if (typeof store.getExams === 'function') {
      rawList = store.getExams() || [];
    } else if (typeof store.listExams === 'function') {
      rawList = store.listExams() || [];
    } else {
      const candidates = [st.exams, st.library, st.sets, st.quizzes, st.decks, st.items];
      for (const arr of candidates) {
        if (Array.isArray(arr) && arr.length > 0) {
          rawList = arr;
          break;
        }
      }
      if (rawList.length === 0) {
        for (const k of Object.keys(st)) {
          const v = st[k];
          if (Array.isArray(v) && v.length > 0 && v[0] && typeof v[0] === 'object' && ('title' in v[0] || 'sections' in v[0] || 'rawText' in v[0])) {
            rawList = v;
            break;
          }
        }
      }
    }

    const activeExams = (Array.isArray(rawList) ? rawList : [])
      .filter(e => e && !e.deletedAt && !e.inTrash && !e.trashedAt)
      .map(e => {
        const sections = Array.isArray(e.sections) ? e.sections : [];
        let qCount = 0;
        sections.forEach(s => { if (Array.isArray(s.questions)) qCount += s.questions.length; });
        let secCount = sections.length || e.sectionCount || (e.stats && e.stats.sections) || 0;
        if (qCount === 0) qCount = e.questionCount || (e.stats && e.stats.questions) || 0;

        if (qCount === 0 && (e.rawText || e.text || e.content)) {
          const parsed = countFromRawText(e.rawText || e.text || e.content);
          if (parsed.qCount > 0) {
            qCount = parsed.qCount;
            secCount = parsed.secCount;
          }
        }

        const domMeta = (qCount === 0) ? getDomMetaByExamId(e.id) : '';
        return {
          id: e.id || '',
          title: e.title || 'Bộ đề chưa đặt tên',
          secCount,
          qCount,
          lastOpenedAt: e.lastOpenedAt || e.updatedAt || e.createdAt || 0,
          metaText: domMeta,
          domCard: null
        };
      });

    if (activeExams.length === 0) {
      const homeView = document.getElementById('view-home');
      if (homeView) {
        const cards = Array.from(homeView.querySelectorAll('[data-exam-id], [data-id]')).filter(el => {
          return el.querySelector('button') && !el.closest('#qp-smart-search-dropdown');
        });
        cards.forEach((card, idx) => {
          const titleEl = card.querySelector('h3, h4, .font-bold, [class*="font-semibold"]');
          const title = (titleEl && titleEl.textContent || '').trim() || 'Bộ đề chưa đặt tên';
          const metaSpans = Array.from(card.querySelectorAll('span'))
            .map(s => s.textContent.trim())
            .filter(t => /phần|câu|部分|题|částí|otázek/i.test(t));
          activeExams.push({
            id: card.dataset.examId || card.dataset.id || ('dom-' + idx),
            title,
            secCount: 0,
            qCount: 0,
            lastOpenedAt: 0,
            metaText: metaSpans[0] || '',
            domCard: card
          });
        });
      }
    }

    return activeExams;
  }

  function editDistance(a, b) {
    if (Math.abs(a.length - b.length) > 1) return 2;
    const dp = Array.from({ length: a.length + 1 }, (_, i) => i);
    for (let j = 1; j <= b.length; j++) {
      let prev = dp[0];
      dp[0] = j;
      for (let i = 1; i <= a.length; i++) {
        const temp = dp[i];
        dp[i] = Math.min(dp[i] + 1, dp[i - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
        prev = temp;
      }
    }
    return dp[a.length];
  }

  // Thuật toán tìm kiếm chuẩn theo tên bộ đề (không gây nhiễu)
  function scoreExam(exam, rawQuery) {
    const q = normalizeText(rawQuery);
    if (!q) return 0;

    const title = normalizeText(exam.title);
    const words = title.split(' ').filter(Boolean);
    const tokens = q.split(' ').filter(Boolean);

    if (title === q) return 1000;
    if (title.startsWith(q)) return 800 - Math.min(120, title.length - q.length);
    if (words.some(w => w.startsWith(q))) return 640;
    if (q.length >= 2 && title.includes(q)) return 480 - Math.min(100, title.indexOf(q) * 2);
    if (tokens.length > 1 && tokens.every(t => title.includes(t))) return 380;
    if (tokens.length > 1 && tokens.every(t => words.some(w => w.startsWith(t)))) return 320;

    // Viết tắt chữ cái đầu (VD: "bd" -> "Bộ đề")
    if (q.length >= 2 && !q.includes(' ')) {
      const acronym = words.map(w => w[0]).join('');
      if (acronym.startsWith(q)) return 240;
    }

    // Khớp mờ cho từ dài (>= 4 ký tự, sai tối đa 1 chữ)
    if (q.length >= 4) {
      const fuzzyHit = tokens.every(t =>
        words.some(w => w.includes(t) || (t.length >= 4 && editDistance(t, w.slice(0, t.length)) <= 1))
      );
      if (fuzzyHit) return 160;
    }

    return 0;
  }

  function highlightTitle(title, rawQuery) {
    const safeTitle = String(title || 'Bộ đề chưa đặt tên');
    const q = normalizeText(rawQuery);
    if (!q) return escapeHtml(safeTitle);

    const normChar = (ch) => String(ch || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[đĐ]/g, 'd')
      .toLowerCase();

    let normStr = '';
    const mapIdx = [];
    for (let i = 0; i < safeTitle.length; i++) {
      const nc = normChar(safeTitle[i]);
      for (let k = 0; k < nc.length; k++) {
        normStr += nc[k];
        mapIdx.push(i);
      }
    }

    const idx = normStr.indexOf(q);
    if (idx < 0) return escapeHtml(safeTitle);

    const startOrig = mapIdx[idx];
    const endOrig = mapIdx[idx + q.length - 1] + 1;
    return (
      escapeHtml(safeTitle.slice(0, startOrig)) +
      `<mark class="qp-search-mark">${escapeHtml(safeTitle.slice(startOrig, endOrig))}</mark>` +
      escapeHtml(safeTitle.slice(endOrig))
    );
  }

  function triggerExamAction(exam, action) {
    const homeView = document.getElementById('view-home');
    let card = exam.domCard;
    if (!card && homeView && exam.id) {
      card = homeView.querySelector(`[data-exam-id="${CSS.escape(exam.id)}"]`) ||
        Array.from(homeView.querySelectorAll('[data-id]')).find(el => el.dataset.id === exam.id);
    }

    if (card) {
      const selectors = {
        play:   '[data-action="play"], .btn-play-exam, button[class*="btn-kahoot-primary"]',
        edit:   '[data-action="edit"], .btn-edit-exam',
        detail: '[data-action="detail"], [data-action="stats"], .btn-detail-exam'
      };
      const btn = card.querySelector(selectors[action]);
      if (btn) {
        btn.click();
        return;
      }
    }

    if (QP.store && typeof QP.store.setActiveExam === 'function' && exam.id) {
      QP.store.setActiveExam(exam.id);
    }
    if (action === 'play' && QP.play && typeof QP.play.openLobby === 'function') {
      QP.play.openLobby(exam.id);
    } else if (action === 'edit' && QP.editor && typeof QP.editor.openExam === 'function') {
      QP.editor.openExam(exam.id);
    } else if (action === 'detail' && QP.home && typeof QP.home.openExamDetail === 'function') {
      QP.home.openExamDetail(exam.id);
    }
  }

  function initSmartSearch() {
    const homeView = document.getElementById('view-home');
    if (!homeView) return;

    const input = homeView.querySelector('#home-search-input, input[type="search"], input[placeholder*="Tìm"], input[placeholder*="搜索"], input[placeholder*="Hledat"]');
    if (!input || input.dataset.smartSearchBound === '1') return;
    input.dataset.smartSearchBound = '1';

    const wrapper = input.parentElement;
    if (!wrapper) return;
    wrapper.classList.add('qp-smart-search-wrap');

    let clearBtn = wrapper.querySelector('#btn-qp-search-clear');
    if (!clearBtn) {
      clearBtn = document.createElement('button');
      clearBtn.id = 'btn-qp-search-clear';
      clearBtn.type = 'button';
      clearBtn.className = 'qp-search-clear hidden';
      clearBtn.title = 'Xóa';
      clearBtn.innerHTML = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>';
      wrapper.appendChild(clearBtn);
    }

    let dropdown = document.getElementById('qp-smart-search-dropdown');
    if (!dropdown) {
      dropdown = document.createElement('div');
      dropdown.id = 'qp-smart-search-dropdown';
      dropdown.className = 'qp-smart-search-dropdown hidden';
      document.body.appendChild(dropdown);
    } else if (dropdown.parentElement !== document.body) {
      document.body.appendChild(dropdown);
    }

    let activeIndex = -1;
    let currentMatches = [];

    function positionDropdown() {
      const rect = wrapper.getBoundingClientRect();
      dropdown.style.width = `${Math.round(rect.width)}px`;
      dropdown.style.left = `${Math.round(rect.left)}px`;
      dropdown.style.top = `${Math.round(rect.bottom + 8)}px`;
    }

    function hideDropdown() {
      dropdown.classList.add('hidden');
      activeIndex = -1;
    }

    function updateActiveRow() {
      const rows = dropdown.querySelectorAll('.qp-ss-item');
      rows.forEach((r, idx) => r.classList.toggle('is-active', idx === activeIndex));
      if (activeIndex >= 0 && rows[activeIndex]) {
        rows[activeIndex].scrollIntoView({ block: 'nearest' });
      }
    }

    function renderResults() {
      const raw = input.value.trim();
      clearBtn.classList.toggle('hidden', !raw);

      if (!raw) {
        hideDropdown();
        return;
      }

      positionDropdown();
      const exams = getExamsList();
      currentMatches = exams
        .map(exam => ({ exam, score: scoreExam(exam, raw) }))
        .filter(x => x.score > 0)
        .sort((a, b) => {
          if (b.score !== a.score) return b.score - a.score;
          return (b.exam.lastOpenedAt || 0) - (a.exam.lastOpenedAt || 0);
        })
        .slice(0, 8);

      activeIndex = currentMatches.length > 0 ? 0 : -1;

      if (currentMatches.length === 0) {
        dropdown.innerHTML = `
          <div class="qp-ss-empty">
            ${QP.tAddon('search_empty', { q: escapeHtml(raw) })}
          </div>`;
        dropdown.classList.remove('hidden');
        return;
      }

      dropdown.innerHTML = currentMatches.map((item, idx) => {
        const { exam } = item;
        const metaMain = exam.metaText || QP.tAddon('sec_q_meta', { sec: exam.secCount, q: exam.qCount });
        const relTime = formatRelativeTime(exam.lastOpenedAt);

        return `
          <div class="qp-ss-item ${idx === activeIndex ? 'is-active' : ''}" data-idx="${idx}">
            <div class="qp-ss-info">
              <div class="qp-ss-title">${highlightTitle(exam.title, raw)}</div>
              <div class="qp-ss-meta">
                <span>${escapeHtml(metaMain)}</span>
                ${relTime ? `<span class="qp-ss-time">• ${relTime}</span>` : ''}
              </div>
            </div>
            <div class="qp-ss-actions">
              <button type="button" class="qp-ss-icon-btn" data-ss-act="detail" title="${QP.tAddon('detail')}">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"><line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/></svg>
              </button>
              <button type="button" class="qp-ss-icon-btn" data-ss-act="edit" title="${QP.tAddon('edit')}">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 1 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg>
              </button>
              <button type="button" class="qp-ss-play-btn" data-ss-act="play" title="${QP.tAddon('play_exam')}">
                <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor"><polygon points="6 4 20 12 6 20 6 4"/></svg>
                <span>${QP.tAddon('play')}</span>
              </button>
            </div>
          </div>`;
      }).join('');

      dropdown.classList.remove('hidden');
    }

    input.addEventListener('input', renderResults);
    input.addEventListener('focus', () => { if (input.value.trim()) renderResults(); });
    window.addEventListener('resize', () => { if (!dropdown.classList.contains('hidden')) positionDropdown(); });
    window.addEventListener('scroll', () => { if (!dropdown.classList.contains('hidden')) positionDropdown(); }, true);

    input.addEventListener('keydown', (e) => {
      if (dropdown.classList.contains('hidden')) return;
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        if (currentMatches.length > 0) {
          activeIndex = (activeIndex + 1) % currentMatches.length;
          updateActiveRow();
        }
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        if (currentMatches.length > 0) {
          activeIndex = (activeIndex - 1 + currentMatches.length) % currentMatches.length;
          updateActiveRow();
        }
      } else if (e.key === 'Enter') {
        if (activeIndex >= 0 && currentMatches[activeIndex]) {
          e.preventDefault();
          if (SoundFX && SoundFX.click) SoundFX.click();
          const chosen = currentMatches[activeIndex].exam;
          hideDropdown();
          triggerExamAction(chosen, 'play');
        }
      } else if (e.key === 'Escape') {
        hideDropdown();
      }
    });

    clearBtn.addEventListener('click', () => {
      input.value = '';
      clearBtn.classList.add('hidden');
      hideDropdown();
      input.focus();
    });

    dropdown.addEventListener('click', (e) => {
      const row = e.target.closest('.qp-ss-item');
      if (!row) return;
      const idx = Number(row.dataset.idx);
      const item = currentMatches[idx];
      if (!item) return;

      const btn = e.target.closest('[data-ss-act]');
      if (SoundFX && SoundFX.click) SoundFX.click();
      hideDropdown();
      if (!btn && QP.examDetailPage && typeof QP.examDetailPage.open === 'function') {
        QP.examDetailPage.open(item.exam.id);
        return;
      }
      triggerExamAction(item.exam, btn ? btn.dataset.ssAct : 'play');
    });

    document.addEventListener('click', (e) => {
      if (!wrapper.contains(e.target) && !dropdown.contains(e.target)) hideDropdown();
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initSmartSearch);
  } else {
    initSmartSearch();
  }
})((window.QuizPop = window.QuizPop || {}));