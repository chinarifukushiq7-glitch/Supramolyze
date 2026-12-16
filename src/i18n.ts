/*
 * Minimal i18n: a key -> { ja, en } dictionary plus helpers to localise the
 * static UI (elements carrying data-i18n / data-i18n-ph attributes) and to
 * fetch strings for dynamically generated text.
 *
 * Chemistry notation (BCP, ρ(r), |V|/G, etc.) is intentionally left as-is in
 * both languages.
 */

export type Lang = "ja" | "en";

const STORAGE_KEY = "supramolyze.lang";

type Dict = Record<string, { ja: string; en: string }>;

export const STRINGS: Dict = {
  // Tabs
  "tab.file": { ja: "新規ファイル", en: "New file" },
  "tab.layers": { ja: "レイヤー", en: "Layers" },
  "tab.list": { ja: "CP 一覧", en: "CP list" },
  "tab.render": { ja: "レンダリング", en: "Rendering" },
  "tab.prefs": { ja: "設定", en: "Preferences" },

  // New file panel
  "file.heading": { ja: "ファイル読み込み", en: "Load files" },
  "file.dnd": { ja: "ここにドラッグ＆ドロップ", en: "Drag & drop here" },
  "file.or": { ja: "または", en: "or" },
  "file.pickFolder": { ja: "フォルダを選択", en: "Choose folder" },
  "file.pickFiles": { ja: "ファイルを選択", en: "Choose files" },
  "file.loadSample": { ja: "サンプルデータを読み込む", en: "Load sample data" },
  "file.sessionHeading": { ja: "セッション（表示設定・グループごと保存）", en: "Session (save settings & groups)" },
  "file.sessionSave": { ja: "セッションを保存", en: "Save session" },
  "file.sessionLoad": { ja: "セッションを読み込む", en: "Load session" },

  // Layers
  "layers.heading": { ja: "レイヤー表示", en: "Layers" },
  "layers.mol": { ja: "分子構造 (mol.pdb)", en: "Molecule (mol.pdb)" },
  "layers.paths": { ja: "密度パス (paths.pdb)", en: "Density paths (paths.pdb)" },
  "layers.atomNumbers": { ja: "原子番号を重ねて表示", en: "Overlay atom numbers" },
  "layers.atomNumbersHint": {
    ja: "※ 番号は mol.pdb / atmdg.pdb の原子シリアル（Multiwfn の原子番号）です。",
    en: "Numbers are the atom serials from mol.pdb / atmdg.pdb (Multiwfn atom indices).",
  },
  "layers.cpHeading": { ja: "臨界点 (Critical Points)", en: "Critical points" },
  "layers.labelHeading": { ja: "CP 番号ラベル常時表示（種別ごと）", en: "Always-on CP labels (per kind)" },
  "layers.unitHeading": { ja: "エネルギー密度の単位", en: "Energy-density unit" },
  "layers.unitLabel": { ja: "G/K/V/H の単位", en: "Unit for G/K/V/H" },
  "layers.nciHeading": { ja: "NCI 等値面 (func1.cub / func2.cub)", en: "NCI iso-surface (func1.cub / func2.cub)" },
  "layers.nciShow": { ja: "等値面を表示", en: "Show iso-surface" },
  "layers.nciBuild": { ja: "等値面を生成 / 更新", en: "Build / update iso-surface" },

  // View toolbar
  "view.reset": { ja: "⟳ リセット", en: "⟳ Reset" },
  "view.measure": { ja: "📏 計測", en: "📏 Measure" },
  "view.legend": { ja: "凡例", en: "Legend" },

  // Rendering
  "render.heading": { ja: "レンダリング（画像出力）", en: "Rendering (image export)" },
  "render.scale": { ja: "解像度倍率", en: "Resolution scale" },
  "render.bg": { ja: "背景", en: "Background" },
  "render.bgOpaque": { ja: "不透明（背景色）", en: "Opaque (background colour)" },
  "render.bgTransparent": { ja: "透過", en: "Transparent" },
  "render.fog": { ja: "フォグを出力に反映する", en: "Include fog in output" },
  "render.preview": { ja: "プレビュー生成", en: "Generate preview" },
  "render.download": { ja: "ダウンロード", en: "Download" },
  "render.legend": { ja: "凡例も出力する（別画像）", en: "Also export legend (separate image)" },
  "render.legendCp": { ja: "CP 凡例（種別・グループ）", en: "CP legend (kinds & groups)" },
  "render.legendNci": { ja: "NCI カラーバー", en: "NCI colour bar" },
  "render.noLegend": { ja: "出力できる凡例がありません（CP やNCI等値面を表示してください）。", en: "No legend to export (show CPs or an NCI iso-surface first)." },

  // Preferences
  "prefs.heading": { ja: "Preferences", en: "Preferences" },
  "prefs.bg": { ja: "背景色", en: "Background colour" },
  "prefs.projection": { ja: "投影方法", en: "Projection" },
  "prefs.colorScheme": { ja: "原子カラースキーム", en: "Atom colour scheme" },
  "prefs.material": { ja: "材質 (全体)", en: "Material (global)" },
  "prefs.lighting": { ja: "光源 (Lighting)", en: "Lighting" },
  "prefs.fog": { ja: "フォグ（奥行き感）", en: "Fog (depth cue)" },

  // Sidebar
  "side.cpInfo": { ja: "CP 情報", en: "CP info" },
  "side.selectMode": { ja: "選択モード", en: "Select mode" },
  "side.clickHint": { ja: "臨界点をクリックすると情報が表示されます。", en: "Click a critical point to see its properties." },
  "side.selected": { ja: "選択済み CP", en: "Selected CPs" },
  "side.exportCsv": { ja: "CSV ダウンロード", en: "Download CSV" },
  "side.exportHtml": { ja: "HTML テーブル表示", en: "Show HTML table" },
  "side.clearSel": { ja: "選択クリア", en: "Clear selection" },
  "side.groups": { ja: "CP グループ", en: "CP groups" },
  "side.groupCreate": { ja: "作成", en: "Create" },
  "side.groupTarget": { ja: "登録先", en: "Register to" },
  "side.legendTitle": { ja: "凡例", en: "Legend" },

  // --- New file panel (extra) ---
  "file.dndHint": {
    ja: "フォルダを選択するか、ファイルをここにドラッグ＆ドロップしてください。",
    en: "Choose a folder, or drag & drop files here.",
  },
  "file.targets": { ja: "対象:", en: "Files:" },
  "file.statusAim": { ja: "AIM（QTAIM）解析", en: "AIM (QTAIM) analysis" },
  "file.statusNci": { ja: "NCI 解析", en: "NCI analysis" },
  "file.statusIgmh": { ja: "IGMH 解析", en: "IGMH analysis" },
  "file.sessionHint": {
    ja: "読み込んだ全ファイル・表示設定・CP グループを 1 つの .json に保存します。",
    en: "Saves all loaded files, settings and CP groups into a single .json.",
  },

  // --- Layers (extra) ---
  "layers.ncpOpt": { ja: "(3,-3) 原子核 Nuclear", en: "(3,-3) Nuclear (NCP)" },
  "layers.bcpOpt": { ja: "(3,-1) 結合 BCP", en: "(3,-1) Bond (BCP)" },
  "layers.rcpOpt": { ja: "(3,+1) 環 RCP", en: "(3,+1) Ring (RCP)" },
  "layers.ccpOpt": { ja: "(3,+3) ケージ CCP", en: "(3,+3) Cage (CCP)" },
  "layers.labelNcp": { ja: "原子核 NCP", en: "Nuclear (NCP)" },
  "layers.labelBcp": { ja: "結合 BCP", en: "Bond (BCP)" },
  "layers.labelRcp": { ja: "環 RCP", en: "Ring (RCP)" },
  "layers.labelCcp": { ja: "ケージ CCP", en: "Cage (CCP)" },
  "layers.nciFunc1": { ja: "func1.cub (sign(λ₂)ρ)", en: "func1.cub (sign(λ₂)ρ)" },
  "layers.nciFunc2": { ja: "func2.cub (RDG)", en: "func2.cub (RDG)" },
  "layers.pick": { ja: "選択", en: "Choose" },
  "layers.nciIso": { ja: "RDG 等値面 s", en: "RDG iso-surface s" },
  "layers.colorScale": { ja: "色スケール min/max", en: "Colour scale min/max" },
  "layers.opacity": { ja: "不透明度", en: "Opacity" },
  "layers.resolution": { ja: "解像度（間引き）", en: "Resolution (decimation)" },
  "layers.resFine": { ja: "1（最高精細・重い）", en: "1 (finest, heavy)" },
  "layers.resStd": { ja: "2（標準）", en: "2 (standard)" },
  "layers.resCoarse": { ja: "3（粗い・軽い）", en: "3 (coarse, light)" },
  "layers.igmhHeading": { ja: "IGMH 等値面（δg）", en: "IGMH iso-surface (δg)" },
  "layers.igmhHint": {
    ja: "IGMH 計算後に表示できます。面に使う δg と等値（δg の値）を選び「生成 / 更新」。",
    en: "Available after an IGMH run. Pick which δg to use and its iso-value, then “Build / update”.",
  },
  "layers.igmhQuantity": { ja: "面に使う量", en: "Surface quantity" },
  "layers.igmhIso": { ja: "δg 等値", en: "δg iso-value" },
  "layers.igmhBuild": { ja: "IGMH 等値面を生成 / 更新", en: "Build / update IGMH iso-surface" },
  "layers.igmhReady": {
    ja: " — 「IGMH 等値面を生成 / 更新」を押してください",
    en: " — press “Build / update IGMH iso-surface”",
  },
  "layers.igmhNeedFiles": {
    ja: "IGMH の cube がありません。先に IGMH を実行してください。",
    en: "No IGMH cubes loaded. Run IGMH first.",
  },
  "layers.contribHeading": {
    ja: "IGMH 非共有結合性相互作用の寄与率",
    en: "IGMH non-covalent contribution",
  },
  "layers.contribHint": {
    ja: "IGMH 実行後に atmdg.txt / IBSIW.txt から各原子・原子ペアの δg 寄与率を集計します。",
    en: "After an IGMH run, summarises per-atom / atomic-pair δg contributions from atmdg.txt / IBSIW.txt.",
  },
  "layers.contribSource": { ja: "指標", en: "Index" },
  "layers.contribTopN": { ja: "上位表示数", en: "Show top" },
  "layers.contribCsv": { ja: "全データを CSV で保存", en: "Save full data as CSV" },
  "layers.contribAtom": { ja: "原子", en: "Atom" },
  "layers.contribFrag1": { ja: "フラグメント 1（原子別）", en: "Fragment 1 (per atom)" },
  "layers.contribFrag2": { ja: "フラグメント 2（原子別）", en: "Fragment 2 (per atom)" },
  "layers.contribPairs": { ja: "原子ペア", en: "Atomic pairs" },
  "layers.contribPairSum": {
    ja: "原子ペア δg の総和:",
    en: "Sum of pair δg:",
  },
  "layers.contribShownTop": { ja: "上位表示:", en: "Showing top" },
  "layers.contribNeed": {
    ja: "atmdg.txt / IBSIW.txt がありません。IGMH を実行するか、ファイルを読み込んでください。",
    en: "No atmdg.txt / IBSIW.txt. Run IGMH or load the files.",
  },
  "layers.atomColorHeading": { ja: "原子を δg 寄与で色付け", en: "Colour atoms by δg contribution" },
  "layers.atomColorHint": {
    ja: "atmdg.pdb（なければ atmdg.txt）の原子別 δg 寄与で分子構造を色付けします。薄灰→橙→赤。",
    en: "Colours the molecule by per-atom δg contribution from atmdg.pdb (or atmdg.txt). Pale grey → orange → red.",
  },
  "layers.atomColorOn": { ja: "δg で色付けする", en: "Colour by δg" },
  "layers.atomColorMax": { ja: "色スケール最大", en: "Colour-scale max" },
  "layers.atomColorAuto": { ja: "自動", en: "Auto" },
  "layers.atomColorApplied": { ja: "色付けしました", en: "Coloured" },
  "layers.atomColorAtoms": { ja: "原子", en: "atoms" },
  "layers.atomColorNeed": {
    ja: "atmdg.pdb / atmdg.txt がありません。先に IGMH を実行してください。",
    en: "No atmdg.pdb / atmdg.txt. Run IGMH first.",
  },
  "layers.siteHeading": { ja: "相互作用タイプ別の寄与率", en: "Contribution by interaction type" },
  "layers.siteHint": {
    ja: "原子部位を定義し（例：芳香環A＝42-60）、部位ペアを相互作用タイプ（π-π, CH-π など）として登録すると、該当する原子ペアの δg 寄与を合計して割合を算出します。",
    en: "Define atom sites (e.g. RingA = 42-60), then register site pairs as interaction types (π–π, CH–π, …). The δg of all pairs linking the two sites is summed into that type's share.",
  },
  "layers.siteName": { ja: "部位名", en: "Site name" },
  "layers.siteAtoms": { ja: "原子番号", en: "Atom indices" },
  "layers.siteAdd": { ja: "部位を追加", en: "Add site" },
  "layers.siteNone": { ja: "部位は未定義です。", en: "No sites defined yet." },
  "layers.siteDefault": { ja: "部位", en: "Site" },
  "layers.siteBadAtoms": {
    ja: "原子番号を入力してください（例：42-60,70）。",
    en: "Enter atom indices (e.g. 42-60,70).",
  },
  "layers.typeName": { ja: "タイプ名", en: "Type name" },
  "layers.typeSiteA": { ja: "部位 A", en: "Site A" },
  "layers.typeSiteB": { ja: "部位 B", en: "Site B" },
  "layers.typeAdd": { ja: "相互作用タイプを追加", en: "Add interaction type" },
  "layers.typeNone": { ja: "相互作用タイプは未定義です。", en: "No interaction types defined yet." },
  "layers.typeNeedSites": { ja: "部位 A・B を選んでください。", en: "Choose site A and B." },
  "layers.typeCsv": { ja: "タイプ別寄与を CSV で保存", en: "Save type contributions as CSV" },
  "layers.typeColName": { ja: "タイプ", en: "Type" },
  "layers.typeColValue": { ja: "δg 合計 (寄与率)", en: "Σδg (share)" },
  "layers.typeColPairs": { ja: "ペア数", en: "Pairs" },
  "layers.typeTotalPct": { ja: "定義済みタイプの合計:", en: "Sum of defined types:" },
  "layers.typeGrand": { ja: "全ペア総和:", en: "grand total:" },
  "layers.unitHint": {
    ja: "※ ρ(r)・Laplacian は a.u. 固定、|V|/G は無次元です。",
    en: "Note: ρ(r) and Laplacian stay in a.u.; |V|/G is dimensionless.",
  },

  // --- CP list ---
  "list.heading": { ja: "CP 一覧 / 抽出", en: "CP list / extraction" },
  "list.kind": { ja: "種別", en: "Kind" },
  "list.all": { ja: "すべて", en: "All" },
  "list.sort": { ja: "並び替え", en: "Sort by" },
  "list.sortNumber": { ja: "CP 番号", en: "CP number" },
  "list.asc": { ja: "昇順", en: "Ascending" },
  "list.desc": { ja: "降順", en: "Descending" },
  "list.rangeTitle": { ja: "範囲で抽出（空欄は無制限）", en: "Extract by range (blank = unbounded)" },
  "list.rangeKey": { ja: "対象量", en: "Quantity" },
  "list.minmax": { ja: "最小 / 最大", en: "Min / Max" },
  "list.rangeAdd": { ja: "一致を登録", en: "Add matches" },

  // --- Rendering (extra) ---
  "render.scaleSame": { ja: "1x（画面と同じ）", en: "1x (same as screen)" },
  "render.scale4x": { ja: "4x（高精細）", en: "4x (high-res)" },
  "render.fogHint": {
    ja: "※ 透過を選ぶとフォグは自動でオフになります。光源・フォグの強さは Preferences で調整します。",
    en: "Note: fog is auto-disabled for transparent output. Adjust light/fog strength in Preferences.",
  },
  "render.previewHint": {
    ja: "「プレビュー生成」を押すと、出力と同じ設定の画像をここに表示します。",
    en: "Press “Generate preview” to render an image with the current export settings here.",
  },

  // --- Preferences (extra) ---
  "prefs.perspective": { ja: "遠近法 (Perspective)", en: "Perspective" },
  "prefs.orthographic": { ja: "平行投影 (Orthographic)", en: "Orthographic" },
  "prefs.drawStyle": { ja: "描画様式", en: "Drawing style" },
  "prefs.drawBallStick": { ja: "Ball & stick", en: "Ball & stick" },
  "prefs.drawStick": { ja: "Stick / tube", en: "Stick / tube" },
  "prefs.drawWireframe": { ja: "ワイヤーフレーム", en: "Wireframe" },
  "prefs.drawVdw": { ja: "Van der Waals (CPK)", en: "Van der Waals (CPK)" },
  "prefs.dpBallAtom": { ja: "原子球サイズ", en: "Atom sphere size" },
  "prefs.dpBallBond": { ja: "結合の太さ", en: "Bond thickness" },
  "prefs.dpStick": { ja: "チューブの太さ", en: "Tube thickness" },
  "prefs.dpWire": { ja: "線の太さ", en: "Line width" },
  "prefs.dpWireHint": { ja: "※ 多くの環境で線は 1px 固定です。", en: "Note: line width is often capped at 1px." },
  "prefs.dpVdw": { ja: "球サイズ (VDW)", en: "Sphere size (VDW)" },
  "prefs.schemeGauss": { ja: "GaussView 風", en: "GaussView-style" },
  "prefs.schemeMercury": { ja: "Mercury / Jmol 風", en: "Mercury / Jmol-style" },
  "prefs.schemeVmd": { ja: "VMD 標準", en: "VMD default" },
  "prefs.matPerTarget": { ja: "材質（対象ごと）", en: "Material (per target)" },
  "prefs.matPerTargetHint": { ja: "「全体に従う」で上の設定を使用します。", en: "“Follow global” uses the setting above." },
  "prefs.headlight": { ja: "ライトをカメラに追従（影の角度差を防ぐ）", en: "Headlight follows camera (avoids dark angles)" },
  "prefs.ambient": { ja: "環境光", en: "Ambient" },
  "prefs.keyLight": { ja: "キーライト", en: "Key light" },
  "prefs.hemi": { ja: "半球光（やわらかい補助）", en: "Hemisphere (soft fill)" },
  "prefs.fogEnable": { ja: "フォグを有効にする", en: "Enable fog" },
  "prefs.fogDensity": { ja: "濃さ", en: "Density" },
  "prefs.fogHint": {
    ja: "※ フォグは背景色に溶け込みます。透過 PNG 出力時は自動でオフになります。",
    en: "Note: fog blends toward the background colour; auto-disabled for transparent PNG.",
  },
  "prefs.atomRadius": { ja: "原子半径", en: "Atom radius" },
  "prefs.bondRadius": { ja: "結合半径", en: "Bond radius" },
  "prefs.cpRadius": { ja: "CP 半径 (全体)", en: "CP radius (global)" },
  "prefs.pathsHeading": { ja: "密度パス (paths.pdb)", en: "Density paths (paths.pdb)" },
  "prefs.pathColor": { ja: "パスの色", en: "Path colour" },
  "prefs.pathOpacity": { ja: "パスの不透明度", en: "Path opacity" },
  "prefs.pathWidthHint": {
    ja: "※ 線の太さはブラウザ(WebGL)の制限で 1px 固定です。",
    en: "Note: line width is fixed at 1px (WebGL limitation).",
  },
  "prefs.singleClick": { ja: "シングルクリック時の表示 (ハイライト)", en: "Single-click appearance (highlight)" },
  "prefs.focusColor": { ja: "枠線・ラベルの色", en: "Outline / label colour" },
  "prefs.focusRing": { ja: "枠線の大きさ", en: "Outline size" },
  "prefs.focusLabel": { ja: "ラベル文字サイズ", en: "Label text size" },
  "prefs.focusLabelHint": { ja: "※ ラベルサイズ 0 で非表示", en: "Note: label size 0 hides it" },
  "prefs.doubleClick": { ja: "ダブルクリック時の表示 (選択)", en: "Double-click appearance (selection)" },
  "prefs.selColor": { ja: "発光色", en: "Glow colour" },
  "prefs.selIntensity": { ja: "発光の強さ", en: "Glow intensity" },
  "prefs.selScale": { ja: "拡大率", en: "Enlargement" },
  "prefs.cpPerKind": { ja: "臨界点ごとの表示 (色・サイズ・形状)", en: "Per-kind CP appearance (colour / size / shape)" },
  "prefs.atomPerElement": { ja: "原子ごとの色・半径", en: "Per-element colour & radius" },

  // --- View toolbar ---
  "view.resetTitle": { ja: "視点をリセット", en: "Reset view" },
  "view.presetTitle": { ja: "規定の視点", en: "Standard views" },
  "view.presetPlaceholder": { ja: "視点…", en: "View…" },
  "view.front": { ja: "正面", en: "Front" },
  "view.back": { ja: "背面", en: "Back" },
  "view.top": { ja: "上面", en: "Top" },
  "view.bottom": { ja: "底面", en: "Bottom" },
  "view.leftSide": { ja: "左", en: "Left" },
  "view.rightSide": { ja: "右", en: "Right" },
  "view.measureTitle": { ja: "2点間の距離を測定", en: "Measure distance between two points" },
  "view.bond": { ja: "🔗 結合追加", en: "🔗 Add bond" },
  "view.bondTitle": { ja: "原子を2つクリックして結合を追加", en: "Click two atoms to add a bond" },
  "view.bondHint": { ja: "結合追加モード: 原子を 2 つクリックで結合（Esc で終了）", en: "Add-bond mode: click two atoms to bond them (Esc to exit)" },
  "view.bondPick2": { ja: "もう 1 つの原子をクリック（Esc で終了）", en: "Click the second atom (Esc to exit)" },
  "view.bondUndo": { ja: "直前を削除", en: "Undo last" },
  "view.bondClear": { ja: "すべて削除", en: "Clear all" },
  "view.pngTitle": { ja: "PNG 画像を保存（背景あり）", en: "Save PNG (with background)" },
  "view.pngAlphaTitle": { ja: "背景透過 PNG を保存", en: "Save transparent PNG" },
  "view.legendTitle": { ja: "凡例の表示切替", en: "Toggle legend" },
  "view.measureHint": {
    ja: "計測モード: 原子または CP を 2 つクリック（Esc で終了）",
    en: "Measure mode: click two atoms or CPs (Esc to exit)",
  },

  // --- Layout bar ---
  "layout.3d": { ja: "3D のみ", en: "3D only" },
  "layout.splitH": { ja: "左右分割", en: "Split left/right" },
  "layout.splitV": { ja: "上下分割", en: "Split top/bottom" },
  "layout.scatter": { ja: "分散図のみ", en: "Scatter only" },

  // --- RDG scatter ---
  "scatter.title": { ja: "RDG 分散図", en: "RDG scatter plot" },
  "scatter.load": { ja: "output.txt を読み込む", en: "Load output.txt" },
  "scatter.settingsTitle": { ja: "軸・色・点数の設定", en: "Axis / colour / point settings" },
  "scatter.pngTitle": { ja: "分散図を PNG 保存", en: "Save scatter PNG" },
  "scatter.xaxis": { ja: "横軸 min/max", en: "X axis min/max" },
  "scatter.yaxis": { ja: "縦軸 min/max", en: "Y axis min/max" },
  "scatter.colorScale": { ja: "色スケール min/max", en: "Colour scale min/max" },
  "scatter.pointSize": { ja: "点サイズ", en: "Point size" },
  "scatter.fontScale": { ja: "文字サイズ", en: "Font size" },
  "scatter.maxPoints": { ja: "最大プロット点数", en: "Max plotted points" },
  "scatter.hint": {
    ja: "※ 軸・色・最大点数を変えたら output.txt を再読み込みすると反映されます（軸内の表示・色・点サイズは即時反映）。",
    en: "Note: reload output.txt after changing axes/colour/max-points (in-range view, colour and point size apply live).",
  },

  // --- Groups (extra) ---
  "groups.showAll": { ja: "グループ化した CP を表示", en: "Show grouped CPs" },
  "groups.hint": {
    ja: "グループを作成して「登録先」に選ぶと、ダブルクリックした CP がそのグループに登録されます（再ダブルクリックで解除）。グループを選ばない場合は通常の選択になります。",
    en: "Create a group and set it as the target: double-clicking a CP registers it to that group (double-click again to remove). With no group selected, double-click is a normal selection.",
  },
  "groups.namePh": { ja: "グループ名 (例: π–π相互作用)", en: "Group name (e.g. π–π interaction)" },

  // --- Multiwfn integration ---
  "mw.heading": { ja: "Multiwfn 連携（デスクトップ版のみ）", en: "Multiwfn integration (desktop only)" },
  "mw.hint": {
    ja: ".fchk を選び、Multiwfn で AIM / NCI 計算を実行して結果を自動で読み込みます。",
    en: "Pick a .fchk, run Multiwfn's AIM / NCI analysis, and load the results automatically.",
  },
  "mw.dir": { ja: "Multiwfn フォルダ", en: "Multiwfn folder" },
  "mw.fchk": { ja: ".fchk ファイル", en: ".fchk file" },
  "mw.pick": { ja: "選択", en: "Choose" },
  "mw.grid": { ja: "NCI グリッド品質", en: "NCI grid quality" },
  "mw.gridLow": { ja: "Low（粗い・速い）", en: "Low (coarse, fast)" },
  "mw.gridMed": { ja: "Medium（標準）", en: "Medium (standard)" },
  "mw.gridHigh": { ja: "High（高精細・遅い）", en: "High (fine, slow)" },
  "mw.runAim": { ja: "AIM 解析を実行", en: "Run AIM analysis" },
  "mw.runNci": { ja: "NCI/RDG を実行", en: "Run NCI/RDG" },
  "mw.running": { ja: "実行中…（ログを参照）", en: "Running… (see log)" },
  "mw.doneAim": { ja: "AIM 完了。結果を読み込みました。", en: "AIM done. Results loaded." },
  "mw.doneNci": { ja: "NCI 完了。結果を読み込みました。「等値面を生成」で表示。", en: "NCI done. Results loaded. Use “Build iso-surface”." },
  "mw.igmhHeading": { ja: "IGMH 解析", en: "IGMH analysis" },
  "mw.igmhHint": {
    ja: "フラグメントを原子番号で指定（Multiwfn 書式、例 1-79,140-163,204,205）。",
    en: "Define fragments by atom indices (Multiwfn format, e.g. 1-79,140-163,204,205).",
  },
  "mw.frag1": { ja: "フラグメント 1", en: "Fragment 1" },
  "mw.frag2": { ja: "フラグメント 2", en: "Fragment 2" },
  "mw.runIgmh": { ja: "IGMH を実行", en: "Run IGMH" },
  "mw.igmhGrid": { ja: "IGMH グリッド品質", en: "IGMH grid quality" },
  "mw.igmhContribGrid": { ja: "寄与率計算グリッド", en: "Contribution grid" },
  "mw.contribMed": {
    ja: "Medium（radial=30, angular=110, Cost 1.0x）",
    en: "Medium (radial=30, angular=110, cost 1.0x)",
  },
  "mw.contribHigh": {
    ja: "High（radial=40, angular=170, Cost 2.1x）",
    en: "High (radial=40, angular=170, cost 2.1x)",
  },
  "mw.contribUltra": {
    ja: "Ultrafine（radial=60, angular=302, Cost 5.5x）",
    en: "Ultrafine (radial=60, angular=302, cost 5.5x)",
  },
  "mw.contribPerfect": {
    ja: "Perfect（radial=75, angular=434, Cost 9.9x）",
    en: "Perfect (radial=75, angular=434, cost 9.9x)",
  },
  "mw.igmhContribNote": {
    ja: "※ 非共有結合性相互作用の寄与率（atmdg.txt / IBSIW.txt / atmdg.pdb）を算出します。Medium で十分な精度です（Multiwfn のオプション 1 Low は精度不足のため非推奨）。",
    en: "Computes the non-covalent interaction contribution (atmdg.txt / IBSIW.txt / atmdg.pdb). Medium is accurate enough (Multiwfn's option 1 Low is deprecated for IGMH due to low accuracy).",
  },
  "mw.doneIgmh": {
    ja: "IGMH 完了。結果を読み込みました。レイヤータブの「IGMH 等値面」で表示。",
    en: "IGMH done. Results loaded. Build it from “IGMH iso-surface” in the Layers tab.",
  },
  "mw.needDirFchk": { ja: "Multiwfn フォルダと .fchk を指定してください。", en: "Set the Multiwfn folder and a .fchk first." },
  "mw.needFragments": { ja: "フラグメント 1・2 を入力してください。", en: "Enter fragment 1 and 2." },
  "mw.failed": { ja: "失敗: ", en: "Failed: " },
  "mw.saveHeading": { ja: "出力ファイルの保存", en: "Save output files" },
  "mw.saveDir": { ja: "保存先フォルダ", en: "Save folder" },
  "mw.saveAuto": { ja: "計算後に自動で保存先へコピー", en: "Auto-copy to the save folder after a run" },
  "mw.saveNow": { ja: "生成ファイルを保存先へコピー", en: "Copy produced files to the save folder" },
  "mw.saved": { ja: "保存先へコピーしました", en: "Copied to the save folder" },
  "mw.noSaveDir": { ja: "保存先フォルダを選択してください。", en: "Choose a save folder first." },
  "mw.noOutputs": { ja: "保存する生成ファイルがありません（先に計算を実行）。", en: "No produced files to save (run a calculation first)." },

  // --- Lang toggle ---
  "lang.toggleTitle": { ja: "日本語 / English", en: "日本語 / English" },

  // --- Dynamic labels used from main.ts ---
  "cp.ncp": { ja: "原子核 (3,-3)", en: "Nuclear (3,-3)" },
  "cp.bcp": { ja: "結合 BCP (3,-1)", en: "Bond BCP (3,-1)" },
  "cp.rcp": { ja: "環 RCP (3,+1)", en: "Ring RCP (3,+1)" },
  "cp.ccp": { ja: "ケージ CCP (3,+3)", en: "Cage CCP (3,+3)" },
  "cp.ncpShort": { ja: "原子核 NCP", en: "Nuclear (NCP)" },
  "cp.bcpShort": { ja: "結合 BCP", en: "Bond (BCP)" },
  "cp.rcpShort": { ja: "環 RCP", en: "Ring (RCP)" },
  "cp.ccpShort": { ja: "ケージ CCP", en: "Cage (CCP)" },

  "shape.sphere": { ja: "球", en: "Sphere" },
  "shape.cube": { ja: "立方体", en: "Cube" },
  "shape.octahedron": { ja: "八面体", en: "Octahedron" },
  "shape.diamond": { ja: "ダイヤ", en: "Diamond" },

  "f.color": { ja: "色", en: "Colour" },
  "f.size": { ja: "サイズ", en: "Size" },
  "f.shape": { ja: "形状", en: "Shape" },
  "f.radius": { ja: "半径", en: "Radius" },
  "f.delete": { ja: "削除", en: "Delete" },
  "f.show": { ja: "表示", en: "Show" },

  "mat.mol": { ja: "分子 (mol.pdb)", en: "Molecule (mol.pdb)" },
  "mat.follow": { ja: "全体に従う", en: "Follow global" },

  "msg.atomColorEditorEmpty": {
    ja: "分子 (mol.pdb) を読み込むと、元素ごとの設定が表示されます。",
    en: "Load a molecule (mol.pdb) to edit per-element settings.",
  },
  "msg.noGroups": {
    ja: "グループがありません。上の入力欄から作成してください。",
    en: "No groups yet. Create one using the field above.",
  },
  "msg.groupNone": { ja: "（選択のみ / グループなし）", en: "(Selection only / no group)" },
  "msg.createGroupFirst": { ja: "（先にグループを作成）", en: "(Create a group first)" },
  "msg.registeredCp": { ja: "登録 CP", en: "Registered CPs" },
  "legend.paths": { ja: "密度パス", en: "Density paths" },
  "legend.nothing": { ja: "表示中の要素なし", en: "Nothing visible" },

  "list.needCpprop": { ja: "CPprop.txt を読み込むと一覧が表示されます。", en: "Load CPprop.txt to show the list." },
  "list.countSuffix": { ja: "件（行クリックでその CP に注目）", en: "entries (click a row to focus that CP)" },

  "scatter.loading": { ja: "読み込み中…", en: "Loading…" },
  "scatter.parsing": { ja: "解析中…", en: "Parsing…" },
  "scatter.rows": { ja: "行", en: "rows" },
  "scatter.shown": { ja: "表示", en: "shown" },
  "scatter.pts": { ja: "点", en: "pts" },
  "scatter.inRange": { ja: "範囲内", en: "in range" },
  "scatter.total": { ja: "全", en: "total" },
  "scatter.parseFailed": { ja: "解析に失敗しました", en: "Parsing failed" },
  "scatter.needOutput": { ja: "先に output.txt を読み込んでください。", en: "Please load output.txt first." },

  "nci.loadingFile": { ja: "を読み込み中…", en: " — loading…" },
  "nci.loaded": { ja: "読込完了", en: "loaded" },
  "nci.pressBuild": { ja: " — 「等値面を生成」を押してください", en: " — press “Build iso-surface”" },
  "nci.parseFailed": { ja: "cube の解析に失敗しました: ", en: "Failed to parse cube: " },
  "nci.needBoth": { ja: "func1.cub と func2.cub の両方を読み込んでください。", en: "Load both func1.cub and func2.cub." },
  "nci.sizeMismatch": { ja: "func1.cub と func2.cub のグリッドサイズが一致しません。", en: "func1.cub and func2.cub have different grid sizes." },
  "nci.building": { ja: "等値面を生成中…", en: "Building iso-surface…" },
  "nci.built": { ja: "等値面を生成しました", en: "Iso-surface built" },
  "nci.triangles": { ja: "三角形", en: "triangles" },
  "nci.buildFailed": { ja: "等値面の生成に失敗しました", en: "Failed to build iso-surface" },
  "nci.sampleLoaded": { ja: "サンプル cube 読込済み — Layers で「等値面を生成」", en: "Sample cubes loaded — use Layers → Build iso-surface" },
  "nci.keyBlue": {
    ja: "強い引力: 例) 水素結合・ハロゲン結合",
    en: "Strong attraction: e.g. H-bond, halogen-bond",
  },
  "nci.keyGreen": {
    ja: "ファンデルワールス相互作用",
    en: "van der Waals interaction",
  },
  "nci.keyRed": {
    ja: "強い反発: 例) 環・ケージ内の立体障害",
    en: "Strong repulsion: e.g. steric effect in ring and cage",
  },
  "nci.clipOn": { ja: "表示範囲を球で制限する", en: "Restrict display to spheres" },
  "nci.clipHint": {
    ja: "中心（CP/原子/中点）と半径を指定した球の内側だけに等値面を描きます。",
    en: "Draw the iso-surface only inside spheres around chosen centres (CP / atom / midpoint).",
  },
  "nci.clipPick": { ja: "画面で中心を追加", en: "Add centre by clicking" },
  "nci.clipPicking": { ja: "クリックで中心追加中…(Escで終了)", en: "Click a centre… (Esc to stop)" },
  "nci.clipMid": { ja: "直近2点の中点を追加", en: "Add midpoint of last two" },
  "nci.clipMidOf": { ja: "中点", en: "Midpoint" },
  "nci.clipRadius": { ja: "既定の半径 (Å)", en: "Default radius (Å)" },
  "nci.clipApply": { ja: "※ 変更後は「等値面を生成 / 更新」を押すと反映されます。", en: "Note: press “Build / update iso-surface” to apply changes." },
  "nci.clipEmpty": { ja: "中心がありません。「画面で中心を追加」で追加してください。", en: "No centres yet. Use “Add centre by clicking”." },
  "nci.clipAtom": { ja: "原子", en: "Atom" },
  "nci.clipShow": { ja: "球を画面に表示する", en: "Show spheres in the view" },
  "nci.clipSphereColor": { ja: "球の色", en: "Sphere colour" },
  "nci.clipSphereOpacity": { ja: "球の不透明度", en: "Sphere opacity" },

  "range.needGroup": { ja: "先に CP グループを作成してください（右サイドバー）。", en: "Create a CP group first (right sidebar)." },
  "range.registered": { ja: "個の CP をグループに登録しました。", en: "CP(s) registered to the group." },

  "session.badFormat": { ja: "形式が違います", en: "invalid format" },
  "session.loaded": { ja: "セッションを読み込みました。", en: "Session loaded." },
  "session.loadFailed": { ja: "セッションの読み込みに失敗しました: ", en: "Failed to load session: " },

  "measure.distance": { ja: "距離", en: "Distance" },
  "measure.again": { ja: "続けて 2 点クリックで再計測 / Esc で終了", en: "click two more points to re-measure / Esc to exit" },

  "preview.transparent": { ja: "透過", en: "transparent" },
  "preview.withBg": { ja: "背景あり", en: "with background" },
  "preview.fogOn": { ja: " / フォグ反映", en: " / fog on" },
  "preview.fogOff": { ja: " / フォグなし", en: " / fog off" },
  "preview.label": { ja: "プレビュー", en: "Preview" },
};

