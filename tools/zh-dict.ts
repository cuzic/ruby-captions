// The Chinese dictionary lib/zh.ts reads: words to cut the text at, their pinyin, their rank (run with node, which strips the types).
//   node tools/zh-dict.ts cedict.txt.gz zh_cn.txt zh_tw.txt > assets/cedict/zh.txt     (the report goes to stderr)
//   cedict.txt.gz  CC-CEDICT (CC BY-SA 4.0), https://www.mdbg.net/chinese/dictionary?page=cc-cedict (gzip of cedict_ts.u8)
//   zh_cn.txt, zh_tw.txt  FrequencyWords (OpenSubtitles 2018, pinned commit): `word count` lines
//     https://raw.githubusercontent.com/hermitdave/FrequencyWords/525f9b560de45753a5ea01069454e72e9aa541c6/content/2018/zh_cn/zh_cn_50k.txt (and zh_tw/zh_tw_50k.txt)
// The file: `#zh chars=N ranked=M`; N lines `char TAB pinyin [TAB traditional]` (a char's usual reading and its usual traditional form,
// so a word's pinyin and traditional spelling are left out when they are these); then the words, the M ranked ones first in order of
// their counts in both lists (rank = line number), the others after. A word is `simp|trad TAB pinyin`: `simp` alone means the trad
// of its chars, `simp|` is not looked up by its trad, `|trad` not by its simp; no pinyin means its chars' usual readings.
// Pinyin is lower case, ü as v, tone digits (5 neutral), syllables joined without a separator.
import {readFileSync} from 'node:fs';
import {gunzipSync, gzipSync} from 'node:zlib';

