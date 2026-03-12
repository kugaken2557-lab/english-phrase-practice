# English Phrase Practice App

CSVで読み込んだ英語フレーズを、ブラウザ上で1件ずつ表示し、Google Cloud Text-to-Speech APIで音声再生できる個人利用向けMVPです。アップロードしたCSVは複数保存でき、保存済みCSVの切り替えと削除にも対応しています。TTS はブラウザから Google API を直接呼ばず、Cloudflare Worker 経由で実行します。

## 構成

- 純粋なフロントエンドアプリ
- TypeScript + Vite
- IndexedDB にCSVファイル情報・フレーズ・進捗・設定を保存
- CSVパースは `Papa Parse`
- Cloudflare Pages + Functions でデプロイ可能
- TTS は `functions/api/tts.ts` から Google Text-to-Speech API を呼び出し

## 主な機能

- CSVアップロード時に新規ファイルとして保存
- 保存済みCSVをセレクトボックスで選択
- 選択中CSVごとにフレーズ表示と前へ/次へ
- 選択中CSVごとに進捗を保持
- 選択中CSVを削除
- Cloudflare Worker 経由の Google Text-to-Speech 音声再生
- 再生速度とレコード間インターバル設定の保存

## ファイル構成

```text
app/
  index.html
  package.json
  tsconfig.json
  vite.config.ts
  README.md
  public/
    sample-phrases.csv
  functions/
    api/
      tts.ts
  src/
    main.ts
    db.ts
    csvParser.ts
    tts.ts
    ui.ts
    state.ts
    types.ts
    styles.css
```

## ローカル起動方法

フロントエンドだけ確認する場合:

```bash
cd app
npm install
npm run dev
```

TTS まで含めて Cloudflare 互換で確認する場合は、Cloudflare Pages Functions を有効にしたローカル実行環境を使ってください。

## ビルド方法

```bash
cd app
npm run build
```

## Google Cloud 側の準備

1. Google Cloud でプロジェクトを作成
2. `Cloud Text-to-Speech API` を有効化
3. APIキーを作成
4. 必要に応じてAPIキーの利用元制限を設定

## Cloudflare Pages / Worker 追加手順

1. この `app` ディレクトリをGitリポジトリに含めます。
2. Cloudflare Pages で対象リポジトリを接続します。
3. Build command に `npm run build` を設定します。
4. Build output directory に `dist` を設定します。
5. `functions/api/tts.ts` を Pages Functions として同時にデプロイします。
6. Cloudflare Pages の Environment Variables に `GOOGLE_API_KEY` を追加します。
7. デプロイ後、フロントエンドは同一オリジンの `/api/tts` を呼び出します。

## CSV仕様

必須カラムは `english` と `japanese` です。ヘッダ名の前後空白は自動で除去されます。空行は無視されます。ダブルクオート付きCSVや、英文中のカンマを含むデータも `Papa Parse` で正しく扱います。

## IndexedDB に保存する内容

- csvFiles
  - `fileId`
  - `fileName`
  - `createdAt`
- phrases
  - `id`
  - `fileId`
  - `english`
  - `japanese`
  - `sortOrder`
- settings
  - `playbackSpeed`
  - `recordIntervalSeconds`
  - `selectedFileId`
- progress
  - `fileId` ごとの `currentPhraseIndex`

## 既知の注意点

- このMVPでは自動再生は未実装です。
- 音声キャッシュは未実装ですが、`src/tts.ts` を分離しているため後から追加しやすい構成です。
- APIキーはブラウザへ埋め込まれず、Cloudflare 側の `GOOGLE_API_KEY` 環境変数から Worker が利用します。