// Default UI language is English; a saved choice (if any) overrides it.
let current: Lang = "en";

export function getLang(): Lang {
  return current;
}

export function t(key: string): string {
  const e = STRINGS[key];
  if (!e) return key;
  return e[current];
}

export function initLang(): Lang {
  try {
    const saved = localStorage.getItem(STORAGE_KEY) as Lang | null;
    if (saved === "ja" || saved === "en") current = saved;
  } catch {
    /* ignore */
  }
  return current;
}

export function setLang(lang: Lang): void {
  current = lang;
  try {
    localStorage.setItem(STORAGE_KEY, lang);
  } catch {
    /* ignore */
  }
  applyStaticTranslations();
  document.documentElement.lang = lang;
}

/** Localise every element carrying data-i18n (text) or data-i18n-ph (placeholder). */
export function applyStaticTranslations(): void {
  document.querySelectorAll<HTMLElement>("[data-i18n]").forEach((el) => {
    const key = el.dataset.i18n!;
    const s = STRINGS[key];
    if (s) el.textContent = s[current];
  });
  document.querySelectorAll<HTMLInputElement>("[data-i18n-ph]").forEach((el) => {
    const key = el.dataset.i18nPh!;
    const s = STRINGS[key];
    if (s) el.placeholder = s[current];
  });
  document.querySelectorAll<HTMLElement>("[data-i18n-title]").forEach((el) => {
    const key = el.dataset.i18nTitle!;
    const s = STRINGS[key];
    if (s) el.title = s[current];
  });
}
