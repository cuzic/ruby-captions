# Ruby Captions（旧 caption-gear）

Netflix（Web 版）を Chrome で見るときに、再生速度を変え、2 本目の字幕を同時に出す拡張機能。
仕様書: https://claude.ai/artifact/2YAnW5zZsVKBTYdtotz4XT

## 使い方

| キー | 動作 |
| --- | --- |
| `[` / `]` | 0.1 倍ずつ遅く / 速く（0.25〜3.0 倍） |
| `R` | 1.0 倍に戻す |
| `V` | 2 本目の字幕の表示・非表示 |

1 本目は Netflix 本来の字幕（Netflix のメニューで選ぶ）。2 本目の言語・位置・文字の大きさ・表示のずれ・既定の再生速度は、再生ページでツールバーのボタンから開くポップアップで選ぶ。2 本目の言語は次の動画でも引き継ぐ。

2 本目が英語のときは、単語ごとにカタカナの発音フリガナを付ける（表記規則は kana-khmer の en-kana）。カナはどれも同じ大きさで、文の中で強く言う音節は太字の白、弱く言う音節と語は薄い色で出す。語頭の l・r の前には、発音しない「口の準備」のカナを点線の枠で出す。ポップアップで詳細表記・ライト表記・付けないを選べる。辞書にない語と、CC の [笑い声] のような説明にはカナを付けない。カナの代わりに IPA（アメリカ英語の簡略表記。弱い母音は ə・ɚ、t のはじきは ɾ）も選べる。強弱は IPA でも色で出す。

2 本目が韓国語のときは、語ごとに発音どおりのカタカナを付ける（lib/ko.ts。連音化・鼻音化・激音化・濃音化などの主な音の変化を反映）。書き方は日本語話者の聞き取り（小川 2012）に合わせ、語中の平音は濁音（ハングゴ）、母音のあとの濃音・激音は「ッ」付き（ハッキョ、アッパ）にする。カナでは区別できない激音（ㅋㅌㅍㅊ）はオレンジ、濃音（ㄲㄸㅃㅆㅉ）は太字の白で出す。終わりの子音はふつう「ク・プ・ル・ム」で書き、ポップアップで小さいカナ（ㇰ・ㇷ゚・ㇽ・ㇺ）に切り替えられる。漢字語の濃音化（문법）や ㄴ の挿入のような、辞書がないと決まらない変化は扱わない。

2 本目がドイツ語のときも、語ごとにカタカナを付ける（lib/de.ts）。読みは、Wiktionary の読みから学習したモデルで IPA を出し、それをカナにする（assets/de-ipa/de.txt、331 KB。つづりを sch・ie・重子音などの単位に切り、前後の単位を見て音を決める表を、字幕によく出る 7 万語から作る。表で外れる語は直し方を持つので、7 万語はカナと強く読む位置が Wiktionary と同じになり、作るときに全語で確かめる。ほかの語は表で推測する。Wiktionary にない英語の語（Jack、okay、captain など字幕によく出る 2,500 語）は英語のカナで出す。CC BY-SA 4.0、出典は同じフォルダの LICENSE.txt、作り方は tools/de-dict.py・tools/de-extra.ts・tools/de-model.ts）。書き方は日本でよく使う形（ei アイ、eu オイ、sch シュ、ch はバッハ・イッヒ、-er アー、-ig イヒ、短い母音のあとはッ）。強く読む音節は明るく、ほかは薄く出す。ö・ü を含む音節には点線の下線を付ける。IPA を選ぶと、辞書にある語は IPA で出す。同じつづりで読みが 2 つある語は、大文字・小文字で分かれるもの（Weg・weg）は辞書がそのまま分け、分かれないもの（übersetzen など）は tools/de-dict.py の表で字幕によく出る方の読みを選ぶ。

