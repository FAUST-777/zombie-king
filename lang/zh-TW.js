// 繁體中文（主語言、也是其他語言找不到時的備援）
// 改這個檔之後，跑 tools/make-zh-cn.sh 重新產生簡體中文
window.Z = window.Z || {}; Z.I18N = Z.I18N || {};
Z.I18N['zh-TW'] = {
  'title': '殭屍之王',
  'top.flesh': '血肉', 'top.army': '軍團 {n} 隻', 'top.lair': '巢穴整備', 'top.settings': '設定',
  'common.flesh': '{n} 血肉', 'common.sec': '{n} 秒', 'common.delete': '刪除', 'common.close': '關閉', 'common.sep': '、',

  // 殭屍
  'zt.walker.name': '行屍', 'zt.walker.desc': '基本款，便宜耐打，數量就是力量',
  'zt.runner.name': '狂奔屍', 'zt.runner.desc': '跑超快，適合繞到後門、衝進去咬人',
  'zt.tank.name': '肉盾屍', 'zt.tank.desc': '血超厚、拆門很快，走前面幫大家擋子彈',
  'zt.bomber.name': '爆破屍', 'zt.bomber.desc': '門窗一炸就開、牆壁炸兩次破洞；被打死也會炸',
  'zt.spitter.name': '噴吐屍', 'zt.spitter.desc': '遠距離吐感染酸液，可以隔著窗戶感染人類',
  // 殭屍王
  'king.brute.name': '狂暴屍王', 'king.brute.desc': '近戰坦克：血最厚、咬最痛，可以衝第一個扛子彈',
  'king.toxic.name': '劇毒屍王', 'king.toxic.desc': '遠程職業：射程 11 的強力感染酸液，躲在後面也能感染',
  'king.herald.name': '號令屍王', 'king.herald.desc': '光環：附近 6 格殭屍攻擊 +30%、每秒回血 2%',
  'king.breaker.name': '破牆者', 'king.breaker.desc': '一拳拆門：門窗打一下就破（蓄力 0.5 秒），但血量、速度、咬人都偏弱',
  // 槍械
  'wp.pistol.name': '手槍', 'wp.shotgun.name': '霰彈槍', 'wp.rifle.name': '步槍', 'wp.smg.name': '衝鋒槍', 'wp.sniper.name': '狙擊槍',
  'gun.name': '{w}手 {n}',
  // 巢穴
  'lair.treadmill.name': '殭屍跑步機', 'lair.treadmill.desc': '所有殭屍速度 +6%／級',
  'lair.gym.name': '殭屍健身房 GYM', 'lair.gym.desc': '所有殭屍 HP +12%／級',
  'lair.teeth.name': '磨牙石', 'lair.teeth.desc': '咬人、拆門傷害 +10%／級',
  'lair.bombshop.name': '爆破工坊', 'lair.bombshop.desc': '爆破屍爆炸威力 +20%、範圍 +0.3／級',
  'lair.acid.name': '酸液池', 'lair.acid.desc': '噴吐屍（含劇毒屍王）射程 +0.8、感染力 +12%／級',
  'lair.hatchery.name': '孵化場', 'lair.hatchery.desc': '每次出征後，免費孵出 1 隻行屍／級',
  'lair.jobcenter.name': '職訓局', 'lair.jobcenter.desc': '把行屍送去轉職：Lv1 狂奔屍、爆破屍／Lv2 噴吐屍／Lv3 肉盾屍／Lv4 學費 -30%',
  'lair.plot': '空地・可建 {name}', 'lair.board': '行屍→？',
  // 關卡
  'lv.0.name': '社區便利商店', 'lv.0.desc': '3 個拿手槍的店員守著，門窗都很普通。',
  'lv.1.name': '加油站便利店', 'lv.1.desc': '店長拿霰彈槍守後門，陽台有步槍，門窗加固過。',
  'lv.2.name': '警察駐守便利店', 'lv.2.desc': '警察進駐（穿防彈背心，很難感染）：陽台狙擊、衝鋒槍守前窗，門窗很硬。',
  'bar.frontDoor': '大門', 'bar.backDoor': '後門', 'bar.winF1': '前窗 A', 'bar.winF2': '前窗 B', 'bar.winL': '左窗', 'bar.winR': '右窗', 'bar.winB1': '後窗 A', 'bar.winB2': '後窗 B',
  'sign.store': '24H 便利商店',

  // 分頁
  'tab.lair': '巢穴建設', 'tab.army': '殭屍軍團', 'tab.gacha': '召喚', 'tab.king': '殭屍王', 'tab.levels': '進攻據點',
  'stat.hp': 'HP', 'stat.speed': '速度', 'stat.bite': '咬', 'stat.barrier': '拆門', 'stat.range': '射程', 'stat.spit': '感染', 'stat.blast': '爆炸', 'stat.blastR': '範圍', 'stat.aura': '光環',
  'stat.perSec': '{v}/秒', 'stat.oneHit': '一擊',
  'army.title': '殭屍軍團', 'army.note': '出征時從這裡派兵；死掉的回不來，被咬的人類會變成行屍加入。',
  'gacha.title': '隨機召喚', 'gacha.note': '花 {c} 血肉，隨機吸收 1~3 隻殭屍（越強的越稀有）。', 'gacha.btn': '召喚！（{c} 血肉）',
  'buy.title': '消費血肉吸收', 'buy.note': '指定種類，一次 1 隻。', 'buy.have': '現有 {n}',
  'lair.title': '巢穴建設', 'lair.note': '左邊就是殭屍王的巢穴。點建地（或下面的清單）選設施；空地要先花血肉蓋起來。',
  'lair.empty': '空地', 'lair.max': '已滿級', 'lair.up': '升級 {c}', 'lair.build': '建設 {c}',
  'job.needBuild': '蓋好後可以把行屍送去轉職。', 'job.waiting': '待轉職的行屍：{n} 隻', 'job.unlock': '職訓局 Lv{lv} 解鎖', 'job.fee': '學費 {c}',
  'king.lvTitle': '殭屍王等級', 'king.maxLv': '已滿級',
  'king.bonus': '等級加成：HP +{hp}%、咬人／拆門／酸液 +{dmg}%、速度 +{sp}%',
  'king.lvNote': '帶殭屍王出征就能拿經驗（感染越多、打贏越高關越多），也可以花血肉餵食。',
  'king.feed': '餵食血肉（{c} 血肉 → +{xp} XP）',
  'king.title': '殭屍王職業', 'king.note': '殭屍王可以一起出征：點地面指揮牠去咬人、拆門、或衝前面扛子彈。倒下也不會死，下次照樣出征。等級所有職業共用。',
  'levels.title': '人類據點', 'levels.done': '已攻陷', 'levels.locked': '未解鎖', 'levels.go': '部署進攻',
  'levels.info': '槍手：{guns}｜平民 {civ}｜門窗強度 ×{bar}｜槍手抵抗 ×{armor}｜獎勵 {reward} 血肉',
  'levels.stats': '戰績：出征 {r} 次、攻陷 {w} 次、累計感染 {c} 人', 'levels.reset': '重新開始（清掉存檔）', 'levels.resetSure': '確定要清掉存檔？',

  // 部署
  'dep.wave': '第 {n} 波', 'dep.have': '{name}（有 {n}）', 'dep.count': '數量', 'dep.delay': '出發',
  'dep.placing': '請點地圖上的綠色區域…', 'dep.placeFirst': '點我，再點地圖設定出生位置', 'dep.dragFlag': '出生位置：拖曳地圖上的 {n} 號旗子（或點這裡再點地圖）',
  'dep.balcony': '陽台', 'dep.floor2': '二樓', 'dep.floor1': '一樓',
  'gun.weapon': '槍械', 'gun.dmg': '傷害', 'gun.mag': '彈夾', 'gun.reload': '換彈', 'gun.acc': '命中', 'gun.jam': '卡彈', 'gun.range': '射程',
  'dep.bldNote': '平民 {civ} 人｜大門、後門、6 扇窗、二樓陽台。窗戶擋路但擋不住視線，噴吐屍可以隔窗感染；牆壁可以被爆破屍炸開。',
  'dep.waves': '進攻波次', 'dep.wavesNote': '每一波：種類、數量、出發時間、出生位置（角度）。<b>直接拖曳地圖上的旗子</b>就能換位置；紅色虛線內太靠近建築，不能出生。',
  'dep.noWave': '還沒有波次。', 'dep.add': '＋ 新增一波', 'dep.auto': '預設戰術', 'dep.used': '已派出：{s}',
  'dep.king': '殭屍王：{name}（Lv{lv}）', 'dep.kingOn': '一起出征', 'dep.kingPlace': '設定出生位置', 'dep.kingDrag': '出生位置：拖曳「王」字旗（或點這裡再點地圖）',
  'dep.kingNote': '戰鬥中點地面，就能指揮殭屍王走過去。', 'dep.go': '開始進攻！', 'dep.back': '返回巢穴',
  'flag.king': '王', 'flag.kingLabel': '殭屍王',

  // 戰鬥
  'bt.title': '進攻 {lv}', 'bt.pause': '暫停', 'bt.retreat': '撤退', 'bt.retreatSure': '確定撤退？', 'bt.waves': '波次', 'bt.log': '戰況',
  'bt.kingHp': '殭屍王 HP {hp}／{max}。點地面指揮移動。', 'bt.kingDown': '殭屍王倒下了。', 'bt.kingSoon': '殭屍王 {s} 秒後出征。', 'bt.noKing': '這場沒帶殭屍王。',
  'bt.out': '出動', 'bt.noWave': '沒有波次', 'bt.humans': '人類守軍（平民 {n}）', 'bt.allGunTurned': '槍手全部感染了！',
  'st.reload': '換彈中', 'st.jam': '卡彈！', 'st.turn': '感染中',
  'hud.time': '時間', 'hud.humans': '人類', 'hud.zombies': '殭屍', 'hud.conv': '轉化',
  'log.start': '進攻 {lv}！', 'log.gunTurn': '{name}被感染了！', 'log.civTurn': '一位店員／客人被感染了！', 'log.barBreak': '{bar}被{by}打破了！',
  'log.wallHole': '牆壁被炸出 {n} 格大洞！', 'log.wallCrack': '牆壁被炸裂了（再炸一次就破）', 'log.jam': '{name} 卡彈了！', 'log.kingDown': '殭屍王倒下了！',
  'log.wave': '第 {n} 波：{type} ×{c} 出動', 'log.kingOut': '{king}親自出征！', 'log.win': '據點淪陷！全員感染！', 'log.lose': '進攻失敗（{why}）',
  'why.dead': '殭屍全滅', 'why.time': '時間到', 'why.retreat': '撤退',
  // 結算
  'res.win': '據點淪陷！', 'res.lose': '進攻失敗', 'res.winNote': '所有人類都變成殭屍了', 'res.time': '用時 {s} 秒',
  'res.conv': '感染人類', 'res.people': '{n} 人', 'res.flesh': '獲得血肉', 'res.surv': '倖存歸隊', 'res.none': '沒有', 'res.newWalker': '新加入行屍', 'res.newWalkerN': '{n} 隻（被咬的人類）',
  'res.hatch': '+{n} 行屍', 'res.kingXp': '殭屍王經驗', 'res.kingUp': '升到 Lv{lv}！', 'res.unlock': '解鎖下一個據點：{lv}', 'res.toLair': '回巢穴整備', 'res.again': '再攻一次',
  // 提示
  'hint.lair': '拖曳旋轉・滾輪縮放・點建地選設施', 'hint.deploy': '按住旗子拖曳＝移動出生位置・拖曳空白處旋轉・滾輪縮放', 'hint.battle': '拖曳旋轉・右鍵／Shift 拖曳平移・滾輪縮放・點地面指揮殭屍王',
  'toast.needWave': '至少要一波有數量、有出生位置', 'toast.needPos': '有波次還沒設定出生位置', 'toast.gacha': '召喚到：{s}', 'toast.buy': '吸收了 1 隻{name}',
  'toast.lairUp': '{name} 升到 Lv{lv}', 'toast.lairBuilt': '{name} 蓋好了！', 'toast.job': '{n} 隻行屍轉職成{name}！', 'toast.feed': '殭屍王吃飽了：+{xp} XP', 'toast.kingUp': '殭屍王升到 Lv{lv}！',
  'toast.dragFlag': '拖曳地圖上的旗子調整出生位置', 'toast.badDrop': '太靠近建築（紅色虛線內）或超出地圖，旗子放回原位', 'toast.badPos': '太靠近建築（紅色虛線內）或超出地圖',
  'toast.kingGo': '殭屍王，前進！', 'toast.kingNotYet': '殭屍王還沒出征', 'toast.kingAbsent': '殭屍王不在場上', 'toast.reset': '重新開始',
  'toast.secretOk': '神秘力量湧現：血肉 +{n}！', 'toast.secretBad': '密碼不對…',
  // 設定
  'set.title': '系統設定', 'set.lang': '語言 Language', 'set.music': '背景音樂', 'set.musicOn': '開啟音樂',
  'set.musicNote': '音樂都是遊戲裡即時合成的原創曲，可以商用。第一次要先點一下畫面才會出聲。',
  'set.support': '支持作者', 'set.supportNote': '喜歡這款遊戲的話，歡迎抖內請作者喝杯咖啡，讓殭屍王繼續長大！', 'set.donate': '抖內作者',
  'set.secret': '神秘模式', 'set.secretPh': '輸入密碼', 'set.secretOk': '確定',
  'set.credits': '版權資訊', 'set.creditsBody': '3D 引擎 three.js r159（MIT 授權，© three.js authors）。角色、場景、音樂都是程式即時產生的原創內容，沒有使用外部素材。',
  'bgm.lair': '巢穴低語', 'bgm.deploy': '屍群集結', 'bgm.battle': '屍潮來襲',
};
