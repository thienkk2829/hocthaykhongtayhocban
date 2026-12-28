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
        q.questionType = (q.options.length === 2 && hasTrue && hasFalse) ? 'tf' : 'mcq';

        q.warnings = [];
        if (!q.text.trim()) q.warnings.push('Thiếu nội dung câu hỏi');
        if (q.options.length < 2) q.warnings.push('Cần ít nhất 2 đáp án (A, B... hoặc Đúng/Sai)');
        if (q.correctIndices.length === 0) q.warnings.push('Chưa có dấu * đánh dấu đáp án đúng');
        q.isValid = q.warnings.length === 0;
        if (q.isValid) validCount++;
        else warnings.push(`${sec.label} • ${q.label} (dòng ${q.lineNumber}): ${q.warnings.join(', ')}`);
        allQuestions.push(q);
      });
    }

    return { sections, allQuestions, validCount, warnings };
  }

  function parseExamText(rawText, skipAutoConvert = false) {
    const strictRes = parseExamTextStrict(rawText);
    if (skipAutoConvert || !rawText || !rawText.trim()) return strictRes;
    if (!QP.smartConverter || typeof QP.smartConverter.convertRawExamText !== 'function') {
      return strictRes;
    }

    const needsFallback =
      strictRes.allQuestions.length === 0 ||
      strictRes.validCount === 0 ||
      strictRes.warnings.length > 0;

    if (!needsFallback) return strictRes;

    try {
      const converted = QP.smartConverter.convertRawExamText(rawText);
      if (!converted || !converted.text || !converted.text.trim()) return strictRes;
      const smartRes = parseExamTextStrict(converted.text);

      const isBetter =
        smartRes.validCount > strictRes.validCount ||
        (smartRes.validCount === strictRes.validCount &&
          smartRes.validCount > 0 &&
          smartRes.warnings.length < strictRes.warnings.length);

      if (isBetter) {
        smartRes.autoConverted = true;
        smartRes.convertedText = converted.text;
        return smartRes;
      }
    } catch (err) {
      // Giu ket qua goc neu co loi
    }

    return strictRes;
  }

  QP.parser = {
    detectTfRole,
    parseExamText
  };
})((window.QuizPop = window.QuizPop || {}));