// The reading of a char on its own, where CC-CEDICT has several (the one subtitles say most). Written in simplified; the
// traditional form of the char is read the same way.
const PICK: Record<string, string> = Object.fromEntries(('了 le5, 的 de5, 得 de5, 地 de5, 着 zhe5, 行 xing2, 还 hai2, 长 chang2, 都 dou1, 只 zhi3, 和 he2, 为 wei4, 要 yao4, 会 hui4, '
  + '没 mei2, 喝 he1, 丁 ding1, 看 kan4, 少 shao3, 好 hao3, 大 da4, 中 zhong1, 说 shuo1, 便 bian4, 重 zhong4, 处 chu4, 种 zhong3, 差 cha4, 发 fa1, 干 gan4, 教 jiao1, 觉 jue2, '
  + '空 kong1, 乐 le4, 难 nan2, 数 shu4, 调 diao4, 将 jiang1, 量 liang4, 落 luo4, 那 na4, 哪 na3, 呢 ne5, 吗 ma5, 啊 a5, 吧 ba5, 么 me5, 什 shen2, 给 gei3, '
  + '谁 shei2, 几 ji3, 更 geng4, 相 xiang1, 当 dang1, 分 fen1, 转 zhuan3, 传 chuan2, 假 jia3, 背 bei4, 藏 cang2, 省 sheng3, 似 si4, 兴 xing4, 应 ying1, 血 xue4, 薄 bao2, '
  + '这 zhe4, 个 ge4, 上 shang4, 可 ke3, 子 zi3, 过 guo4, 把 ba3, 别 bie2, 打 da3, 见 jian4, 儿 er2, 作 zuo4, 正 zheng4, 间 jian1, 无 wu2, 哦 o2, 亲 qin1, 同 tong2, 头 tou2, '
  + '拉 la1, 体 ti3, 解 jie3, 边 bian1, 呀 ya5, 切 qie1, 结 jie2, 嗯 en4, 场 chang3, 嘛 ma5, 系 xi4, 通 tong1, 服 fu2, 啦 la5, 提 ti2, 阿 a1, 与 yu3, 远 yuan3, 卡 ka3, 约 yue1, '
  + '号 hao4, 格 ge2, 底 di3, 片 pian4, 奇 qi2, 待 dai4, 色 se4, 识 shi2, 跑 pao3, 度 du4, 哈 ha1, 万 wan4, 喂 wei4, 单 dan1, 担 dan1, 校 xiao4, 衣 yi1, 令 ling4, 否 fou3, '
  + '王 wang2, 丽 li4, 写 xie3, 弄 nong4, 尽 jin4, 答 da2, 倒 dao4, 强 qiang2, 著 zhu4, 派 pai4, 恶 e4, 曾 ceng2, 漂 piao1, 娜 na4, 圣 sheng4, 据 ju4, 划 hua4, 弹 tan2, '
  + '参 can1, 节 jie2, 监 jian1, 足 zu2, 语 yu3, 台 tai2, 术 shu4, 妻 qi1, 唯 wei2, 洗 xi3, 炸 zha4, 秘 mi4, 食 shi2, 观 guan1, 哇 wa1, 六 liu4, 耶 ye1, 喔 o1, 价 jia4, '
  + '莎 sha1, 角 jiao3, 俩 liang3, 勒 le4, 石 shi2, 咱 zan2, 适 shi4, 南 nan2, 露 lu4, 吓 xia4, 供 gong1, 称 cheng1, 沙 sha1, 读 du2, 红 hong2, 模 mo2, 冲 chong1, 咖 ka1, '
  + '降 jiang4, 脏 zang1, 压 ya1, 撒 sa1, 创 chuang4, 胜 sheng4, 属 shu3, 汤 tang1, 摩 mo2, 蒙 meng2, 散 san4, 刺 ci4, 吵 chao3, 般 ban1, 禁 jin4, 若 ruo4, 抢 qiang3, '
  + '塞 sai1, 挑 tiao1, 累 lei4, 臭 chou4, 采 cai3, 稍 shao1, 猫 mao1, 广 guang3, 雨 yu3, 堡 bao3, 匙 chi2, 隐 yin3, 曲 qu3, 仔 zi3, 朝 chao2, 骨 gu3, 洞 dong4, 逮 dai3, '
  + '骑 qi2, 委 wei3, 赚 zhuan4, 尉 wei4, 迫 po4, 折 zhe2, 陆 lu4, 鲜 xian1, 劲 jin4, 症 zheng4, 圈 quan1, 估 gu1, 尺 chi3, 尿 niao4, 拾 shi2, 络 luo4, 泡 pao4, 占 zhan4, '
  + '扫 sao3, 卷 juan3, 盛 sheng4, 磨 mo2, 宁 ning2, 率 lv4, 埋 mai2, 尾 wei3, 肚 du4, 吐 tu3, 载 zai4, 冠 guan4, 罢 ba4, 挡 dang3, 胖 pang4, 兹 zi1, 炮 pao4, 厂 chang3, '
  + '荷 he2, 钻 zuan1, 乌 wu1, 厕 ce4, 哟 yo1, 哼 heng1, 绿 lv4, 叶 ye4, 糊 hu2, 济 ji4, 饮 yin3, 趟 tang4, 轴 zhou2, 奔 ben1, 膀 bang3, 汗 han4, 柏 bai3, 蛇 she2, 渐 jian4, '
  + '啰 luo1, 柜 gui4, 隆 long2, 咯 lo5, 宿 su4, 唉 ai1, 夹 jia1, 挣 zheng1, 溜 liu1, 喷 pen1, 晕 yun1, 踏 ta4, 刷 shua1, 脉 mai4, 扇 shan4, 舌 she2, 缝 feng2, 咋 za3, '
  + '悄 qiao1, 泥 ni2, 淋 lin2, 凉 liang2, 侧 ce4, 佣 yong1, 磅 bang4, 仆 pu2, 挨 ai1, 嘲 chao2, 溃 kui4, 熬 ao2, 闷 men4, 页 ye4, 龟 gui1, 茜 qian4, 抹 mo3, 茄 qie2, 蹲 dun1, '
  + '槟 bin1, 俊 jun4, 谜 mi2, 蛤 ha2, 叉 cha1, 杆 gan3, 缉 ji1, 畜 chu4, 晃 huang4, 笼 long2, 壳 ke2, 胳 ge1, 横 heng2, 喇 la3, 喽 lou5, 虾 xia1, 藉 jie4, 屏 ping2, 剥 bo1, '
  + '咳 ke2, 菌 jun1, 哩 li5, 呗 bei5, 氓 mang2, 娩 mian3, 囊 nang2, 雀 que4, 削 xiao1, 稽 ji1, 综 zong1, 卜 bu3, 朴 pu3, 爪 zhao3, 泊 bo2, 叨 dao1, 蕉 jiao1, 浅 qian3, '
  + '咧 lie5, 搁 ge1, 哄 hong3, 伽 jia1, 膏 gao1, 歪 wai1, 吁 yu4, 刹 sha1, 扎 zha1, 楷 kai3, 腊 la4').split(', ').map(s => s.split(' ')));

