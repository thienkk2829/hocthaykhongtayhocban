(function (QP) {
  'use strict';

  const { createDefaultQExtra } = QP.constants;
  const { state, getQExtra, setQExtra } = QP.store;
  const { compressImageFile } = QP.media;
  const { SoundFX } = QP;
  const { el, showToast, notifyQuotaError } = QP.dom;

  let modalQDraft = null;
  let onSavedCallback = null;

  function setOnQuestionSettingsSaved(fn) {
    onSavedCallback = fn;
  }

  function openQSettingsModal(qKey) {
    const q = state.parsed?.allQuestions.find(item => item.qKey === qKey);
    if (!q) return;

    state.editingQKey = qKey;
    modalQDraft = getQExtra(qKey);

    el.mqSectionTag.textContent = q.sectionTitle ? `${q.sectionLabel} • ${q.sectionTitle}` : q.sectionLabel;
    el.mqTitle.textContent = `Cài đặt riêng — ${q.label}`;
    el.mqQuestionPreview.textContent = `${q.label}: ${q.text || '(Chưa có nội dung)'}`;
    el.mqImageUrlInput.value = modalQDraft.image && modalQDraft.image.startsWith('http') ? modalQDraft.image : '';
    el.mqCustomTimeInput.value = String(modalQDraft.customTime || 30);
    el.mqExplanationInput.value = modalQDraft.explanation || '';

    syncQSettingsModalUI();
    el.modalQSettings.classList.remove('hidden');
  }

  function closeQSettingsModal() {
    el.modalQSettings.classList.add('hidden');
    state.editingQKey = null;
    modalQDraft = null;
  }

  function syncQSettingsModalUI() {
    if (!modalQDraft) return;

    if (modalQDraft.image) {
      el.mqImagePreview.src = modalQDraft.image;
      el.mqImagePreviewBox.classList.remove('hidden');
    } else {
      el.mqImagePreviewBox.classList.add('hidden');
    }

    document.querySelectorAll('.mq-time-mode-btn').forEach(btn => {
      const active = btn.dataset.qtime === modalQDraft.timeMode;
      btn.style.background = active ? '#46178F' : 'var(--background, #F6F7FB)';
      btn.style.color = active ? '#FFFFFF' : 'var(--foreground, #111827)';
      btn.style.borderColor = active ? '#46178F' : 'var(--border, #E5E7EB)';
    });
    el.mqCustomTimeRow.classList.toggle('hidden', modalQDraft.timeMode !== 'custom');

    document.querySelectorAll('.mq-mult-btn').forEach(btn => {
      const active = parseInt(btn.dataset.qmult, 10) === modalQDraft.pointsMultiplier;
      btn.style.background = active ? '#E11D74' : 'var(--background, #F6F7FB)';
      btn.style.color = active ? '#FFFFFF' : 'var(--foreground, #111827)';
      btn.style.borderColor = active ? '#E11D74' : 'var(--border, #E5E7EB)';
    });

    el.mqLockOrderToggle.classList.toggle('on', Boolean(modalQDraft.lockOptionOrder));
    el.mqLockOrderToggle.setAttribute('aria-checked', String(Boolean(modalQDraft.lockOptionOrder)));
  }

  function bindQuestionModalEvents() {
    document.getElementById('mq-close-btn').addEventListener('click', closeQSettingsModal);
    el.modalQSettings.addEventListener('click', (e) => {
      if (e.target === el.modalQSettings) closeQSettingsModal();
    });

    el.mqImageFileInput.addEventListener('change', async (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file || !modalQDraft) return;
      modalQDraft.image = await compressImageFile(file);
      syncQSettingsModalUI();
      e.target.value = '';
    });

    document.getElementById('mq-apply-url-btn').addEventListener('click', () => {
      if (!modalQDraft) return;
      const url = el.mqImageUrlInput.value.trim();
      if (url) {
        modalQDraft.image = url;
        syncQSettingsModalUI();
      }
    });

    document.getElementById('mq-remove-image-btn').addEventListener('click', () => {
      if (!modalQDraft) return;
      modalQDraft.image = '';
      el.mqImageUrlInput.value = '';
      syncQSettingsModalUI();
    });

    document.addEventListener('paste', async (e) => {
      if (el.modalQSettings.classList.contains('hidden') || !modalQDraft) return;
      const items = e.clipboardData && e.clipboardData.items;
      if (!items) return;
      for (const item of items) {
        if (item.type && item.type.startsWith('image/')) {
          const file = item.getAsFile();
          if (file) {
            e.preventDefault();
            modalQDraft.image = await compressImageFile(file);
            syncQSettingsModalUI();
            showToast('Đã dán ảnh từ clipboard!', 'success');
            break;
          }
        }
      }
    });

    document.querySelectorAll('.mq-time-mode-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        if (!modalQDraft) return;
        modalQDraft.timeMode = btn.dataset.qtime;
        syncQSettingsModalUI();
      });
    });

    document.querySelectorAll('.mq-mult-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        if (!modalQDraft) return;
        modalQDraft.pointsMultiplier = parseInt(btn.dataset.qmult, 10);
        syncQSettingsModalUI();
      });
    });

    el.mqLockOrderToggle.addEventListener('click', () => {
      if (!modalQDraft) return;
      modalQDraft.lockOptionOrder = !modalQDraft.lockOptionOrder;
      syncQSettingsModalUI();
    });

    document.getElementById('mq-reset-btn').addEventListener('click', () => {
      modalQDraft = createDefaultQExtra();
      el.mqImageUrlInput.value = '';
      el.mqCustomTimeInput.value = '30';
      el.mqExplanationInput.value = '';
      syncQSettingsModalUI();
    });

    document.getElementById('mq-save-btn').addEventListener('click', () => {
      if (!state.editingQKey || !modalQDraft) return;
      modalQDraft.customTime = Math.max(3, Math.min(3600, parseInt(el.mqCustomTimeInput.value, 10) || 30));
      modalQDraft.explanation = el.mqExplanationInput.value.trim();
      setQExtra(state.editingQKey, modalQDraft, notifyQuotaError);
      closeQSettingsModal();
      if (typeof onSavedCallback === 'function') onSavedCallback();
      SoundFX.click();
      showToast('Đã lưu cài đặt riêng cho câu hỏi!', 'success');
    });
  }

  QP.questionModal = {
    setOnQuestionSettingsSaved,
    openQSettingsModal,
    closeQSettingsModal,
    bindQuestionModalEvents
  };
})((window.QuizPop = window.QuizPop || {}));
