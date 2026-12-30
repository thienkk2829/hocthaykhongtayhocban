(function (QP) {
  'use strict';

  function detectTfRole(text) {
    const clean = String(text || '').trim().replace(/[\.。!！]+$/, '').trim();
    if (!clean) return null;
    if (/^(?:đúng|dung|true|đ|t|对|正确|√|✓)(?:\s*[\(\[（][^\)\]）]*[\)\]）])?$/i.test(clean)) {
      return 'true';
    }
    if (/^(?:sai|false|s|f|错|错误|×|✕|✗)(?:\s*[\(\[（][^\)\]）]*[\)\]）])?$/i.test(clean)) {
      return 'false';
    }
    return null;
  }

  function parseOptionLine(rawLine, allowShorthandTf = false) {
    const startOpt = rawLine.match(/^(\s*)(\*?\s*([A-Ha-h])\s*[\.\)])([\s\S]*)$/);
    if (startOpt) {
      const leadLen = startOpt[1].length;
      const firstCmd = startOpt[2];
      const firstLetter = startOpt[3].toUpperCase();
      const rest = startOpt[4];
      const restOffset = leadLen + firstCmd.length;

      const found = [{
        letter: firstLetter,
        isCorrect: firstCmd.trim().startsWith('*'),
        markerStart: leadLen,
        markerEnd: restOffset,
        textStartInRest: 0
      }];

      const inlineRegex = /(\s+)(\*?\s*([A-Ha-h])\s*[\.\)])(?=\s|$)/g;
      let expectedCode = firstLetter.charCodeAt(0) + 1;
      let m;
      while ((m = inlineRegex.exec(rest)) !== null) {
        const letter = m[3].toUpperCase();
        if (letter.charCodeAt(0) !== expectedCode) continue;
        const mStartInRest = m.index + m[1].length;
        found.push({
          letter,
          isCorrect: m[2].trim().startsWith('*'),
          markerStart: restOffset + mStartInRest,
          markerEnd: restOffset + mStartInRest + m[2].length,
          markerStartInRest: mStartInRest,
          textStartInRest: mStartInRest + m[2].length
        });
        expectedCode = letter.charCodeAt(0) + 1;
      }

      return found.map((item, idx) => {
        const sliceEnd = idx + 1 < found.length ? found[idx + 1].markerStartInRest : rest.length;
        const text = rest.slice(item.textStartInRest, sliceEnd).trim();
        return {
          letter: item.letter,
          isCorrect: item.isCorrect,
          markerStart: item.markerStart,
          markerEnd: item.markerEnd,
          text,
          tfRole: detectTfRole(text)
        };
      });
    }

    if (allowShorthandTf) {
      const tfMatch = rawLine.match(/^(\s*)(\*?\s*)(đúng|dung|sai|true|false|对|错|正确|错误)\s*[\.。]?$/i);
      if (tfMatch) {
        const leadLen = tfMatch[1].length;
        const starPart = tfMatch[2];
        const word = tfMatch[3].trim();
        const role = detectTfRole(word);
        if (role) {
          return [{
            letter: role === 'true' ? 'Đ' : 'S',
            isCorrect: starPart.trim().startsWith('*'),
            markerStart: leadLen,
            markerEnd: leadLen + starPart.length,
            text: word,
            tfRole: role
          }];
        }
      }
    }

    return null;
  }

  function parseExamTextStrict(rawText) {
    const lines = (rawText || '').replace(/\r\n?/g, '\n').split('\n');
    const sections = [];
    let currentSection = null;
    let currentQuestion = null;
    let currentOption = null;
    let globalQCounter = 0;

    function ensureSection(lineNo) {
      if (!currentSection) {
        currentSection = {
          id: 'sec-' + (sections.length + 1),
          index: sections.length,
          label: 'Phần I',
          title: 'Trắc nghiệm',
          description: [],
          questions: [],
          lineNumber: lineNo
        };
        sections.push(currentSection);
      }
    }

    for (let i = 0; i < lines.length; i++) {
      const lineNo = i + 1;
      const rawLine = lines[i];
      const trimmed = rawLine.trim();
      if (!trimmed) continue;

      const secMatch = trimmed.match(/^((?:phần|part)\s+(?:[ivxlcdm]+|\d+))\b(?:\s*[\.:\-–—]\s*|\s+)?(.*)$/i);
      if (secMatch) {
        currentQuestion = null;
        currentOption = null;
        currentSection = {
          id: 'sec-' + (sections.length + 1),
          index: sections.length,
          label: secMatch[1].trim(),
          title: (secMatch[2] || '').trim(),
          description: [],
          questions: [],
          lineNumber: lineNo
        };
        sections.push(currentSection);
        continue;
      }

      const qMatch = trimmed.match(/^((?:câu|bài)\s*(\d+))\s*[\.:\)]?\s*(.*)$/i);
      if (qMatch) {
        ensureSection(lineNo);
        currentOption = null;
        globalQCounter++;
        currentQuestion = {
          uid: 'q-' + globalQCounter,
          label: qMatch[1].trim(),
          number: parseInt(qMatch[2], 10),
          text: (qMatch[3] || '').trim(),
          options: [],
          correctIndices: [],
          warnings: [],
          questionType: 'mcq',
          lineNumber: lineNo,
          lastLineIndex: i,
          sectionId: currentSection.id,
          sectionIndex: currentSection.index,
          sectionLabel: currentSection.label,
          sectionTitle: currentSection.title
        };
        currentSection.questions.push(currentQuestion);
        continue;
      }

      if (currentQuestion) {
        /* qp_tf_multi_parser */
        const tfStmtMatch = rawLine.match(/^\s*(\*?)\s*([A-Z])\)\s*(.+)$/);
        if (tfStmtMatch && currentQuestion.options.length === 0) {
          if (!Array.isArray(currentQuestion.tfStatements)) currentQuestion.tfStatements = [];
          const leadLen = rawLine.length - rawLine.trimStart().length;
          const prefixMatch = rawLine.match(/^\s*\*?\s*[A-Z]\)/);
          const mEnd = prefixMatch ? prefixMatch[0].length : (leadLen + 2);
          currentQuestion.tfStatements.push({
            letter: tfStmtMatch[2],
            text: tfStmtMatch[3].trim(),
            isTrue: tfStmtMatch[1] === '*',
            lineIndex: i,
            markerStart: leadLen,
            markerEnd: mEnd
          });
          currentQuestion.lastLineIndex = i;
          continue;
        }
        const allowShorthandTf =
          currentQuestion.options.length === 0 ||
          currentQuestion.options.every(o => Boolean(o.tfRole));
        const parsedOpts = parseOptionLine(rawLine, allowShorthandTf);
        if (parsedOpts) {
          for (const opt of parsedOpts) {
            const optIdx = currentQuestion.options.length;
            const optObj = {
              letter: opt.letter,
              text: opt.text,
              isCorrect: opt.isCorrect,
              tfRole: opt.tfRole || null,
              lineIndex: i,
              markerStart: opt.markerStart,
              markerEnd: opt.markerEnd
            };
            currentQuestion.options.push(optObj);
            if (opt.isCorrect) currentQuestion.correctIndices.push(optIdx);
            currentOption = optObj;
          }
          currentQuestion.lastLineIndex = i;
          continue;
        }
      }

      /* qp_short_answer_parser */
      const shortAnsMatch = trimmed.match(/^(?:đáp\s*án|dap\s*an|trả\s*lời|tra\s*loi|answer|ans|tl)\s*[:=]\s*(.+)$/i);
      if (currentQuestion && shortAnsMatch) {
        const parts = shortAnsMatch[1].split('|').map(s => s.trim()).filter(Boolean);
        if (!Array.isArray(currentQuestion.shortAnswers)) currentQuestion.shortAnswers = [];
        currentQuestion.shortAnswers.push(...parts);
        currentOption = null;
        currentQuestion.lastLineIndex = i;
        continue;
      }

      if (currentOption) {
        currentOption.text = currentOption.text ? (currentOption.text + '\n' + trimmed) : trimmed;
        currentOption.tfRole = detectTfRole(currentOption.text);
        currentQuestion.lastLineIndex = i;
      } else if (currentQuestion) {
        currentQuestion.text = currentQuestion.text ? (currentQuestion.text + '\n' + trimmed) : trimmed;
        currentQuestion.lastLineIndex = i;
      } else if (currentSection) {
        currentSection.description.push(trimmed);
      }
    }

    const allQuestions = [];
    const warnings = [];
    let validCount = 0;

    for (const sec of sections) {
      const usedKeys = new Set();
      sec.questions.forEach((q, qIdx) => {
        let key = `${sec.index}:${q.number}`;
        if (usedKeys.has(key)) key = `${sec.index}:${q.number}#${qIdx}`;
        usedKeys.add(key);
        q.qKey = key;

        const hasTrue = q.options.some(o => o.tfRole === 'true');
        const hasFalse = q.options.some(o => o.tfRole === 'false');
        if (Array.isArray(q.tfStatements) && q.tfStatements.length === 2) {
          q.options = q.tfStatements.map((st, idx) => ({
            letter: st.letter,
            text: st.text,
            isCorrect: st.isTrue,
            tfRole: /sai|false/i.test(st.text) ? 'false' : (/đúng|dung|true/i.test(st.text) ? 'true' : (idx === 0 ? 'true' : 'false')),
            lineIndex: st.lineIndex,
            markerStart: st.markerStart,
            markerEnd: st.markerEnd
          }));
          q.correctIndices = q.options.map((o, idx) => (o.isCorrect ? idx : -1)).filter(idx => idx >= 0);
          q.tfStatements = [];
        }
        /* qp_order_parser */
        let orderTokens = [];
        let isOrderEmptyMarker = false;
        if (q.options.length >= 2 && Array.isArray(q.shortAnswers) && q.shortAnswers.length > 0) {
          const rawAns = String(q.shortAnswers[0] || '').trim();
          if (rawAns === '-' || rawAns === '—') {
            isOrderEmptyMarker = true;
          } else {
            let parts = rawAns.split(/[\s–—\-→>,;]+/).map(s => s.trim().toUpperCase()).filter(Boolean);
            if (parts.length === 1 && /^[A-Z]{2,}$/.test(parts[0])) parts = parts[0].split('');
            const validLetters = new Set(q.options.map(o => String(o.letter || '').toUpperCase()));
            const uniqueParts = new Set(parts);
            const hasOrderSep = /[–—\-→>,;]/.test(rawAns); if ((parts.length >= 2 || (parts.length === 1 && hasOrderSep)) && uniqueParts.size === parts.length && parts.every(p => validLetters.has(p))) {
              orderTokens = parts;
            }
          }
        }
        const isOrderQ = orderTokens.length >= 1 || isOrderEmptyMarker;
        if (isOrderQ) {
          q.correctOrder = orderTokens;
          q.shortAnswers = [];
        }
        const hasShortAns = !isOrderQ && Array.isArray(q.shortAnswers) && q.shortAnswers.length > 0;
        const hasTfMulti = Array.isArray(q.tfStatements) && q.tfStatements.length > 2;
        const hasTrue2 = q.options.some(o => o.tfRole === 'true');
        const hasFalse2 = q.options.some(o => o.tfRole === 'false');
        q.questionType = isOrderQ ? 'order' : (hasTfMulti ? 'tf_multi' : (hasShortAns ? 'short' : ((q.options.length === 2 && hasTrue2 && hasFalse2) ? 'tf' : 'mcq')));

        q.warnings = [];
        if (!q.text.trim()) q.warnings.push('Thiếu nội dung câu hỏi');
        if (q.questionType !== 'short' && q.questionType !== 'tf_multi' && q.options.length < 2) q.warnings.push('Cần ít nhất 2 đáp án (A, B... hoặc Đúng/Sai)');
        if (q.questionType === 'order' && (!Array.isArray(q.correctOrder) || q.correctOrder.length < q.options.length)) q.warnings.push('Chưa chọn đủ thứ tự đáp án');
        if (q.questionType !== 'short' && q.questionType !== 'tf_multi' && q.questionType !== 'order' && q.correctIndices.length === 0) q.warnings.push('Chưa có dấu * đánh dấu đáp án đúng');
        q.isValid = q.warnings.length === 0;
        if (q.isValid) validCount++;
        else warnings.push(`${sec.label} • ${q.label} (dòng ${q.lineNumber}): ${q.warnings.join(', ')}`);
        allQuestions.push(q);
      });
    }

    /* qp_auto_group_sections */
    const hasExplicitSection = /^\s*(?:phần|phan|part|section)\b/im.test(rawText || '');
    if (!hasExplicitSection && sections.length === 1 && allQuestions.length > 0) {
      const baseSec = sections[0];
      const buckets = [
        { type: 'mcq', title: 'Trắc nghiệm', questions: [] },
        { type: 'tf', title: 'Đúng / Sai', questions: [] },
        { type: 'short', title: 'Trả lời ngắn', questions: [] },
        { type: 'order', title: 'Sắp xếp', questions: [] }
      ];
      allQuestions.forEach(q => {
        const bucketType = q.questionType === 'tf_multi' ? 'tf' : q.questionType; const b = buckets.find(x => x.type === bucketType) || buckets[0];
        b.questions.push(q);
      });
      const activeBuckets = buckets.filter(b => b.questions.length > 0);
      const romans = ['I', 'II', 'III', 'IV', 'V'];
      const groupedSections = activeBuckets.map((b, idx) => {
        const secIndex = idx + 1;
        const secId = `sec-${secIndex}`;
        const secLabel = `Phần ${romans[idx] || secIndex}`;
        b.questions.forEach((q, qIdx) => {
          q.sectionId = secId;
          q.sectionLabel = secLabel;
          q.sectionTitle = b.title;
          q.qKey = `${secIndex}:${q.number}` + (qIdx > 0 ? `#${qIdx}` : '');
        });
        return {
          ...baseSec,
          id: secId,
          index: secIndex,
          label: secLabel,
          title: b.title,
          questions: b.questions,
          description: idx === 0 ? (baseSec.description || []) : []
        };
      });
      sections.splice(0, sections.length, ...groupedSections);
      allQuestions.splice(0, allQuestions.length, ...groupedSections.flatMap(s => s.questions));
    }

    return { sections, allQuestions, validCount, warnings };
  }

  function parseExamText(rawText, skipAutoConvert = false) {
    return parseExamTextStrict(rawText);
  }

  QP.parser = {
    detectTfRole,
    parseExamText
  };
})((window.QuizPop = window.QuizPop || {}));