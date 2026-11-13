#!/bin/sh
# 從 lang/zh-TW.js 自動轉出 lang/zh-CN.js（繁→簡，OpenCC t2s）
# 需要：node、python3，第一次會在 /tmp 建 venv 裝 opencc-python-reimplemented
set -e
cd "$(dirname "$0")/.."
VENV="${TMPDIR:-/tmp}/zk-opencc"
[ -x "$VENV/bin/python" ] || { python3 -m venv "$VENV" && "$VENV/bin/pip" install -q opencc-python-reimplemented; }
node -e "global.window=global;require('./lang/zh-TW.js');process.stdout.write(JSON.stringify(window.Z.I18N['zh-TW']))" > "${TMPDIR:-/tmp}/zk-zhtw.json"
"$VENV/bin/python" - "${TMPDIR:-/tmp}/zk-zhtw.json" <<'PY'
import json, sys
from opencc import OpenCC
cc = OpenCC('t2s')
d = json.load(open(sys.argv[1], encoding='utf-8'))
out = {}
for k, v in d.items():
    s = cc.convert(v)
    out[k] = s
out['set.lang'] = '语言 Language'
lines = ['// 简体中文（由 tools/make-zh-cn.sh 从 zh-TW.js 自动转换，不要手改）',
         'window.Z = window.Z || {}; Z.I18N = Z.I18N || {};',
         "Z.I18N['zh-CN'] = " + json.dumps(out, ensure_ascii=False, indent=1) + ';', '']
open('lang/zh-CN.js', 'w', encoding='utf-8').write('\n'.join(lines))
print('zh-CN keys:', len(out))
PY
