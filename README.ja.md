# Supramolyze

[English](./README.md) | **日本語**

[![DOI](https://zenodo.org/badge/DOI/10.5281/zenodo.24723693.svg)](https://doi.org/10.5281/zenodo.24723693)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)

[Multiwfn](http://sobereva.com/multiwfn/) の **QTAIM / NCI / IGMH 解析**出力を、
ブラウザ／デスクトップで可視化するビューアです。分子構造・臨界点・密度パスを
3D 表示し、cube ファイルから NCI・IGMH 等値面を描き、RDG 分散図を作成し、
非共有結合性相互作用の寄与率も算出できます。すべて 1 つのアプリで完結し、
サーバーは不要です。

Three.js + Vite + TypeScript 製。デスクトップ版（Electron）は Windows / macOS に対応し、
Multiwfn の AIM / NCI / IGMH 解析をアプリから実行できます。

はじめての方向けの操作ガイドは [`GUIDE.ja.md`](./GUIDE.ja.md)
（[English](./GUIDE.md)）を参照してください。

---

## 主な機能

- **3D ビューア**: 分子（`mol.pdb`）・臨界点（`CPs.pdb`）・密度パス（`paths.pdb`）を表示し、
  `CPprop.txt` と連携。
- **臨界点**: NCP / BCP / RCP / CCP に分類。種別ごとに表示 ON/OFF・色・サイズ・形状を変更可。
- **CP クリック**で ρ(r)・G(r)・K(r)・V(r)・H(r)・∇²ρ(r) と計算値 **|V(r)|/G(r)** を表示。
  シングルクリック＝ハイライト、ダブルクリック＝選択（見た目が別）。
- **CP グループ**（π–π, CH–π, H–H など）: グループごとの見た目、数値範囲での一括登録、
  CSV / HTML 書き出し、ブラウザ保存。
- **NCI 等値面**: `func1.cub` / `func2.cub` から marching cubes で生成し、sign(λ₂)ρ で色付け。
- **IGMH 解析**（デスクトップ版）: 2 つのフラグメントを定義して Multiwfn の IGMH を実行。
  δg 等値面（δg_inter / δg_intra / δg、sign(λ₂)ρ で色付け）をレイヤータブで表示。
  NCI と IGMH は同一スロットで切り替え表示。
- **非共有結合性相互作用の寄与率**: `atmdg.txt` / `IBSIW.txt` から原子別・原子ペア別
  δg / IBSIW 寄与をランキング表示。原子部位を定義し、部位ペアを
  **相互作用タイプ**（π–π, CH–π など）として登録すると、寄与率を自動集計。
  Multiwfn のペア δg の部分和で算出するため追加の近似なし。CSV 出力対応。
- **原子を δg 寄与で色付け**: `atmdg.pdb`（または `atmdg.txt`）の寄与で分子を着色
  （薄灰→橙→赤）。**原子番号オーバーレイ**（Multiwfn 原子番号）も表示可能。
- **RDG 分散図**: Multiwfn の `output.txt` から描画（大容量ファイル対応）。
- **レイアウト切替**（3D のみ / 分割 / 分散図のみ）、境界ドラッグで比率調整。
- **カメラ**: 制限なしのトラックボール回転、遠近法／平行投影、光源・フォグ調整。
- **画像出力**: PNG（背景透過対応）＋プレビュー。
- **原子カラースキーム**（GaussView / Mercury-Jmol / VMD）、元素ごとの色・半径。
- **単位**: エネルギー密度を a.u. ↔ kcal/mol で切替。
- **セッション保存 / 読み込み**（全データ・設定・グループを 1 つの JSON に）。
- **UI の英日切替**。

---

## 必要なもの

- **Node.js 18 以上**（推奨 20 / 22）。`node --version` で確認。
  未インストールなら <https://nodejs.org/ja> から LTS 版を導入。

## すぐ試す（ブラウザで実行）

```bash
npm install      # 最初の 1 回だけ（ネット接続が必要）
npm run dev
```

表示された URL（例 `http://localhost:5173/`）をブラウザで開きます。
動作確認は、**New file** タブ →「**サンプルデータを読み込む**」が手軽です。

## 静的サイトとしてビルド（任意）

```bash
npm run build    # dist/ に出力
npm run preview  # 本番ビルドをローカル確認
```

`dist/` は静的ファイルのみで、任意のホスティングに置けます。

---

## デスクトップアプリ（Windows / macOS）

```bash
npm run electron:dev     # デスクトップ窓で起動（開発用）
npm run dist:win         # Windows 用インストーラを作成 -> release/
npm run dist:mac         # macOS 用（Mac 上で実行）
```

- Windows 出力: NSIS インストーラ（`Setup.exe`）、MSI（`.msi`）、ポータブル `.exe`
- macOS 出力: `.dmg` と `.zip`（ビルドは Mac 上でのみ）
- 配布物は**未署名**のため初回起動時に警告が出ます（研究室内配布なら問題なし。
  macOS は初回のみ右クリック →「開く」）。
- Windows ビルドでアイコンが見つからないエラーが出たら `build/icon.ico` を置いてください。

---

## データの読み込み

**New file** タブでフォルダ選択、またはドラッグ＆ドロップ。ファイル名で自動判別します。

| ファイル | 役割 |
|---|---|
| `mol.pdb`    | 分子構造（名前に `cps`/`path` を含まない `.pdb`） |
| `CPs.pdb`    | 臨界点の座標（名前に `cps` を含む） |
| `paths.pdb`  | 電子密度パス（名前に `path` を含む） |
| `CPprop.txt` | CP の物性値（`.txt`） |
| `func1.cub` / `func2.cub` | NCI cube: sign(λ₂)ρ と RDG |
| `output.txt` | RDG 分散図データ（名前に `output` を含む） |
| `dg_inter/dg_intra/dg.cub`, `sl2r.cub` | IGMH cube: δg 等値面と sign(λ₂)ρ 着色用 |
| `atmdg.txt` / `IBSIW.txt` | IGMH の原子別・原子ペア別 寄与率テーブル |
| `atmdg.pdb` | IGMH の原子別 δg（PDB Occupancy=δg%、B-factor=δg×10） |

> `CPs.pdb` の点の並び順は CP 番号（1, 2, 3, …）と一致している前提です
> （Multiwfn の標準出力はこの順序）。原子番号は `mol.pdb` / `atmdg.pdb` の
> シリアル、`atmdg.txt` の「Atom N」、フラグメント指定で一致している前提です
> （Multiwfn の標準の番号付け）。

---

## 操作方法

| 操作 | 動き |
|---|---|
| 左ドラッグ | 回転（トラックボール・制限なし） |
| ホイールボタン・ドラッグ | 平行移動 |
| ホイール回転 | ズーム |
| CP を左クリック | ハイライトし、サイドバーに物性値を表示 |
| CP をダブルクリック | 選択・固定（再ダブルクリックで解除） |
| `Esc` | 選択／計測／結合追加モードを抜ける |

下部ツールバーの **結合追加** モードでは、原子を 2 つクリックして結合を描けます
（距離推定で描かれない長い結合の補完に便利）。直前の削除・全削除も可能で、
追加した結合はセッションに保存されます。

---

## サイドバーに表示される項目（単位 a.u.）

Type、Connection、Position (Å)、ρ(r)、Lagrangian G(r)、Hamiltonian K(r)、
Potential V(r)、Energy density H(r)、Laplacian ∇²ρ(r)、計算値 **|V(r)|/G(r)**
（> 2 共有結合性、< 1 非共有結合性、1〜2 中間）。

---

## ライセンス

MIT License — [`LICENSE`](./LICENSE)。Copyright (c) 2026 Chinari Fukushi。
依存ライブラリ（Three.js, Vite, Electron ほか）はいずれも MIT 系です。

## 作者

Chinari Fukushi ([ORCID 0009-0005-3341-7712](https://orcid.org/0009-0005-3341-7712)) — Department of Chemistry, Graduate School of Science, Tohoku University

## 引用

研究で使用した場合は、アーカイブされたリリースを引用してください:

> Fukushi, C. *Supramolyze: a browser/desktop QTAIM & NCI viewer for Multiwfn output*.
> Zenodo. https://doi.org/10.5281/zenodo.24723693

- 全版共通 DOI（常に最新）: [10.5281/zenodo.24723693](https://doi.org/10.5281/zenodo.24723693)
- この版 (v1.2.0): [10.5281/zenodo.25287908](https://doi.org/10.5281/zenodo.25287908)

機械可読な引用情報は [`CITATION.cff`](./CITATION.cff) にあります
（GitHub の「Cite this repository」ボタンで表示されます）。
解析元の **Multiwfn** を使用した場合は、その引用規定にも従ってください。

> 本ソフトは **Multiwfn 3.8 (dev)**（Windows）環境で開発・動作確認しています。
> 他バージョンではメニューやキー操作列が異なる場合があり、Multiwfn 連携が
> そのまま動作する保証はありません。