縦向きの画面では動画を上に寄せ、下に前後の字幕を出す。横長の画面（21:10 より横長、多くのスマートフォンの横向き）では動画を左右どちらかに寄せ、空いた側に前後の字幕を出す（ポップアップで右・左・出さないを選ぶ）。タッチ操作では、2 本指で広げると映像を拡大し（5 倍まで）、拡大中は 2 本指で動かせる。縮めると元に戻る。

## スペイン語

2 本目がスペイン語のときも、語ごとにカタカナを付ける（lib/es.ts）。辞書は持たず、つづりの規則だけで読む（つづり → 音素 → 音節 → カナ。強く読む音節は、アクセント記号があればそこ、なければ母音・n・s で終わる語は後ろから 2 番目、ほかは最後）。字幕の言語が es-ES ならスペインの読み（z・ce・ci が θ）、es・es-419・es-MX など ほかは中南米の読み（z・ce・ci は s）にする。書き方は日本で一般的な形（r はラ行、b・v はどちらもバ行、ll・y はヤ行、j・ge・gi はハ行、h は書かない、México はメヒコ。強勢は長音にせず色で示す）。選んだ理由と出典は research_notes/kana-es.md。強く読む音節は明るく、ほかは薄く出し、冠詞・前置詞・接続詞・弱い代名詞（el, de, que, con ...）は全部薄くする。カナでは区別できない巻き舌の r（rr、語頭の r、n・l・s の後の r）はピンク、スペイン読みの θ は破線の下線で示す（巻き舌の色はポップアップで切れる）。IPA を選ぶと音節ごとの IPA で出す。¿ ¡ [Risas] のような説明にはカナを付けない。

データ: 規則だけで辞書はない。一致率の測定にだけ WikiPron（CC BY-SA）の Wiktionary 由来のスペイン語 IPA と FrequencyWords（CC BY-SA）の字幕頻度表を使う（取得元と実行方法は tools/es-check.ts の先頭。取得したファイルはリポジトリに入れない）。作り方は lib/es.ts（規則）と tools/es-check.ts（測定）。

一致率（`node tools/es-check.ts <フォルダ>`）: 字幕の頻度が高い上位 1 万語のうち WikiPron にある 6,352 語（スペイン語のつづりで書けない 21 語は除く）で、音素の並び（IPA。音節の区切りと強勢は比べない）が一致する率は 中南米 94.3%（5,993 語）・スペイン 93.8%（5,960 語）、カナが一致する率は 中南米 97.4%（6,184 語）・スペイン 96.8%（6,151 語）。外れの大半は、音節末の無声の閉鎖音を Wiktionary は有声（correcto の c を ɡ、aceptar の p を b、fútbol の t を d）で書くのに対し、カナではク・プ・トで書くこと（中南米で約 140 語）。ほかは数語ずつ（sheriff・wow などの外来語、excepto の x など）。WikiPron には強勢の印がないので、強く読む位置の一致率は測れず、規則を test/es.test.ts で確かめている。

## フランス語

2 本目がフランス語（fr・fr-CA）のときも、語ごとにカタカナを付ける（lib/fr.ts）。読みは、Wiktionary の読みから学習したモデルで IPA を出し、それをカナにする（assets/fr-ipa/fr.txt。つづりを単位に切り、前後の単位を見て音を決める表を、字幕によく出る語から作る。表で外れる語は直し方を持つ。ドイツ語と同じ仕組みで、lib/ipa-model.ts が共通）。書き方は日本でよく使う形（鼻母音は アン・オン（vin ヴァン、bon ボン）、r はラ行、y は テュ・リュ などのユ段、eu は ドゥ、oi は モワ、語末の黙字は書かない、s + i は スィ（merci メルスィ）、mère メール・sec セック のように最後の音節の長短を ー・ッ で書く（r のあとに子音が続くときは ー なし: porte ポルト。tʃ dʒ は 1 音: match マッチ, jazz ジャズ）。bonne ボンヌ、montagne モンターニュ）。選んだ理由は research_notes/kana-fr.md。強く読む音節（フランス語は最後の音節）は明るく、ほかは薄く出し、冠詞・代名詞・前置詞などの短い語（le, de, je, c'est ...）は全部薄くする。鼻母音の音節は水色（ポップアップで切れる）、y・ø・œ（カナに文字がない音）を含む音節は点線の下線で示す。l'homme（ロム）・c'est（セ）のようなエリジオンは、前の子音を次の語の最初の音節に付ける。ハイフンの語は分けて読む。IPA を選ぶと音節ごとの IPA で出す。[Rires] のような説明にはカナを付けない。

