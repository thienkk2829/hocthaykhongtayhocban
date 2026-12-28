(function (QP) {
  'use strict';

  const STORAGE_KEY = 'qp_ui_lang';
  const LANGS = [
    { code: 'vi', short: 'VI', label: 'Tiếng Việt' },
    { code: 'zh', short: 'CN', label: '中文' },
    { code: 'cs', short: 'CZ', label: 'Čeština' }
  ];

  // Từ điển giao diện đầy đủ: Việt -> Trung / Séc
  const DICT = {
    // Điều hướng & Trang chủ
    'Màn hình chính': { zh: '首页', cs: 'Domů' },
    'Trang chủ': { zh: '首页', cs: 'Domů' },
    'Soạn đề': { zh: '编辑题库', cs: 'Editor' },
    'Luyện đề': { zh: '开始练习', cs: 'Procvičit' },
    'Kho đề': { zh: '题库', cs: 'Knihovna' },
    'Thùng rác': { zh: '回收站', cs: 'Koš' },
    'Nhập file': { zh: '导入文件', cs: 'Import souboru' },
    'Tài khoản': { zh: '账号', cs: 'Účet' },
    'Tìm bộ đề...': { zh: '搜索题库...', cs: 'Hledat test...' },
    'Tìm nhanh bộ đề...': { zh: '快速搜索题库...', cs: 'Rychle hledat test...' },
    'Chưa đủ câu • Sửa': { zh: '题目不足 • 编辑', cs: 'Málo otázek • Upravit' },
    '+ Tạo đề mới': { zh: '+ 新建题库', cs: '+ Nový test' },
    'Tạo đề mới': { zh: '新建题库', cs: 'Nový test' },
    'Không tìm thấy bộ đề phù hợp': { zh: '未找到匹配的题库', cs: 'Nenalezen žádný test' },
    'Tìm kiếm...': { zh: '搜索...', cs: 'Hledat...' },
    'Tất cả bộ đề': { zh: '全部题库', cs: 'Všechny testy' },
    'Đang mở': { zh: '当前打开', cs: 'Otevřeno' },
    'Tạo đề': { zh: '新建题库', cs: 'Nový test' },
    '+ Tạo đề': { zh: '+ 新建题库', cs: '+ Nový test' },
    'Đề mới': { zh: '新题库', cs: 'Nový test' },
    'Chi tiết': { zh: '详情', cs: 'Detail' },
    'Chia sẻ': { zh: '分享', cs: 'Sdílet' },
    'Cài đặt': { zh: '设置', cs: 'Nastavení' },
    'Soạn': { zh: '编辑', cs: 'Upravit' },
    'Sửa': { zh: '修改', cs: 'Upravit' },
    'Xóa': { zh: '删除', cs: 'Smazat' },
    'Đóng': { zh: '关闭', cs: 'Zavřít' },
    'Hủy': { zh: '取消', cs: 'Zrušit' },
    'Lưu': { zh: '保存', cs: 'Uložit' },
    'Đã lưu': { zh: '已保存', cs: 'Uloženo' },
    'Quay lại': { zh: '返回', cs: 'Zpět' },
    'Tiếp tục': { zh: '继续', cs: 'Pokračovat' },
    'Bắt đầu': { zh: '开始', cs: 'Začít' },
    'Đổi đề': { zh: '切换题库', cs: 'Změnit test' },
    'Chọn phần': { zh: '选择部分', cs: 'Vybrat část' },
    'Chọn bộ đề': { zh: '选择题库', cs: 'Vybrat test' },
    'Chọn bộ đề để luyện': { zh: '选择要练习的题库', cs: 'Vyberte test k procvičení' },
    'Chọn luyện': { zh: '选择练习', cs: 'Vybrat' },
    'Bộ đề chưa đặt tên': { zh: '未命名题库', cs: 'Nepojmenovaný test' },
    'Chưa có bộ đề nào': { zh: '暂无题库', cs: 'Zatím žádné testy' },

    // Tài khoản & Đăng nhập
    'Đăng nhập': { zh: '登录', cs: 'Přihlásit se' },
    'Đăng xuất': { zh: '退出登录', cs: 'Odhlásit se' },
    'Đăng ký': { zh: '注册', cs: 'Registrace' },
    'Chuyển tài khoản': { zh: '切换账号', cs: 'Přepnout účet' },
    'Tên hiển thị': { zh: '显示名称', cs: 'Zobrazované jméno' },
    'Tên đăng nhập': { zh: '用户名', cs: 'Uživatelské jméno' },
    'Đề': { zh: '题库', cs: 'Testy' },
    'Rác': { zh: '回收站', cs: 'Koš' },
    'Hồ sơ': { zh: '个人资料', cs: 'Profil' },
    'Màu đại diện': { zh: '头像颜色', cs: 'Barva avataru' },
    'Mật khẩu': { zh: '密码', cs: 'Heslo' },
    'Mật khẩu mới': { zh: '新密码', cs: 'Nové heslo' },
    'Gỡ MK': { zh: '移除密码', cs: 'Odebrat heslo' },
    'Xóa tài khoản': { zh: '删除账号', cs: 'Smazat účet' },
    'Tài khoản khác': { zh: '其他账号', cs: 'Další účty' },
    'Đang dùng': { zh: '当前使用', cs: 'Aktivní' },
    'Thêm tài khoản': { zh: '添加账号', cs: 'Přidat účet' },
    'Tạo tài khoản': { zh: '创建账号', cs: 'Vytvořit účet' },
    'Chuyển': { zh: '切换', cs: 'Přepnout' },

    // Trình soạn đề & thanh công cụ
    'Đặt tên đề...': { zh: '输入题库名称...', cs: 'Pojmenovat test...' },
    'Nhập tên bộ đề...': { zh: '输入题库名称...', cs: 'Zadejte název testu...' },
    'Đi đến câu': { zh: '跳转到第', cs: 'Přejít na otázku' },
    'Đến': { zh: '跳转', cs: 'Přejít' },
    'Đáp án (*)': { zh: '答案 (*)', cs: 'Odpověď (*)' },
    'Mẫu': { zh: '示例', cs: 'Vzor' },
    'phần': { zh: '部分', cs: 'částí' },
    'câu': { zh: '题', cs: 'otázek' },
    'hợp lệ': { zh: '有效', cs: 'platných' },
    'Chú thích form soạn đề': { zh: '录题格式说明', cs: 'Nápověda k formátu' },
    'Nhập ở cột bên phải': { zh: '请在右侧输入', cs: 'Zadejte v pravém sloupci' },
    'Trắc nghiệm': { zh: '选择题', cs: 'Výběr z možností' },
    'Đúng / Sai': { zh: '判断题', cs: 'Pravda / Nepravda' },
    'Đúng/Sai': { zh: '判断题', cs: 'Pravda/Nepravda' },
    'Đúng / Sai (True / False)': { zh: '判断题 (True / False)', cs: 'Pravda / Nepravda' },
    'Convert thông minh': { zh: '智能转换', cs: 'Chytrý převod' },
    'Convert đề thông minh': { zh: '智能题库转换', cs: 'Chytrý převod testu' },
    '+ Phần': { zh: '+ 部分', cs: '+ Část' },
    '+ Câu': { zh: '+ 题目', cs: '+ Otázka' },
    '+ Đúng/Sai': { zh: '+ 判断题', cs: '+ Pravda/Nepravda' },
    'Phần': { zh: '部分', cs: 'Část' },
    'Câu': { zh: '题目', cs: 'Otázka' },
    'Hợp lệ': { zh: '有效', cs: 'Platné' },
    'Trống': { zh: '空', cs: 'Prázdné' },
    'Thu gọn': { zh: '精简', cs: 'Kompaktní' },
    'Ẩn hết': { zh: '全部折叠', cs: 'Sbalit vše' },
    'Hiện hết': { zh: '全部展开', cs: 'Rozbalit vše' },
    'Đang ẩn': { zh: '已折叠', cs: 'Sbaleno' },
    'Nhập': { zh: '导入', cs: 'Import' },
    'Xuất': { zh: '导出', cs: 'Export' },
    'Thẻ': { zh: '卡片', cs: 'Karty' },
    'Mã': { zh: '代码', cs: 'Kód' },
    'Ảnh': { zh: '图片', cs: 'Obrázek' },
    'Đổi ảnh': { zh: '更换图片', cs: 'Změnit obr.' },
    'Xóa ảnh': { zh: '删除图片', cs: 'Smazat obr.' },
    'Thêm đáp án': { zh: '添加选项', cs: 'Přidat možnost' },
    'Thêm lời giải': { zh: '添加解析', cs: 'Přidat vysvětlení' },
    'Sửa lời giải': { zh: '编辑解析', cs: 'Upravit vysvětlení' },
    'Thiếu đáp án (*)': { zh: '缺少正确答案 (*)', cs: 'Chybí odpověď (*)' },
    'Trùng tên bộ đề — chưa lưu': { zh: '题库名称重复 — 未保存', cs: 'Duplicitní název — neuloženo' },
    'Chưa có câu nào trong phần này': { zh: '此部分暂无题目', cs: 'V této části nejsou otázky' },
    'Chèn câu Đúng / Sai': { zh: '插入判断题', cs: 'Vložit otázku Pravda/Nepravda' },
    'Dán văn bản bất kỳ để tự động chuyển sang đúng form': { zh: '粘贴任意文本并自动转换为标准格式', cs: 'Vložte libovolný text pro automatický převod' },
    'Tạo liên kết gửi cho người làm': { zh: '生成做题分享链接', cs: 'Vytvořit odkaz ke sdílení' },
    'Chọn bộ đề khác': { zh: '选择其他题库', cs: 'Vybrat jiný test' },

    // Bảng chú thích form soạn đề (cột trái khi trống)
    'Tạo nhóm/phần mới (có thể bỏ qua, hệ thống sẽ tự tạo': { zh: '新建分组/部分（可省略，系统将自动创建', cs: 'Vytvoří novou část (volitelné, jinak se automaticky vytvoří' },
    'Bắt đầu câu hỏi mới, hỗ trợ xuống nhiều dòng liên tiếp cho phần đề.': { zh: '开始新题目，题干支持多行换行。', cs: 'Začíná novou otázku, zadání podporuje více řádků.' },
    'Đặt dấu': { zh: '在正确答案前加上', cs: 'Přidejte znak' },
    'trước đáp án đúng (hỗ trợ cả trắc nghiệm': { zh: '标记（同时支持选择题', cs: 'před správnou odpověď (podporuje výběr' },
    'và câu': { zh: '和', cs: 'i otázky' },
    'Nội dung câu hỏi?': { zh: '题目内容？', cs: 'Text otázky?' },
    'Đáp án đúng': { zh: '正确答案', cs: 'Správná odpověď' },
    'Đáp án B': { zh: '选项 B', cs: 'Možnost B' },
    'Đáp án C': { zh: '选项 C', cs: 'Možnost C' },
    'Đáp án D': { zh: '选项 D', cs: 'Možnost D' },
    'Nội dung nhận định.': { zh: '判断题内容。', cs: 'Tvrzení k posouzení.' },
    'Đúng': { zh: '正确', cs: 'Pravda' },
    '*Đúng': { zh: '*对', cs: '*Pravda' },
    'Sai': { zh: '错误', cs: 'Nepravda' },
    'Hoặc viết gọn:': { zh: '或简写为：', cs: 'Nebo zkráceně:' },
    'Mẹo: Dùng nút': { zh: '提示：可使用工具栏中的', cs: 'Tip: Použijte tlačítka' },
    'trên thanh công cụ hoặc bấm': { zh: '按钮，或点击右下角', cs: 'na horní liště nebo klikněte na' },
    'ở góc dưới phải để tải file': { zh: '上传文件', cs: 'vpravo dole pro nahrání souboru' },

    // Làm bài & Kết quả
    'Thoát': { zh: '退出', cs: 'Ukončit' },
    'Điểm': { zh: '得分', cs: 'Skóre' },
    'Câu hỏi': { zh: '题卡', cs: 'Otázky' },
    'Danh sách câu hỏi': { zh: '题目列表', cs: 'Seznam otázek' },
    'Trước': { zh: '上一题', cs: 'Předchozí' },
    'Sau': { zh: '下一题', cs: 'Další' },
    'Nộp bài': { zh: '交卷', cs: 'Odevzdat' },
    'Kết quả': { zh: '成绩报告', cs: 'Výsledky' },
    'Làm lại': { zh: '再做一次', cs: 'Zkusit znovu' },
    'Xem lại': { zh: '查看解析', cs: 'Přehled' },
    'Chính xác': { zh: '正确率', cs: 'Přesnost' },
    'Bỏ qua': { zh: '跳过', cs: 'Přeskočeno' },
    'Hoàn thành': { zh: '已完成', cs: 'Dokončeno' },
    'Đã trả lời': { zh: '已答', cs: 'Zodpovězeno' },
    'Chưa trả lời': { zh: '未答', cs: 'Nezodpovězeno' },
    'Chưa làm': { zh: '未做', cs: 'Nedokončeno' },

    // Thùng rác
    'Khôi phục': { zh: '恢复', cs: 'Obnovit' },
    'Xóa hẳn': { zh: '彻底删除', cs: 'Smazat trvale' },
    'Xóa vĩnh viễn': { zh: '永久删除', cs: 'Smazat trvale' },
    'Dọn sạch': { zh: '清空', cs: 'Vyprázdnit' },
    'Dọn thùng rác': { zh: '清空回收站', cs: 'Vyprázdnit koš' },
    'Thùng rác trống': { zh: '回收站为空', cs: 'Koš je prázdný' },

    // Chia sẻ & Convert thông minh
    'Chia sẻ liên kết làm bài': { zh: '分享做题链接', cs: 'Sdílet odkaz na test' },
    'Liên kết gửi cho người làm bài': { zh: '发送给做题者的链接', cs: 'Odkaz pro řešitele' },
    'Sao chép': { zh: '复制', cs: 'Kopírovat' },
    'Đã sao chép!': { zh: '已复制！', cs: 'Zkopírováno!' },
    'Mở thử liên kết': { zh: '新标签页预览', cs: 'Otevřít náhled' },
    '1. Dán văn bản đề thô (bất kỳ định dạng nào)': { zh: '1. 粘贴原始题目文本（支持任意格式）', cs: '1. Vložte libovolný text testu' },
    '2. Kết quả đã chuẩn hóa (có thể sửa thêm)': { zh: '2. 标准化结果（可继续编辑）', cs: '2. Převedený výsledek (lze upravit)' },
    'Dán từ Clipboard': { zh: '从剪贴板粘贴', cs: 'Vložit ze schránky' },
    'Chưa có dữ liệu': { zh: '暂无数据', cs: 'Žádná data' },
    'Đánh số lại từ Câu 1': { zh: '从第 1 题重新编号', cs: 'Přečíslovat od otázky 1' },
    'Nối tiếp vào đề hiện tại (không ghi đè)': { zh: '追加到当前题库（不覆盖）', cs: 'Přidat k aktuálnímu testu' },
    'Nhập vào trình soạn': { zh: '导入到编辑器', cs: 'Vložit do editoru' },
    'Nội dung chuẩn hóa sẽ hiện tự động tại đây...': { zh: '转换后的标准格式将自动显示在这里...', cs: 'Převedený výsledek se zobrazí automaticky zde...' },

    // Cài đặt & Chi tiết bộ đề
    'Cài đặt đề': { zh: '题库设置', cs: 'Nastavení testu' },
    'Cài đặt bộ đề': { zh: '题库设置', cs: 'Nastavení testu' },
    'Cài đặt câu hỏi': { zh: '单题设置', cs: 'Nastavení otázky' },
    'Chi tiết bộ đề': { zh: '题库详情', cs: 'Detail testu' },
    'Lịch sử làm bài': { zh: '练习记录', cs: 'Historie pokusů' },
    'Chưa có lịch sử làm bài': { zh: '暂无练习记录', cs: 'Zatím žádné pokusy' },
    'Trộn câu hỏi': { zh: '打乱题目顺序', cs: 'Zamíchat otázky' },
    'Trộn đáp án': { zh: '打乱选项顺序', cs: 'Zamíchat odpovědi' },
    'Không giới hạn': { zh: '不限时', cs: 'Bez limitu' },
    'Thời gian mỗi câu': { zh: '每题限时', cs: 'Čas na otázku' },
    'Tự động chuyển câu': { zh: '自动下一题', cs: 'Automaticky další' },
    'Hiển thị đáp án ngay': { zh: '立即显示答案', cs: 'Zobrazit odpověď ihned' },
    'Lưu cài đặt': { zh: '保存设置', cs: 'Uložit nastavení' },
    'Áp dụng': { zh: '应用', cs: 'Použít' },
    'Đặt lại': { zh: '重置', cs: 'Obnovit' },
    'Xác nhận': { zh: '确认', cs: 'Potvrdit' },
    'Lời giải': { zh: '解析', cs: 'Vysvětlení' },
    'Giải thích': { zh: '解析', cs: 'Vysvětlení' }
  };

  // Placeholder nhiều dòng riêng cho các ô nhập lớn
  const SPECIAL_PLACEHOLDERS = {
    'editor-textarea': {
      zh: '— 录题格式说明 —\n• 部分标题：以 Phần I. (或 Phần 1.) 开头\n• 题目：以 Câu 1: 开头（支持多行题干）\n• 选项：A. B. C. D. — 在正确答案前加 * 号\n\n示例：\nPhần I. 选择题\nCâu 1: 题目内容？\n*A. 正确答案\nB. 选项 B\nC. 选项 C\nD. 选项 D',
      cs: '— NÁPOVĚDA K FORMÁTU —\n• Název části: začněte Phần I. (nebo Phần 1.)\n• Otázka: začněte Câu 1: (podporuje více řádků)\n• Možnosti: A. B. C. D. — před správnou dejte *\n\nPříklad:\nPhần I. Výběr z možností\nCâu 1: Text otázky?\n*A. Správná odpověď\nB. Možnost B\nC. Možnost C\nD. Možnost D'
    },
    'sc-raw-input': {
      zh: '粘贴来自 Word、PDF、ChatGPT 的任意格式题目...\n支持：\n• Câu 1: / 1. / 1) / (1) / Q1...\n• 单行横向选项 A. ... B. ... C. ... D. ...\n• *A、**A**、Đáp án: B 或文末参考答案表\n• 判断题与填空题自动转换',
      cs: 'Vložte libovolný text testu z Wordu, PDF nebo ChatGPT...\nPodporuje:\n• Câu 1: / 1. / 1) / (1) / Q1...\n• Možnosti na jednom řádku A. ... B. ... C. ... D. ...\n• *A, **A**, Đáp án: B nebo klíč odpovědí na konci\n• Automatický převod Pravda/Nepravda a doplňování'
    }
  };

  function translatePattern(text, lang) {
    if (lang === 'vi') return text;
    const s = text;

    let m = s.match(/^(\d+)\s*phần\s*•\s*(\d+)\s*câu(?:\s*hợp lệ)?$/i);
    if (m) return lang === 'zh' ? `${m[1]} 部分 • ${m[2]} 题` : `${m[1]} částí • ${m[2]} otázek`;

    m = s.match(/^(\d+)\s*câu\s*•\s*(\d+)\s*phần$/i);
    if (m) return lang === 'zh' ? `${m[1]} 题 • ${m[2]} 部分` : `${m[1]} otázek • ${m[2]} částí`;

    m = s.match(/^Câu\s+(\d+)\s*\/\s*(\d+)$/i);
    if (m) return lang === 'zh' ? `第 ${m[1]} / ${m[2]} 题` : `Otázka ${m[1]} / ${m[2]}`;

    m = s.match(/^(\d+)\s*câu hỏi trong phần này$/i);
    if (m) return lang === 'zh' ? `本部分共 ${m[1]} 道题` : `${m[1]} otázek v této části`;

    m = s.match(/^Đã làm\s+(\d+)\s*lần$/i);
    if (m) return lang === 'zh' ? `已练 ${m[1]} 次` : `Dokončeno ${m[1]}×`;

    m = s.match(/^Mở\s+(\d+)\s*(giây|phút|giờ|ngày)\s+trước$/i);
    if (m) {
      const unitZh = { 'giây': '秒', 'phút': '分钟', 'giờ': '小时', 'ngày': '天' };
      const unitCs = { 'giây': 's', 'phút': 'min', 'giờ': 'h', 'ngày': 'd' };
      const u = m[2].toLowerCase();
      return lang === 'zh' ? `${m[1]}${unitZh[u]}前打开` : `Otevřeno před ${m[1]} ${unitCs[u]}`;
    }

    if (/^Vừa mở$/i.test(s)) return lang === 'zh' ? '刚刚打开' : 'Právě otevřeno';

    m = s.match(/^(\d+)\s*(đề|phần|câu|dòng|lỗi|giây|phút)$/i);
    if (m) {
      const u = m[2].toLowerCase();
      const mapZh = { 'đề': '套题', 'phần': '部分', 'câu': '题', 'dòng': '行', 'lỗi': '个错误', 'giây': '秒', 'phút': '分钟' };
      const mapCs = { 'đề': 'testů', 'phần': 'částí', 'câu': 'otázek', 'dòng': 'řádků', 'lỗi': 'chyb', 'giây': 's', 'phút': 'min' };
      return lang === 'zh' ? `${m[1]} ${mapZh[u]}` : `${m[1]} ${mapCs[u]}`;
    }

    // Phần I. / Phần IV / Phần 1
    m = s.match(/^Phần\s+([IVXLCDM]+|\d+)(\.?)$/i);
    if (m) {
      return lang === 'zh' ? `第 ${m[1]} 部分${m[2]}` : `Část ${m[1]}${m[2]}`;
    }

    // Câu 1. / Câu 1: / Câu 2
    m = s.match(/^Câu\s+(\d+)([\.:]?)$/i);
    if (m) {
      return lang === 'zh' ? `第 ${m[1]} 题${m[2]}` : `Otázka ${m[1]}${m[2]}`;
    }

    m = s.match(/^dòng\s+(\d+)$/i);
    if (m) return lang === 'zh' ? `第 ${m[1]} 行` : `řádek ${m[1]}`;

    m = s.match(/^Bộ đề chưa đặt tên\s*\((\d+)\)$/i);
    if (m) return lang === 'zh' ? `未命名题库 (${m[1]})` : `Nepojmenovaný test (${m[1]})`;

    return null;
  }

  function translateString(orig, lang) {
    if (!orig || lang === 'vi') return orig;
    const trimmed = orig.trim();
    if (!trimmed) return orig;

    let translated = null;
    if (DICT[trimmed] && DICT[trimmed][lang]) {
      translated = DICT[trimmed][lang];
    } else {
      translated = translatePattern(trimmed, lang);
    }

    if (!translated) return orig;
    const lead = orig.match(/^\s*/)[0];
    const trail = orig.match(/\s*$/)[0];
    return lead + translated + trail;
  }

  // Vùng nội dung đề thi của người dùng -> KHÔNG dịch text node bên trong
  const SKIP_TEXT_SELECTORS = [
    '#editor-textarea',
    '#editor-backdrop',
    '#sc-raw-input',
    '#sc-converted-output',
    '#play-q-text',
    '#play-options-grid',
    '#lobby-exam-title',
    '#share-exam-title',
    '#qp-lang-widget',
    '.ed-opt-text',
    '.preview-q-jump'
  ].join(',');

  const origTextMap = new WeakMap();
  let currentLang = localStorage.getItem(STORAGE_KEY) || 'vi';
  if (!LANGS.some(l => l.code === currentLang)) currentLang = 'vi';

  let isApplying = false;

  function shouldSkipTextNode(el) {
    if (!el || el.nodeType !== 1) return false;
    const tag = el.tagName;
    if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'SVG') return true;
    if (tag === 'CODE') {
      const txt = (el.textContent || '').trim();
      return !(txt === '*Đúng' || txt === 'Sai');
    }
    if (el.classList && el.classList.contains('preview-q-jump')) {
      const txt = (el.textContent || '').trim();
      if (/^Câu\s+\d+[\.:]?$/i.test(txt)) return false;
    }
    if (el.closest && el.closest(SKIP_TEXT_SELECTORS)) return true;
    return false;
  }

  function applyTranslationToNode(root) {
    if (!root) return;
    isApplying = true;
    try {
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null);
      let node;
      while ((node = walker.nextNode())) {
        const parent = node.parentElement;
        if (!parent || shouldSkipTextNode(parent)) continue;
        const val = node.nodeValue;
        if (!val || !val.trim()) continue;

        if (!origTextMap.has(node)) {
          origTextMap.set(node, val);
        }
        const orig = origTextMap.get(node);
        const nextVal = translateString(orig, currentLang);
        if (nextVal !== val) {
          node.nodeValue = nextVal;
        }
      }

      // Dịch placeholder & title (kể cả #editor-textarea và #sc-raw-input)
      const elems = root.querySelectorAll ? root.querySelectorAll('[placeholder],[title]') : [];
      elems.forEach(el => {
        if (el.closest && el.closest('#qp-lang-widget')) return;

        if (el.hasAttribute('placeholder')) {
          if (!el.dataset.i18nPh) el.dataset.i18nPh = el.getAttribute('placeholder');
          let nextPh;
          if (currentLang !== 'vi' && el.id && SPECIAL_PLACEHOLDERS[el.id] && SPECIAL_PLACEHOLDERS[el.id][currentLang]) {
            nextPh = SPECIAL_PLACEHOLDERS[el.id][currentLang];
          } else {
            nextPh = translateString(el.dataset.i18nPh, currentLang);
          }
          if (el.getAttribute('placeholder') !== nextPh) el.setAttribute('placeholder', nextPh);
        }

        if (el.hasAttribute('title')) {
          if (!el.dataset.i18nTitle) el.dataset.i18nTitle = el.getAttribute('title');
          const nextTitle = translateString(el.dataset.i18nTitle, currentLang);
          if (el.getAttribute('title') !== nextTitle) el.setAttribute('title', nextTitle);
        }
      });
    } finally {
      isApplying = false;
    }
  }

  function setLanguage(code) {
    if (!LANGS.some(l => l.code === code)) return;
    currentLang = code;
    localStorage.setItem(STORAGE_KEY, code);
    document.documentElement.lang = code;
    applyTranslationToNode(document.body);
    updateSwitcherUI();
  }

  function updateSwitcherUI() {
    const btn = document.getElementById('btn-qp-lang-toggle');
    const menu = document.getElementById('qp-lang-menu');
    const info = LANGS.find(l => l.code === currentLang) || LANGS[0];
    if (btn) btn.textContent = info.short;
    if (menu) {
      menu.querySelectorAll('[data-lang-pick]').forEach(item => {
        item.classList.toggle('is-active', item.dataset.langPick === currentLang);
      });
    }
  }

  function mountLanguageSwitcher() {
    if (document.getElementById('qp-lang-widget')) return;

    const widget = document.createElement('div');
    widget.id = 'qp-lang-widget';
    widget.className = 'qp-lang-widget';
    widget.innerHTML = `
      <button id="btn-qp-lang-toggle" type="button" title="Ngôn ngữ / 语言 / Jazyk" class="qp-lang-btn">VI</button>
      <div id="qp-lang-menu" class="qp-lang-menu hidden">
        ${LANGS.map(l => `
          <button type="button" data-lang-pick="${l.code}" class="qp-lang-item">
            <span class="qp-lang-code">${l.short}</span>
            <span>${l.label}</span>
          </button>
        `).join('')}
      </div>
    `;

    const sidebar = document.querySelector('.app-sidebar');
    const soundBtn = document.getElementById('btn-toggle-sound') || (sidebar && sidebar.querySelector('button[title*="Âm"], button[id*="sound"]'));
    if (soundBtn && soundBtn.parentElement) {
      soundBtn.parentElement.insertBefore(widget, soundBtn);
    } else if (sidebar) {
      sidebar.appendChild(widget);
    } else {
      widget.classList.add('is-floating');
      document.body.appendChild(widget);
    }

    const toggleBtn = widget.querySelector('#btn-qp-lang-toggle');
    const menu = widget.querySelector('#qp-lang-menu');

    toggleBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (QP.SoundFX && QP.SoundFX.click) QP.SoundFX.click();
      menu.classList.toggle('hidden');
    });

    menu.querySelectorAll('[data-lang-pick]').forEach(item => {
      item.addEventListener('click', (e) => {
        e.stopPropagation();
        if (QP.SoundFX && QP.SoundFX.click) QP.SoundFX.click();
        setLanguage(item.dataset.langPick);
        menu.classList.add('hidden');
      });
    });

    document.addEventListener('click', () => menu.classList.add('hidden'));
    updateSwitcherUI();
  }

  let rafPending = false;
  const observer = new MutationObserver(() => {
    if (isApplying || currentLang === 'vi') return;
    if (rafPending) return;
    rafPending = true;
    requestAnimationFrame(() => {
      rafPending = false;
      applyTranslationToNode(document.body);
    });
  });

  function init() {
    mountLanguageSwitcher();
    document.documentElement.lang = currentLang;
    if (currentLang !== 'vi') {
      applyTranslationToNode(document.body);
    }
    observer.observe(document.body, { childList: true, subtree: true, characterData: true });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  QP.i18n = {
    setLanguage,
    getLanguage: () => currentLang,
    t: (str) => translateString(str, currentLang)
  };
})((window.QuizPop = window.QuizPop || {}));