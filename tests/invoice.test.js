// FedEx 模式 OCR 商業發票 — 自動化回歸護欄測試（v3.0）
// 1. 驗證 invoice-helpers.js（Gemini 3.8 鏈、思考段落過濾、WinAnsi 安全淨化、智慧檔名、草稿與常用寄件人）
// 2. 鎖定 SOP A 禁區：16 條校準 PDF 座標未改動、parseTextWithNER 既有行為零迴歸
// 3. 安全護欄：公開 repo 零明文 API Key
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const H = require('../invoice-helpers.js');

const ROOT = path.join(__dirname, '..');

function memStorage() {
  const m = new Map();
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: (k) => m.delete(k),
  };
}

test('Gemini 模型鏈（v3.0）：使用 3.8→3.5→3.5-lite 現役 GA 鏈且不含退役模型', () => {
  assert.deepEqual(H.GEMINI_MODELS, ['gemini-3.8-flash', 'gemini-3.5-flash', 'gemini-3.5-flash-lite']);
  assert.ok(!H.GEMINI_MODELS.some((m) => /2\.0|2\.5|3\.7/.test(m)));
});

test('Gemini 3.x 請求格式：inlineData、responseMimeType、thinkingLevel=LOW、不送 temperature', () => {
  const body = H.buildGeminiVisionBody({ model: 'gemini-3.8-flash', mimeType: 'image/jpeg', base64Data: 'QUJD' });
  assert.equal(body.contents[0].parts[1].inlineData.data, 'QUJD');
  assert.equal(body.generationConfig.responseMimeType, 'application/json');
  assert.deepEqual(body.generationConfig.thinkingConfig, { thinkingLevel: 'LOW' });
  assert.ok(!('temperature' in body.generationConfig));
});

test('Gemini 3.x 回應解析：自動略過 thought 思考段落並合併多段文字', () => {
  const resp = {
    candidates: [{
      content: {
        parts: [
          { thought: true, text: 'Let me carefully read the air waybill...' },
          { text: '```json\n{"awb": "772165' },
          { text: '000095", "amount": "120.00"}\n```' },
        ],
      },
    }],
  };
  const txt = H.extractGeminiText(resp);
  assert.ok(!txt.includes('carefully read'), '不應包含 thought 思考段落');
  assert.deepEqual(H.parseGeminiJson(txt), { awb: '772165000095', amount: '120.00' });
});

test('PDF WinAnsi 淨化：全形標點與特殊符號安全轉半形，中文標示 ??，零非 WinAnsi 字元', () => {
  const out = H.sanitizePdfText('NO. 88（Sec. 2），Taipei：115、25°C — “Sample”');
  assert.equal(out, 'NO. 88(Sec. 2), Taipei: 115, 25 degC - "Sample"');
  assert.equal(H.sanitizePdfText('台北 Taipei'), '???? Taipei');
  const weird = H.sanitizePdfText('Emoji 📦 & Arrow → OK');
  assert.ok(/^[\x20-\x7E\xA0-\xFF\r\n\t]*$/.test(weird), `殘留非 WinAnsi 字元: ${weird}`);
  assert.equal(H.hasNonAsciiPdfWarning(['Taipei', '台北']), true);
  assert.equal(H.hasNonAsciiPdfWarning(['NO. 88 (Sec. 2)']), false);
});

test('智慧 PDF 檔名與必填欄位檢查', () => {
  assert.equal(H.buildPdfFilename({ awb: '7721 6500 0095', date: '2026-12-13' }), 'FedEx_Invoice_772165000095_2026-12-13.pdf');
  assert.equal(H.buildPdfFilename({ awb: '772165000095', date: '' }), 'FedEx_Invoice_772165000095.pdf');
  assert.match(H.buildPdfFilename({}), /^FedEx_Invoice_TW_\d+\.pdf$/);

  const missing = H.validateRequiredFields({ awb: '123', seller: '', buyer: 'Acme', desc: '' });
  assert.deepEqual(missing.map((m) => m.key), ['seller', 'desc']);
});

test('草稿自動保存與常用寄件人記憶模組', () => {
  const st = memStorage();
  const draft = H.createDraftStore(st);
  assert.equal(draft.load(), null);
  assert.equal(draft.save({ awb: '772165000095', seller: 'Sam Co.' }), true);
  assert.equal(draft.load().awb, '772165000095');
  draft.clear();
  assert.equal(draft.load(), null);

  const preset = H.createSenderPresetStore(st);
  assert.equal(preset.load(), null);
  assert.equal(preset.save({ seller: '', sellerAddr: '' }), false);
  assert.equal(preset.save({ seller: 'ACME TW', sellerAddr: 'Taipei', phone: '+886-2-2782' }), true);
  assert.equal(preset.load().seller, 'ACME TW');
  preset.clear();
  assert.equal(preset.load(), null);
});