const [cedictPath, cnPath, twPath] = process.argv.slice(2) as [string, string, string];
const BAD = /variant of|surname|archaic|obsolete|old form|\(old\)/;
type E = {simp: string; trad: string; py: string[]; proper: boolean; bad: boolean; ng: number; line: number};
const han = /^\p{Script=Han}+$/u;
const freq = (p: string) => new Map(readFileSync(p, 'utf8').trim().split('\n').map(l => { const [w, n] = l.split(' ') as [string, string]; return [w, +n] as const; }));
const cn = freq(cnPath), tw = freq(twPath);

// 1 parse
const all: E[] = [];
let skipped = 0;
gunzipSync(readFileSync(cedictPath)).toString().split(/\r?\n/).forEach((l, line) => {
  const m = /^(\S+) (\S+) \[([^\]]*)\] \/(.*)\/$/.exec(l);
  if (!m) return;
  const [, trad, simp, pinyin, gloss] = m as unknown as [string, string, string, string, string];
  const syl = pinyin.replace(/u:/g, 'v').replace(/U:/g, 'V').split(' ');
  if (!han.test(simp) || !han.test(trad) || [...simp].length !== syl.length || [...trad].length !== syl.length || !syl.every(s => /^[A-Za-z]+[1-5]$/.test(s) && s !== 'xx5')) { skipped++; return; }
  all.push({simp, trad, py: syl, proper: syl.some(s => /^[A-Z]/.test(s)), bad: BAD.test(gloss), ng: gloss.split('/').length, line});
});

// 2 proper nouns: only where no lower case reading has the headword and a subtitle list has the word
const common = new Set(all.filter(e => !e.proper).flatMap(e => [e.simp, e.trad]));
let properDup = 0, properRare = 0;
const kept = all.filter(e => {
  if (!e.proper) return true;
  if (common.has(e.simp) || common.has(e.trad)) { properDup++; return false; }
  if (!cn.has(e.simp) && !tw.has(e.trad)) { properRare++; return false; }
  return true;
}).map(e => ({...e, py: e.py.map(s => s.toLowerCase())}));

// 3 one entry per key (a simplified or traditional spelling)
const pyStr = (e: E) => e.py.join('');
const score = (e: E) => (PICK[e.simp] === pyStr(e) && e.py.length === 1 ? 1e9 : 0) + (e.bad ? 0 : 1e6) + e.ng * 1e3 - e.line * 1e-6;
const byKey = new Map<string, E[]>();
for (const e of kept) for (const k of new Set([e.simp, e.trad])) (byKey.get(k) ?? byKey.set(k, []).get(k)!).push(e);
const best = new Map<string, E>();
for (const [k, es] of [...byKey].sort((a, b) => (a[0] < b[0] ? -1 : 1))) best.set(k, es.reduce((a, b) => (score(b) > score(a) ? b : a)));

