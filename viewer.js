import { firebaseConfig } from './firebase-config.js';
import { initializeApp } from "https://www.gstatic.com/firebasejs/12.15.0/firebase-app.js";
import { getAuth, signInAnonymously } from "https://www.gstatic.com/firebasejs/12.15.0/firebase-auth.js";
import { getFirestore, doc, getDoc } from "https://www.gstatic.com/firebasejs/12.15.0/firebase-firestore.js";

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const COLLECTION_NAME = 'pdfSites';

const loadingState = document.getElementById('loadingState');
const notFoundState = document.getElementById('notFoundState');
const viewerWrap = document.getElementById('viewerWrap');
const docTitle = document.getElementById('docTitle');
const pageCounter = document.getElementById('pageCounter');
const pagesContainer = document.getElementById('pagesContainer');

function getDocIdFromUrl() {
  const params = new URLSearchParams(location.search);
  if (params.get('id')) return params.get('id');
  const match = location.pathname.match(/\/v\/([^/]+)/);
  return match ? match[1] : null;
}

function showNotFound() {
  loadingState.classList.add('hidden');
  notFoundState.classList.remove('hidden');
}

function renderDoc(data) {
  document.getElementById('pageTitle').textContent = `${data.title} | LPA現場安心シリーズ`;
  docTitle.textContent = data.title || '';
  pageCounter.textContent = `全${data.pageCount || (data.pages || []).length}ページ`;
  pagesContainer.innerHTML = '';
  (data.pages || []).forEach((url, i) => {
    const img = document.createElement('img');
    img.src = url;
    img.alt = `${data.title || 'page'} - ${i + 1}ページ目`;
    img.loading = 'lazy';
    img.className = 'page-image';
    pagesContainer.appendChild(img);
  });
  loadingState.classList.add('hidden');
  viewerWrap.classList.remove('hidden');
}

async function main() {
  const docId = getDocIdFromUrl();
  if (!docId) {
    showNotFound();
    return;
  }
  try {
    await signInAnonymously(auth);
    const snap = await getDoc(doc(db, COLLECTION_NAME, docId));
    if (!snap.exists()) {
      showNotFound();
      return;
    }
    renderDoc(snap.data());
  } catch (err) {
    console.error(err);
    showNotFound();
  }
}

main();
