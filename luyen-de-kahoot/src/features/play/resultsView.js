(function (QP) {
  'use strict';

  const { state, recordExamAttempt } = QP.store;
  const { escapeHtml } = QP.media;
  const { SoundFX, Confetti } = QP;
  const { el, openLightbox, notifyQuotaError } = QP.dom;
  const { icon } = QP.icons;
  const { clearAllGameTimers, closeNavigatorModal, computeLiveStats } = QP.arenaView;

  function finishGame(onSwitchView, isRestore = false) {
    const g = state.game;
    if (!g) return;
    clearAllGameTimers();
    closeNavigatorModal();

    g.history = g.queue.map((q, idx) =>
      g.answers[idx]
        ? { question: q, ...g.answers[idx], isUnanswered: false }
        : { question: q, selectedIdx: -1, isCorrect: false, isTimeout: false, isUnanswered: true, pointsEarned: 0, elapsedSec: 0 }
    );

    const stats = computeLiveStats();
    const total = g.history.length;
    const correct = stats.correctCount;
    const wrongItems = g.history.filter(h => !h.isCorrect);
    const unansweredCount = g.history.filter(h => h.isUnanswered).length;
    const accuracy = total > 0 ? Math.round((correct / total) * 100) : 0;

    let attemptStatusText = '';
    if (!g.attemptRecorded) {
      g.attemptRecorded = true;
      if (g.isRetryWrong) {
        attemptStatusText = 'Lượt ôn lại câu sai (không tính vào số lần làm cả đề)';
      } else if (!g.coveredAllSections) {
        attemptStatusText = 'Luyện tập từng phần (làm hết toàn bộ các phần để tính lượt)';
      } else if (unansweredCount > 0) {
        attemptStatusText = `Chưa tính lượt làm vì còn ${unansweredCount} câu chưa trả lời`;
      } else if (total > 0 && g.examId) {
        const durationSec = g.startedAt ? Math.round((Date.now() - g.startedAt) / 1000) : 0;
        const _activeU = QP.store && typeof QP.store.getActiveUser === 'function' ? QP.store.getActiveUser() : null;
        const _guestName = String(window.__qpGuestName || (function () { try { return sessionStorage.getItem('qp_guest_name') || ''; } catch (_) { return ''; } })()).trim();
        const saved = recordExamAttempt(g.examId, {
          completedAt: Date.now(),
          total,
          correct,
          wrong: total - correct,
          accuracy,
          score: stats.score,
          maxStreak: stats.maxStreak,
          durationSec,
          playerName: _activeU ? (_activeU.displayName || _activeU.username || '') : (_guestName || 'Kh\u00e1ch'),
          isGuest: !_activeU
        }, notifyQuotaError);
        if (saved) {
          attemptStatusText = `Đã ghi nhận lần làm thứ ${saved.attemptNumber}`;
        }
      }
      g.attemptStatusText = attemptStatusText;
    } else {
      attemptStatusText = g.attemptStatusText || '';
    }

    if (QP.arenaView && typeof QP.arenaView.saveGameSnapshot === 'function') {
      QP.arenaView.saveGameSnapshot();
    }
    onSwitchView('results');

    el.resultTrophyEmoji.innerHTML = icon('trophy', 42, 'mx-auto');
    if (accuracy >= 80) {
      el.resultHeadline.textContent = 'Xuất sắc!';
      if (!isRestore) { Confetti.launch(110); SoundFX.fanfare(); }
    } else if (accuracy >= 50) {
      el.resultHeadline.textContent = 'Làm tốt lắm!';
      if (!isRestore) { Confetti.launch(55); SoundFX.fanfare(); }
    } else {
      el.resultHeadline.textContent = 'Cố lên nhé!';
    }

    if (attemptStatusText) {
      el.resultSubtext.textContent = attemptStatusText;
      el.resultSubtext.classList.remove('hidden');
    } else {
      el.resultSubtext.textContent = '';
      el.resultSubtext.classList.add('hidden');
    }

    const _isGuestResultView = Boolean(
      window.__qpGuestSharedMode ||
      !(QP.store && typeof QP.store.getActiveUser === 'function' && QP.store.getActiveUser())
    );
    if (el.btnResultDetail) {
      const hasExam = !_isGuestResultView && Boolean(g.examId && state.library.some(e => String(e.id) === String(g.examId)));
      el.btnResultDetail.classList.toggle('hidden', !hasExam);
    }
    const _btnBackEditor = document.getElementById('btn-back-to-editor');
    if (_btnBackEditor) {
      _btnBackEditor.classList.toggle('hidden', _isGuestResultView);
    }
    let _btnGuestHome = document.getElementById('btn-guest-result-home');
    if (!_btnGuestHome) {
      const _replayBtn = document.getElementById('btn-replay-all');
      if (_replayBtn && _replayBtn.parentElement) {
        _btnGuestHome = document.createElement('button');
        _btnGuestHome.id = 'btn-guest-result-home';
        _btnGuestHome.type = 'button';
        _btnGuestHome.title = 'Trang ch\u1ee7';
        _btnGuestHome.setAttribute('aria-label', 'Trang ch\u1ee7');
        _btnGuestHome.className = 'hidden inline-flex items-center justify-center transition';
        _btnGuestHome.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10.5L12 3l9 7.5"/><path d="M5 9.5V20a1 1 0 0 0 1 1h4.5v-6h3v6H18a1 1 0 0 0 1-1V9.5"/></svg>';
        _replayBtn.insertAdjacentElement('beforebegin', _btnGuestHome);
      }
    }
    if (_btnGuestHome) {
      const _replayAnchor = document.getElementById('btn-replay-all');
      if (_replayAnchor && _btnGuestHome.nextElementSibling !== _replayAnchor) {
        _replayAnchor.insertAdjacentElement('beforebegin', _btnGuestHome);
      }
      _btnGuestHome.classList.toggle('hidden', !_isGuestResultView);
      if (!_btnGuestHome.dataset.qpBound) {
        _btnGuestHome.dataset.qpBound = '1';
        _btnGuestHome.addEventListener('click', () => {
          if (SoundFX && SoundFX.click) SoundFX.click();
          window.location.href = '/dashboard.html';
        });
      }
    }

    el.resScore.textContent = stats.score.toLocaleString('vi-VN');
    el.resAccuracy.textContent = `${accuracy}%`;
    el.resCorrectRatio.textContent = `${correct}/${total}`;
    el.resMaxStreak.innerHTML = `<span class="inline-flex items-center justify-center gap-1">${icon('flame', 20)}<span>${stats.maxStreak}</span></span>`;
    el.btnRetryWrong.classList.toggle('hidden', wrongItems.length === 0);
    if (wrongItems.length > 0) {
      el.btnRetryWrong.innerHTML = `${icon('retry', 15)}<span>Làm lại câu sai (${wrongItems.length})</span>`;
    }

    const sectionStats = [];
    for (const [secId, meta] of g.sectionMetaMap.entries()) {
      const recs = g.history.filter(h => h.question.sectionId === secId);
      if (recs.length === 0) continue;
      const ok = recs.filter(h => h.isCorrect).length;
      sectionStats.push({ meta, ok, total: recs.length, pct: Math.round((ok / recs.length) * 100) });
    }

    el.resSectionBreakdown.innerHTML = sectionStats.map(st => {
      const barColor = st.pct >= 80 ? '#26890C' : st.pct >= 50 ? '#D89E00' : '#E21B3C';
      return `
        <div class="p-3.5 rounded-xl bg-[var(--background,#F6F7FB)] border border-[var(--border,#E5E7EB)] space-y-2">
          <div class="flex items-center justify-between gap-2">
            <div class="min-w-0">
              <div class="text-xs font-black uppercase" style="color:#DB2777;">${escapeHtml(st.meta.label)}</div>
              <div class="text-sm font-bold truncate">${escapeHtml(st.meta.title || 'Trắc nghiệm')}</div>
            </div>
            <div class="text-sm font-black shrink-0" style="color:${barColor};">${st.ok}/${st.total} (${st.pct}%)</div>
          </div>
          <div class="w-full h-2 rounded-full bg-[var(--card,#FFFFFF)] overflow-hidden">
            <div class="h-full rounded-full" style="width:${st.pct}%; background:${barColor};"></div>
          </div>
        </div>`;
    }).join('');

    if (!isRestore) state.reviewFilter = 'all';
    renderReviewList();
    if (QP.arenaView && QP.arenaView.saveGameSnapshot) QP.arenaView.saveGameSnapshot();
  }

  function renderReviewList() {
    const g = state.game;
    if (!g || !g.history) return;

    document.querySelectorAll('.review-filter-btn').forEach(btn => {
      const active = btn.dataset.filter === state.reviewFilter;
      btn.style.background = active ? '#46178F' : 'var(--background, #F6F7FB)';
      btn.style.color = active ? '#FFFFFF' : 'var(--foreground, #111827)';
      btn.style.borderColor = active ? '#46178F' : 'var(--border, #E5E7EB)';
    });

    const filtered = g.history.filter(h =>
      state.reviewFilter === 'wrong'
        ? !h.isCorrect
        : state.reviewFilter === 'correct'
          ? h.isCorrect
          : true
    );

    if (filtered.length === 0) {
      el.resReviewList.innerHTML = `<div class="text-center py-6 text-sm text-[var(--muted-foreground,#64748B)]">Trống</div>`;
      return;
    }

    el.resReviewList.innerHTML = filtered.map(item => {
      const q = item.question;
      const borderCol = item.isCorrect ? 'rgba(38,137,12,0.35)' : 'rgba(226,27,60,0.35)';
      const badgeHtml = item.isCorrect
        ? `<span class="text-xs font-extrabold px-2 py-0.5 rounded-lg text-white inline-flex items-center gap-1" style="background:#26890C;">${icon('check', 12)}<span>Đúng</span></span>`
        : item.isUnanswered
          ? `<span class="text-xs font-extrabold px-2 py-0.5 rounded-lg text-white bg-slate-500">Bỏ qua</span>`
          : item.isTimeout
            ? `<span class="text-xs font-extrabold px-2 py-0.5 rounded-lg text-white inline-flex items-center gap-1" style="background:#D89E00;">${icon('clock', 12)}<span>Hết giờ</span></span>`
            : `<span class="text-xs font-extrabold px-2 py-0.5 rounded-lg text-white inline-flex items-center gap-1" style="background:#E21B3C;">${icon('x', 12)}<span>Sai</span></span>`;

      return `
        <div class="p-4 rounded-2xl bg-[var(--background,#F6F7FB)] border space-y-2.5" style="border-color:${borderCol};">
          <div class="flex items-start justify-between gap-2">
            <div class="space-y-0.5 min-w-0">
              <div class="text-xs font-bold text-[var(--muted-foreground,#64748B)] flex items-center gap-1.5 flex-wrap"><span>${escapeHtml(q.sectionLabel)}${q.sectionTitle ? ' • ' + escapeHtml(q.sectionTitle) : ''}</span>${q.questionType === 'tf' ? '<span class="ed-tf-tag text-[10px] font-bold px-2 py-0.5 rounded-full">Đúng / Sai</span>' : ''}</div>
              <div class="font-extrabold text-sm sm:text-base whitespace-pre-wrap"><span style="color:#E11D74;">${escapeHtml(q.label)}:</span> ${escapeHtml(q.text)}</div>
            </div>
            <div class="shrink-0">${badgeHtml}</div>
          </div>
          ${q.extra.image ? `<div class="flex justify-start"><img src="${escapeHtml(q.extra.image)}" alt="Ảnh" data-zoom-src="${escapeHtml(q.extra.image)}" class="review-img-zoom max-h-44 rounded-xl border border-[var(--border,#E5E7EB)] cursor-zoom-in object-contain bg-white p-1" /></div>` : ''}
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
            ${q.playOptions.map((o, idx) => {
              const isPicked = idx === item.selectedIdx;
              let rowStyle = 'background:var(--card,#FFFFFF); border-color:var(--border,#E5E7EB);';
              let tag = '';
              if (o.isCorrect) {
                rowStyle = 'background:rgba(38,137,12,0.12); border-color:rgba(38,137,12,0.5);';
                tag = `<span class="shrink-0" style="color:#26890C;">${icon('check', 15)}</span>`;
              } else if (isPicked) {
                rowStyle = 'background:rgba(226,27,60,0.12); border-color:rgba(226,27,60,0.5);';
                tag = `<span class="shrink-0" style="color:#E21B3C;">${icon('x', 15)}</span>`;
              }
              return `<div class="px-3 py-2 rounded-xl border text-xs sm:text-sm flex items-center justify-between gap-2" style="${rowStyle}"><div class="min-w-0 break-words"><strong style="color:#DB2777;">${escapeHtml(o.displayLetter)}.</strong> ${escapeHtml(o.text)}</div>${tag}</div>`;
            }).join('')}
          </div>
          ${q.extra.explanation && q.extra.explanation.trim() ? `<div class="text-xs sm:text-sm px-3 py-2 rounded-xl bg-sky-500/10 border border-sky-500/25 whitespace-pre-wrap flex items-start gap-2">${icon('bulb', 15, 'shrink-0 mt-0.5 text-sky-600')}<span>${escapeHtml(q.extra.explanation.trim())}</span></div>` : ''}
        </div>`;
    }).join('');

    if (QP.arenaView && QP.arenaView.saveGameSnapshot) QP.arenaView.saveGameSnapshot();
    el.resReviewList.querySelectorAll('.review-img-zoom').forEach(img => {
      img.addEventListener('click', () => openLightbox(img.dataset.zoomSrc));
    });
  }

  QP.resultsView = {
    finishGame,
    renderReviewList
  };
})((window.QuizPop = window.QuizPop || {}));