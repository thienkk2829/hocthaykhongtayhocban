(function (QP) {
  'use strict';

  const {
    state,
    getActiveUser,
    isExamTitleDuplicate,
    autoSaveCurrentExam,
    moveExamToTrash,
    sortLibrary,
    loadExamIntoWorkspace
  } = QP.store;
  const { parseExamText } = QP.parser;
  const { escapeHtml } = QP.media;
  const { SoundFX } = QP;
  const { el, showToast, notifyQuotaError } = QP.dom;
  const { icon } = QP.icons;
  const { formatDateTime, formatDateTimeFull, formatRelativeOpened, openExamDetailModal } = QP.examDetailModal;
  const { syncEditorBackdrop, updateParsedPreview } = QP.editorView;

  let onAfterLibraryChange = null;
  function setOnLibraryChange(fn) {
    onAfterLibraryChange = fn;
  }

  function saveCurrentExamToLibrary(showNotification = true) {
    if (!getActiveUser()) {
      showToast('Chưa đăng nhập', 'error');
      return;
    }
    state.examTitle = el.examTitleInput.value;
    state.rawText = el.editorTextarea.value;

    const cleanTitle = (state.examTitle || '').trim();
    if (cleanTitle && isExamTitleDuplicate(cleanTitle, state.currentExamId)) {
      state.titleDuplicateError = true;
      updateParsedPreview(true);
      if (showNotification) {
        showToast(`Tên bộ đề "${cleanTitle}" đã tồn tại! Vui lòng đặt tên khác.`, 'error');
        el.examTitleInput.focus();
      }
      return;
    }

    const saved = autoSaveCurrentExam(notifyQuotaError, true);
    el.libraryCountBadge.textContent = String(state.library.length);
    updateParsedPreview(true);
    if (showNotification) {
      if (saved) {
        SoundFX.click();
        showToast('Đã lưu bộ đề', 'success');
      } else {
        showToast('Chưa có nội dung', 'info');
      }
    }
  }

  function renderLibrary(onSwitchView, onCreateNew, onImportFile) {
    sortLibrary();
    el.libraryCountBadge.textContent = String(state.library.length);
    if (el.libTrashBtnCount) el.libTrashBtnCount.textContent = String(state.trash.length);

    if (state.library.length === 0) {
      el.libraryGrid.innerHTML = `
        <div class="col-span-full bg-[var(--card,#FFFFFF)] border border-dashed border-[var(--border,#E5E7EB)] rounded-2xl p-10 text-center space-y-4">
          <div class="w-12 h-12 mx-auto rounded-2xl flex items-center justify-center" style="background:rgba(225,29,116,0.10);color:#E11D74;">${icon('folder', 24)}</div>
          <div class="font-extrabold text-base">Kho đề trống</div>
          <div class="flex flex-wrap items-center justify-center gap-2">
            <button id="lib-empty-new-btn" type="button" class="btn-3d btn-kahoot-primary px-4 py-2 rounded-xl font-extrabold text-xs sm:text-sm inline-flex items-center gap-1.5">${icon('plus', 15)}<span>Tạo đề</span></button>
            <button id="lib-empty-import-btn" type="button" class="px-4 py-2 rounded-xl border border-[var(--border,#E5E7EB)] bg-[var(--background,#F6F7FB)] font-bold text-xs sm:text-sm hover:opacity-85 inline-flex items-center gap-1.5">${icon('upload', 15)}<span>Nhập file</span></button>
          </div>
        </div>`;

      const newBtn = document.getElementById('lib-empty-new-btn');
      const impBtn = document.getElementById('lib-empty-import-btn');
      if (newBtn && onCreateNew) newBtn.addEventListener('click', onCreateNew);
      if (impBtn && onImportFile) impBtn.addEventListener('click', onImportFile);
      return;
    }

    el.libraryGrid.innerHTML = state.library.map(item => {
      const parsed = parseExamText(item.rawText);
      const imgCount = Object.values(item.questionExtras || {}).filter(e => e && e.image).length;
      const attempts = Array.isArray(item.attempts) ? item.attempts : [];
      const attemptCount = attempts.length;
      const latest = attemptCount > 0 ? attempts[attemptCount - 1] : null;
      const prev = attemptCount > 1 ? attempts[attemptCount - 2] : null;
      let progressPill = '';
      if (latest) {
        if (prev) {
          const diff = latest.accuracy - prev.accuracy;
          if (diff > 0) {
            progressPill = `<span class="px-2 py-0.5 rounded-md font-bold inline-flex items-center gap-1" style="background:rgba(38,137,12,0.12);color:#26890C;">${icon('trendUp', 12)}<span>${latest.accuracy}% (+${diff}%)</span></span>`;
          } else if (diff < 0) {
            progressPill = `<span class="px-2 py-0.5 rounded-md font-bold inline-flex items-center gap-1" style="background:rgba(226,27,60,0.11);color:#E21B3C;">${icon('trendDown', 12)}<span>${latest.accuracy}% (${diff}%)</span></span>`;
          } else {
            progressPill = `<span class="px-2 py-0.5 rounded-md font-bold inline-flex items-center gap-1" style="background:rgba(100,116,139,0.12);color:#475569;">${icon('minus', 11)}<span>${latest.accuracy}% (0%)</span></span>`;
          }
        } else {
          progressPill = `<span class="px-2 py-0.5 rounded-md font-bold" style="background:rgba(19,104,206,0.10);color:#1368CE;">${latest.accuracy}%</span>`;
        }
      }
      const dateStr = formatDateTime(item.updatedAt || item.createdAt || Date.now());
      const isCurrent = item.id === state.currentExamId;

      return `
        <div class="bg-[var(--card,#FFFFFF)] border rounded-2xl p-4 flex flex-col justify-between gap-4 transition hover:shadow-md">
          <div class="space-y-2">
            <div class="flex items-start justify-between gap-2">
              <h3 class="font-extrabold text-base leading-snug break-words">${escapeHtml(item.title || 'Chưa đặt tên')}</h3>
            </div>
            <div class="flex flex-wrap items-center gap-1.5 text-xs text-[var(--muted-foreground,#64748B)]">
              <span class="px-2 py-0.5 rounded-md bg-[var(--background,#F6F7FB)] border border-[var(--border,#E5E7EB)] font-semibold">${parsed.sections.length} phần</span>
              <span class="px-2 py-0.5 rounded-md bg-[var(--background,#F6F7FB)] border border-[var(--border,#E5E7EB)] font-semibold">${parsed.validCount} câu</span>
              ${imgCount > 0 ? `<span class="px-2 py-0.5 rounded-md bg-pink-500/10 text-pink-600 font-semibold inline-flex items-center gap-1">${icon('image', 12)}<span>${imgCount}</span></span>` : ''}
              <span class="px-2 py-0.5 rounded-md bg-purple-500/10 text-purple-700 font-bold inline-flex items-center gap-1">${icon('check', 12)}<span>Đã làm ${attemptCount} lần</span></span>
              ${progressPill}
            </div>
            <div class="flex flex-wrap items-center gap-1.5 text-[11px] text-[var(--muted-foreground,#64748B)]">
              <span class="inline-flex items-center gap-1">${icon('clock', 12)}<span>${escapeHtml(dateStr)}</span></span>
              ${item.lastOpenedAt ? `<span class="px-2 py-0.5 rounded-md font-bold inline-flex items-center gap-1" style="background:rgba(225,29,116,0.10);color:#BE185D;" title="Mở lúc ${escapeHtml(formatDateTimeFull(item.lastOpenedAt))}"><span data-opened-at="${item.lastOpenedAt}">${escapeHtml(formatRelativeOpened(item.lastOpenedAt))}</span></span>` : ''}
            </div>
          </div>
          <div class="flex items-center gap-1.5 pt-2 border-t border-[var(--border,#E5E7EB)]">
            <button type="button" data-lib-play="${escapeHtml(item.id)}" class="btn-3d btn-kahoot-green flex-1 h-9 rounded-xl font-extrabold text-xs inline-flex items-center justify-center gap-1.5">${icon('play', 13)}<span>Luyện đề</span></button>
            <button type="button" data-lib-detail="${escapeHtml(item.id)}" title="Chi tiết & biểu đồ tiến bộ" class="h-9 px-2.5 rounded-xl border border-[var(--border,#E5E7EB)] bg-[var(--background,#F6F7FB)] font-bold text-xs hover:border-purple-400 inline-flex items-center gap-1">${icon('chart', 14)}<span>Chi tiết</span></button>
            <button type="button" data-lib-edit="${escapeHtml(item.id)}" title="Sửa đề" class="w-9 h-9 rounded-xl border border-[var(--border,#E5E7EB)] bg-[var(--background,#F6F7FB)] font-bold text-xs hover:opacity-80 inline-flex items-center justify-center shrink-0">${icon('edit', 14)}</button>
            <button type="button" data-lib-del="${escapeHtml(item.id)}" title="Chuyển vào thùng rác" class="w-9 h-9 rounded-xl border border-[var(--border,#E5E7EB)] bg-[var(--background,#F6F7FB)] text-red-500 hover:bg-red-50 transition inline-flex items-center justify-center shrink-0">${icon('trash', 15)}</button>
          </div>
        </div>`;
    }).join('');

    el.libraryGrid.querySelectorAll('[data-lib-detail]').forEach(btn => {
      btn.addEventListener('click', () => {
        SoundFX.click();
        openExamDetailModal(btn.dataset.libDetail);
      });
    });
    el.libraryGrid.querySelectorAll('[data-lib-edit]').forEach(btn => {
      btn.addEventListener('click', () => loadExamFromLibrary(btn.dataset.libEdit, 'editor', onSwitchView));
    });
    el.libraryGrid.querySelectorAll('[data-lib-play]').forEach(btn => {
      btn.addEventListener('click', () => loadExamFromLibrary(btn.dataset.libPlay, 'lobby', onSwitchView));
    });
    el.libraryGrid.querySelectorAll('[data-lib-del]').forEach(btn => {
      btn.addEventListener('click', () => {
        const trashed = moveExamToTrash(btn.dataset.libDel, notifyQuotaError);
        if (trashed) {
          SoundFX.click();
          el.examTitleInput.value = state.examTitle;
          el.editorTextarea.value = state.rawText;
          syncEditorBackdrop();
          updateParsedPreview(true);
          if (typeof onAfterLibraryChange === 'function') onAfterLibraryChange();
          renderLibrary(onSwitchView, onCreateNew, onImportFile);
          showToast('Đã chuyển vào Thùng rác', 'info');
        }
      });
    });
  }

  function loadExamFromLibrary(id, targetView, onSwitchView) {
    const found = state.library.find(x => x.id === id);
    if (!found) return;
    loadExamIntoWorkspace(found, true);
    el.examTitleInput.value = state.examTitle;
    el.editorTextarea.value = state.rawText;
    syncEditorBackdrop();
    updateParsedPreview(true);
    onSwitchView(targetView);
  }

  QP.libraryView = {
    setOnLibraryChange,
    saveCurrentExamToLibrary,
    renderLibrary,
    loadExamFromLibrary
  };
})((window.QuizPop = window.QuizPop || {}));