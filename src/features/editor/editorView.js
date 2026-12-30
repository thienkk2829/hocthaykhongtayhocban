(function (QP) {
  'use strict';

  const { state, getQExtra, setQExtra, persistDraft } = QP.store;
  const { parseExamText } = QP.parser;
  const { renderNumberedHighlightedHtml } = QP.highlighter;
  const { escapeHtml, toRoman } = QP.media;
  const { SoundFX } = QP;
  const { el, showToast, openLightbox, notifyQuotaError } = QP.dom;
  const { icon } = QP.icons;
  const { openQSettingsModal } = QP.questionModal;

  let compactMode = false;
  let showCardsPane = true;
  let showCodePane = true;
  let extraEventsBound = false;
  const collapsedSectionIds = new Set();
  let lastExamIdForCollapse = null;

  function applyPaneLayout() {
    const cardsPane = document.getElementById('editor-questions-pane');
    const codePane = document.getElementById('editor-code-pane');
    const btnCards = document.getElementById('btn-pane-cards');
    const btnCode = document.getElementById('btn-pane-code');
    if (!cardsPane || !codePane) return;

    cardsPane.classList.toggle('hidden', !showCardsPane);
    codePane.classList.toggle('hidden', !showCodePane);

    cardsPane.classList.remove('lg:col-span-6', 'lg:col-span-12');
    codePane.classList.remove('lg:col-span-6', 'lg:col-span-12');

    if (showCardsPane && showCodePane) {
      cardsPane.classList.add('lg:col-span-6');
      codePane.classList.add('lg:col-span-6');
    } else if (showCardsPane) {
      cardsPane.classList.add('lg:col-span-12');
    } else if (showCodePane) {
      codePane.classList.add('lg:col-span-12');
    }

    if (btnCards) btnCards.classList.toggle('is-on', showCardsPane);
    if (btnCode) btnCode.classList.toggle('is-on', showCodePane);
  }

  function jumpToQuestionNumber() {
    const inp = document.getElementById('editor-jump-q-input');
    if (!inp || !state.parsed || state.parsed.allQuestions.length === 0) return;
    const rawNum = parseInt(inp.value, 10);
    if (!rawNum || rawNum < 1) return;

    const allQs = state.parsed.allQuestions;
    const byNumber = allQs.find(item => item.number === rawNum);
    const targetQ = byNumber || allQs[Math.min(allQs.length - 1, Math.max(0, rawNum - 1))];
    if (!targetQ) return;

    if (showCodePane) jumpEditorToLine(targetQ.lineNumber);

    if (showCardsPane && el.parsedPreviewList) {
      if (collapsedSectionIds.has(targetQ.sectionId)) {
        collapsedSectionIds.delete(targetQ.sectionId);
        updateParsedPreview(true);
      }
      const card = el.parsedPreviewList.querySelector(`[data-q-card-key="${CSS.escape(targetQ.qKey)}"]`);
      if (card) {
        card.scrollIntoView({ behavior: 'smooth', block: 'center' });
        card.classList.remove('ed-q-card-pulse');
        void card.offsetWidth;
        card.classList.add('ed-q-card-pulse');
      }
    }
    SoundFX.click();
  }

  function ensureExtraEditorBindings() {
    if (extraEventsBound) return;
    extraEventsBound = true;

    const btnCards = document.getElementById('btn-pane-cards');
    const btnCode = document.getElementById('btn-pane-code');
    if (btnCards) {
      btnCards.addEventListener('click', () => {
        if (showCardsPane && !showCodePane) return;
        showCardsPane = !showCardsPane;
        SoundFX.click();
        applyPaneLayout();
      });
    }
    if (btnCode) {
      btnCode.addEventListener('click', () => {
        if (showCodePane && !showCardsPane) return;
        showCodePane = !showCodePane;
        SoundFX.click();
        applyPaneLayout();
      });
    }

    const btnInsertTf = document.getElementById('btn-insert-tf');
    /* qp_insert_short_btn */
    if (btnInsertTf && !document.getElementById('btn-insert-short')) {
      const btnShort = document.createElement('button');
      btnShort.type = 'button';
      btnShort.id = 'btn-insert-short';
      btnShort.className = btnInsertTf.className;
      btnShort.textContent = '+ Trả lời ngắn';
      btnInsertTf.insertAdjacentElement('afterend', btnShort);
      if (!document.getElementById('btn-insert-order')) {
        const btnOrder = document.createElement('button');
        btnOrder.type = 'button';
        btnOrder.id = 'btn-insert-order';
        btnOrder.className = btnInsertTf.className;
        btnOrder.textContent = '+ Sắp xếp';
        btnShort.insertAdjacentElement('afterend', btnOrder);
      }
      /* qp_ai_formatter_btn */
      if (!document.getElementById('btn-ai-format')) {
        const refBtn = document.getElementById('btn-insert-order') || btnShort;
        const btnAi = document.createElement('button');
        btnAi.type = 'button';
        btnAi.id = 'btn-ai-format';
        btnAi.className = 'px-3 py-1.5 rounded-xl text-xs font-extrabold bg-gradient-to-r from-violet-600 to-pink-600 hover:from-violet-700 hover:to-pink-700 text-white shadow-sm transition inline-flex items-center gap-1';
        btnAi.textContent = 'AI Lọc đề';
        refBtn.insertAdjacentElement('afterend', btnAi);

        const loadKeyFromFile = async () => {
          try {
            const resp = await fetch('/api-key.txt?t=' + Date.now(), { cache: 'no-store' });
            if (!resp.ok) return '';
            const txt = await resp.text();
            const lines = txt.split(/\r?\n/).map(s => s.trim()).filter(s => s && !s.startsWith('#') && !s.startsWith('//'));
            const key = (lines[0] || '').replace(/^["']|["']$/g, '').trim();
            if (!key || key === 'PASTE_YOUR_GEMINI_API_KEY_HERE') return '';
            return key;
          } catch (_) {
            return '';
          }
        };

        const AI_SYSTEM_PROMPT = `Bạn là trợ lý chuẩn hóa đề thi. Nhiệm vụ: đọc văn bản đề thi thô (raw) và chuyển đổi CHÍNH XÁC sang đúng 4 định dạng chuẩn sau. KHÔNG thêm lời giải thích, KHÔNG bọc trong markdown \`\`\`, CHỈ trả về nội dung đề đã chuẩn hóa.

1. TRẮC NGHIỆM (1 hoặc nhiều đáp án đúng, dùng dấu chấm sau A. B. C. D., thêm dấu * trước đáp án đúng):
Câu 1: Nội dung câu hỏi
*A. Đáp án đúng
B. Đáp án B
C. Đáp án C
D. Đáp án D

2. ĐÚNG / SAI (dùng dấu ngoặc đơn sau A) B) C) D), thêm dấu * trước nhận định ĐÚNG; nếu chỉ có 2 ý thì là Đúng/Sai đơn, từ 3 ý trở lên là Đúng/Sai nhiều ý):
Câu 2. Nhập nội dung câu hỏi Đúng/Sai ở đây:
*A) Nhận định đúng 1
B) Nhận định sai 2
*C) Nhận định đúng 3
D) Nhận định sai 4

3. TRẢ LỜI NGẮN (không có A/B/C/D, dòng đáp án bắt đầu bằng "Đáp án:", nhiều đáp án đúng ngăn cách bởi " | "):
Câu 3. Nhập câu hỏi trả lời ngắn ở đây?
Đáp án: Đáp án đúng 1 | Đáp án đúng 2

4. SẮP XẾP TRÌNH TỰ (các mục dùng A. B. C. D. KHÔNG có dấu *, dòng dưới ghi "Đáp án:" kèm thứ tự các chữ cái cách nhau bởi " – "):
Câu 4. Hãy sắp xếp các sự kiện sau theo đúng trình tự:
A. Sự kiện 1
B. Sự kiện 2
C. Sự kiện 3
D. Sự kiện 4
Đáp án: B – A – D – C

QUY TẮC BẮT BUỘC:
- Giữ nguyên các dòng tiêu đề phần (ví dụ: PHẦN 1. ..., PHẦN II. ...) nếu đề gốc có.
- Giữ nguyên ngôn ngữ gốc của câu hỏi/đáp án (tiếng Việt, tiếng Trung, tiếng Anh...), không tự ý dịch.
- Giữa các câu cách nhau 1 dòng trống.
- XỬ LÝ THÔNG MINH THEO 3 TRƯỜNG HỢP ĐẦU VÀO:
  1) Đề thi thô ĐÃ CÓ đáp án (hoặc có bảng đáp án ở cuối bài): giữ nguyên đáp án gốc, tự ghép vào từng câu theo đúng 4 định dạng trên.
  2) Đề thi thô CHƯA CÓ đáp án: tự phân tích kiến thức, xác định chính xác đáp án đúng cho từng câu rồi đánh dấu * hoặc ghi dòng "Đáp án:" đúng định dạng.
  3) Tài liệu học tập / bài giảng / ghi chú / văn bản thông tin thô (chưa phải câu hỏi): đọc kỹ toàn bộ nội dung, bao quát ĐẦY ĐỦ mọi ý chính, khái niệm, công thức, chi tiết quan trọng và TỰ TẠO bộ câu hỏi ôn tập (kết hợp linh hoạt Trắc nghiệm, Đúng/Sai, Trả lời ngắn, Sắp xếp trình tự nếu phù hợp) để đảm bảo người học ôn đủ kiến thức không sót ý nào.`;

        const showAiLoading = (msg) => {
          let ov = document.getElementById('qp-ai-loading-overlay');
          if (!ov) {
            if (!document.getElementById('qp-ai-anim-style')) {
              const st = document.createElement('style');
              st.id = 'qp-ai-anim-style';
              st.textContent = '@keyframes qpAiBar{0%{transform:translateX(-100%)}50%{transform:translateX(60%)}100%{transform:translateX(220%)}}@keyframes qpAiSpin{to{transform:rotate(360deg)}}';
              document.head.appendChild(st);
            }
            ov = document.createElement('div');
            ov.id = 'qp-ai-loading-overlay';
            ov.style.cssText = 'position:fixed;inset:0;z-index:9999;background:rgba(15,23,42,0.55);backdrop-filter:blur(4px);display:flex;align-items:center;justify-content:center;padding:16px;';
            ov.innerHTML = `
              <div style="width:100%;max-width:360px;background:var(--card,#FFFFFF);color:var(--foreground,#111827);border:1px solid var(--border,#E5E7EB);border-radius:20px;padding:22px 20px;box-shadow:0 20px 50px rgba(0,0,0,0.22);text-align:center;">
                <div style="width:44px;height:44px;margin:0 auto 12px;border-radius:50%;border:3.5px solid rgba(70,23,143,0.18);border-top-color:#E11D74;animation:qpAiSpin 0.85s linear infinite;"></div>
                <div id="qp-ai-loading-title" style="font-weight:800;font-size:15px;margin-bottom:6px;"></div>
                <div style="font-size:12px;color:var(--muted-foreground,#64748B);margin-bottom:14px;">Quá trình này có thể mất 10–30 giây tùy độ dài nội dung...</div>
                <div style="width:100%;height:7px;background:rgba(148,163,184,0.22);border-radius:999px;overflow:hidden;">
                  <div style="width:45%;height:100%;background:linear-gradient(90deg,#46178F,#E11D74);border-radius:999px;animation:qpAiBar 1.35s ease-in-out infinite;"></div>
                </div>
              </div>`;
            document.body.appendChild(ov);
          }
          const t = ov.querySelector('#qp-ai-loading-title');
          if (t) t.textContent = msg || 'AI đang phân tích và tạo đề...';
          ov.style.display = 'flex';
        };

        const hideAiLoading = () => {
          const ov = document.getElementById('qp-ai-loading-overlay');
          if (ov) ov.style.display = 'none';
        };

        const openAiConfigModal = () => new Promise((resolve) => {
          const old = document.getElementById('qp-ai-config-modal');
          if (old) old.remove();

          const ov = document.createElement('div');
          ov.id = 'qp-ai-config-modal';
          ov.style.cssText = 'position:fixed;inset:0;z-index:9998;background:rgba(15,23,42,0.52);backdrop-filter:blur(4px);display:flex;align-items:center;justify-content:center;padding:16px;';
          ov.innerHTML = `
            <div style="width:100%;max-width:440px;background:var(--card,#FFFFFF);color:var(--foreground,#111827);border:1px solid var(--border,#E5E7EB);border-radius:22px;overflow:hidden;box-shadow:0 24px 60px rgba(0,0,0,0.24);">
              <div style="padding:16px 20px;border-bottom:1px solid var(--border,#E5E7EB);display:flex;align-items:center;justify-content:space-between;">
                <div style="font-weight:900;font-size:15px;">✨ Tùy chọn AI tạo & lọc đề</div>
                <button type="button" id="qp-ai-cfg-close" style="width:30px;height:30px;border-radius:10px;border:1px solid var(--border,#E5E7EB);background:var(--background,#F6F7FB);cursor:pointer;font-weight:700;">✕</button>
              </div>
              <div style="padding:16px 20px;display:flex;flex-direction:column;gap:12px;max-height:72vh;overflow-y:auto;">
                <label id="qp-ai-opt-default" style="display:flex;gap:10px;align-items:flex-start;padding:12px;border-radius:14px;border:2px solid #E11D74;background:rgba(225,29,116,0.05);cursor:pointer;">
                  <input type="radio" name="qp-ai-mode" value="default" checked style="margin-top:3px;accent-color:#E11D74;" />
                  <div>
                    <div style="font-weight:800;font-size:13.5px;">1. Mặc định (Tự động)</div>
                    <div style="font-size:12px;color:var(--muted-foreground,#64748B);margin-top:2px;">Chuẩn hóa đề thô (giữ đáp án có sẵn hoặc tự giải) hoặc tự động tạo câu hỏi từ tài liệu.</div>
                  </div>
                </label>

                <label id="qp-ai-opt-custom" style="display:flex;gap:10px;align-items:flex-start;padding:12px;border-radius:14px;border:1.5px solid var(--border,#E5E7EB);background:var(--background,#F6F7FB);cursor:pointer;">
                  <input type="radio" name="qp-ai-mode" value="custom" style="margin-top:3px;accent-color:#E11D74;" />
                  <div style="flex:1;">
                    <div style="font-weight:800;font-size:13.5px;">2. Chọn bố cục đề (Cho tài liệu / bài học)</div>
                    <div style="font-size:12px;color:var(--muted-foreground,#64748B);margin-top:2px;">Tự chọn số lượng câu hỏi cho từng dạng đề web hỗ trợ.</div>
                  </div>
                </label>

                <div id="qp-ai-custom-box" style="display:none;padding:14px;border-radius:14px;border:1px solid var(--border,#E5E7EB);background:var(--background,#F6F7FB);flex-direction:column;gap:10px;">
                  <div style="display:flex;align-items:center;justify-content:space-between;font-size:13px;">
                    <span style="font-weight:700;">Trắc nghiệm (A. B. C. D.)</span>
                    <input id="qp-ai-cnt-mcq" type="number" min="0" max="50" value="5" style="width:68px;padding:5px 8px;border-radius:8px;border:1px solid var(--border,#CBD5E1);background:var(--card,#FFFFFF);text-align:center;font-weight:700;" />
                  </div>
                  <div style="display:flex;align-items:center;justify-content:space-between;font-size:13px;">
                    <span style="font-weight:700;">Đúng / Sai đơn (2 ý)</span>
                    <input id="qp-ai-cnt-tf2" type="number" min="0" max="50" value="2" style="width:68px;padding:5px 8px;border-radius:8px;border:1px solid var(--border,#CBD5E1);background:var(--card,#FFFFFF);text-align:center;font-weight:700;" />
                  </div>
                  <div style="display:flex;align-items:center;justify-content:space-between;font-size:13px;">
                    <span style="font-weight:700;">Đúng / Sai 4 ý (A) B) C) D))</span>
                    <input id="qp-ai-cnt-tf4" type="number" min="0" max="50" value="2" style="width:68px;padding:5px 8px;border-radius:8px;border:1px solid var(--border,#CBD5E1);background:var(--card,#FFFFFF);text-align:center;font-weight:700;" />
                  </div>
                  <div style="display:flex;align-items:center;justify-content:space-between;font-size:13px;">
                    <span style="font-weight:700;">Trả lời ngắn</span>
                    <input id="qp-ai-cnt-short" type="number" min="0" max="50" value="2" style="width:68px;padding:5px 8px;border-radius:8px;border:1px solid var(--border,#CBD5E1);background:var(--card,#FFFFFF);text-align:center;font-weight:700;" />
                  </div>
                  <div style="display:flex;align-items:center;justify-content:space-between;font-size:13px;">
                    <span style="font-weight:700;">Sắp xếp trình tự</span>
                    <input id="qp-ai-cnt-order" type="number" min="0" max="50" value="1" style="width:68px;padding:5px 8px;border-radius:8px;border:1px solid var(--border,#CBD5E1);background:var(--card,#FFFFFF);text-align:center;font-weight:700;" />
                  </div>
                  <div style="padding-top:8px;border-top:1px dashed var(--border,#CBD5E1);display:flex;align-items:center;justify-content:space-between;font-size:13px;font-weight:800;color:#E11D74;">
                    <span>Tổng số câu sẽ tạo:</span>
                    <span id="qp-ai-cnt-total">12 câu</span>
                  </div>
                </div>
              </div>
              <div style="padding:12px 20px;border-top:1px solid var(--border,#E5E7EB);display:flex;justify-content:flex-end;gap:8px;background:var(--background,#F6F7FB);">
                <button type="button" id="qp-ai-cfg-cancel" style="padding:8px 14px;border-radius:10px;border:1px solid var(--border,#E5E7EB);background:var(--card,#FFFFFF);font-weight:700;font-size:13px;cursor:pointer;">Hủy</button>
                <button type="button" id="qp-ai-cfg-run" style="padding:8px 16px;border-radius:10px;border:none;background:#E11D74;color:#FFFFFF;font-weight:800;font-size:13px;cursor:pointer;">✨ Bắt đầu chạy AI</button>
              </div>
            </div>`;
          document.body.appendChild(ov);

          const radios = ov.querySelectorAll('input[name="qp-ai-mode"]');
          const customBox = ov.querySelector('#qp-ai-custom-box');
          const optDef = ov.querySelector('#qp-ai-opt-default');
          const optCus = ov.querySelector('#qp-ai-opt-custom');
          const inputs = ['mcq', 'tf2', 'tf4', 'short', 'order'].map(k => ov.querySelector('#qp-ai-cnt-' + k));
          const totalEl = ov.querySelector('#qp-ai-cnt-total');

          const updateTotal = () => {
            const sum = inputs.reduce((acc, inp) => acc + Math.max(0, parseInt(inp.value, 10) || 0), 0);
            totalEl.textContent = sum + ' câu';
            return sum;
          };
          inputs.forEach(inp => inp.addEventListener('input', updateTotal));

          const syncModeUI = () => {
            const mode = ov.querySelector('input[name="qp-ai-mode"]:checked').value;
            const isCus = mode === 'custom';
            customBox.style.display = isCus ? 'flex' : 'none';
            optDef.style.borderColor = isCus ? 'var(--border,#E5E7EB)' : '#E11D74';
            optDef.style.background = isCus ? 'var(--background,#F6F7FB)' : 'rgba(225,29,116,0.05)';
            optCus.style.borderColor = isCus ? '#E11D74' : 'var(--border,#E5E7EB)';
            optCus.style.background = isCus ? 'rgba(225,29,116,0.05)' : 'var(--background,#F6F7FB)';
          };
          radios.forEach(r => r.addEventListener('change', syncModeUI));

          const close = (val) => { ov.remove(); resolve(val); };
          ov.querySelector('#qp-ai-cfg-close').addEventListener('click', () => close(null));
          ov.querySelector('#qp-ai-cfg-cancel').addEventListener('click', () => close(null));
          ov.addEventListener('click', (ev) => { if (ev.target === ov) close(null); });
          ov.querySelector('#qp-ai-cfg-run').addEventListener('click', () => {
            const mode = ov.querySelector('input[name="qp-ai-mode"]:checked').value;
            if (mode === 'custom') {
              const counts = {
                mcq: Math.max(0, parseInt(inputs[0].value, 10) || 0),
                tf2: Math.max(0, parseInt(inputs[1].value, 10) || 0),
                tf4: Math.max(0, parseInt(inputs[2].value, 10) || 0),
                short: Math.max(0, parseInt(inputs[3].value, 10) || 0),
                order: Math.max(0, parseInt(inputs[4].value, 10) || 0)
              };
              const total = counts.mcq + counts.tf2 + counts.tf4 + counts.short + counts.order;
              if (total <= 0) {
                alert('Vui lòng nhập ít nhất 1 câu hỏi muốn tạo.');
                return;
              }
              close({ mode: 'custom', counts, total });
            } else {
              close({ mode: 'default' });
            }
          });
        });

        btnAi.addEventListener('click', async () => {
          if (btnAi.disabled) return;
          const ta = document.getElementById('exam-editor-textarea') || document.querySelector('#view-editor textarea');
          if (!ta) return;
          const rawText = ta.value.trim();
          if (!rawText) {
            alert('Vui lòng dán nội dung đề thô hoặc tài liệu vào khung soạn đề bên dưới trước khi bấm AI Lọc đề.');
            ta.focus();
            return;
          }

          const cfg = await openAiConfigModal();
          if (!cfg) return;

          const model = 'gemini-3.5-flash-lite';
          const origBtnText = btnAi.textContent;
          btnAi.disabled = true;
          btnAi.textContent = '⏳ Đang chạy AI...';
          showAiLoading(cfg.mode === 'custom' ? `AI đang tạo ${cfg.total} câu hỏi theo bố cục...` : 'AI đang phân tích và lọc đề...');

          try {
            let userPrompt = rawText;
            if (cfg.mode === 'custom') {
              const reqLines = [];
              if (cfg.counts.mcq > 0) reqLines.push(`- ${cfg.counts.mcq} câu Trắc nghiệm (A. B. C. D., có dấu * trước đáp án đúng)`);
              if (cfg.counts.tf2 > 0) reqLines.push(`- ${cfg.counts.tf2} câu Đúng / Sai đơn (CHỈ CÓ ĐÚNG 2 ý A) và B), có dấu * trước nhận định đúng)`);
              if (cfg.counts.tf4 > 0) reqLines.push(`- ${cfg.counts.tf4} câu Đúng / Sai 4 ý (CÓ ĐỦ 4 ý A) B) C) D), có dấu * trước các nhận định đúng)`);
              if (cfg.counts.short > 0) reqLines.push(`- ${cfg.counts.short} câu Trả lời ngắn (không có A/B/C/D, có dòng "Đáp án: ...")`);
              if (cfg.counts.order > 0) reqLines.push(`- ${cfg.counts.order} câu Sắp xếp trình tự (A. B. C. D. không có dấu *, dòng dưới ghi "Đáp án: ..." cách nhau bởi " – ")`);
              userPrompt = `YÊU CẦU BỐ CỤC BẮT BUỘC: Dựa trên tài liệu bên dưới, hãy tạo TỔNG CỘNG ĐÚNG ${cfg.total} câu hỏi phủ đầy đủ kiến thức quan trọng, chia đúng số lượng từng dạng như sau:\n${reqLines.join('\n')}\n\nNỘI DUNG TÀI LIỆU:\n${rawText}`;
            }

            const url = `/api/ai?model=${encodeURIComponent(model)}`;
            const resp = await fetch(url, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                systemInstruction: { parts: [{ text: AI_SYSTEM_PROMPT }] },
                contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
                generationConfig: { temperature: cfg.mode === 'custom' ? 0.35 : 0.25 }
              })
            });
            const data = await resp.json();
            if (!resp.ok) {
              throw new Error((data && data.error && data.error.message) || ('HTTP ' + resp.status));
            }
            let out = (data && data.candidates && data.candidates[0] && data.candidates[0].content && data.candidates[0].content.parts)
              ? data.candidates[0].content.parts.map(p => p.text || '').join('\n')
              : '';
            out = out.replace(/^```[a-zA-Z]*\r?\n/, '').replace(/\r?\n```\s*$/, '').trim();
            if (!out) throw new Error('AI không trả về nội dung.');

            ta.value = out + '\n';
            ta.dispatchEvent(new Event('input', { bubbles: true }));
          } catch (err) {
            alert('Lỗi gọi AI: ' + (err.message || err));
          } finally {
            hideAiLoading();
            btnAi.disabled = false;
            btnAi.textContent = origBtnText;
          }
        });
      }
            if (false) {
        btnOrder.addEventListener('click', () => {
          const ta = document.getElementById('exam-editor-textarea') || document.querySelector('#view-editor textarea');
          if (!ta) return;
          const nums = Array.from(ta.value.matchAll(/^\s*Câu\s+(\d+)\b/gmi)).map(m => parseInt(m[1], 10));
          const nextNum = nums.length ? (Math.max(...nums) + 1) : 1;
          const tpl = '\n\nCâu ' + nextNum + '. Hãy sắp xếp các sự kiện sau theo đúng trình tự:\nA. Sự kiện 1\nB. Sự kiện 2\nC. Sự kiện 3\nD. Sự kiện 4\nĐáp án: B – A – D – C\n';
          const pos = ta.selectionEnd ?? ta.value.length;
          ta.value = ta.value.slice(0, pos) + tpl + ta.value.slice(pos);
          ta.focus();
          ta.dispatchEvent(new Event('input', { bubbles: true }));
        });
      }
      btnShort.addEventListener('click', () => {
        const ta = document.getElementById('exam-editor-textarea') || document.querySelector('#view-editor textarea');
        if (!ta) return;
        const nums = Array.from(ta.value.matchAll(/^\s*Câu\s+(\d+)\b/gmi)).map(m => parseInt(m[1], 10));
        const nextNum = nums.length ? (Math.max(...nums) + 1) : 1;
        const tpl = '\n\nCâu ' + nextNum + '. Nhập câu hỏi trả lời ngắn ở đây?\nĐáp án: Đáp án đúng 1 | Đáp án đúng 2\n';
        const pos = ta.selectionEnd ?? ta.value.length;
        ta.value = ta.value.slice(0, pos) + tpl + ta.value.slice(pos);
        ta.dispatchEvent(new Event('input', { bubbles: true }));
        ta.focus();
      });
    }
    if (btnInsertTf) {
      /* qp_insert_tf_multi_btn */
      btnInsertTf.addEventListener('click', () => {
        const ta = document.getElementById('exam-editor-textarea') || document.querySelector('#view-editor textarea');
        if (!ta) return;
        const nums = Array.from(ta.value.matchAll(/^\s*Câu\s+(\d+)\b/gmi)).map(m => parseInt(m[1], 10));
        const nextNum = nums.length ? (Math.max(...nums) + 1) : 1;
        const tpl = '\n\nCâu ' + nextNum + '. Nhập nội dung câu hỏi Đúng/Sai ở đây:\n*A) Nhận định đúng 1\nB) Nhận định sai 2\n*C) Nhận định đúng 3\nD) Nhận định sai 4\n';
        const pos = ta.selectionEnd ?? ta.value.length;
        ta.value = ta.value.slice(0, pos) + tpl + ta.value.slice(pos);
        ta.focus();
        ta.dispatchEvent(new Event('input', { bubbles: true }));
      });
    }

    const btnToggleAllSec = document.getElementById('btn-toggle-all-sec-collapse');
    if (btnToggleAllSec) {
      btnToggleAllSec.addEventListener('click', () => {
        const secs = state.parsed ? state.parsed.sections : [];
        if (secs.length === 0) return;
        const allCollapsed = secs.every(s => collapsedSectionIds.has(s.id));
        if (allCollapsed) collapsedSectionIds.clear();
        else secs.forEach(s => collapsedSectionIds.add(s.id));
        SoundFX.click();
        updateParsedPreview(true);
      });
    }

    const btnJump = document.getElementById('btn-editor-jump-q');
    const inpJump = document.getElementById('editor-jump-q-input');
    if (btnJump) btnJump.addEventListener('click', jumpToQuestionNumber);
    if (inpJump) {
      inpJump.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          jumpToQuestionNumber();
        }
      });
    }

    applyPaneLayout();
  }

  function syncEditorBackdrop() {
    const rendered = renderNumberedHighlightedHtml(el.editorTextarea.value);
    el.editorBackdrop.innerHTML = rendered.html;
    if (el.codeLineCount) el.codeLineCount.textContent = `${rendered.lineCount} dòng`;
    el.editorBackdrop.scrollTop = el.editorTextarea.scrollTop;
  }

  function setEditorSubView(mode) {
    ensureExtraEditorBindings();
    state.editorSubView = 'split';
    showCardsPane = true;
    showCodePane = true;
    applyPaneLayout();
    if (QP.persistRoute) QP.persistRoute();
  }

  function toggleCardDensity() {
    compactMode = !compactMode;
    const btn = document.getElementById('btn-toggle-card-density');
    if (btn) {
      btn.innerHTML = compactMode ? `<span>Chi tiết</span>` : `<span>Thu gọn</span>`;
    }
    updateParsedPreview(true);
  }

  function toggleOptionCorrectInCode(qKey, optIdx, multiMode = false) {
    const parsed = state.parsed || parseExamText(el.editorTextarea.value);
    const q = parsed.allQuestions.find(item => item.qKey === qKey);
    if (!q || !q.options || optIdx < 0 || optIdx >= q.options.length) return;

    const allowMulti = multiMode && q.questionType !== 'tf';
    const lines = el.editorTextarea.value.replace(/\r\n?/g, '\n').split('\n');
    const edits = [];

    q.options.forEach((opt, i) => {
      if (typeof opt.lineIndex !== 'number' || typeof opt.markerStart !== 'number') return;
      let wantCorrect;
      if (allowMulti) {
        wantCorrect = i === optIdx ? !opt.isCorrect : opt.isCorrect;
      } else {
        if (i === optIdx) {
          wantCorrect = q.questionType === 'tf'
            ? true
            : !(opt.isCorrect && q.correctIndices.length === 1);
        } else {
          wantCorrect = false;
        }
      }
      if (wantCorrect !== opt.isCorrect) {
        edits.push({
          lineIndex: opt.lineIndex,
          markerStart: opt.markerStart,
          markerEnd: opt.markerEnd,
          wantCorrect
        });
      }
    });

    if (edits.length === 0) return;

    edits.sort((a, b) => (b.lineIndex - a.lineIndex) || (b.markerStart - a.markerStart));

    for (const ed of edits) {
      const line = lines[ed.lineIndex];
      if (typeof line !== 'string') continue;
      const marker = line.slice(ed.markerStart, ed.markerEnd);
      const cleanMarker = marker.replace(/^\*\s*/, '');
      const nextMarker = ed.wantCorrect ? `*${cleanMarker}` : cleanMarker;
      lines[ed.lineIndex] = line.slice(0, ed.markerStart) + nextMarker + line.slice(ed.markerEnd);
    }

    const prevTaScroll = el.editorTextarea.scrollTop;
    const prevListScroll = el.parsedPreviewList ? el.parsedPreviewList.scrollTop : 0;

    el.editorTextarea.value = lines.join('\n');
    el.editorTextarea.scrollTop = prevTaScroll;
    syncEditorBackdrop();
    el.editorBackdrop.scrollTop = prevTaScroll;
    updateParsedPreview(false);
    if (el.parsedPreviewList) el.parsedPreviewList.scrollTop = prevListScroll;
    SoundFX.click();
  }

  function appendOptionToQuestion(qKey) {
    const parsed = state.parsed || parseExamText(el.editorTextarea.value);
    const q = parsed.allQuestions.find(item => item.qKey === qKey);
    if (!q) return;

    const letters = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];
    if (q.options.length >= letters.length) {
      showToast('Tối đa 8 đáp án (A–H)', 'info');
      return;
    }
    const nextLetter = letters[q.options.length];
    const lines = el.editorTextarea.value.replace(/\r\n?/g, '\n').split('\n');
    const insertAt = Math.min(lines.length, (typeof q.lastLineIndex === 'number' ? q.lastLineIndex : q.lineNumber - 1) + 1);
    lines.splice(insertAt, 0, `${nextLetter}. Đáp án ${nextLetter}`);

    const prevListScroll = el.parsedPreviewList ? el.parsedPreviewList.scrollTop : 0;
    el.editorTextarea.value = lines.join('\n');
    syncEditorBackdrop();
    updateParsedPreview(false);
    if (el.parsedPreviewList) el.parsedPreviewList.scrollTop = prevListScroll;
    if (showCodePane) jumpEditorToLine(insertAt + 1);
    SoundFX.click();
  }

  function getQExtraBadgesHtml(qKey) {
    const ex = getQExtra(qKey);
    const pills = [];
    if (ex.timeMode === 'none') pills.push(`<span class="text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-700 inline-flex items-center gap-1">${icon('infinity', 11)}</span>`);
    if (ex.timeMode === 'custom') pills.push(`<span class="text-[10px] font-bold px-1.5 py-0.5 rounded bg-indigo-500/15 text-indigo-700 inline-flex items-center gap-1">${icon('clock', 11)}<span>${ex.customTime}s</span></span>`);
    if (ex.pointsMultiplier === 2) pills.push(`<span class="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-700">x2</span>`);
    if (ex.pointsMultiplier === 0) pills.push(`<span class="text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-500/15 text-slate-600">0đ</span>`);
    if (ex.lockOptionOrder) pills.push(`<span class="text-[10px] font-bold px-1.5 py-0.5 rounded bg-purple-500/15 text-purple-700 inline-flex items-center gap-1">${icon('lock', 11)}<span>A-D</span></span>`);
    return pills.join('');
  }

  function updateAutosaveBadge() {
    if (!el.autosaveStatusBadge) return;
    const user = QP.store.getActiveUser();
    if (!user) {
      el.autosaveStatusBadge.textContent = '';
      if (el.examTitleInput) el.examTitleInput.style.borderColor = '';
      return;
    }
    if (state.titleDuplicateError) {
      el.autosaveStatusBadge.innerHTML = `<span class="inline-flex items-center gap-1">${icon('alert', 12)}<span>Trùng tên bộ đề — chưa lưu</span></span>`;
      el.autosaveStatusBadge.style.color = '#E21B3C';
      if (el.examTitleInput) el.examTitleInput.style.borderColor = '#E21B3C';
      return;
    }
    if (el.examTitleInput) el.examTitleInput.style.borderColor = '';
    if (state.currentExamId && state.library.some(e => e.id === state.currentExamId)) {
      el.autosaveStatusBadge.innerHTML = `<span class="inline-flex items-center gap-1">${icon('check', 12)}<span>Đã lưu</span></span>`;
      el.autosaveStatusBadge.style.color = '#26890C';
    } else {
      el.autosaveStatusBadge.textContent = '';
    }
    if (el.libraryCountBadge) el.libraryCountBadge.textContent = String(state.library.length);
  }

  function renderCompactCard(q) {
    const ex = getQExtra(q.qKey);
    const isTf = q.questionType === 'tf';
    let statusBadge;
    if (!q.isValid) {
      statusBadge = `<span class="text-[11px] font-bold px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-600 shrink-0 inline-flex items-center">${icon('alert', 12)}</span>`;
    } else if (isTf) {
      const correctOpt = q.options.find(o => o.isCorrect);
      const isTrueAns = correctOpt && correctOpt.tfRole === 'true';
      statusBadge = isTrueAns
        ? `<span class="text-[11px] font-bold px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-700 shrink-0 inline-flex items-center gap-1">${icon('check', 11)}<span>Đúng</span></span>`
        : `<span class="text-[11px] font-bold px-2 py-0.5 rounded bg-rose-500/15 text-rose-700 shrink-0 inline-flex items-center gap-1">${icon('x', 11)}<span>Sai</span></span>`;
    } else {
      statusBadge = `<span class="text-[11px] font-bold px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-700 shrink-0">${q.options.filter(o => o.isCorrect).map(o => o.letter).join(',')}</span>`;
    }
    return `
      <div data-q-card-key="${escapeHtml(q.qKey)}" class="px-3 py-2 rounded-xl bg-white border border-[#E5E7EB] hover:border-purple-300 transition flex items-center justify-between gap-2">
        <button type="button" data-jump-line="${q.lineNumber}" title="Nhảy tới dòng ${q.lineNumber}" class="preview-q-jump text-left flex-1 min-w-0 focus:outline-none">
          <div class="text-xs font-bold truncate">
            <span class="text-slate-900">${escapeHtml(q.label)}.</span>
            ${isTf ? `<span class="text-[10px] font-bold px-1.5 py-0.5 rounded ml-1" style="background:rgba(201,59,118,0.10);color:#C93B76;">Đ/S</span>` : ''}
            <span class="font-semibold text-slate-700"> ${escapeHtml(q.text.split('\n')[0] || '...')}</span>
          </div>
        </button>
        <div class="flex items-center gap-1 shrink-0">
          ${ex.image ? `<span class="text-pink-600">${icon('image', 13)}</span>` : ''}
          ${statusBadge}
          <button type="button" data-quick-img="${escapeHtml(q.qKey)}" title="Thêm / Đổi ảnh" class="w-7 h-7 rounded-lg border border-[#E5E7EB] bg-[#F8FAFC] hover:border-pink-400 flex items-center justify-center text-pink-600">${icon('image', 13)}</button>
          <button type="button" data-open-qset="${escapeHtml(q.qKey)}" title="Cài đặt câu" class="w-7 h-7 rounded-lg border border-[#E5E7EB] bg-[#F8FAFC] hover:border-purple-400 flex items-center justify-center text-slate-600">${icon('settings', 13)}</button>
        </div>
      </div>`;
  }

  function renderDetailedCard(q) {
    const ex = getQExtra(q.qKey);
    const extraBadges = getQExtraBadgesHtml(q.qKey);
    const isTf = q.questionType === 'tf';

    let optionsHtml = '';
    if (isTf) {
      const ordered = q.options
        .map((o, idx) => ({ o, idx }))
        .sort((a, b) => (a.o.tfRole === 'true' ? -1 : b.o.tfRole === 'true' ? 1 : a.idx - b.idx));

      optionsHtml = `
        <div class="grid grid-cols-2 gap-2.5">
          ${ordered.map(({ o, idx }) => {
            const roleClass = (q.correctIndices && q.correctIndices.length > 0) ? (o.isCorrect ? 'is-tf-true' : 'is-tf-false') : (o.tfRole === 'true' ? 'is-tf-true' : 'is-tf-false');
            const tfLetter = o.tfRole === 'true' ? 'A' : 'B';
            return `
              <button type="button" data-pick-q="${escapeHtml(q.qKey)}" data-pick-opt="${idx}" title="Bấm chọn làm đáp án đúng" class="ed-opt-btn ed-tf-btn ${roleClass} ${o.isCorrect ? 'is-correct' : ''}">
                <span class="ed-opt-letter">${tfLetter}</span>
                <span class="ed-opt-text flex-1 min-w-0 font-bold">${escapeHtml(o.text || (o.tfRole === 'true' ? 'Đúng' : 'Sai'))}</span>
                ${o.isCorrect ? `<span class="ed-opt-check">${icon('check', 15)}</span>` : ''}
              </button>`;
          }).join('')}
        </div>`;
    } else if (q.questionType === 'short' && Array.isArray(q.shortAnswers) && q.shortAnswers.length > 0) {
      /* qp_short_editor_card */
      optionsHtml = `
        <div class="flex flex-wrap items-center gap-1.5">
          <span class="text-xs font-bold text-slate-500 mr-0.5">Đáp án đúng:</span>
          ${q.shortAnswers.map((ans) => `
            <span class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-100/90 text-emerald-800 border border-emerald-300 text-xs font-extrabold">
              ${icon('check', 12)}
              <span>${escapeHtml(ans)}</span>
            </span>
          `).join('')}
        </div>`;
    } else if (q.questionType === 'order' && q.options.length > 0) {
      /* qp_order_editor_card */
      const curOrder = Array.isArray(q.correctOrder) ? q.correctOrder : [];
      optionsHtml = `
        <div class="rounded-2xl p-3 bg-indigo-50/50 border border-indigo-200/80 flex flex-col gap-2.5">
          <div class="flex flex-wrap items-center justify-between gap-2 text-[11.5px] font-bold">
            <div class="flex items-center gap-1.5 text-indigo-700">
              <span class="px-2 py-0.5 rounded-full bg-indigo-600 text-white text-[10px] font-extrabold uppercase tracking-wide">Sắp xếp</span>
              <span>Thứ tự: <strong class="text-pink-600">${curOrder.length ? curOrder.join(' → ') : 'Chưa chọn'}</strong></span>
            </div>
            <button type="button" data-order-clear-line="${q.lineNumber}" data-order-end-line="${q.lastLineIndex}"
              class="px-2.5 py-0.5 rounded-lg bg-white hover:bg-rose-50 text-rose-600 border border-rose-200 transition shadow-xs">
              Bỏ đánh dấu tất cả
            </button>
          </div>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
            ${q.options.map((o) => {
              const rank = curOrder.indexOf(String(o.letter || '').toUpperCase());
              const isPicked = rank >= 0;
              return `
                <button type="button"
                  data-order-pick-letter="${escapeHtml(o.letter)}"
                  data-order-start-line="${q.lineNumber}"
                  data-order-end-line="${q.lastLineIndex}"
                  title="Bấm để đánh số thứ tự (bấm lại để hủy và dồn số)"
                  class="relative px-3.5 py-2.5 rounded-xl border-2 text-left flex items-center gap-2 transition ${isPicked ? 'bg-white border-indigo-500 shadow-sm' : 'bg-white/80 border-dashed border-indigo-200 hover:border-indigo-400'}">
                  ${isPicked ? `<span class="absolute -top-2.5 -right-2 w-6 h-6 rounded-full bg-indigo-600 text-white text-xs font-black flex items-center justify-center shadow ring-2 ring-white">${rank + 1}</span>` : ''}
                  <span class="w-6 h-6 rounded-lg text-xs font-black flex items-center justify-center shrink-0 ${isPicked ? 'bg-indigo-100 text-indigo-700' : 'bg-slate-100 text-slate-500'}">${escapeHtml(o.letter)}</span>
                  <span class="flex-1 min-w-0 text-sm font-semibold text-slate-800 break-words whitespace-pre-wrap">${escapeHtml(o.text || '...')}</span>
                </button>`;
            }).join('')}
          </div>
        </div>`;
    } else if (q.options.length > 0) {
      const getVisualWidth = (str) => {
        let maxW = 0;
        for (const line of String(str || '').trim().split('\n')) {
          let w = 0;
          for (const ch of line) {
            w += /[\u2E80-\u9FFF\uF900-\uFAFF\uFE30-\uFE4F\uFF00-\uFFEF\u3000-\u303F]/.test(ch) ? 2 : 1;
          }
          if (w > maxW) maxW = w;
        }
        return maxW;
      };
      const hasMultiline = q.options.some(o => (o.text || '').includes('\n'));
      const maxOptWidth = q.options.reduce((m, o) => Math.max(m, getVisualWidth(o.text)), 0);
      let optGridClass = 'grid grid-cols-1 gap-2';
      if (!hasMultiline && q.options.length >= 2 && q.options.length <= 4 && maxOptWidth <= 10) {
        optGridClass = 'grid grid-cols-2 xl:grid-cols-4 gap-2';
      } else if (!hasMultiline && maxOptWidth <= 36) {
        optGridClass = 'grid grid-cols-1 sm:grid-cols-2 gap-2';
      }

      optionsHtml = `
        <div class="${optGridClass}">
          ${q.options.map((o, optIdx) => `
            <button type="button" data-pick-q="${escapeHtml(q.qKey)}" data-pick-opt="${optIdx}" title="Bấm chọn đáp án đúng (giữ Ctrl để chọn nhiều)" class="ed-opt-btn ${o.isCorrect ? 'is-correct' : ''}">
              <span class="ed-opt-letter">${escapeHtml(o.letter)}</span>
              <span class="ed-opt-text flex-1 min-w-0 break-words whitespace-pre-wrap">${escapeHtml(o.text || '...')}</span>
              ${o.isCorrect ? `<span class="ed-opt-check">${icon('check', 15)}</span>` : ''}
            </button>
          `).join('')}
        </div>`;
    } else if (q.questionType === 'tf_multi' && Array.isArray(q.tfStatements) && q.tfStatements.length > 0) {
      /* qp_tf_multi_editor_card */
      optionsHtml = `
        <div class="flex flex-col gap-2">
          ${q.tfStatements.map((st) => `
            <button type="button" data-tf-toggle-line="${st.lineIndex}" title="Bấm để đổi nhanh Đúng / Sai" class="ed-opt-btn ${st.isTrue ? 'is-correct' : ''} flex items-center justify-between gap-2 text-left">
              <div class="flex items-center gap-2 flex-1 min-w-0">
                <span class="ed-opt-letter">${escapeHtml(st.letter)})</span>
                <span class="ed-opt-text flex-1 min-w-0 break-words whitespace-pre-wrap">${escapeHtml(st.text || '...')}</span>
              </div>
              <span class="shrink-0 text-[11px] font-extrabold px-2.5 py-0.5 rounded-md ${st.isTrue ? 'bg-emerald-600 text-white' : 'bg-rose-100 text-rose-700'}">${st.isTrue ? 'Đúng' : 'Sai'}</span>
            </button>
          `).join('')}
        </div>`;
    }

    return `
      <div data-q-card-key="${escapeHtml(q.qKey)}" class="p-3.5 rounded-xl bg-white border border-[#E5E7EB] hover:border-slate-300 transition space-y-2.5 shadow-2xs">
        <div class="flex items-center justify-between gap-2">
          <div class="flex flex-wrap items-center gap-1.5 min-w-0">
            <button type="button" data-jump-line="${q.lineNumber}" title="Nhảy tới dòng ${q.lineNumber}" class="preview-q-jump font-black text-sm text-slate-900 hover:text-purple-700 transition focus:outline-none">${escapeHtml(q.label)}.</button>
            ${isTf ? `<span class="ed-tf-tag text-[11px] font-bold px-2 py-0.5 rounded-full">Đúng / Sai</span>` : ''}
            <span class="text-[11px] font-semibold text-slate-400">dòng ${q.lineNumber}</span>
            ${!q.isValid ? `<span class="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-700 inline-flex items-center gap-1">${icon('alert', 11)}<span>Thiếu đáp án (*)</span></span>` : ''}
            ${extraBadges}
          </div>

          <div class="flex items-center gap-1 shrink-0">
            <button type="button" data-quick-img="${escapeHtml(q.qKey)}" title="${ex.image ? 'Đổi ảnh' : 'Thêm ảnh'}" class="h-7 px-2 rounded-lg text-[11px] font-bold text-slate-600 hover:bg-pink-50 hover:text-pink-600 transition inline-flex items-center gap-1">
              ${icon('image', 13)}<span>${ex.image ? 'Đổi ảnh' : 'Ảnh'}</span>
            </button>
            <button type="button" data-open-qset="${escapeHtml(q.qKey)}" title="Cài đặt câu hỏi" class="h-7 px-2 rounded-lg text-[11px] font-bold text-slate-600 hover:bg-slate-100 transition inline-flex items-center gap-1">
              ${icon('settings', 13)}<span>Cài đặt</span>
            </button>
          </div>
        </div>

        <button type="button" data-jump-line="${q.lineNumber}" class="preview-q-jump block w-full text-left font-medium text-[13.5px] leading-relaxed text-slate-800 whitespace-pre-wrap break-words hover:text-slate-950 focus:outline-none">${escapeHtml(q.text || '(Chưa nhập nội dung câu hỏi)')}</button>

        ${ex.image ? `
          <div class="relative rounded-xl overflow-hidden border border-[#E5E7EB] bg-[#F8FAFC] p-2 flex justify-center">
            <img src="${escapeHtml(ex.image)}" alt="Ảnh minh họa" data-zoom-src="${escapeHtml(ex.image)}" class="preview-thumb-zoom max-h-40 w-auto object-contain rounded-lg cursor-zoom-in" />
            <button type="button" data-del-img="${escapeHtml(q.qKey)}" title="Xóa ảnh" class="absolute top-1.5 right-1.5 w-6 h-6 rounded-lg bg-black/65 text-white hover:bg-red-600 flex items-center justify-center">${icon('x', 12)}</button>
          </div>
        ` : ''}

        ${optionsHtml}

        ${ex.explanation && ex.explanation.trim() ? `
          <div class="text-xs px-2.5 py-1.5 rounded-lg bg-sky-50 border border-sky-200/70 text-sky-900 whitespace-pre-wrap flex items-start gap-1.5">
            ${icon('bulb', 13, 'shrink-0 mt-0.5 text-sky-600')}
            <span>${escapeHtml(ex.explanation.trim())}</span>
          </div>
        ` : ''}

        <div class="flex flex-wrap items-center gap-3 pt-0.5 text-[11.5px] font-semibold text-slate-500">
          ${!isTf ? `<button type="button" data-add-opt="${escapeHtml(q.qKey)}" class="hover:text-purple-700 transition inline-flex items-center gap-1">${icon('plus', 12)}<span>Thêm đáp án</span></button>` : ''}
          <button type="button" data-open-explain="${escapeHtml(q.qKey)}" class="hover:text-purple-700 transition inline-flex items-center gap-1">
            ${icon('bulb', 12)}<span>${ex.explanation && ex.explanation.trim() ? 'Sửa lời giải' : 'Thêm lời giải'}</span>
          </button>
        </div>
      </div>`;
  }

  function updateParsedPreview(skipAutoSave = false) {
    ensureExtraEditorBindings();
    state.rawText = el.editorTextarea.value;
    state.parsed = parseExamText(state.rawText);
    if (!skipAutoSave) {
      persistDraft(notifyQuotaError);
    }
    updateAutosaveBadge();

    const { sections, allQuestions, validCount, warnings } = state.parsed;
    if (state.currentExamId !== lastExamIdForCollapse) {
      collapsedSectionIds.clear();
      lastExamIdForCollapse = state.currentExamId;
    } else {
      const validSecIds = new Set(sections.map(s => s.id));
      for (const id of Array.from(collapsedSectionIds)) {
        if (!validSecIds.has(id)) collapsedSectionIds.delete(id);
      }
    }
    const btnToggleAllSec = document.getElementById('btn-toggle-all-sec-collapse');
    if (btnToggleAllSec) {
      btnToggleAllSec.classList.toggle('hidden', sections.length === 0);
      const allCollapsed = sections.length > 0 && sections.every(s => collapsedSectionIds.has(s.id));
      btnToggleAllSec.innerHTML = allCollapsed ? '<span>Hiện hết</span>' : '<span>Ẩn hết</span>';
    }

    if (el.statSections) el.statSections.textContent = String(sections.length);
    if (el.statQuestions) el.statQuestions.textContent = String(allQuestions.length);
    if (el.statReady) el.statReady.textContent = String(validCount);
    if (el.subtabCardsCount) el.subtabCardsCount.textContent = String(allQuestions.length);

    const inpJump = document.getElementById('editor-jump-q-input');
    if (inpJump) inpJump.max = String(Math.max(1, allQuestions.length));

    if (el.parseStatusPill) {
      if (allQuestions.length === 0) {
        el.parseStatusPill.textContent = 'Trống';
        el.parseStatusPill.style.background = 'rgba(148,163,184,0.18)';
        el.parseStatusPill.style.color = '#64748B';
      } else if (warnings.length === 0) {
        el.parseStatusPill.innerHTML = `<span class="inline-flex items-center gap-1">${icon('check', 12)}<span>Hợp lệ</span></span>`;
        el.parseStatusPill.style.background = 'rgba(38,137,12,0.14)';
        el.parseStatusPill.style.color = '#15803D';
      } else {
        el.parseStatusPill.innerHTML = `<span class="inline-flex items-center gap-1">${icon('alert', 12)}<span>${warnings.length} lỗi</span></span>`;
        el.parseStatusPill.style.background = 'rgba(216,158,0,0.18)';
        el.parseStatusPill.style.color = '#B47B00';
      }
    }

    if (el.parseWarningsBox) {
      if (warnings.length > 0) {
        el.parseWarningsBox.classList.remove('hidden');
        el.parseWarningsBox.innerHTML =
          warnings.slice(0, 4).map(w => `<div class="text-[var(--foreground,#111827)]">• ${escapeHtml(w)}</div>`).join('') +
          (warnings.length > 4 ? `<div class="text-[var(--muted-foreground,#64748B)] font-medium">+${warnings.length - 4} lỗi khác</div>` : '');
      } else {
        el.parseWarningsBox.classList.add('hidden');
      }
    }

    const prevScroll = el.parsedPreviewList ? el.parsedPreviewList.scrollTop : 0;

    if (sections.length === 0) {
      el.parsedPreviewList.innerHTML = `
        <div class="rounded-2xl border border-[#F5DCE7] overflow-hidden bg-white">
          <div class="px-4 py-2.5 border-b border-[#F5DCE7] flex items-center justify-between gap-2">
            <div class="flex items-center gap-2 font-bold text-sm" style="color:#C93B76;">
              ${icon('code', 15)}
              <span>Chú thích form soạn đề</span>
            </div>
            <span class="text-xs font-semibold text-slate-500">Nhập ở cột bên phải</span>
          </div>
          <div class="p-4 space-y-3.5 text-sm text-[#3A2436]">
            <div class="space-y-2 text-xs sm:text-sm">
              <div class="flex items-start gap-2">
                <span class="px-2 py-0.5 rounded-md font-bold shrink-0 tok-section">Phần I.</span>
                <span>Tạo nhóm/phần mới (có thể bỏ qua, hệ thống sẽ tự tạo <strong>Phần I</strong>).</span>
              </div>
              <div class="flex items-start gap-2">
                <span class="px-2 py-0.5 rounded-md font-bold shrink-0 tok-question">Câu 1:</span>
                <span>Bắt đầu câu hỏi mới, hỗ trợ xuống nhiều dòng liên tiếp cho phần đề.</span>
              </div>
              <div class="flex items-start gap-2">
                <span class="px-2 py-0.5 rounded-md font-bold shrink-0 tok-correct">*A.</span>
                <span>Đặt dấu <strong>*</strong> trước đáp án đúng (hỗ trợ cả trắc nghiệm <strong>A–D</strong> và câu <strong>Đúng / Sai</strong>).</span>
              </div>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div class="rounded-xl border border-[#F5DCE7] bg-[#FFF8FB] p-3 font-mono text-xs leading-relaxed space-y-0.5">
                <div class="font-sans font-bold text-[11px] mb-1" style="color:#C93B76;">Trắc nghiệm</div>
                <div><span class="tok-section px-1">Phần I.</span> <span>Trắc nghiệm</span></div>
                <div><span class="tok-question px-1">Câu 1:</span> <span>Nội dung câu hỏi?</span></div>
                <div><span class="tok-correct px-1">*A.</span> <span>Đáp án đúng</span></div>
                <div><span class="tok-option">B.</span> <span>Đáp án B</span></div>
                <div><span class="tok-option">C.</span> <span>Đáp án C</span></div>
                <div><span class="tok-option">D.</span> <span>Đáp án D</span></div>
              </div>
              <div class="rounded-xl border border-[#F5DCE7] bg-[#FFF8FB] p-3 font-mono text-xs leading-relaxed space-y-0.5">
                <div class="font-sans font-bold text-[11px] mb-1" style="color:#C93B76;">Đúng / Sai (True / False)</div>
                <div><span class="tok-section px-1">Phần II.</span> <span>Đúng / Sai</span></div>
                <div><span class="tok-question px-1">Câu 2.</span> <span>Nội dung nhận định.</span></div>
                <div><span class="tok-correct px-1">*A.</span> <span>Đúng</span></div>
                <div><span class="tok-option">B.</span> <span>Sai</span></div>
                <div class="text-[11px] text-[#8A6B80] font-sans pt-1">Hoặc viết gọn: <code>*Đúng</code> / <code>Sai</code></div>
              </div>
            </div>

            <div class="text-xs text-[#8A6B80]">
              Mẹo: Dùng nút <strong>+ Phần</strong>, <strong>+ Câu</strong>, <strong>+ Đúng/Sai</strong> trên thanh công cụ hoặc bấm <strong>Nhập</strong> ở góc dưới phải để tải file <code>.txt</code> / <code>.json</code>.
            </div>
          </div>
        </div>`;
    } else {
      el.parsedPreviewList.innerHTML = sections.map(sec => {
        const validInSec = sec.questions.filter(q => q.isValid).length;
        const qCards = sec.questions.length === 0
          ? `<div class="text-xs text-slate-400 px-2 py-2">Chưa có câu nào trong phần này</div>`
          : sec.questions.map(q => compactMode ? renderCompactCard(q) : renderDetailedCard(q)).join('');

        const isCollapsed = collapsedSectionIds.has(sec.id);
        return `
          <div class="rounded-2xl border border-[#DCE1EC] overflow-hidden bg-white shadow-2xs">
            <div data-sec-toggle="${escapeHtml(sec.id)}" role="button" tabindex="0" aria-expanded="${isCollapsed ? 'false' : 'true'}" title="${isCollapsed ? 'Bấm để hiện nội dung phần này' : 'Bấm để ẩn nội dung phần này'}" class="px-3 py-2.5 flex items-center justify-between gap-2 cursor-pointer select-none transition hover:brightness-[0.98] ${isCollapsed ? '' : 'border-b border-[#E5E7EB]'}" style="background: linear-gradient(90deg, rgba(70,23,143,0.09), rgba(225,29,116,0.08));">
              <div class="flex items-center gap-2 min-w-0 flex-1">
                <span class="w-6 h-6 rounded-lg bg-white/85 border border-[#E2E8F0] text-slate-600 flex items-center justify-center shrink-0 transition-transform duration-150" style="transform: rotate(${isCollapsed ? '-90deg' : '0deg'});">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>
                </span>
                <div class="min-w-0 flex-1">
                  <div class="text-xs sm:text-[13px] font-extrabold truncate">
                    <span style="color:#BE185D;">${escapeHtml(sec.label)}</span>${sec.title ? ` <span class="text-slate-900">• ${escapeHtml(sec.title)}</span>` : ''}
                  </div>
                  ${!isCollapsed && sec.description && sec.description.length > 0 ? `<div class="text-[11px] text-slate-600 truncate mt-0.5">${escapeHtml(sec.description.join(' '))}</div>` : ''}
                </div>
              </div>
              <div class="flex items-center gap-1.5 shrink-0">
                ${isCollapsed ? `<span class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-200/80 text-slate-600">Đang ẩn</span>` : ''}
                <span class="text-[11px] font-bold px-2 py-0.5 rounded-full bg-white border border-[#E2E8F0] text-slate-700">${validInSec}/${sec.questions.length}</span>
                <button type="button" data-jump-line="${sec.lineNumber}" title="Nhảy tới dòng ${sec.lineNumber} trong mã" class="preview-q-jump w-6 h-6 rounded-lg bg-white/85 border border-[#E2E8F0] text-slate-500 hover:text-purple-700 hover:border-purple-300 flex items-center justify-center transition">
                  ${icon('code', 12)}
                </button>
              </div>
            </div>
            <div class="${isCollapsed ? 'hidden' : 'p-2.5 space-y-2.5 bg-[#F8FAFC]'}">${isCollapsed ? '' : qCards}</div>
          </div>`;
      }).join('');

      bindQuestionCardButtons(el.parsedPreviewList);
      el.parsedPreviewList.scrollTop = prevScroll;
    }
  }

  function renderFullQuestionCards() {
    updateParsedPreview(true);
  }

  function bindQuestionCardButtons(root) {
    root.querySelectorAll('[data-sec-toggle]').forEach(header => {
      const toggle = () => {
        const secId = header.dataset.secToggle;
        if (collapsedSectionIds.has(secId)) collapsedSectionIds.delete(secId);
        else collapsedSectionIds.add(secId);
        SoundFX.click();
        updateParsedPreview(true);
      };
      header.addEventListener('click', (e) => {
        if (e.target.closest('.preview-q-jump')) return;
        toggle();
      });
      header.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          toggle();
        }
      });
    });
    root.querySelectorAll('.preview-q-jump').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        jumpEditorToLine(parseInt(btn.dataset.jumpLine, 10));
      });
    });
    root.querySelectorAll('[data-pick-q]').forEach(btn => {
      btn.addEventListener('click', (e) => {
        const qKey = btn.dataset.pickQ;
        const optIdx = parseInt(btn.dataset.pickOpt, 10);
        toggleOptionCorrectInCode(qKey, optIdx, e.ctrlKey || e.metaKey);
      });
    });
    root.querySelectorAll('[data-add-opt]').forEach(btn => {
      btn.addEventListener('click', () => appendOptionToQuestion(btn.dataset.addOpt));
    });
    root.querySelectorAll('[data-open-explain]').forEach(btn => {
      btn.addEventListener('click', () => {
        openQSettingsModal(btn.dataset.openExplain);
        setTimeout(() => {
          if (el.mqExplanationInput) el.mqExplanationInput.focus();
        }, 60);
      });
    });
    root.querySelectorAll('[data-quick-img]').forEach(btn => {
      btn.addEventListener('click', () => {
        state.quickImageTargetKey = btn.dataset.quickImg;
        el.quickQImageInput.value = '';
        el.quickQImageInput.click();
      });
    });
    root.querySelectorAll('[data-open-qset]').forEach(btn => {
      btn.addEventListener('click', () => openQSettingsModal(btn.dataset.openQset));
    });
    root.querySelectorAll('[data-del-img]').forEach(btn => {
      btn.addEventListener('click', () => {
        setQExtra(btn.dataset.delImg, { image: '' }, notifyQuotaError);
        updateParsedPreview();
        showToast('Đã xóa ảnh', 'info');
      });
    });
    root.querySelectorAll('.preview-thumb-zoom').forEach(img => {
      img.addEventListener('click', () => openLightbox(img.dataset.zoomSrc));
    });
  }

  function jumpEditorToLine(lineNo) {
    const lines = el.editorTextarea.value.replace(/\r\n?/g, '\n').split('\n');
    let charPos = 0;
    for (let i = 0; i < Math.min(lineNo - 1, lines.length); i++) {
      charPos += lines[i].length + 1;
    }
    el.editorTextarea.focus();
    el.editorTextarea.setSelectionRange(charPos, charPos);
    el.editorTextarea.scrollTop = Math.max(0, (lineNo - 3) * (15 * 1.75));
    el.editorBackdrop.scrollTop = el.editorTextarea.scrollTop;
  }

  function insertAtCursor(snippet) {
    const ta = el.editorTextarea;
    const start = ta.selectionStart;
    const end = ta.selectionEnd;
    const val = ta.value;
    const prefix = (start > 0 && val[start - 1] !== '\n')
      ? '\n\n'
      : (start > 1 && val[start - 2] !== '\n' ? '\n' : '');
    const insertion = prefix + snippet;
    ta.value = val.slice(0, start) + insertion + val.slice(end);
    ta.focus();
    ta.setSelectionRange(start + insertion.length, start + insertion.length);
    syncEditorBackdrop();
    updateParsedPreview();
  }

  function getNextQuestionNumber() {
    const allQs = state.parsed?.allQuestions || [];
    if (allQs.length === 0) return 1;
    const last = allQs[allQs.length - 1];
    return (Number(last.number) || allQs.length) + 1;
  }

  function insertNewSection() {
    insertAtCursor(`Phần ${toRoman((state.parsed?.sections.length || 0) + 1)}. Tiêu đề phần mới\n`);
    SoundFX.click();
  }

  function insertNewQuestion() {
    const nextNum = getNextQuestionNumber();
    insertAtCursor(`Câu ${nextNum}: Nội dung câu hỏi\n*A. Đáp án đúng\nB. Đáp án B\nC. Đáp án C\nD. Đáp án D\n`);
    SoundFX.click();
  }

  function insertNewTrueFalse() {
    const nextNum = getNextQuestionNumber();
    insertAtCursor(`Câu ${nextNum}. Nội dung nhận định đúng/sai.\n*A. Đúng\nB. Sai\n`);
    SoundFX.click();
  }

  function toggleStarOnCurrentLine() {
    const ta = el.editorTextarea;
    const pos = ta.selectionStart;
    const val = ta.value;
    const lineStart = val.lastIndexOf('\n', pos - 1) + 1;
    let lineEnd = val.indexOf('\n', pos);
    if (lineEnd === -1) lineEnd = val.length;

    const line = val.slice(lineStart, lineEnd);
    const matchOpt = line.match(/^(\s*)(\*?)(\s*[A-Ha-h]\s*[\.\)][\s\S]*)$/);
    const matchTf = !matchOpt ? line.match(/^(\s*)(\*?)(\s*(?:đúng|dung|sai|true|false|对|错|正确|错误)\s*[\.。]?)$/i) : null;
    const m = matchOpt || matchTf;
    if (!m) {
      showToast('Chọn dòng đáp án A-D hoặc Đúng/Sai', 'info');
      return;
    }

    const newLine = m[2] === '*'
      ? m[1] + m[3].replace(/^\s+/, '')
      : m[1] + '*' + m[3].replace(/^\s+/, '');
    ta.value = val.slice(0, lineStart) + newLine + val.slice(lineEnd);
    ta.focus();
    ta.setSelectionRange(pos + newLine.length - line.length, pos + newLine.length - line.length);
    syncEditorBackdrop();
    updateParsedPreview();
    SoundFX.click();
  }

  QP.editorView = {
    syncEditorBackdrop,
    setEditorSubView,
    toggleCardDensity,
    updateParsedPreview,
    renderFullQuestionCards,
    jumpEditorToLine,
    insertNewSection,
    insertNewQuestion,
    insertNewTrueFalse,
    toggleStarOnCurrentLine
  };

  /* qp_order_editor_card_click */
  if (!window.__qpOrderCardClickBound) {
    window.__qpOrderCardClickBound = true;
    document.addEventListener('click', (e) => {
      const clearBtn = e.target && e.target.closest ? e.target.closest('[data-order-clear-line]') : null;
      const pickBtn = e.target && e.target.closest ? e.target.closest('[data-order-pick-letter]') : null;
      if (!clearBtn && !pickBtn) return;

      const ta = document.getElementById('exam-editor-textarea') || document.querySelector('#view-editor textarea');
      if (!ta) return;
      const lines = ta.value.split('\n');
      const startLine = Math.max(0, parseInt((clearBtn || pickBtn).dataset.orderStartLine || (clearBtn && clearBtn.dataset.orderClearLine), 10) - 1);
      const endLine = Math.min(lines.length - 1, parseInt((clearBtn || pickBtn).dataset.orderEndLine, 10) + 2);

      let ansIdx = -1;
      for (let i = startLine; i <= endLine; i++) {
        if (/^\s*(?:đáp\s*án|dap\s*an|trả\s*lời|tra\s*loi|answer|ans|tl)\s*[:=]/i.test(lines[i])) {
          ansIdx = i;
          break;
        }
      }
      if (ansIdx < 0) return;

      if (clearBtn) {
        lines[ansIdx] = 'Đáp án: -';
      } else if (pickBtn) {
        const letter = String(pickBtn.dataset.orderPickLetter || '').toUpperCase();
        const m = lines[ansIdx].match(/^(\s*(?:đáp\s*án|dap\s*an|trả\s*lời|tra\s*loi|answer|ans|tl)\s*[:=]\s*)(.*)$/i);
        const prefix = m ? m[1] : 'Đáp án: ';
        const body = m ? m[2].trim() : '';
        let cur = (body === '-' || body === '—' || !body)
          ? []
          : body.split(/[\s–—\-→>,;]+/).map(s => s.trim().toUpperCase()).filter(s => /^[A-Z]$/.test(s));
        const pos = cur.indexOf(letter);
        if (pos >= 0) cur.splice(pos, 1);
        else cur.push(letter);
        lines[ansIdx] = prefix + (cur.length > 1 ? cur.join(' – ') : (cur.length === 1 ? (cur[0] + ' –') : '-'));
      }
      ta.value = lines.join('\n');
      ta.dispatchEvent(new Event('input', { bubbles: true }));
    });
  }

  /* qp_tf_multi_editor_card_click */
  if (!window.__qpTfMultiCardClickBound) {
    window.__qpTfMultiCardClickBound = true;
    document.addEventListener('click', (e) => {
      const btn = e.target && e.target.closest ? e.target.closest('[data-tf-toggle-line]') : null;
      if (!btn) return;
      const lineIdx = parseInt(btn.dataset.tfToggleLine, 10);
      const ta = document.getElementById('exam-editor-textarea') || document.querySelector('#view-editor textarea');
      if (!ta || Number.isNaN(lineIdx)) return;
      const lines = ta.value.split('\n');
      if (lineIdx < 0 || lineIdx >= lines.length) return;
      const line = lines[lineIdx];
      if (/^\s*\*\s*[A-Za-z]\)/.test(line)) {
        lines[lineIdx] = line.replace(/^(\s*)\*\s*/, '$1');
      } else {
        lines[lineIdx] = line.replace(/^(\s*)/, '$1*');
      }
      ta.value = lines.join('\n');
      ta.dispatchEvent(new Event('input', { bubbles: true }));
    });
  }
})((window.QuizPop = window.QuizPop || {}));
