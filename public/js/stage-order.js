// Move up and Move down on a stage in the stage editor, so the order of a quote's or job's stages
// can be changed without removing a stage and building it again (Q1043, 1 Dec 2026).
//
// Who calls it: project.html's addRow(), once for each stage row it draws (not on single-stage
// quote types, which only ever have the one stage).
// Writes: nothing. It only moves the row on the page; the order is saved with the stages
// (sort_order is each row's place in the list: a quote's stages save themselves, a job's with Save).

// Adds the two buttons beside Remove stage. onMoved runs after a row has moved (the page
// renumbers its stages and redraws anything that lists them in order).
function addStageMoveButtons(row, onMoved) {
  const removeBtn = row.querySelector('.remove-row');
  if (!removeBtn || row.querySelector('.stage-move')) return;
  if (!document.getElementById('stage-order-style')) {
    // the first stage cannot go up and the last cannot go down: those two buttons are not shown
    const style = document.createElement('style');
    style.id = 'stage-order-style';
    style.textContent = '.cc-row:first-of-type .stage-move[data-dir="up"], .cc-row:last-of-type .stage-move[data-dir="down"] { display: none; }';
    document.head.appendChild(style);
  }
  [['up', 'Move up'], ['down', 'Move down']].forEach(([dir, label]) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'secondary stage-move';
    btn.dataset.dir = dir;
    btn.textContent = label;
    btn.style.marginRight = '6px';
    btn.addEventListener('click', () => {
      const other = dir === 'up' ? row.previousElementSibling : row.nextElementSibling;
      if (!other || !other.classList.contains('cc-row')) return;
      other.insertAdjacentElement(dir === 'up' ? 'beforebegin' : 'afterend', row);
      if (onMoved) onMoved();
      row.scrollIntoView({ block: 'nearest' });
    });
    removeBtn.insertAdjacentElement('beforebegin', btn);
  });
}
