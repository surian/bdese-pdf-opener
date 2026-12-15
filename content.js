const OBJECT_ID_RE = /^[a-f0-9]{24}$/i;

function findDocumentIdFromFiber(element) {
  if (!element) return null;
  const fiberKey = Object.keys(element).find((k) => k.startsWith('__reactFiber$'));
  if (!fiberKey) return null;

  let fiber = element[fiberKey];
  for (let i = 0; i < 30 && fiber; i++) {
    if (typeof fiber.key === 'string' && OBJECT_ID_RE.test(fiber.key)) {
      return fiber.key;
    }
    const props = fiber.memoizedProps;
    if (props && typeof props === 'object') {
      for (const candidate of [props.document, props.doc, props.row, props.item]) {
        if (candidate && typeof candidate.id === 'string' && OBJECT_ID_RE.test(candidate.id)) {
          return candidate.id;
        }
      }
      if (typeof props.documentId === 'string' && OBJECT_ID_RE.test(props.documentId)) {
        return props.documentId;
      }
    }
    fiber = fiber.return;
  }
  return null;
}

function isSmartBdesePdfRow(btn) {
  const row = btn.closest('tr');
  if (!row) return true;
  if (row.querySelector('svg[data-famille="pdf"]')) return true;
  return Array.from(row.querySelectorAll('.MuiChip-label')).some(
    (el) => el.textContent.trim().toUpperCase() === 'PDF'
  );
}

async function openSmartBdesePdf(docId, title) {
  // Ouvrir l'onglet de manière synchrone pendant le geste utilisateur pour éviter le bloqueur de popups
  const tab = window.open('', '_blank');
  if (tab) {
    tab.document.title = title || 'Chargement du PDF…';
  }

  const url = `${window.location.origin}/api/basedoc/documents/${encodeURIComponent(docId)}/content?disposition=inline`;

  try {
    const res = await fetch(url, { credentials: 'same-origin' });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }

    const rawBlob = await res.blob();
    const pdfBlob = rawBlob.type === 'application/pdf'
      ? rawBlob
      : new Blob([rawBlob], { type: 'application/pdf' });
    const blobUrl = URL.createObjectURL(pdfBlob);

    if (tab && !tab.closed) {
      tab.location.replace(blobUrl);
    } else {
      window.open(blobUrl, '_blank');
    }
  } catch (err) {
    if (tab && !tab.closed) {
      tab.close();
    }
    console.error('[BDESE PDF Opener] Impossible de charger le PDF :', err);
  }
}

// Intercept en phase capture pour passer avant les handlers de l'application (React / jQuery)
document.addEventListener('click', function (e) {
  // 1. Nouvelle UI Smart BDESE (React / MUI sur bdese.lefebvre-dalloz.fr)
  const previewBtn = e.target.closest('button[aria-label^="Aperçu — "]');
  if (previewBtn && isSmartBdesePdfRow(previewBtn)) {
    const row = previewBtn.closest('tr');
    const docId = findDocumentIdFromFiber(row) || findDocumentIdFromFiber(previewBtn);
    if (!docId) return;

    e.stopImmediatePropagation();
    e.preventDefault();

    const title = previewBtn.textContent.trim();
    openSmartBdesePdf(docId, title);
    return;
  }

  // 2. Ancienne UI (editions-legislatives.fr)
  const legacyBtn = e.target.closest('.js-download-document');
  if (!legacyBtn) return;

  const row = legacyBtn.closest('tr');
  const isPdf = row && row.querySelector('img[src*="pdf-icon"]');
  if (!isPdf) return;

  e.stopImmediatePropagation();
  e.preventDefault();

  const docId = legacyBtn.getAttribute('data-document-id');
  if (!docId) return;

  const url = window.location.origin + '/bdes/basedoc/document/directdownload/' + docId;
  window.open(url, '_blank');
}, true);