// warn about the common chars with several readings and no PICK
const charW = new Map<string, number>();
for (const [w, n] of cn) for (const c of w) charW.set(c, (charW.get(c) ?? 0) + n);
const top = [...charW].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).slice(0, 3000).map(x => x[0]);
const warn: string[] = [];
for (const c of top) {
  const rs = new Set(kept.filter(e => e.simp === c && e.py.length === 1 && !e.bad && !e.proper).map(pyStr));
  if (rs.size > 1 && !PICK[c]) warn.push(`${c}: ${[...rs].join(' ')}`);
}
for (const [c, p] of Object.entries(PICK)) if (![...best.values()].some(e => e.simp === c && pyStr(e) === p) && !kept.some(e => e.simp === c && pyStr(e) === p)) warn.push(`PICK ${c} ${p}: no such reading`);

// 4 which entries are written, and under which of their spellings
const written = new Map<E, {s: boolean; t: boolean}>();
for (const [k, e] of best) { const w = written.get(e) ?? written.set(e, {s: false, t: false}).get(e)!; if (k === e.simp) w.s = true; if (k === e.trad) w.t = true; }
const notBest = kept.length - written.size;

// usual reading and traditional form of each simplified char
const readings = new Map<string, Map<string, number>>(), trads = new Map<string, Map<string, number>>();
const bump = (m: Map<string, Map<string, number>>, c: string, v: string) => { const r = m.get(c) ?? m.set(c, new Map()).get(c)!; r.set(v, (r.get(v) ?? 0) + 1); };
for (const e of written.keys()) [...e.simp].forEach((c, i) => { bump(readings, c, e.py[i]!); bump(trads, c, [...e.trad][i]!); });
const most = (r: Map<string, number>) => [...r].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))[0]![0];
const usual = new Map<string, string>();
for (const [c, r] of readings) usual.set(c, most(r));
// the chosen reading of a char on its own (PICK) beats the most common one
for (const e of best.values()) if (e.py.length === 1 && best.get(e.simp) === e) usual.set(e.simp, pyStr(e));
const usualTrad = new Map([...trads].map(([c, r]) => [c, most(r)] as const));
const chars = [...usual.keys()].sort();
const tradOf = (s: string) => [...s].map(c => usualTrad.get(c) ?? c).join('');
const pyOf = (s: string) => [...s].map(c => usual.get(c)).join('');

// 5 the lines (the size is within gzip 1 MB with every word kept)
const rows: {line: string; n: number; key: string}[] = [];
for (const [e, w] of written) {
  const n = (w.s ? cn.get(e.simp) ?? 0 : 0) + (w.t ? tw.get(e.trad) ?? 0 : 0);
  const py = pyStr(e);
  const derived = w.s && pyOf(e.simp) === py;
  const head = w.s && w.t ? (tradOf(e.simp) === e.trad ? e.simp : `${e.simp}|${e.trad}`) : w.s ? `${e.simp}|` : `|${e.trad}`;
  rows.push({line: derived ? head : `${head}\t${py}`, n, key: w.s ? e.simp : e.trad});
}
rows.sort((a, b) => (a.n > 0 ? 1 : 0) !== (b.n > 0 ? 1 : 0) ? (a.n > 0 ? -1 : 1) : b.n - a.n || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
const ranked = rows.filter(r => r.n > 0).length;
const out = [`#zh chars=${chars.length} ranked=${ranked}`,
  ...chars.map(c => `${c}\t${usual.get(c)}${usualTrad.get(c) !== c ? `\t${usualTrad.get(c)}` : ''}`), ...rows.map(r => r.line)].join('\n') + '\n';
process.stdout.write(out);
console.error(`cedict entries ${all.length} (skipped ${skipped} not Han+pinyin); proper nouns dropped: ${properDup} with a lower case reading, ${properRare} not in a subtitle list`);
console.error(`readings not chosen: ${notBest}`);
console.error(`lines: ${rows.length} words (${ranked} ranked) + ${chars.length} chars; gzip -9: ${gzipSync(out, {level: 9}).length} bytes`);
console.error(`PICK warnings: ${warn.length}${warn.length ? '\n' + warn.join('\n') : ''}`);
