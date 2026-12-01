# デスクトップアプリ化（Electron）ガイド

Supramolyze を、ブラウザ不要の**ローカルアプリ**として使う／配布するための手順です。
Windows と macOS の両方に対応し、**インストーラ**と**ポータブル版（展開するだけ）**の
両方を作れます。

> 前提: `README.md` の「セットアップ」を済ませ、`npm install` が通る状態にしてください
> （インターネット接続が必要です。Electron 本体などをダウンロードします）。

---

## 1. まず試す（ビルドせずにアプリとして起動）

開発中の動作確認用です。プロジェクトフォルダで:

```
npm install
npm run electron:dev
```

Vite の開発サーバーが立ち上がり、続けて Supramolyze がデスクトップ
アプリのウィンドウで開きます。終了はウィンドウを閉じるか、ターミナルで `Ctrl + C`。

ビルド済みの中身をアプリとして確認したい場合は:

```
npm run electron:preview
```

---

## 2. 配布用パッケージを作る

### 作れるもの
- **Windows**: インストーラ（`NSIS`、`Setup.exe`）＋ **MSI インストーラ（`.msi`）** ＋ ポータブル（単体 `.exe`）
- **macOS**: インストーラ（`.dmg`）＋ ポータブル（`.zip`）

> `.msi` は企業内の集中配布（グループポリシー / Intune などでのサイレントインストール）に向きます。
> 一般配布や「ダブルクリックでインストール」なら `Setup.exe`（NSIS）で十分です。

成果物は `release/` フォルダに出力されます。

### コマンド
| 目的 | コマンド |
|---|---|
| 今の OS 向けに一式 | `npm run dist` |
| Windows 向け | `npm run dist:win` |
| macOS 向け | `npm run dist:mac` |
| Windows + macOS 同時 | `npm run dist:all` |

### 重要: どの OS でビルドするか
- **Windows 版は Windows で**、**macOS 版は macOS で**ビルドするのが確実です。
  - electron-builder は Windows 版を Mac/Linux からも作れますが、
    **macOS 版（.dmg）は macOS 上でしかビルドできません**（Apple のツールが必要）。
  - 両 OS 向けを配布したい場合は、**それぞれの OS で該当コマンドを実行**してください
    （例: Windows 機で `npm run dist:win`、Mac で `npm run dist:mac`）。

---

## 3. 配布物の使い方（受け取る人向け）

### Windows
- **インストーラ (NSIS)**: `Supramolyze Setup x.x.x.exe` を実行 → インストール先を選んでインストール。
- **MSI**: `Supramolyze x.x.x.msi` をダブルクリックでインストール。
  集中配布では `msiexec /i "Supramolyze x.x.x.msi" /qn` でサイレントインストールできます。
- **ポータブル**: `Supramolyze x.x.x.exe`（portable）をそのまま実行（インストール不要）。
- 初回に SmartScreen の警告が出たら「詳細情報」→「実行」。
  （コード署名をしていないためです。社内配布なら問題ありません。）

### macOS
- **dmg**: 開いて `Supramolyze.app` を Applications へドラッグ。
- **zip**: 展開して出てくる `Supramolyze.app` を実行。
- 初回は「開発元を確認できないため開けません」と出ることがあります。
  その場合は **右クリック →「開く」** を選ぶ（または システム設定 → プライバシーとセキュリティ →
  「このまま開く」）。コード署名・公証をしていないためです。

---

## 3.5 トラブル対処

### 「Electron failed to install correctly」と出る
npm のセキュリティ設定で**インストールスクリプトがブロック**され、Electron 本体の
バイナリがダウンロードされていない状態です（`npm install` 時に
`install-scripts ... not yet covered by allowScripts` という警告が出ます）。
次のいずれかで解決します。

**方法A（この프로젝트だけ許可・推奨）** プロジェクトフォルダで:
```
npm install-scripts approve electron
npm install-scripts approve esbuild
npm install
```
（`npm install-scripts ls` で未承認スクリプトを一覧できます。）

**方法B（Electron を入れ直す）**:
```
npm rebuild electron
```
または `node_modules/electron` を削除してから `npm install`。

**方法C（その場しのぎで全スクリプト許可）** 設定で無効化されている場合:
```
npm install --foreground-scripts
```
上記後に `npm run electron:dev` を再実行してください。

### `tsc` の型エラーでビルドが止まる
配布ビルド（`npm run dist*`）は **`vite build`（esbuild でトランスパイル）** を使うため、
型エラーで止まりません。型チェックを別途行いたい場合は:
```
npm run typecheck
```
（`three` の型が無いと出た場合は `@types/three` が入っているか確認してください。
最新の `package.json` には devDependencies として追加済みです。古い状態なら
`npm i -D @types/three` を実行します。）

## 4. よくある質問

- **ネットは必要？** ビルド時だけ必要（依存のダウンロード）。
  完成したアプリは**完全オフライン**で動きます。
- **ファイルの読み込みは？** アプリ内のファイル選択・ドラッグ＆ドロップで、
  ブラウザ版と同じように `mol.pdb` / `CPs.pdb` / `paths.pdb` / `CPprop.txt` /
  `output.txt` / `func1.cub` / `func2.cub` を読み込めます。
- **アイコンを変えたい**: `build` 設定に `icon` を追加できます
  （Windows: `.ico`、macOS: `.icns`）。必要なら対応します。
- **自動アップデートは？** 今回は未設定です。必要になれば electron-updater を組み込めます。

---

## 5. 仕組み（概要）

- 画面（レンダラ）は既存の Vite + TypeScript アプリをそのまま使用。
- `electron/main.cjs` がアプリ本体のウィンドウを作り、ビルド済みの
  `dist/index.html` を読み込みます。
- セキュリティのため `contextIsolation: true` / `nodeIntegration: false`。
  レンダラは OS の機能に直接触れず、ファイルは標準のブラウザ API で読みます。