データ: WikiPron（Wiktionary 由来のフランス語 IPA、CC BY-SA）と FrequencyWords（字幕の頻度表、CC BY-SA）。ライセンスは assets/fr-ipa/LICENSE.txt（拡張には licenses/fr-ipa.txt として入る）。作り方（取得元は各スクリプトの先頭）: `python3 -I tools/fr-dict.py fra_latn_broad.tsv fr_50k.txt 30000 > full.tsv` のあと `node tools/fr-model.ts full.tsv > assets/fr-ipa/fr.txt`（カナの規則や単位を変えたら作り直す）。full.tsv は 1 語 1 行で、WikiPron に読みが複数ある語は候補を空白で並べる。fr-model.ts は、読みが 1 つの語だけのモデルの推測にいちばん近い候補を選び（WikiPron の並びは順不同）、全語でモデルを作り直す。fr-dict.py の PICK は、それでも誤る語の指定。

精度: 字幕によく出る 5 万語のうち WikiPron にある 19,730 語は、カナと強く読む位置がすべて選んだ読みどおり（モデルの例外 14 語、IPA 丸ごと 3 語。作るときに全語で確かめる）。ほかの語は表の推測。fr.txt は gzip で約 10 KB。

残った制約: リエゾンとアンシェヌマンは入れない（各語を単独で読む）。WikiPron に強勢の印がないので、強勢は最後の音節（ə でない）に固定し、ハイフンの語（peut-être）は部分ごとに 2 か所に付く。WikiPron の読みが複数ある語（約 2,000）は、モデルの推測にいちばん近い読みで 1 つに決める（頻出語は目で確かめ、誤りを PICK で直した）ので、頻出でない語では品詞違いの読みなどを取り違えることがある。語末の -n（bonne ボンヌ）は慣用が分かれ、cuisine は キュイズィヌ（キュイジーヌ の ー は付けない）。弱い語の一覧は一般知識で選んだもので、実機で見て直す。

## 中国語

2 本目が中国語（zh・zh-Hans・zh-Hant・zh-TW など）のときは、語ごとに拼音（ピンイン）をルビに付ける（lib/zh.ts）。字幕には語の区切りがないので、CC-CEDICT の語の一覧と字幕での頻度で、いちばん安い経路で語に切る（簡体字も繁体字も同じ）。拼音は辞書にある語の読みで、書き方は正詞法どおり語ごとに続ける（wǒmen）。a・o・e で始まる音節が語の中で続くときは隔音符号を入れる（xī'ān）。声調の変化は 一 と 不 だけ変化後で出す（不是 búshì、一个 yí ge、一百 yì bǎi。一月一号 は yī のまま、看一看 は軽声）。ほかの変化（3 声が続くとき、軽声など）は辞書どおり。声調ごとに色を分ける（1 声 赤、2 声 緑、3 声 青、4 声 紫、軽声は色なし。パネルとポップアップで切れる）。[笑声]・（笑声）・【音乐】 のような説明にはルビを付けない。ルビは設定「中国語のルビ」で拼音（既定）かカナに切り替えられる（lib/zh.ts の zhKana、書き方は research_notes/kana-zh.md）。カナは日本の報道・入門書に合わせ、無気音（b d g j zh z）は濁音、有気音（p t k q ch c）は清音、-n も -ng も ン（北京 ベイジン、中国 ジョングオ）。反り舌（zh ch sh r）は下線で示す。1 拍の音節（声調 1〜4）には ー を付け（你好 ニー ハオ）、iao は ャオ（小 シャオ）、語末の 儿 は前の音節に ル を付ける（一会儿 イー フイル）。中国語のときはパネル・ポップアップの「カナ」の選択と「文のリズム」は隠れる。声調はカナの上に折れ線（1 声 ˥、2 声 ˧˥、3 声 ˨˩˦、4 声 ˥˩、軽声は線なし。フォント kana-multi が描く）で、色分けは拼音と同じ。

