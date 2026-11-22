// 多語系＋系統設定（語言、音樂）
//   Z.t('key', { 參數 })：取目前語言的文字；參數可以是 { k: 'key', p: {...} }（顯示時才翻譯）
//   翻譯檔在 lang/<語言>.js；找不到的 key 退回繁中，再找不到就顯示 key（方便抓漏翻）
//   簡體中文由 tools/make-zh-cn.sh 從繁中自動轉換，不要手改
window.Z = window.Z || {};
(function () {
  const Z = window.Z;
  const SETTINGS_KEY = 'zombie-king-settings';
  const FALLBACK = 'zh-TW';
  Z.LANGS = [
    { id: 'zh-TW', name: '繁體中文' },
    { id: 'zh-CN', name: '简体中文' },
    { id: 'ja', name: '日本語' },
    { id: 'en', name: 'English' },
    { id: 'ko', name: '한국어' }
  ];
  Z.I18N = Z.I18N || {};

  function detectLang() {
    const nav = (navigator.languages && navigator.languages[0]) || navigator.language || 'en';
    if (/^zh/i.test(nav)) return /(TW|HK|MO|Hant)/i.test(nav) ? 'zh-TW' : 'zh-CN';
    if (/^ja/i.test(nav)) return 'ja';
    if (/^ko/i.test(nav)) return 'ko';
    return 'en';
  }
  // 設定跟遊戲存檔分開存：清存檔不會影響
  Z.settings = { lang: null, bgmOn: true, bgmVol: 50 };
  try { Object.assign(Z.settings, JSON.parse(localStorage.getItem(SETTINGS_KEY)) || {}); } catch (e) { /* 無痕模式 */ }
  if (!Z.LANGS.some(l => l.id === Z.settings.lang)) Z.settings.lang = detectLang();
  Z.saveSettings = () => { try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(Z.settings)); } catch (e) { /* 無痕模式 */ } };

  const resolve = v => (v && typeof v === 'object' && v.k ? Z.t(v.k, v.p) : v);
  Z.t = function (key, p) {
    let s = (Z.I18N[Z.settings.lang] || {})[key];
    if (s === undefined) s = (Z.I18N[FALLBACK] || {})[key];
    if (s === undefined) return key;
    if (p) s = s.replace(/\{(\w+)\}/g, (m, n) => (p[n] === undefined ? m : resolve(p[n])));
    return s;
  };
  Z.setLang = function (id) {
    if (!Z.LANGS.some(l => l.id === id)) return;
    Z.settings.lang = id; Z.saveSettings();
    document.documentElement.lang = id;
  };
  // 常用名稱
  Z.zn = t => Z.t(`zt.${t}.name`);
  Z.kn = k => Z.t(`king.${k}.name`);
  Z.wn = w => Z.t(`wp.${w}.name`);
  Z.ln = k => Z.t(`lair.${k}.name`);
  Z.lvn = i => Z.t(`lv.${i}.name`);
})();
