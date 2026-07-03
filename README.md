# PDF → HP変換ツール

PDF（または画像）をアップロードすると、閲覧用URLを発行するツールです。DB/ストレージは既存の Firebase プロジェクト `dx-hearing-dashboard` を共有利用します。

## 構成

- `index.html` / `upload.js` — アップロード画面。PDFはブラウザ側で pdf.js によりページごとに画像化し、Firebase Storageにアップロード。メタデータ（タイトル、ページ画像URL一覧など）をFirestoreの `pdfSites` コレクションに保存。
- `view.html` / `viewer.js` — 閲覧画面。URLの `docId` からFirestoreを参照し、ページ画像を縦スクロールで表示。
- `_redirects` — Netlifyのルーティング設定。`/v/xxxxx` → `/view.html?id=xxxxx` に書き換え。
- `firebase-config.js` — Firebase接続設定（共有いただいたもの）。

### データモデル（Firestore: `pdfSites/{docId}`）

| フィールド | 内容 |
|---|---|
| title | 表示タイトル（元ファイル名） |
| sourceType | `pdf` または `image` |
| pageCount | ページ数 |
| pages | 各ページ画像のダウンロードURL配列 |
| createdAt | 作成日時 |

Storage側は `pdfSites/{docId}/page-001.jpg` のように保存されます。

将来的に「PDF内リンクから別PDFへ遷移」を実装する場合は、`pages` の各要素をオブジェクト化し `{ url, linkToDocId }` のような形に拡張すると対応できます（現時点では未実装）。

## 事前準備（Firebaseコンソール側）

1. **Firestore Database** を有効化（未作成の場合）。ロケーションは既存プロジェクトに合わせる。
2. **Storage** を有効化。
3. **Authentication → Sign-in method → 匿名（Anonymous）** を有効化。
   - アップロード・閲覧の両方でブラウザから匿名サインインを行い、下記ルールで書き込みを制御します。
4. セキュリティルールを設定（Firebaseコンソールの各サービス → ルール タブ）。

### Firestore ルール例

```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /pdfSites/{docId} {
      allow read: if true;                 // 顧客含め誰でも閲覧可
      allow create: if request.auth != null; // 匿名サインイン済みなら作成可
      allow update, delete: if false;       // 改ざん防止
    }
  }
}
```

### Storage ルール例

```
rules_version = '2';
service firebase.storage {
  match /b/{bucket}/o {
    match /pdfSites/{docId}/{fileName} {
      allow read: if true;
      allow write: if request.auth != null
        && request.resource.size < 20 * 1024 * 1024
        && request.resource.contentType.matches('image/.*');
      allow delete: if false;
    }
  }
}
```

> 注意: このルールはアップロード画面のURLを知っていれば誰でもアップロードできる状態です。社内利用に限定したい場合は、アップロード画面に簡易パスコードを設け、Firestoreルール側で `request.auth.token.email` 等をチェックする形（メール/パスワード認証への切り替え）を推奨します。必要であれば追加実装します。

## Netlifyへのデプロイ

1. [Netlify](https://app.netlify.com) にログイン。
2. 「Add new site」→「Deploy manually」で、この `pdf-to-hp` フォルダをそのままドラッグ&ドロップ。
   - もしくはGitリポジトリに置いて連携（Build command不要、Publish directory は `.`）。
3. デプロイ完了後に払い出されるドメイン（例: `https://xxxx.netlify.app`）がアップロード画面・閲覧画面のベースURLになります。
4. 独自ドメインを使う場合はNetlifyのDomain settingsで設定してください。

## 動作フロー

1. 担当者が `https://<サイト>/index.html` でPDF/画像をアップロード。
2. 変換・アップロード完了後、`https://<サイト>/v/<docId>` のURLが発行される。
3. そのURLを顧客に共有すると、`view.html` がページ画像を一覧表示。

## 制限事項

- アップロード可能: PDF, PNG, JPEG, WEBP, GIF、最大20MB。
- PDFの画像化はブラウザ内処理のため、ページ数が多い大きなPDFは変換に時間がかかります。
- 一度作成したページの更新・削除機能は未実装（ルール上も禁止）。必要であれば追加します。