データ: CC-CEDICT（2026-12-28 版、CC BY-SA 4.0）と FrequencyWords（OpenSubtitles 2018 の頻度表、CC BY-SA）。既知の制限: 还（hái・huán）・得（de・děi・dé）などの多音字は前後を見ず辞書の語で決める、南京市长江大桥 のような曖昧な区切りは頻度で決まるので誤ることがある。ライセンスは assets/cedict/LICENSE.txt（拡張には licenses/cedict.txt として入る）。作り方（取得元は tools/zh-dict.ts の先頭）: `node tools/zh-dict.ts cedict.txt.gz zh_cn.txt zh_tw.txt > assets/cedict/zh.txt`。

残った制約: 語の区切りを誤ることがある（頻度から選ぶので、まれな語は別の切り方になりうる）。多音字は、辞書に語があればその語の読み、なければ 1 字ごとの手の表（よく使う読み）で決めるので、まれな語では誤る。カナ表示は今後。

## イタリア語

2 本目がイタリア語のときも、語ごとにカタカナを付ける（lib/it.ts）。辞書は持たず、つづりの規則だけで読む（つづり → 音素 → 音節 → カナ）。書き方は日本の教材・辞書で一般的な形（ci・gi + 母音の i は読まない: ciao チャオ、gl は リャ・リ・リョ、gn はニャ行、sc + e・i は シェ・シ、二重子音は ッ（terra テッラ、ただし nn・mm は ン: anno アンノ）、v は ヴ、z は ツ（dz の少数の語は ザ行: zero ゼロ、mezzo メッゾ）、h は書かない、qu は クア・クイ…。強勢は長音にせず色で示す）。強く読む音節は、アクセント記号があればそこ、なければ後ろから 2 番目。後ろから 3 番目の語（macchina、telefono、-ano・-ono の parlano、-ico の tecnica、-bile など）は lib/it.ts の小さな表と接尾辞の規則で持つ。l'amico のようなエリジオンは 1 語として読む。強く読む音節は明るく、ほかは薄く出し、冠詞・前置詞・接続詞・弱い代名詞（il, di, che, non ...）は全部薄くする。母音にはさまれた s は、既定ではザ行（casa カザ）で、ポップアップ・パネルの設定でサ行（カサ）にできる。IPA を選ぶと音節ごとの IPA で出す。[Risate] のような説明にはカナを付けない。選んだ理由と出典は research_notes/kana-it.md。

データ: 規則だけで辞書はない。一致率の測定にだけ WikiPron（CC BY-SA）の Wiktionary 由来のイタリア語 IPA と FrequencyWords（CC BY-SA）の字幕頻度表を使う（取得元と実行方法は tools/it-check.ts の先頭。取得したファイルはリポジトリに入れない）。

一致率（`node tools/it-check.ts <フォルダ>`）: 字幕の頻度が高い上位 1 万語（アクセントの抜けた perche・cosi などは、アクセント付きの形が表にあれば除く）のうち WikiPron にある 6,212 語（イタリア語のつづりで書けない 15 語は除く）で、カナが WikiPron の読みのどれかと一致する率は ザ行（既定）98.7%（6,132 語）・サ行 95.8%（5,953 語）。外れは、azienda・organizzazione など z が ts か dz か 6 語、avviso・causa など母音間の s を WikiPron が s と読む語、rock・stress・gay・baby などの外来語。強勢は WikiPron に印がないので、強勢のある音節にだけ出る ɛ・ɔ を含む語（1,554 語）だけで位置を比べ、92.3%（1,434 語）が一致する（ɛ・ɔ を含まない語の強勢は測っていない）。外れは、動詞に代名詞が付いた形（chiederti、prenditi）、-imo・-ero などで後ろから 3 番目に強勢がある語、複合語（buongiorno、benvenuto）、外来語（hotel、internet）。

