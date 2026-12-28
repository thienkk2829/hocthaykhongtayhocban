(function (QP) {
  'use strict';

  const ROMAN_MAP = [
    [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']
  ];

  function toRoman(num) {
    let n = Math.max(1, parseInt(num, 10) || 1);
    let out = '';
    for (const [val, sym] of ROMAN_MAP) {
      while (n >= val) { out += sym; n -= val; }
    }
    return out;
  }

  function normalizeUnicode(text) {
    return String(text || '')
      .replace(/\uFEFF|\u200B|\u200C|\u200D/g, '')
      .replace(/\u00A0/g, ' ')
      .replace(/\r\n?/g, '\n')
      .replace(/[\uFF01-\uFF5E]/g, ch => String.fromCharCode(ch.charCodeAt(0) - 0xFEE0))
      .replace(/\u3000/g, ' ');
  }

  function isSeparatorLine(line) {
    const t = String(line || '').trim();
    return Boolean(t) && /^[\-_=*~—–―⸻·•\s]+$/.test(t);
  }

  function stripOuterMarkdown(line) {
    let s = line.trim();
    s = s.replace(/^#{1,6}\s+/, '');
    s = s.replace(/^>\s*/, '');
    return s;
  }

  function isBoldWrapped(str) {
    const s = str.trim();
    return (/^\*\*[^*][\s\S]*\*\*$/.test(s) || /^__[^_][\s\S]*__$/.test(s));
  }

  function stripMarkdownEmphasis(str) {
    return String(str || '')
      .replace(/\*\*(.*?)\*\*/g, '$1')
      .replace(/__(.*?)__/g, '$1')
      .replace(/`([^`]+)`/g, '$1')
      .trim();
  }

  function detectTfToken(str) {
    const s = stripMarkdownEmphasis(str)
      .replace(/^[\(\[（\s]+|[\)\]）\.。!！\s]+$/g, '')
      .trim();
    if (!s) return null;
    if (/^(?:đúng|dung|true|đ|t|对|正确|√|✓|✔)$/i.test(s)) return 'true';
    if (/^(?:sai|false|s|f|错|错误|×|✕|✗)$/i.test(s)) return 'false';
    return null;
  }

  function detectLeadingTfToken(str) {
    const s = stripMarkdownEmphasis(str).trim();
    const m = s.match(/^(đúng|dung|true|sai|false|对|错|正确|错误|√|×|✓|✗)(?=$|[\s\.,。!！:：;；\-–—\(（])/i);
    if (!m) return null;
    return detectTfToken(m[1]);
  }

  function isAnswerKeyHeader(line) {
    const s = stripMarkdownEmphasis(stripOuterMarkdown(line)).replace(/[:：\-–—]+$/, '').trim();
    return /^(?:đáp án|bảng đáp án|đáp án tham khảo|đáp án chi tiết|answer key|answers?|key|参考答案|答案|标准答案)$/i.test(s);
  }

  function extractAnswerKeyBlock(lines) {
    const keyMap = new Map();
    let cutIndex = lines.length;

    for (let i = Math.floor(lines.length * 0.35); i < lines.length; i++) {
      if (isAnswerKeyHeader(lines[i])) {
        const blockText = lines.slice(i + 1).join('\n');
        const parsed = parseAnswerKeyEntries(blockText);
        if (parsed.size >= 2) {
          parsed.forEach((v, k) => keyMap.set(k, v));
          cutIndex = i;
          return { contentLines: lines.slice(0, cutIndex), keyMap };
        }
      }
    }

    let tailStart = lines.length;
    for (let i = lines.length - 1; i >= Math.max(0, lines.length - 15); i--) {
      const t = lines[i].trim();
      if (!t || isSeparatorLine(t)) continue;
      const matches = parseAnswerKeyEntries(t);
      if (matches.size >= 2) {
        matches.forEach((v, k) => keyMap.set(k, v));
        tailStart = i;
      } else {
        break;
      }
    }
    if (keyMap.size >= 3) {
      return { contentLines: lines.slice(0, tailStart), keyMap };
    }

    return { contentLines: lines, keyMap: new Map() };
  }

  function parseAnswerKeyEntries(text) {
    const map = new Map();
    const cleaned = normalizeUnicode(text);
    const re = /(?:^|[\s,;\|])(?:câu|bài|q\.?)?\s*(\d{1,4})\s*[\.\-:\)\s]\s*([A-H](?:\s*[,\/&]\s*[A-H])*|đúng|dung|sai|true|false|对|错|正确|错误|√|×|✓|✗|Đ|S|T|F)(?=$|[\s,;\|])/gi;
    let m;
    while ((m = re.exec(cleaned)) !== null) {
      const qNum = parseInt(m[1], 10);
      const rawAns = m[2].trim();
      const set = map.get(qNum) || new Set();
      const tf = detectTfToken(rawAns);
      if (tf && !/^[A-H]$/i.test(rawAns)) {
        set.add(tf.toUpperCase());
      } else {
        rawAns.toUpperCase().split(/[,\/&\s]+/).forEach(tok => {
          if (/^[A-H]$/.test(tok)) set.add(tok);
        });
      }
      if (set.size > 0) map.set(qNum, set);
    }
    return map;
  }

  function matchSectionLine(rawLine) {
    const s = stripMarkdownEmphasis(stripOuterMarkdown(rawLine));
    if (!s) return null;

    let m = s.match(/^(?:phần|part|chương)\s+([ivxlcdm]+|\d+)\b(?:\s*[\.:\-–—、]\s*|\s+)?(.*)$/i);
    if (m) {
      const numToken = /^\d+$/.test(m[1]) ? toRoman(m[1]) : m[1].toUpperCase();
      return { label: `Phần ${numToken}`, title: (m[2] || '').trim() };
    }

    m = s.match(/^([IVX]{1,4})\s*[\.:\-–—、]\s+(.+)$/);
    if (m && m[2].length <= 80 && !/[?？]$/.test(m[2])) {
      const title = m[2].trim();
      const isUpperOrKeyword =
        title === title.toUpperCase() ||
        /(trắc nghiệm|đúng\s*\/?\s*sai|điền từ|điền khuyết|tự luận|đọc hiểu|nghe|viết|选择题|判断题|填空题|multiple|true\s*\/?\s*false|fill)/i.test(title);
      if (isUpperOrKeyword) {
        return { label: `Phần ${m[1].toUpperCase()}`, title };
      }
    }

    const cnNums = { '一': 1, '二': 2, '三': 3, '四': 4, '五': 5, '六': 6, '七': 7, '八': 8, '九': 9, '十': 10 };
    m = s.match(/^([一二三四五六七八九十])\s*[、\.:\-]\s*(.+)$/);
    if (m && m[2].length <= 80) {
      return { label: `Phần ${toRoman(cnNums[m[1]] || 1)}`, title: m[2].trim() };
    }

    return null;
  }

  function matchAnswerLine(rawLine) {
    const s = stripMarkdownEmphasis(stripOuterMarkdown(rawLine));
    const m = s.match(/^(?:đáp án(?:\s*đúng)?|đa|answer|ans|key|chọn|kết quả|答案|正确答案|=>|->|→)\s*[:：\-]?\s*(.+)$/i);
    if (!m) return null;
    const val = m[1].trim();
    if (!val) return null;

    // 1. Đúng / Sai (kể cả có lời giải đi kèm phía sau như "Sai. Là Khổng Tử.")
    const leadTf = detectLeadingTfToken(val);
    if (leadTf && !/^[A-H]\b/i.test(val)) {
      return { type: 'hints', values: [leadTf.toUpperCase()] };
    }

    // 2. Chữ cái đáp án A-H (vd: "B", "A, C", "B. Nội dung")
    const lettersMatch = val.match(/^([A-H](?:\s*[,\/&]\s*[A-H])*)(?=\s*[\.\):\-]|$|\s)/i);
    if (lettersMatch) {
      const vals = lettersMatch[1].toUpperCase().split(/[,\/&\s]+/).filter(l => /^[A-H]$/.test(l));
      if (vals.length > 0) return { type: 'hints', values: vals };
    }

    // 3. Đáp án điền từ tự do (vd: "春秋战国", "老子；庄子")
    const cleanFree = val.replace(/[\.。]+$/, '').trim();
    if (cleanFree) {
      return { type: 'free', value: cleanFree };
    }

    return null;
  }

  function isExplanationLine(rawLine) {
    const s = stripMarkdownEmphasis(stripOuterMarkdown(rawLine));
    return /^(?:giải thích|lời giải|hướng dẫn|ghi chú|explanation|note|解析|详解)\s*[:：\-]/i.test(s);
  }

  function matchQuestionStart(rawLine) {
    const cleaned = stripOuterMarkdown(rawLine);
    const plain = stripMarkdownEmphasis(cleaned);
    if (!plain) return null;

    let m = plain.match(/^(?:câu|bài|question|q)\s*\.?\s*(\d{1,4})\s*[\.:\)\-–—]?\s*(.*)$/i);
    if (m) {
      return { number: parseInt(m[1], 10), text: (m[2] || '').trim() };
    }

    m = plain.match(/^(?:[\(\[#]?\s*(\d{1,4})\s*[\)\]]|(\d{1,4})\s*[\.\):、\-])\s+(.+)$/);
    if (m) {
      const num = parseInt(m[1] || m[2], 10);
      const body = (m[3] || '').trim();
      if (num > 0 && num <= 999) {
        return { number: num, text: body };
      }
    }

    return null;
  }

  function splitInlineOptions(rawLine) {
    const trimmed = stripOuterMarkdown(rawLine);
    if (!trimmed) return null;

    const startRe = /^(\*{1,2}\s*|\[\s*[xX✓✔]\s*\]\s*|[✓✔+]\s*|(?:=>|->|→)\s*|-\s+|\•\s+)?(?:[\(\[]\s*([A-Ha-h])\s*[\)\]]|([A-Ha-h])\s*[\.\):、\-])(?:\*{2})?\s*(.*)$/;
    const mStart = trimmed.match(startRe);
    if (!mStart) return null;

    const leadMark = (mStart[1] || '').trim();
    const firstLetter = (mStart[2] || mStart[3]).toUpperCase();
    const restRaw = mStart[4] || '';

    const inlineRe = /(\s{2,}|\t|\s+)((\*{1,2}\s*|\[\s*[xX✓✔]\s*\]\s*|[✓✔]\s*)?(?:[\(\[]\s*([A-Ha-h])\s*[\)\]]|([A-Ha-h])\s*[\.\):、]))(?=\s|$)/g;
    const parts = [{
      letter: firstLetter,
      leadMark,
      rawBold: isBoldWrapped(trimmed),
      startIdx: 0
    }];

    let expectedCode = firstLetter.charCodeAt(0) + 1;
    let m;
    while ((m = inlineRe.exec(restRaw)) !== null) {
      const letter = (m[4] || m[5]).toUpperCase();
      if (letter.charCodeAt(0) !== expectedCode) continue;
      parts.push({
        letter,
        leadMark: (m[3] || '').trim(),
        rawBold: false,
        cutPos: m.index,
        startIdx: m.index + m[0].length
      });
      expectedCode = letter.charCodeAt(0) + 1;
    }

    return parts.map((p, idx) => {
      const endIdx = idx + 1 < parts.length ? parts[idx + 1].cutPos : restRaw.length;
      let text = restRaw.slice(p.startIdx, endIdx).trim();
      let isCorrect = Boolean(
        p.leadMark && (/^(\*|\[\s*[xX✓✔]\s*\]|[✓✔+]|=>|->|→)/.test(p.leadMark))
      );

      const boldOption = p.rawBold || (p.leadMark === '**' && text.endsWith('**'));
      const suffixCorrectRe = /\s*(?:[\(\[]\s*(?:đúng|correct|true|✓|✔|đ)\s*[\)\]]|[*✓✔]+)\s*$/i;
      if (suffixCorrectRe.test(text)) {
        isCorrect = true;
        text = text.replace(suffixCorrectRe, '').trim();
      }

      text = stripMarkdownEmphasis(text).replace(/[;；]+$/, '').trim();
      return {
        letter: p.letter,
        text,
        isCorrect,
        isBold: boldOption
      };
    });
  }

  function matchShorthandTfOption(rawLine) {
    const trimmed = stripOuterMarkdown(rawLine);
    const m = trimmed.match(/^(\*{1,2}\s*|\[\s*[xX✓✔]\s*\]\s*|[✓✔+]\s*|(?:=>|->|→)\s*|-\s+|\•\s+)?(đúng|dung|sai|true|false|对|错|正确|错误)\s*[\.。]?(?:\*{2})?\s*([*✓✔]+)?$/i);
    if (!m) return null;
    const lead = (m[1] || '').trim();
    const word = m[2].trim();
    const trail = (m[3] || '').trim();
    const role = detectTfToken(word);
    if (!role) return null;
    const isCorrect = Boolean(
      (lead && /^(\*|\[\s*[xX✓✔]\s*\]|[✓✔+]|=>|->|→)/.test(lead)) ||
      trail
    );
    return {
      letter: role === 'true' ? 'A' : 'B',
      text: role === 'true' ? 'Đúng' : 'Sai',
      isCorrect,
      isBold: isBoldWrapped(trimmed),
      tfRole: role
    };
  }

  function matchBulletOption(rawLine) {
    const trimmed = rawLine.trim();
    const m = trimmed.match(/^(\*\s+|-\s+|\•\s+|◦\s+|\[\s*([xX✓✔ ])\s*\]\s*)(.+)$/);
    if (!m) return null;
    const checkBox = m[2];
    let text = m[3].trim();
    let isCorrect = Boolean(checkBox && /[xX✓✔]/.test(checkBox));
    const suffixCorrectRe = /\s*(?:[\(\[]\s*(?:đúng|correct|true|✓|✔|đ)\s*[\)\]]|[*✓✔]+)\s*$/i;
    if (suffixCorrectRe.test(text)) {
      isCorrect = true;
      text = text.replace(suffixCorrectRe, '').trim();
    }
    return {
      text: stripMarkdownEmphasis(text),
      isCorrect,
      isBold: isBoldWrapped(m[3])
    };
  }

  function extractInlineAnswerFromQuestionText(q) {
    if (!q.text) return;
    const re = /\s*[\(\[（]\s*([A-H]|đúng|dung|sai|true|false|对|错|正确|错误|√|×|✓|✗)\s*[\)\]）]\s*$/i;
    const m = q.text.match(re);
    if (!m) return;
    const token = m[1].trim();
    const tf = detectTfToken(token);
    if (tf && !/^[A-H]$/i.test(token)) {
      q.hintAnswers.add(tf.toUpperCase());
      q.text = q.text.replace(re, '').trim();
    } else if (/^[A-H]$/i.test(token)) {
      q.hintAnswers.add(token.toUpperCase());
      q.text = q.text.replace(re, '').trim();
    }
  }

  function buildDistractorsForFreeText(correctVal, pool, seed) {
    const unique = [];
    const seen = new Set([correctVal.toLowerCase()]);
    for (const item of pool) {
      const clean = String(item || '').trim();
      if (!clean) continue;
      const key = clean.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      unique.push(clean);
    }

    const picked = [];
    if (unique.length > 0) {
      let idx = (seed * 5 + 1) % unique.length;
      const usedIdx = new Set();
      while (picked.length < 3 && usedIdx.size < unique.length) {
        if (!usedIdx.has(idx)) {
          usedIdx.add(idx);
          picked.push(unique[idx]);
        }
        idx = (idx + 3) % unique.length;
      }
    }

    while (picked.length < 3) {
      picked.push(`Phương án khác ${picked.length + 1}`);
    }

    const combined = [
      { text: correctVal, isCorrect: true, isBold: false },
      ...picked.map(t => ({ text: t, isCorrect: false, isBold: false }))
    ];

    // Trộn vị trí đáp án đúng theo seed ổn định
    const pos = seed % combined.length;
    if (pos !== 0) {
      const tmp = combined[0];
      combined[0] = combined[pos];
      combined[pos] = tmp;
    }

    const letters = ['A', 'B', 'C', 'D'];
    return combined.map((o, i) => ({ ...o, letter: letters[i] }));
  }

  function convertRawExamText(rawInput, options = {}) {
    const { renumberQuestions = false } = options;
    const normalized = normalizeUnicode(rawInput);
    const allLines = normalized.split('\n');

    const { contentLines, keyMap } = extractAnswerKeyBlock(allLines);

    const sections = [];
    let currentSection = null;
    let currentQ = null;
    let inExplanation = false;
    let autoQNum = 0;

    function ensureSection() {
      if (!currentSection) {
        currentSection = {
          label: `Phần ${toRoman(sections.length + 1)}`,
          title: 'Trắc nghiệm',
          questions: []
        };
        sections.push(currentSection);
      }
    }

    function pushNewQuestion(num, text) {
      ensureSection();
      autoQNum++;
      currentQ = {
        number: num || autoQNum,
        text: text || '',
        options: [],
        bulletOptions: [],
        hintAnswers: new Set(),
        freeTextAnswer: ''
      };
      inExplanation = false;
      currentSection.questions.push(currentQ);
    }

    for (let i = 0; i < contentLines.length; i++) {
      const rawLine = contentLines[i];
      const trimmed = rawLine.trim();
      if (!trimmed || isSeparatorLine(trimmed)) {
        inExplanation = false;
        continue;
      }

      if (currentQ && isExplanationLine(rawLine)) {
        inExplanation = true;
        continue;
      }

      const sec = matchSectionLine(rawLine);
      if (sec) {
        currentSection = {
          label: sec.label,
          title: sec.title,
          questions: []
        };
        sections.push(currentSection);
        currentQ = null;
        inExplanation = false;
        continue;
      }

      if (currentQ) {
        const ans = matchAnswerLine(rawLine);
        if (ans) {
          if (ans.type === 'hints') {
            ans.values.forEach(a => currentQ.hintAnswers.add(a));
          } else if (ans.type === 'free') {
            currentQ.freeTextAnswer = ans.value;
          }
          inExplanation = false;
          continue;
        }
      }

      if (inExplanation) {
        const maybeNextQ = matchQuestionStart(rawLine);
        if (!maybeNextQ) continue;
        inExplanation = false;
      }

      if (currentQ) {
        const inlineOpts = splitInlineOptions(rawLine);
        if (inlineOpts && inlineOpts.length > 0) {
          inlineOpts.forEach(o => currentQ.options.push(o));
          continue;
        }

        const tfOpt = matchShorthandTfOption(rawLine);
        if (tfOpt && (currentQ.options.length === 0 || currentQ.options.every(o => Boolean(detectTfToken(o.text))))) {
          currentQ.options.push(tfOpt);
          continue;
        }
      }

      const qStart = matchQuestionStart(rawLine);
      if (qStart) {
        pushNewQuestion(qStart.number, qStart.text);
        continue;
      }

      if (currentQ && currentQ.options.length === 0) {
        const bOpt = matchBulletOption(rawLine);
        if (bOpt) {
          currentQ.bulletOptions.push(bOpt);
          continue;
        }
      }

      const nextNonEmpty = contentLines.slice(i + 1).find(l => l.trim().length > 0 && !isSeparatorLine(l)) || '';
      if (!currentQ && (splitInlineOptions(nextNonEmpty) || matchShorthandTfOption(nextNonEmpty))) {
        pushNewQuestion(null, stripMarkdownEmphasis(stripOuterMarkdown(rawLine)));
        continue;
      }

      if (currentQ) {
        if (currentQ.options.length > 0) {
          const lastOpt = currentQ.options[currentQ.options.length - 1];
          lastOpt.text = (lastOpt.text ? lastOpt.text + '\n' : '') + stripMarkdownEmphasis(trimmed);
        } else {
          if (currentQ.bulletOptions.length >= 2) {
            pushNewQuestion(null, stripMarkdownEmphasis(stripOuterMarkdown(rawLine)));
          } else {
            currentQ.text = (currentQ.text ? currentQ.text + '\n' : '') + stripMarkdownEmphasis(stripOuterMarkdown(rawLine));
          }
        }
      }
    }

    // Gom pool đáp án điền từ toàn bài để tạo phương án nhiễu thông minh
    const allFreeAnswers = [];
    sections.forEach(sec => {
      sec.questions.forEach(q => {
        if (q.freeTextAnswer) allFreeAnswers.push(q.freeTextAnswer);
      });
    });

    const letters = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];
    let totalQuestions = 0;
    let readyQuestions = 0;
    let tfQuestions = 0;
    let globalCounter = 0;

    const outBlocks = [];

    sections.forEach(sec => {
      if (sec.questions.length === 0) return;

      const secFreePool = sec.questions.map(q => q.freeTextAnswer).filter(Boolean);
      const distractorPool = secFreePool.length >= 4 ? secFreePool : allFreeAnswers;

      const secHeader = sec.title ? `${sec.label}. ${sec.title}` : `${sec.label}.`;
      const secLines = [secHeader, ''];

      sec.questions.forEach((q, qIdx) => {
        globalCounter++;
        totalQuestions++;

        if (q.options.length === 0 && q.bulletOptions.length >= 2) {
          q.options = q.bulletOptions.slice(0, 8).map((b, idx) => ({
            letter: letters[idx],
            text: b.text,
            isCorrect: b.isCorrect,
            isBold: b.isBold
          }));
        }

        extractInlineAnswerFromQuestionText(q);

        const fromKey = keyMap.get(q.number);
        if (fromKey) {
          fromKey.forEach(a => q.hintAnswers.add(a));
        }

        // 1. Câu Đúng/Sai không ghi sẵn A/B
        if (q.options.length === 0 && (q.hintAnswers.has('TRUE') || q.hintAnswers.has('FALSE'))) {
          q.options = [
            { letter: 'A', text: 'Đúng', isCorrect: q.hintAnswers.has('TRUE'), isBold: false },
            { letter: 'B', text: 'Sai', isCorrect: q.hintAnswers.has('FALSE'), isBold: false }
          ];
        }

        // 2. Câu Điền từ (có freeTextAnswer, chưa có đáp án A-D) -> tự tạo 4 đáp án A-D
        if (q.options.length === 0 && q.freeTextAnswer) {
          q.options = buildDistractorsForFreeText(q.freeTextAnswer, distractorPool, globalCounter + qIdx);
        }

        if (q.options.length > 0 && !q.options.some(o => o.isCorrect) && q.hintAnswers.size > 0) {
          q.options.forEach(o => {
            if (q.hintAnswers.has(o.letter)) o.isCorrect = true;
            const role = detectTfToken(o.text);
            if (role && q.hintAnswers.has(role.toUpperCase())) o.isCorrect = true;
          });
        }

        if (q.options.length > 0 && !q.options.some(o => o.isCorrect)) {
          const boldOpts = q.options.filter(o => o.isBold);
          if (boldOpts.length === 1) boldOpts[0].isCorrect = true;
        }

        q.options.forEach((o, idx) => {
          if (idx < letters.length) o.letter = letters[idx];
        });

        const hasTrue = q.options.some(o => detectTfToken(o.text) === 'true');
        const hasFalse = q.options.some(o => detectTfToken(o.text) === 'false');
        if (q.options.length === 2 && hasTrue && hasFalse) tfQuestions++;

        const hasCorrect = q.options.some(o => o.isCorrect);
        if (q.text.trim() && q.options.length >= 2 && hasCorrect) readyQuestions++;

        const displayNum = renumberQuestions ? globalCounter : q.number;
        secLines.push(`Câu ${displayNum}. ${q.text}`);
        q.options.forEach(o => {
          secLines.push(`${o.isCorrect ? '*' : ''}${o.letter}. ${o.text}`);
        });
        secLines.push('');
      });

      outBlocks.push(secLines.join('\n').trim());
    });

    return {
      text: outBlocks.join('\n\n'),
      stats: {
        sections: outBlocks.length,
        totalQuestions,
        readyQuestions,
        missingAnswerCount: Math.max(0, totalQuestions - readyQuestions),
        tfQuestions,
        usedAnswerKey: keyMap.size > 0
      }
    };
  }

  QP.smartConverter = {
    convertRawExamText
  };
})((window.QuizPop = window.QuizPop || {}));