test('SOP A 禁區鎖定：16 條校準 PDF 座標完整未改動', () => {
  const src = fs.readFileSync(path.join(ROOT, 'main.js'), 'utf8');
  const expectedCoords = [
    'drawField(data.awb,    pgW * 0.1732, pgH * 0.9103)',
    'drawField(data.date,   pgW * 0.2254, pgH * 0.8759)',
    'drawField(data.seller, pgW * 0.0166, pgH * 0.8181)',
    'wrapText(data.sellerAddr, pgW * 0.0166, pgH * 0.8039, pgW * 0.44)',
    'drawField(data.buyer,  pgW * 0.6809, pgH * 0.8315)',
    'wrapText(data.buyerAddr,  pgW * 0.4531, pgH * 0.8139, pgW * 0.44)',
    'drawField(data.pieces, pgW * 0.1791, pgH * 0.5499)',
    'drawField(data.desc,   pgW * 0.4045, pgH * 0.5516)',
    'drawField(data.weight, pgW * 0.7189, pgH * 0.5566)',
    'drawField(data.amount, pgW * 0.79,   pgH * 0.5583)',
    'drawField(data.amount, pgW * 0.8707, pgH * 0.5566)',
    'drawField(data.pieces, pgW * 0.1684, pgH * 0.2355)',
    'drawField(data.weight, pgW * 0.7177, pgH * 0.2372)',
    'drawField(data.amount, pgW * 0.8553, pgH * 0.2372)',
    'drawField(data.seller, pgW * 0.2028, pgH * 0.1199)',
    'drawField(data.date,   pgW * 0.7141, pgH * 0.1182)',
  ];
  for (const line of expectedCoords) {
    assert.ok(src.includes(line), `PDF 校準座標遺失或遭修改：${line}`);
  }
});

test('SOP A 禁區鎖定：parseTextWithNER 對標準 FedEx 標籤解析零迴歸', () => {
  const src = fs.readFileSync(path.join(ROOT, 'main.js'), 'utf8');
  const start = src.indexOf('function parseTextWithNER(');
  const end = src.indexOf('function fillFieldsFromEntities(');
  assert.ok(start > 0 && end > start, '找不到 parseTextWithNER 區段');
  const sandbox = {};
  vm.runInNewContext(`${src.slice(start, end)}; this.parseTextWithNER = parseTextWithNER;`, sandbox);

  const sample = [
    'ORIGIN ID: TPEA',
    'ACME TAIWAN CO., LTD.',
    'Alice Chen',
    'NO. 88 SEC 2 ZHONGSHAN N RD',
    'TAIPEI 104 TAIWAN',
    'TEL: +886 2 2782 2120',
    'SHIP DATE: 25JUN26',
    'ACTWGT: 0.50 KG',
    'TO Thaismara Costa',
    'APEX SEMICONDUCTOR INC.',
    '2450 MISSION COLLEGE BLVD',
    'SANTA CLARA CA 95054',
    'UNITED STATES',
    'TRK# 7721 6500 0095',
    'DESC1: Photoinitiator (a Non-DG, Not restricted as per IATA)',
    'CUSTOMS VALUE: USD 120.00',
    'PIECES: 2',
  ].join('\n');

  const ent = sandbox.parseTextWithNER(sample);
  assert.equal(ent.awb, '772165000095');
  assert.equal(ent.date, '2026-06-25');
  assert.equal(ent.recipientName, 'Thaismara Costa');
  assert.equal(ent.description, 'Photoinitiator');
  assert.equal(ent.weight, '0.50 KG');
  assert.equal(ent.amount, '120.00');
  assert.equal(ent.pieces, '2');
  assert.equal(ent.postalCode, '95054');
  assert.equal(ent.country, 'United States');
});

test('版本、行動圖示與安全護欄：version.js 為 v3.1、圖示規格齊全且主程式零明文金鑰', () => {
  const verSrc = fs.readFileSync(path.join(ROOT, 'version.js'), 'utf8');
  assert.match(verSrc, /APP_VERSION\s*=\s*'v3\.1'/);
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  assert.match(html, /rel="apple-touch-icon"[^>]*apple-touch-icon\.png/);
  for (const iconPath of [
    'favicon.ico',
    'assets/favicon-96x96.png',
    'assets/apple-touch-icon.png',
    'assets/icon-192.png',
    'assets/fedex-icon.png',
    'assets/icon-maskable-512.png',
  ]) {
    assert.ok(fs.existsSync(path.join(ROOT, iconPath)), `缺少圖示檔案：${iconPath}`);
  }
  const keyPrefix = ['AIza', 'Sy'].join('');
  for (const f of ['index.html', 'main.js', 'invoice-helpers.js', 'sw.js', 'style.css']) {
    const content = fs.readFileSync(path.join(ROOT, f), 'utf8');
    assert.ok(!content.includes(keyPrefix), `${f} 不可含明文 Google API Key`);
  }
});