## ポルトガル語

2 本目がポルトガル語（pt-BR・pt。pt-PT も今はブラジルの読み）のときも、語ごとにカタカナを付ける（lib/pt.ts）。読みは、Wiktionary の読みから学習したモデルで IPA を出し、それをカナにする（assets/pt-ipa/pt.txt。フランス語と同じ仕組みで、lib/ipa-model.ts が共通）。標準ブラジルの読みで書く（強い r（語頭・rr）はハ行: rua フア、carro カフ。音節末の r は ル: falar ファラル、tarde タルジ。弾く r はラ行: caro カル。語末の無強勢の e・o は イ・ウ: cidade スィダジ、obrigado オブリガドゥ。ti・di は チ・ジ: noite ノイチ。lh・nh は リャ行・ニャ行: trabalho トラバリョ、senhor セニョル。音節末の l は ウ: Brasil ブラズィウ。s + i は スィ、z + i は ズィ。鼻母音は 母音 + ン: mundo ムンドゥ、sim スィン。ão ãe õe em は アォン・マィン・ポィン・ベィン のように 2 つ目の母音を小書きにする: não ナォン、mãe マィン、também タンベィン。テ・デの後だけ大きい イ: tem テイン、podem ポデイン）。選んだ理由は research_notes/kana-pt.md。強く読む音節は、WikiPron に強勢の印がないので、つづりの規則で決める（アクセント記号があればそこ。なければ、語末が a e o（+s）・am・em・ens なら後ろから 2 番目、それ以外は最後。つづりの母音の並びを IPA の音節の母音と後ろから照らして対応づける。IPA だけにある音節（apto の i）は数えず、rock・internet のように語末の子音のあとに足された i も数えない）。強く読む音節は明るく、ほかは薄く出し、冠詞・前置詞・接続詞などの短い語（o, de, que, um, com ...）は全部薄くする。鼻母音の音節は水色（ポップアップで切れる）。ハイフンの語（diga-me）は分けて読む。IPA を選ぶと音節ごとの IPA で出す。[Risos] のような説明にはカナを付けない。

データ: WikiPron（Wiktionary 由来のポルトガル語（ブラジル）IPA、CC BY-SA）と FrequencyWords（字幕の頻度表、CC BY-SA）。ライセンスは assets/pt-ipa/LICENSE.txt（拡張には licenses/pt-ipa.txt として入る）。作り方（取得元は各スクリプトの先頭）: `python3 -I tools/pt-dict.py por_latn_bz_broad.tsv pt_br_50k.txt 30000 > full.tsv` のあと `node tools/pt-model.ts full.tsv > assets/pt-ipa/pt.txt`。WikiPron は 1 語に地域差の読み（r が ʁ ɾ ɻ ɹ h χ ɦ x、語末の e/i・o/u、ti/t͡ʃi、mesmo の z/ʒ/ʁ など）を並べるので、pt-dict.py がまず標準ブラジルにそろえる（強い r と音節末の r を ʁ、間にはさまれた弱い r の読みは捨てる、音節末の l を w・ʃ ʒ を s z、語末の無強勢 e o を i u、鼻子音の前の母音の鼻音化を外す）。残った複数の候補は、フランス語と同じく、読みが 1 つの語だけで学んだモデルの推測にいちばん近いものを選び、全語でモデルを作り直す。pt-dict.py の PICK は、それでも誤る語の指定（上位 2,000 語を目で見て直した）。

