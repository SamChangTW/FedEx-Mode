/**
 * FedEx 模式 OCR 商業發票 — 純邏輯與安全輔助模組 invoice-helpers.js（v3.0 / 2026-12）
 * UMD：瀏覽器掛在 window.FedExInvoiceHelpers；Node 測試用 require('./invoice-helpers.js')。
 *
 * 職責：
 *  1. Gemini 3.8 GA 模型鏈請求建構與 3.x 思考段落過濾（修正舊版只讀 parts[0] 導致 JSON 崩潰）
 *  2. PDF WinAnsi 字元安全淨化（全形標點自動半形化，防止 pdf-lib 拋出 WinAnsi cannot encode）
 *  3. 智慧 PDF 檔名、必填欄位檢查、草稿自動保存與常用寄件人記憶
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.FedExInvoiceHelpers = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // 2026-12 現役 GA 模型鏈（原 2.5-flash 已於 2026-12-01 退役轉導、2.0-flash 已下線）
  const GEMINI_MODELS = [
    'gemini-3.8-flash',
    'gemini-3.5-flash',
    'gemini-3.5-flash-lite',
  ];

  const VISION_PROMPT = `你是一個 FedEx 國際快遞提單與商業發票解析助手。請從這張圖片中精確提取以下欄位。
只回傳純 JSON，不要任何說明文字或 Markdown 標記；找不到的欄位填空字串：
{
  "awb": "純數字追蹤碼，12位數字，移除空格與連字號（來自 TRK# 或 AWB 欄位）",
  "shipDate": "YYYY-MM-DD 格式（來自 SHIP DATE:）",
  "senderName": "寄件人姓名（來自 SIGN: 或 FROM 欄位）",
  "senderCompany": "寄件人公司名",
  "senderAddress": "寄件人完整地址（英文優先，單行）",
  "receiverName": "收件人姓名（TO 後第一行）",
  "receiverCompany": "收件人公司名",
  "receiverAddress": "收件人完整地址（英文優先）",
  "description": "貨品說明（來自 DESC1:，去除括號內 Non-DG 備註）",
  "weight": "實際重量如 0.50 KG（來自 ACTWGT:）",
  "amount": "申報金額純數字（來自 CUSTOMS VALUE，勿取 CARRIAGE VALUE）",
  "country": "目的地國家英文名稱",
  "postalCode": "收件人郵遞區號（若有）",
  "phone": "電話號碼含國碼（若有）",
  "pieces": "件數純數字（來自 PKG: X of Y 的 Y，若有）"
}`;

  const isGemini3Plus = (model) => /^gemini-[34]/.test(String(model || ''));

  function buildGeminiVisionBody({ prompt, mimeType, base64Data, model }) {
    const generationConfig = { responseMimeType: 'application/json' };
    if (isGemini3Plus(model)) {
      generationConfig.thinkingConfig = { thinkingLevel: 'LOW' };
    } else {
      generationConfig.temperature = 0;
    }
    return {
      contents: [{
        parts: [
          { text: prompt || VISION_PROMPT },
          { inlineData: { mimeType: mimeType || 'image/jpeg', data: base64Data || '' } },
        ],
      }],
      generationConfig,
    };
  }

  /** 安全取出 Gemini 回應文字：略過 3.x 的 thought 思考段落並合併所有文字片段 */
  function extractGeminiText(resp) {
    const parts = resp && resp.candidates && resp.candidates[0] && resp.candidates[0].content && resp.candidates[0].content.parts;
    if (!Array.isArray(parts)) return '';
    return parts
      .filter((p) => p && typeof p.text === 'string' && !p.thought)
      .map((p) => p.text)
      .join('');
  }

  function parseGeminiJson(rawContent) {
    if (!rawContent) throw new Error('Gemini 回傳空內容');
    const clean = String(rawContent)
      .trim()
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/```\s*$/, '')
      .trim();
    try {
      return JSON.parse(clean);
    } catch (_) {
      const m = clean.match(/\{[\s\S]*\}/);
      if (m) return JSON.parse(m[0]);
      throw new Error(`JSON 解析失敗：${clean.slice(0, 120)}`);
    }
  }

  // 常見非 WinAnsi 標點轉換表（避免 pdf-lib HelveticaBold 拋出編碼錯誤）
  const PUNCT_MAP = {
    '（': '(', '）': ')', '【': '[', '】': ']', '「': '"', '」': '"', '『': '"', '』': '"',
    '，': ', ', '、': ', ', '。': '. ', '：': ': ', '；': '; ', '！': '!', '？': '?',
    '—': '-', '–': '-', '－': '-', '～': '~', '“': '"', '”': '"', '‘': "'", '’': "'",
    '　': ' ', '·': '.', '•': '-', '°': ' deg',
  };

  /**
   * 淨化要寫入 pdf-lib StandardFonts.HelveticaBold（WinAnsi 編碼）的文字：
   *  - 保留中文漢字轉為 '??' 的既定視覺提示
   *  - 全形英數與常見標點自動轉為標準半形 ASCII
   *  - 濾除其餘非 WinAnsi 字元，徹底杜絕 drawText() 崩潰
   */
  function sanitizePdfText(input) {
    if (input == null) return '';
    let s = String(input);
    // 先將全形標點對照轉成乾淨 ASCII
    s = s.replace(/[（）【】「」『』，、。：；！？—–－～“”‘’　·•°]/g, (ch) => PUNCT_MAP[ch] || ' ');
    // 全形英數（FF01–FF5E）轉半形
    s = s.replace(/[\uFF01-\uFF5E]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xFEE0));
    // 中文漢字（含擴充區）維持既有 '??' 顯示提醒
    s = s.replace(/[\u3400-\u4DBF\u4E00-\u9FFF\uF900-\uFAFF]/g, '??');
    // 僅保留 WinAnsi 可編碼之基本可見字元（0x20–0x7E、0xA0–0xFF）與換行符
    s = s.replace(/[^\x20-\x7E\xA0-\xFF\r\n\t]/g, '?');
    return s.replace(/[ \t]{2,}/g, ' ').trim();
  }

  function hasNonAsciiPdfWarning(values) {
    const joined = Array.isArray(values) ? values.join('') : String(values || '');
    return /[\u3400-\u4DBF\u4E00-\u9FFF\uF900-\uFAFF]/.test(joined);
  }

  function buildPdfFilename({ awb, date } = {}) {
    const safeAwb = String(awb || '').replace(/[^A-Za-z0-9]/g, '').slice(0, 24);
    const safeDate = String(date || '').replace(/[^0-9-]/g, '').slice(0, 10);
    if (safeAwb && safeDate) return `FedEx_Invoice_${safeAwb}_${safeDate}.pdf`;
    if (safeAwb) return `FedEx_Invoice_${safeAwb}.pdf`;
    if (safeDate) return `FedEx_Invoice_${safeDate}.pdf`;
    return `FedEx_Invoice_TW_${Date.now()}.pdf`;
  }

  const REQUIRED_LABELS = [
    ['awb', 'AWB 編號'],
    ['seller', '寄件人（Sender）'],
    ['buyer', '收件人（Recipient）'],
    ['desc', '貨品說明（Description）'],
  ];

  function validateRequiredFields(data) {
    const missing = [];
    for (const [key, label] of REQUIRED_LABELS) {
      if (!data || !String(data[key] || '').trim()) missing.push({ key, label });
    }
    return missing;
  }

  function createMemoryStorage() {
    const m = new Map();
    return {
      getItem: (k) => (m.has(k) ? m.get(k) : null),
      setItem: (k, v) => m.set(k, String(v)),
      removeItem: (k) => m.delete(k),
    };
  }

  const DRAFT_KEY = 'fedex_invoice_draft_v1';
  const SENDER_PRESET_KEY = 'fedex_sender_preset_v1';

  function createDraftStore(storage) {
    const st = storage || (typeof localStorage !== 'undefined' ? localStorage : createMemoryStorage());
    return {
      load() {
        try {
          const raw = JSON.parse(st.getItem(DRAFT_KEY) || 'null');
          return raw && typeof raw === 'object' ? raw : null;
        } catch (_) { return null; }
      },
      save(obj) {
        try {
          st.setItem(DRAFT_KEY, JSON.stringify({ ...obj, _savedAt: Date.now() }));
          return true;
        } catch (_) { return false; }
      },
      clear() {
        try { st.removeItem(DRAFT_KEY); } catch (_) { /* 略過 */ }
      },
    };
  }

  function createSenderPresetStore(storage) {
    const st = storage || (typeof localStorage !== 'undefined' ? localStorage : createMemoryStorage());
    return {
      load() {
        try {
          const raw = JSON.parse(st.getItem(SENDER_PRESET_KEY) || 'null');
          if (!raw || (!raw.seller && !raw.sellerAddr && !raw.phone)) return null;
          return raw;
        } catch (_) { return null; }
      },
      save({ seller, sellerAddr, phone }) {
        const clean = {
          seller: String(seller || '').trim(),
          sellerAddr: String(sellerAddr || '').trim(),
          phone: String(phone || '').trim(),
          savedAt: Date.now(),
        };
        if (!clean.seller && !clean.sellerAddr) return false;
        try {
          st.setItem(SENDER_PRESET_KEY, JSON.stringify(clean));
          return true;
        } catch (_) { return false; }
      },
      clear() {
        try { st.removeItem(SENDER_PRESET_KEY); } catch (_) { /* 略過 */ }
      },
    };
  }

  return {
    GEMINI_MODELS,
    VISION_PROMPT,
    DRAFT_KEY,
    SENDER_PRESET_KEY,
    buildGeminiVisionBody,
    extractGeminiText,
    parseGeminiJson,
    sanitizePdfText,
    hasNonAsciiPdfWarning,
    buildPdfFilename,
    validateRequiredFields,
    createDraftStore,
    createSenderPresetStore,
  };
});
