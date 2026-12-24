// Stock on a phone (item 197), up to 900 px: search and Scan a part first, Suggest restock PO and Upload
// pricelist one tap away, Stock checks and Stock purchase orders as closed lines above the parts, and one
// line per part. The look and the order on the page are css/stock-phone.css; a laptop never fetches this
// file, and a tablet turned to a laptop's width gets the table and every button back.
//   window.stockPhone, read by renderMaterials in stock.html:
//     on()                      true while the phone layout shows
//     inStockHtml(rows, q)      "In stock N" and its lines
//     rowsHtml(rows)            the lines: a tap is the page's own .edit-material-btn, the same Edit panel
// Who calls it: stock.html, through js/page-tiles.js (which folds the two cards). Uses the page's own
// allMaterials, lowFlags, corrections, stockPlaces, isBelowMinimum and stockChipsHtml. Fetches and writes nothing.
(function () {
  const byId = (id) => document.getElementById(id);
  const phone = matchMedia('(max-width: 900px)');
  const search = byId('stock-search');
  const wideHint = search.placeholder;
  const list = byId('stock-list');
  let shown = false; // the lines sweep in the first time only

  // ---------- one line per part ----------
  const whereText = (m) => [m.category, ...stockPlaces(m).filter((p) => p.qty || p.drums)
    .map((p) => `${p.label}${p.loc === 'vehicle' ? ':' : ''} ${p.count}${p.drums}`)].filter(Boolean).join(' \u00b7 ');
  function rowHtml(m) {
    const low = isBelowMinimum(m), where = whereText(m), words = stockChipsHtml(m);
    return `<button type="button" class="sp-row edit-material-btn" data-id="${escapeHtml(m.id)}">
      <span class="sp-part"><span class="sp-name">${escapeHtml(m.name)}</span>${where ? `<span class="sp-where">${escapeHtml(where)}</span>` : ''}${words ? `<span class="sp-words">${words}</span>` : ''}</span>
      <span class="sp-qty${low ? ' sp-low' : ''}">${escapeHtml(poQty(m.quantity_on_hand))}${stockIsDrumItem(m) ? 'm' : ''}${low ? ' <span role="img" aria-label="below minimum">&#9888;</span>' : ''}</span>
    </button>`;
  }
  const rowsHtml = (rows) => `<div class="sp-rows">${rows.map(rowHtml).join('')}</div>`;
  function inStockHtml(rows, q) {
    const sweep = shown ? '' : ' te-reveal';
    shown = true;
    return `<div class="sp-head"><h2>In stock</h2><span>${rows.length}</span></div>
      ${rows.length ? `<div class="sp-rows${sweep}">${rows.map(rowHtml).join('')}</div>` : `<p class="subtitle">Nothing currently in stock${q ? ' matching that search' : ''}.</p>`}`;
  }
  window.stockPhone = { on: () => phone.matches, inStockHtml, rowsHtml };

  // ---------- the two closed lines ----------
  pageTiles({
    name: 'stock',
    order: [['checks', 'Stock checks'], ['pos', 'Stock purchase orders']],
    lines: {
      checks() {
        const first = byId('stock-checks').firstChild;
        if (!first) return null; // nothing to check
        if (first.nodeType === Node.COMMENT_NODE) return undefined; // still loading
        const noPrice = allMaterials.filter((m) => m.needs_price).length;
        const fixed = corrections.filter((c) => c.action === 'stock_count_corrected').length;
        const said = [lowFlags.length && `${lowFlags.length} low`, noPrice && `${noPrice} no price`].filter(Boolean).join(', ');
        return { line: said || `${fixed} count${fixed === 1 ? '' : 's'} corrected` };
      },
      pos() {
        const pos = byId('stock-pos-list');
        if (pos.querySelector('.error-box')) return READ_FAILED;
        if (/^Loading/.test(pos.textContent)) return undefined;
        return { line: String(pos.querySelectorAll('.po-row').length || 'None open') };
      },
    },
  });

  // ---------- the office buttons, one tap away ----------
  const more = document.createElement('button');
  more.type = 'button';
  more.id = 'stock-more-btn';
  more.className = 'secondary';
  more.textContent = 'Suggest restock PO, Upload pricelist';
  more.setAttribute('aria-expanded', 'false');
  more.addEventListener('click', () => more.setAttribute('aria-expanded', String(more.getAttribute('aria-expanded') !== 'true')));

  function layout() {
    search.placeholder = phone.matches ? 'Search name, category, supplier...' : wideHint;
    if (phone.matches) byId('suggest-restock-btn').before(more); else more.remove();
  }
  // A tablet turned around: the same parts drawn the other way, with the ones not stocked still open.
  phone.addEventListener('change', () => {
    layout();
    if (!list.querySelector('.edit-material-btn')) return; // not read yet: it draws itself when it is
    const wasOpen = byId('not-stocked-section')?.style.display === 'block';
    renderMaterials();
    if (wasOpen) byId('not-stocked-toggle').click();
  });

  layout();
  if (/^Loading/.test(list.textContent)) list.innerHTML = '<div class="te-shimmer"></div>'.repeat(8);
  else if (list.querySelector('.edit-material-btn')) renderMaterials(); // the parts came down before this file
})();