照合の結果: 字幕の頻度が高い上位 30,000 語のうち WikiPron にある 18,429 語は、モデルが出すカナが辞書どおり（一致 18,433 語、外れ 0。外れが 1 語でもあると tools/pt-model.ts は辞書を書き出さない）。表で外れる語の直し方は 13 件（うち 7 件は IPA そのまま）。辞書（assets/pt-ipa/pt.txt）は 19.8 KB、gzip で 9.4 KB。強く読む位置は辞書どおりではなく、つづりの規則（WikiPron に印がないため。test/pt.test.ts で確かめる）で決める。一覧にない語は、表が推測する。

## 入れ方（Chrome）

1. `chrome://extensions` を開き、右上の「デベロッパー モード」をオンにする。
2. このフォルダで `pnpm install` と `pnpm build` を実行する（kana-khmer を `../kana-khmer` に置いておく）。
3. 「パッケージ化されていない拡張機能を読み込む」で `dist/extension/` フォルダを選ぶ。
4. コードを更新したら `pnpm build` し直し、同じ画面で Ruby Captions の再読み込みボタンを押し、Netflix のタブも再読み込みする。

Chrome 111 以上（`world: "MAIN"` のコンテンツスクリプトを使うため）。

## 開発

- ビルドは [WXT](https://wxt.dev)。`entrypoints/`（content script・ページ側の script・background・popup）と `lib/` がソースで、`pnpm build`（`wxt build`）で `dist/extension/` に組み立てる。manifest は `wxt.config.ts` から作り、version は `package.json` のもの。`lib/kana.ts` が en-kana（`link:../kana-khmer/packages/en-kana`）を束ね、CMUdict（BSD 系ライセンス、`licenses/cmudict.txt`）、NGSL、フォント（`assets/fonts/`、OFL）も一緒に入る。
- `lib/` の分担: `content.ts`（状態と毎フレームの更新、`install()`）、`source.ts`（字幕の取得と選択）、`render.ts`（行とカナの組み立て）、`overlay.ts` + `overlay.css`（shadowRoot に出す表示）、`panel.ts`（画面内のパネル）、`transcript.ts`（字幕の一覧）、`kana.ts`（辞書・NGSL・フォントの読み込み）、`settings.ts`（設定の形と選択肢 `CHOICES`）、`vtt.ts`、`player.ts`（シークと OSD）、`gestures.ts`（タッチ操作）、`messages.ts`（content・ページ側・background・popup の間のメッセージ）、`main.ts`（ページ側で字幕の一覧を受け取る）。
- `pnpm zip`（`wxt zip`）で `dist/ruby-captions-<version>-chrome.zip` を作る。`web_accessible_resources` は `use_dynamic_url: true`（ページから拡張の ID が見えない）。
- テスト: `pnpm test`（vitest）、`pnpm typecheck`（tsc、strict）、`pnpm e2e`（Playwright で拡張を偽の Netflix ページに読み込む）。カナ表記そのもののテストは kana-khmer 側。
- `tools/chrome_lab.py`: 検証用 Chrome を拡張入りで起動する（Chrome 137 以降は `--load-extension` が効かないため、パイプ経由の `Extensions.loadUnpacked` を使う）。
- `tools/reload.sh` / `tools/popup.sh <step.js> [arg]`: 拡張の再読み込み / ポップアップをタブで開いて Netflix のタブにつなぎ、手順スクリプトを実行する。
- `tools/cdp.py`: 検証用 Chrome（`--remote-debugging-port=9222`）を操作する最小の CDP クライアント。コンテナ内で `python3 cdp.py tabs|url|go|js|jsf|shot|click|key|ext …`。

## ライセンス

MIT（`LICENSE`）。同梱するデータはそれぞれのライセンスに従う: CMUdict（BSD 2-Clause、`licenses/cmudict.txt`）、NGSL 1.2 から作った語の順位（CC BY-SA 4.0、`assets/ngsl/LICENSE.txt`）、フォント（SIL OFL 1.1、`assets/fonts/OFL.txt`）。
