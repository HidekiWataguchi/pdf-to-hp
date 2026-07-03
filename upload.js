import { firebaseConfig } from './firebase-config.js';
import { initializeApp } from "https://www.gstatic.com/firebasejs/12.15.0/firebase-app.js";
import { getAuth, signInAnonymously } from "https://www.gstatic.com/firebasejs/12.15.0/firebase-auth.js";
import { getFirestore, doc, setDoc, serverTimestamp } from "https://www.gstatic.com/firebasejs/12.15.0/firebase-firestore.js";
import { getStorage, ref, uploadBytes, getDownloadURL } from "https://www.gstatic.com/firebasejs/12.15.0/firebase-storage.js";

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const storage = getStorage(app);

const MAX_FILE_SIZE = 20 * 1024 * 1024; // 20MB
const ALLOWED_TYPES = ['application/pdf', 'image/png', 'image/jpeg', 'image/webp', 'image/gif'];
const COLLECTION_NAME = 'pdfSites';

pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';

const fileInput = document.getElementById('fileInput');
const dropzone = document.getElementById('dropzone');
const fileInfo = document.getElementById('fileInfo');
const uploadBtn = document.getElementById('uploadBtn');
const progressWrap = document.getElementById('progressWrap');
const progressFill = document.getElementById('progressFill');
const progressText = document.getElementById('progressText');
const resultBox = document.getElementById('resultBox');
const resultUrl = document.getElementById('resultUrl');
const copyBtn = document.getElementById('copyBtn');
const openLink = document.getElementById('openLink');
const errorBox = document.getElementById('errorBox');

let selectedFile = null;

fileInput.addEventListener('change', () => {
  handleFileSelect(fileInput.files[0]);
});

['dragover', 'dragenter'].forEach((evt) => {
  dropzone.addEventListener(evt, (e) => {
    e.preventDefault();
    dropzone.classList.add('dragover');
  });
});
['dragleave', 'drop'].forEach((evt) => {
  dropzone.addEventListener(evt, (e) => {
    e.preventDefault();
    dropzone.classList.remove('dragover');
  });
});
dropzone.addEventListener('drop', (e) => {
  const file = e.dataTransfer.files[0];
  if (file) {
    fileInput.files = e.dataTransfer.files;
    handleFileSelect(file);
  }
});

function handleFileSelect(file) {
  hideError();
  if (!file) return;
  if (!ALLOWED_TYPES.includes(file.type)) {
    showError('PDFまたは画像ファイル（PNG/JPEG/WEBP/GIF）のみアップロードできます。');
    resetSelection();
    return;
  }
  if (file.size > MAX_FILE_SIZE) {
    showError('ファイルサイズは20MB以下にしてください。');
    resetSelection();
    return;
  }
  selectedFile = file;
  fileInfo.textContent = `選択中: ${file.name}（${(file.size / 1024 / 1024).toFixed(2)}MB）`;
  fileInfo.classList.remove('hidden');
  uploadBtn.disabled = false;
  resultBox.classList.add('hidden');
}

function resetSelection() {
  selectedFile = null;
  fileInput.value = '';
  fileInfo.classList.add('hidden');
  uploadBtn.disabled = true;
}

function showError(msg) {
  errorBox.textContent = msg;
  errorBox.classList.remove('hidden');
}
function hideError() {
  errorBox.classList.add('hidden');
}

function setProgress(pct, text) {
  progressFill.style.width = pct + '%';
  progressText.textContent = text;
}

function extFromType(type) {
  const map = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif' };
  return map[type] || 'png';
}

function generateId() {
  return Array.from(crypto.getRandomValues(new Uint8Array(10)))
    .map((b) => b.toString(36))
    .join('')
    .slice(0, 14);
}

async function renderPdfToImages(file) {
  const arrayBuffer = await file.arrayBuffer();
  const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
  const blobs = [];
  const scale = 2;
  for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
    const page = await pdf.getPage(pageNum);
    const viewport = page.getViewport({ scale });
    const canvas = document.createElement('canvas');
    canvas.width = viewport.width;
    canvas.height = viewport.height;
    const ctx = canvas.getContext('2d');
    await page.render({ canvasContext: ctx, viewport }).promise;
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.85));
    blobs.push(blob);
    canvas.width = 0;
    canvas.height = 0;
  }
  return blobs;
}

uploadBtn.addEventListener('click', async () => {
  if (!selectedFile) return;
  uploadBtn.disabled = true;
  hideError();
  resultBox.classList.add('hidden');
  progressWrap.classList.remove('hidden');
  setProgress(0, '準備中…');

  try {
    await signInAnonymously(auth);

    const isPdf = selectedFile.type === 'application/pdf';
    const pageBlobs = isPdf ? await renderPdfToImages(selectedFile) : [selectedFile];

    if (pageBlobs.length === 0) {
      throw new Error('ページを読み取れませんでした。');
    }

    const docId = generateId();
    const pageUrls = [];

    for (let i = 0; i < pageBlobs.length; i++) {
      setProgress(Math.round((i / pageBlobs.length) * 90), `ページ ${i + 1} / ${pageBlobs.length} をアップロード中…`);
      const blob = pageBlobs[i];
      const ext = isPdf ? 'jpg' : extFromType(selectedFile.type);
      const contentType = isPdf ? 'image/jpeg' : selectedFile.type;
      const storageRef = ref(storage, `${COLLECTION_NAME}/${docId}/page-${String(i + 1).padStart(3, '0')}.${ext}`);
      await uploadBytes(storageRef, blob, { contentType });
      const url = await getDownloadURL(storageRef);
      pageUrls.push(url);
    }

    setProgress(95, 'ページ情報を保存中…');

    await setDoc(doc(db, COLLECTION_NAME, docId), {
      title: selectedFile.name,
      originalFileName: selectedFile.name,
      sourceType: isPdf ? 'pdf' : 'image',
      pageCount: pageUrls.length,
      pages: pageUrls,
      createdAt: serverTimestamp()
    });

    setProgress(100, '完了しました。');

    const url = `${location.origin}/v/${docId}`;
    resultUrl.value = url;
    openLink.href = url;
    resultBox.classList.remove('hidden');
  } catch (err) {
    console.error(err);
    showError('アップロードに失敗しました: ' + (err && err.message ? err.message : err));
  } finally {
    uploadBtn.disabled = false;
    progressWrap.classList.add('hidden');
  }
});

copyBtn.addEventListener('click', async () => {
  await navigator.clipboard.writeText(resultUrl.value);
  copyBtn.textContent = 'コピーしました';
  setTimeout(() => {
    copyBtn.textContent = 'コピー';
  }, 1500);
});
