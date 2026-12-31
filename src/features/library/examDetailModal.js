(function (QP) {
  'use strict';

  const { state, clearExamAttempts } = QP.store;
  const { parseExamText } = QP.parser;
  const { escapeHtml, formatClock } = QP.media;
  const { SoundFX } = QP;
  const { el, showToast, notifyQuotaError } = QP.dom;
  const { icon } = QP.icons;

  let activeExamId = null;
  let pendingClear = false;
  let hooks = {
    onEditExam: () => {},
    onPlayExam: () => {},
    onHistoryChanged: () => {}
  };

  function configureExamDetailHooks(nextHooks) {
    hooks = { ...hooks, ...nextHooks };
  }

  function formatDateTime(ts) {
    if (!ts) return '';
    const d = new Date(ts);
    const pad = n => String(n).padStart(2, '0');
    return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  function formatDateTimeFull(ts) {
    if (!ts) return '';
    const d = new Date(ts);
    const pad = n => String(n).padStart(2, '0');
    return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
  }

  function formatRelativeOpened(ts) {
    if (!ts) return '';
    const diffMs = Math.max(0, Date.now() - Number(ts));
    const sec = Math.floor(diffMs / 1000);
    if (sec < 60) return `${Math.max(1, sec)} giây`;
    const min = Math.floor(sec / 60);
    if (min < 60) return `${min} phút`;
    const hr = Math.floor(min / 60);
    if (hr < 24) return `${hr} giờ`;
    const day = Math.floor(hr / 24);
    return `${day} ngày`;
  }

  setInterval(() => {
    const nodes = document.querySelectorAll('[data-opened-at]');
    for (const node of nodes) {
      if (node.offsetParent === null) continue;
      const ts = Number(node.dataset.openedAt);
      if (ts) node.textContent = formatRelativeOpened(ts);
    }
  }, 1000);

  function getAccColor(acc) {
    if (acc >= 80) return '#26890C';
    if (acc >= 50) return '#D89E00';
    return '#E21B3C';
  }

  function renderProgressChart(attempts) {
    if (!attempts || attempts.length === 0) {
      return `
        <div class="rounded-2xl border border-dashed border-[var(--border,#E5E7EB)] bg-[var(--background,#F6F7FB)] p-6 text-center space-y-2">
          <div class="w-10 h-10 mx-auto rounded-xl flex items-center justify-center" style="background:rgba(70,23,143,0.10);color:#46178F;">${icon('trendUp', 20)}</div>
          <div class="font-extrabold text-sm">Chưa có dữ liệu tiến bộ</div>
          <div class="text-xs text-[var(--muted-foreground,#64748B)] max-w-sm mx-auto">Hoàn thành toàn bộ câu hỏi của bộ đề (không bỏ qua câu nào) để hệ thống ghi nhận lượt làm và vẽ biểu đồ theo dõi.</div>
        </div>`;
    }

    const W = 620;
    const H = 224;
    const L = 42;
    const R = 24;
    const T = 28;
    const B = 32;
    const PW = W - L - R;
    const PH = H - T - B;
    const count = attempts.length;

    const pts = attempts.map((a, i) => {
      const acc = Math.max(0, Math.min(100, Number(a.accuracy) || 0));
      const x = count === 1 ? (L + PW / 2) : (L + (i / (count - 1)) * PW);
      const y = T + PH - (acc / 100) * PH;
      return { x, y, acc, idx: i, data: a };
    });

    const gridLevels = [0, 25, 50, 75, 100];
    const gridHtml = gridLevels.map(val => {
      const y = T + PH - (val / 100) * PH;
      return `
        <line x1="${L}" y1="${y.toFixed(1)}" x2="${W - R}" y2="${y.toFixed(1)}" stroke="#E5E7EB" stroke-width="1" stroke-dasharray="${val === 0 ? '' : '4 4'}" />
        <text x="${L - 8}" y="${(y + 4).toFixed(1)}" text-anchor="end" font-size="10.5" font-weight="700" fill="#64748B">${val}%</text>`;
    }).join('');

    const linePath = pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
    const areaPath = count >= 2
      ? `${linePath} L ${pts[count - 1].x.toFixed(1)} ${(T + PH).toFixed(1)} L ${pts[0].x.toFixed(1)} ${(T + PH).toFixed(1)} Z`
      : '';

    const labelStep = count <= 10 ? 1 : Math.ceil(count / 8);

    const pointsHtml = pts.map((p, i) => {
      const col = getAccColor(p.acc);
      const showXLabel = (i === 0 || i === count - 1 || i % labelStep === 0);
      const showValLabel = (count <= 12 || i === 0 || i === count - 1 || i % labelStep === 0);
      const tip = `Lần ${i + 1} (${formatDateTime(p.data.completedAt)}): ${p.data.correct}/${p.data.total} câu (${p.acc}%)`;
      return `
        <g class="med-chart-point cursor-pointer" data-att-idx="${i}">
          <title>${escapeHtml(tip)}</title>
          ${showXLabel ? `<text x="${p.x.toFixed(1)}" y="${H - 10}" text-anchor="middle" font-size="10.5" font-weight="700" fill="#64748B">L${i + 1}</text>` : ''}
          ${showValLabel ? `<text x="${p.x.toFixed(1)}" y="${Math.max(13, p.y - 11).toFixed(1)}" text-anchor="middle" font-size="10.5" font-weight="800" fill="${col}">${p.acc}%</text>` : ''}
          <circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="12" fill="transparent" />
          <circle class="med-dot" cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="${i === count - 1 ? 6 : 4.8}" fill="${col}" stroke="#FFFFFF" stroke-width="2.2" />
        </g>`;
    }).join('');

    const last = attempts[count - 1];
    return `
      <div class="rounded-2xl border border-[var(--border,#E5E7EB)] bg-[var(--background,#F6F7FB)] p-4 space-y-3" style="padding:14px 16px;">
        <div class="flex flex-wrap items-center justify-between gap-2" style="margin-bottom:10px;">
          <div class="font-extrabold text-xs sm:text-sm flex items-center gap-1.5" style="color:#46178F;">
            ${icon('trendUp', 15)}<span>Biểu đồ tiến bộ theo từng lần làm (%)</span>
          </div>
          <div id="med-chart-focus" class="text-[11px] font-bold px-2.5 py-1 rounded-lg bg-[var(--card,#FFFFFF)] border border-[var(--border,#E5E7EB)] text-[var(--foreground,#111827)]">
            Lần ${count} • ${escapeHtml(formatDateTime(last.completedAt))} • ${last.correct}/${last.total} (${last.accuracy}%)
          </div>
        </div>
        <div class="w-full overflow-x-auto">
          <svg viewBox="0 0 ${W} ${H}" class="w-full h-auto min-w-[420px] block select-none">
            <defs>
              <linearGradient id="qp-area-grad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stop-color="#46178F" stop-opacity="0.22" />
                <stop offset="100%" stop-color="#E11D74" stop-opacity="0.02" />
              </linearGradient>
              <linearGradient id="qp-line-grad" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stop-color="#46178F" />
                <stop offset="100%" stop-color="#E11D74" />
              </linearGradient>
            </defs>
            ${gridHtml}
            ${areaPath ? `<path d="${areaPath}" fill="url(#qp-area-grad)" />` : ''}
            ${count >= 2 ? `<path d="${linePath}" fill="none" stroke="url(#qp-line-grad)" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" />` : ''}
            ${pointsHtml}
          </svg>
        </div>
      </div>`;
  }

    (function injectMedMobileStyle() {
    if (document.getElementById('qp-med-mobile-style')) return;
    const st = document.createElement('style');
    st.id = 'qp-med-mobile-style';
    st.textContent = `
      #modal-exam-detail > div > div:last-child > div.ml-auto { display: none !important; }
      @media (max-width: 768px) {
        #modal-exam-detail { padding: 18px !important; }
        #modal-exam-detail > div {
          height: 78dvh !important;
          max-height: 78dvh !important;
          display: flex !important;
          flex-direction: column !important;
        }
        #modal-exam-detail > div > div:first-child {
          padding: 10px 14px !important;
          flex-shrink: 0 !important;
        }
        #modal-exam-detail > div > div:nth-child(2) {
          padding: 8px 14px !important;
          overflow: hidden !important;
          display: flex !important;
          flex-direction: column !important;
          flex: 1 1 0% !important;
          min-height: 0 !important;
          gap: 8px !important;
        }
        #modal-exam-detail > div > div:nth-child(2) > * {
          margin-top: 0 !important;
        }
        #med-summary-grid {
          gap: 5px !important;
          flex-shrink: 0 !important;
        }
        #med-summary-grid > div {
          padding: 4px 6px !important;
          border-radius: 10px !important;
        }
        #med-summary-grid > div > div:first-child {
          font-size: 13px !important;
          line-height: 1.15 !important;
        }
        #med-summary-grid > div > div:last-child {
          font-size: 9.5px !important;
          line-height: 1.15 !important;
          margin-top: 1px !important;
        }
        #med-chart-box {
          flex-shrink: 0 !important;
        }
        #med-chart-box > div {
          padding: 8px 10px !important;
        }
        #med-chart-box > div > div:first-child {
          margin-bottom: 4px !important;
          gap: 4px !important;
        }
        #med-chart-focus {
          font-size: 10px !important;
          padding: 2px 6px !important;
        }
        #med-chart-box svg {
          max-height: 90px !important;
          min-width: 0 !important;
        }
        #modal-exam-detail > div > div:nth-child(2) > div:last-child {
          display: flex !important;
          flex-direction: column !important;
          flex: 1 1 0% !important;
          min-height: 0 !important;
          gap: 6px !important;
        }
        #modal-exam-detail > div > div:nth-child(2) > div:last-child > h4 {
          flex-shrink: 0 !important;
          margin: 0 !important;
          font-size: 12.5px !important;
        }
        #med-history-list {
          flex: 1 1 0% !important;
          min-height: 0 !important;
          max-height: none !important;
          overflow-y: auto !important;
          -webkit-overflow-scrolling: touch !important;
          padding-right: 2px !important;
        }
        #modal-exam-detail > div > div:last-child {
          padding: 8px 14px !important;
          flex-shrink: 0 !important;
        }
      }
    `;
    document.head.appendChild(st);
  })();

  function renderExamDetailContent() {
    const exam = state.library.find(e => e.id === activeExamId);
    if (!exam) {
      closeExamDetailModal();
      return;
    }

    pendingClear = false;
    const parsed = parseExamText(exam.rawText);
    const attempts = Array.isArray(exam.attempts) ? exam.attempts : [];
    const count = attempts.length;
    const imgCount = Object.values(exam.questionExtras || {}).filter(e => e && e.image).length;

    el.medTitle.textContent = exam.title || 'Chưa đặt tên';
    const createdStr = formatDateTime(exam.createdAt || exam.updatedAt);
    const updatedStr = formatDateTime(exam.updatedAt || exam.createdAt);
    el.medMeta.innerHTML = [
      `<span>${parsed.sections.length} phần • ${parsed.validCount} câu${imgCount > 0 ? ` • ${imgCount} ảnh` : ''}</span>`,
      exam.lastOpenedAt ? `<span style="color:#BE185D;font-weight:700;" title="Mở lúc ${escapeHtml(formatDateTimeFull(exam.lastOpenedAt))}" data-opened-at="${exam.lastOpenedAt}">${escapeHtml(formatRelativeOpened(exam.lastOpenedAt))}</span>` : '',
      `<span>Cập nhật: ${escapeHtml(updatedStr)}</span>`,
      createdStr && createdStr !== updatedStr ? `<span>Tạo: ${escapeHtml(createdStr)}</span>` : ''
    ].filter(Boolean).join('<span>•</span>');

    let latestAcc = '—';
    let trendHtml = '<span class="text-[11px] font-semibold text-[var(--muted-foreground,#64748B)]">Chưa có lượt</span>';
    let bestAcc = '—';
    let bestSub = 'Chưa có';
    let avgAcc = '—';

    if (count > 0) {
      const latest = attempts[count - 1];
      const first = attempts[0];
      const best = attempts.reduce((b, cur) => (cur.accuracy > b.accuracy || (cur.accuracy === b.accuracy && cur.score > b.score)) ? cur : b, attempts[0]);
      const avg = Math.round(attempts.reduce((s, a) => s + (Number(a.accuracy) || 0), 0) / count);

      latestAcc = `${latest.accuracy}%`;
      bestAcc = `${best.accuracy}%`;
      bestSub = `${best.correct}/${best.total} câu`;
      avgAcc = `${avg}%`;

      if (count >= 2) {
        const diff = latest.accuracy - first.accuracy;
        const color = diff > 0 ? '#26890C' : diff < 0 ? '#E21B3C' : '#64748B';
        const sign = diff > 0 ? '+' : '';
        trendHtml = `<span class="text-[11px] font-extrabold" style="color:${color};">${sign}${diff}%</span>`;
      } else {
        trendHtml = `<span class="text-[11px] font-semibold text-[var(--muted-foreground,#64748B)]">${latest.correct}/${latest.total} câu</span>`;
      }
    }

    el.medSummaryGrid.innerHTML = `
      <div class="p-3 rounded-2xl bg-[var(--background,#F6F7FB)] border border-[var(--border,#E5E7EB)] text-center">
        <div class="text-xl font-black tabular-nums" style="color:#46178F;">${count}</div>
        <div class="text-[11px] font-bold text-[var(--muted-foreground,#64748B)] mt-0.5">Số lần hoàn thành</div>
      </div>
      <div class="p-3 rounded-2xl bg-[var(--background,#F6F7FB)] border border-[var(--border,#E5E7EB)] text-center">
        <div class="text-xl font-black tabular-nums" style="color:#E11D74;">${latestAcc}</div>
        <div class="mt-0.5">${trendHtml}</div>
      </div>
      <div class="p-3 rounded-2xl bg-[var(--background,#F6F7FB)] border border-[var(--border,#E5E7EB)] text-center">
        <div class="text-xl font-black tabular-nums" style="color:#26890C;">${bestAcc}</div>
        <div class="text-[11px] font-bold text-[var(--muted-foreground,#64748B)] mt-0.5">Cao nhất (${escapeHtml(bestSub)})</div>
      </div>
      <div class="p-3 rounded-2xl bg-[var(--background,#F6F7FB)] border border-[var(--border,#E5E7EB)] text-center">
        <div class="text-xl font-black tabular-nums" style="color:#1368CE;">${avgAcc}</div>
        <div class="text-[11px] font-bold text-[var(--muted-foreground,#64748B)] mt-0.5">Trung bình</div>
      </div>`;

    el.medChartBox.innerHTML = renderProgressChart(attempts);

    el.medChartBox.querySelectorAll('.med-chart-point').forEach(pt => {
      const updateFocus = () => {
        const idx = parseInt(pt.dataset.attIdx, 10);
        const a = attempts[idx];
        const focusEl = document.getElementById('med-chart-focus');
        if (!a || !focusEl) return;
        focusEl.textContent = `Lần ${idx + 1} • ${formatDateTime(a.completedAt)} • ${a.correct}/${a.total} (${a.accuracy}%) • ${a.score.toLocaleString('vi-VN')} điểm`;
      };
      pt.addEventListener('mouseenter', updateFocus);
      pt.addEventListener('click', updateFocus);
    });

    if (el.medClearHistoryBtn) {
      el.medClearHistoryBtn.classList.toggle('hidden', count === 0);
      el.medClearHistoryBtn.innerHTML = `${icon('trash', 14)}<span>Xóa lịch sử</span>`;
    }

    if (count === 0) {
      el.medHistoryList.innerHTML = `<div class="text-xs text-center py-4 text-[var(--muted-foreground,#64748B)]">Chưa có lịch sử hoàn thành nào.</div>`;
    } else {
      const _curUser = (window.QuizPop && window.QuizPop.store && typeof window.QuizPop.store.getActiveUser === 'function')
        ? window.QuizPop.store.getActiveUser()
        : null;
      const _curName = _curUser ? String(_curUser.displayName || _curUser.username || '').trim().toLowerCase() : '';
      const defaultWhiteAvatarSvg = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#94A3B8" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>';

      el.medHistoryList.innerHTML = attempts
        .map((a, i) => ({ a, num: i + 1, prev: i > 0 ? attempts[i - 1] : null }))
        .reverse()
        .map(({ a, num, prev }) => {
          const col = getAccColor(a.accuracy);
          let deltaBadge = '';
          if (prev) {
            const d = a.accuracy - prev.accuracy;
            if (d > 0) deltaBadge = `<span class="text-[10px] font-extrabold px-1.5 py-0.5 rounded-md inline-flex items-center gap-0.5" style="background:rgba(38,137,12,0.12);color:#26890C;white-space:nowrap;">${icon('trendUp', 11)}<span>+${d}%</span></span>`;
            else if (d < 0) deltaBadge = `<span class="text-[10px] font-extrabold px-1.5 py-0.5 rounded-md inline-flex items-center gap-0.5" style="background:rgba(226,27,60,0.11);color:#E21B3C;white-space:nowrap;">${icon('trendDown', 11)}<span>${d}%</span></span>`;
            else deltaBadge = `<span class="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-slate-500/10 text-slate-500" style="white-space:nowrap;">0%</span>`;
          }

          const pName = String(a.playerName || '').trim();
          let avatarUrl = '';
          if (!a.isGuest) {
            avatarUrl = a.playerAvatar || '';
            if (!avatarUrl && _curUser && (_curUser.avatarDataUrl || _curUser.avatar)) {
              if (!pName || pName.toLowerCase() === _curName) {
                avatarUrl = _curUser.avatarDataUrl || _curUser.avatar;
              }
            }
          }
          const avatarHtml = (!a.isGuest && avatarUrl)
            ? `<img src="${escapeHtml(avatarUrl)}" alt="" style="width:100%;height:100%;object-fit:cover;display:block;">`
            : defaultWhiteAvatarSvg;

          const displayName = pName || (a.isGuest ? 'Khách' : 'Người dùng');

          return `
            <div class="rounded-xl bg-[var(--background,#F6F7FB)] border border-[var(--border,#E5E7EB)] text-xs" style="padding:12px 14px;display:flex;flex-direction:column;gap:10px;">
              <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:10px;">
                <div style="display:flex;align-items:center;gap:10px;min-width:0;flex:1;">
                  <div style="width:38px;height:38px;border-radius:9999px;background:#FFFFFF;border:1.5px solid #E2E8F0;display:flex;align-items:center;justify-content:center;overflow:hidden;flex-shrink:0;box-shadow:0 1px 2px rgba(15,23,42,0.05);">
                    ${avatarHtml}
                  </div>
                  <div style="min-width:0;flex:1;">
                    <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;line-height:1.3;">
                      <span class="font-bold text-[var(--foreground,#111827)] truncate" style="font-size:13px;">${escapeHtml(displayName)}</span>
                      ${a.isGuest ? '<span class="px-1.5 py-0.5 rounded text-[10px] font-bold bg-[#FCE7F3] text-[#BE185D]" style="line-height:1.1;">Khách</span>' : ''}
                    </div>
                    <div class="text-[11px] font-medium text-[var(--muted-foreground,#64748B)]" style="margin-top:2px;">
                      ${escapeHtml(formatDateTime(a.completedAt))}
                    </div>
                  </div>
                </div>
                <span class="font-black text-[11px] text-white" style="background:#46178F;padding:3px 8px;border-radius:8px;line-height:1.25;flex-shrink:0;">#${num}</span>
              </div>

              <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding-top:8px;border-top:1px dashed rgba(148,163,184,0.28);">
                <div class="text-[11px] text-[var(--muted-foreground,#64748B)]" style="display:flex;flex-wrap:wrap;align-items:center;gap:5px;min-width:0;">
                  <span>Đúng ${a.correct}/${a.total}</span>
                  <span>•</span>
                  <span>${a.score.toLocaleString('vi-VN')} điểm</span>
                  ${a.durationSec > 0 ? `<span>•</span><span>${formatClock(a.durationSec)}</span>` : ''}
                </div>
                <div style="display:flex;align-items:center;gap:6px;flex-shrink:0;">
                  ${deltaBadge}
                  <span class="font-black text-xs text-white tabular-nums" style="background:${col};padding:3px 9px;border-radius:8px;line-height:1.25;white-space:nowrap;">${a.accuracy}%</span>
                </div>
              </div>
            </div>`;
        }).join('');
    }
  }

  function openExamDetailModal(examId) {
    if (!examId || !state.library.some(e => e.id === examId)) {
      showToast('Không tìm thấy bộ đề này!', 'error');
      return;
    }
    activeExamId = examId;
    const _curEx = state.library.find(e => e && String(e.id) === String(examId));
    if (_curEx && QP.store && typeof QP.store.mergeSharedAttemptsIntoExam === 'function') {
      QP.store.mergeSharedAttemptsIntoExam(_curEx);
    }
    renderExamDetailContent();
    if (_curEx && QP.store && typeof QP.store.syncSharedAttemptsFromRemote === 'function') {
      QP.store.syncSharedAttemptsFromRemote(_curEx).then(changed => { if (changed) renderExamDetailContent(); }).catch(() => {});
    }
    el.modalExamDetail.classList.remove('hidden');
  }

  function closeExamDetailModal() {
    if (el.modalExamDetail) el.modalExamDetail.classList.add('hidden');
    activeExamId = null;
    pendingClear = false;
  }

  function bindExamDetailEvents() {
    if (!el.modalExamDetail) return;
    el.medCloseBtn.addEventListener('click', closeExamDetailModal);
    el.modalExamDetail.addEventListener('click', (e) => {
      if (e.target === el.modalExamDetail) closeExamDetailModal();
    });
    el.medEditBtn.addEventListener('click', () => {
      const id = activeExamId;
      closeExamDetailModal();
      if (id) { SoundFX.click(); hooks.onEditExam(id); }
    });
    el.medPlayBtn.addEventListener('click', () => {
      const id = activeExamId;
      closeExamDetailModal();
      if (id) { SoundFX.click(); hooks.onPlayExam(id); }
    });
    el.medClearHistoryBtn.addEventListener('click', () => {
      if (!activeExamId) return;
      if (!pendingClear) {
        pendingClear = true;
        el.medClearHistoryBtn.innerHTML = `${icon('alert', 14)}<span>Xác nhận xóa?</span>`;
        return;
      }
      if (clearExamAttempts(activeExamId, notifyQuotaError)) {
        SoundFX.click();
        showToast('Đã xóa lịch sử làm bài', 'info');
        const _curEx = state.library.find(e => e && String(e.id) === String(examId));
    if (_curEx && QP.store && typeof QP.store.mergeSharedAttemptsIntoExam === 'function') {
      QP.store.mergeSharedAttemptsIntoExam(_curEx);
    }
    renderExamDetailContent();
    if (_curEx && QP.store && typeof QP.store.syncSharedAttemptsFromRemote === 'function') {
      QP.store.syncSharedAttemptsFromRemote(_curEx).then(changed => { if (changed) renderExamDetailContent(); }).catch(() => {});
    }
        hooks.onHistoryChanged();
      }
    });
  }

  QP.examDetailModal = {
    configureExamDetailHooks,
    formatDateTime,
    formatDateTimeFull,
    formatRelativeOpened,
    openExamDetailModal,
    closeExamDetailModal,
    bindExamDetailEvents
  };
})((window.QuizPop = window.QuizPop || {}));