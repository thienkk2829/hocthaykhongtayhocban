(function (QP) {
  'use strict';

  const {
    state,
    restoreExamFromTrash,
    permanentlyDeleteFromTrash,
    emptyTrash
  } = QP.store;
  const { parseExamText } = QP.parser;
  const { escapeHtml } = QP.media;
  const { SoundFX } = QP;
  const { el, showToast, notifyQuotaError } = QP.dom;
  const { icon } = QP.icons;

  let pendingPermDeleteId = null;
  let pendingEmptyAll = false;
  let hooks = {
    onDataChanged: () => {}
  };

  function configureTrashHooks(nextHooks) {
    hooks = { ...hooks, ...nextHooks };
  }

  function updateTrashBadges() {
    const count = state.trash.length;
    if (el.trashCountBadge) el.trashCountBadge.textContent = String(count);
    if (el.libTrashBtnCount) el.libTrashBtnCount.textContent = String(count);
    if (el.homeTrashSub) el.homeTrashSub.textContent = `${count} đề`;
  }

  function renderTrash() {
    updateTrashBadges();
    pendingPermDeleteId = null;
    pendingEmptyAll = false;

    if (el.btnEmptyTrash) {
      el.btnEmptyTrash.classList.toggle('hidden', state.trash.length === 0);
      el.btnEmptyTrash.innerHTML = `${icon('trashX', 15)}<span>Dọn sạch</span>`;
    }

    if (!el.trashGrid) return;

    if (state.trash.length === 0) {
      el.trashGrid.innerHTML = `
        <div class="col-span-full bg-[var(--card,#FFFFFF)] border border-dashed border-[var(--border,#E5E7EB)] rounded-2xl p-10 text-center space-y-3">
          <div class="w-12 h-12 mx-auto rounded-2xl flex items-center justify-center" style="background:rgba(226,27,60,0.10);color:#E21B3C;">${icon('trash', 24)}</div>
          <div class="font-extrabold text-base">Thùng rác trống</div>
        </div>`;
      return;
    }

    el.trashGrid.innerHTML = state.trash.map(item => {
      const parsed = parseExamText(item.rawText);
      const imgCount = Object.values(item.questionExtras || {}).filter(e => e && e.image).length;
      const deletedStr = item.deletedAt
        ? new Date(item.deletedAt).toLocaleString('vi-VN', {
            day: '2-digit',
            month: '2-digit',
            hour: '2-digit',
            minute: '2-digit'
          })
        : '';

      return `
        <div class="bg-[var(--card,#FFFFFF)] border border-[var(--border,#E5E7EB)] rounded-2xl p-4 flex flex-col justify-between gap-4 shadow-2xs">
          <div class="space-y-2">
            <h3 class="font-extrabold text-base leading-snug break-words">${escapeHtml(item.title || 'Chưa đặt tên')}</h3>
            <div class="flex flex-wrap items-center gap-1.5 text-xs text-[var(--muted-foreground,#64748B)]">
              <span class="px-2 py-0.5 rounded-md bg-[var(--background,#F6F7FB)] border border-[var(--border,#E5E7EB)] font-semibold">${parsed.sections.length} phần</span>
              <span class="px-2 py-0.5 rounded-md bg-[var(--background,#F6F7FB)] border border-[var(--border,#E5E7EB)] font-semibold">${parsed.validCount} câu</span>
              ${imgCount > 0 ? `<span class="px-2 py-0.5 rounded-md bg-pink-500/10 text-pink-600 font-semibold inline-flex items-center gap-1">${icon('image', 12)}<span>${imgCount}</span></span>` : ''}
              ${deletedStr ? `<span>• ${escapeHtml(deletedStr)}</span>` : ''}
            </div>
          </div>
          <div class="flex items-center gap-2 pt-2 border-t border-[var(--border,#E5E7EB)]">
            <button type="button" data-trash-restore="${escapeHtml(item.id)}" class="btn-3d btn-kahoot-green flex-1 h-9 rounded-xl font-extrabold text-xs inline-flex items-center justify-center gap-1.5">${icon('restore', 14)}<span>Khôi phục</span></button>
            <button type="button" data-trash-perm="${escapeHtml(item.id)}" class="h-9 px-3 rounded-xl border border-rose-300 bg-rose-50 text-rose-600 font-extrabold text-xs hover:bg-rose-100 transition inline-flex items-center gap-1.5">${icon('trashX', 14)}<span>Xóa hẳn</span></button>
          </div>
        </div>`;
    }).join('');

    el.trashGrid.querySelectorAll('[data-trash-restore]').forEach(btn => {
      btn.addEventListener('click', () => {
        const res = restoreExamFromTrash(btn.dataset.trashRestore, notifyQuotaError);
        if (res && res.blocked) {
          showToast(`Không thể khôi phục: đã có đề trùng tên "${res.title}" trong Kho đề!`, 'error');
          return;
        }
        if (res) {
          SoundFX.click();
          showToast('Đã khôi phục bộ đề', 'success');
          hooks.onDataChanged();
          renderTrash();
        }
      });
    });

    el.trashGrid.querySelectorAll('[data-trash-perm]').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.trashPerm;
        if (pendingPermDeleteId !== id) {
          el.trashGrid.querySelectorAll('[data-trash-perm]').forEach(other => {
            other.innerHTML = `${icon('trashX', 14)}<span>Xóa hẳn</span>`;
            other.style.background = '';
            other.style.color = '';
          });
          pendingPermDeleteId = id;
          btn.innerHTML = `${icon('alert', 14)}<span>Xác nhận?</span>`;
          btn.style.background = '#E21B3C';
          btn.style.color = '#FFFFFF';
          return;
        }
        const removed = permanentlyDeleteFromTrash(id, notifyQuotaError);
        pendingPermDeleteId = null;
        if (removed) {
          SoundFX.click();
          showToast('Đã xóa vĩnh viễn', 'info');
          hooks.onDataChanged();
          renderTrash();
        }
      });
    });
  }

  function bindTrashEvents() {
    if (el.btnEmptyTrash) {
      el.btnEmptyTrash.addEventListener('click', () => {
        if (state.trash.length === 0) return;
        if (!pendingEmptyAll) {
          pendingEmptyAll = true;
          el.btnEmptyTrash.innerHTML = `${icon('alert', 15)}<span>Xác nhận xóa (${state.trash.length})?</span>`;
          return;
        }
        emptyTrash(notifyQuotaError);
        pendingEmptyAll = false;
        SoundFX.click();
        showToast('Đã dọn sạch thùng rác', 'info');
        hooks.onDataChanged();
        renderTrash();
      });
    }
  }

  QP.trashView = {
    configureTrashHooks,
    updateTrashBadges,
    renderTrash,
    bindTrashEvents
  };
})((window.QuizPop = window.QuizPop || {}));