// Manual ordering for covers inside a collection.
//
// Rules
//  - collection_position = N (integer >= 1) pins a cover to slot N.
//  - NULL (or anything invalid) = not pinned; these covers fill every slot that
//    is not pinned, newest first (created_at DESC).
//  - Duplicate positions: the NEWEST cover claims the slot. The others lose
//    their pin and are treated like NULL covers (they fill gaps by recency).
//  - A position larger than the number of covers cannot be honoured literally;
//    such covers fill the leftover slots AFTER all NULL covers, ordered by
//    position. Pinned slots are never disturbed.
//
// Pure function: no DOM, no network, no mutation of the input array.

function parsePosition(value) {
  if (value === null || value === undefined || value === "") return null;
  const n = Number(value);
  return Number.isInteger(n) && n >= 1 ? n : null;
}

function timestamp(cover) {
  const t = Date.parse(cover?.created_at || "");
  return Number.isNaN(t) ? 0 : t;
}

function compareId(a, b) {
  return String(a?.id ?? "").localeCompare(String(b?.id ?? ""));
}

// Newest first; id as a deterministic tie-breaker.
function newestFirst(a, b) {
  return timestamp(b) - timestamp(a) || compareId(a, b);
}

export function orderCovers(covers) {
  const list = Array.isArray(covers) ? covers : [];
  const total = list.length;

  const slots = new Array(total).fill(null);
  const overflow = [];
  const floating = [];
  const claimed = new Set();

  // Pinned covers, newest first, so the newest wins a duplicated position.
  const candidates = [];
  for (const cover of list) {
    const position = parsePosition(cover?.collection_position);
    if (position === null) floating.push(cover);
    else candidates.push({ cover, position });
  }
  candidates.sort((a, b) => newestFirst(a.cover, b.cover));

  for (const { cover, position } of candidates) {
    if (claimed.has(position)) {
      floating.push(cover); // duplicate loser: falls back to gap-filling
    } else {
      claimed.add(position);
      if (position <= total) slots[position - 1] = cover;
      else overflow.push({ cover, position });
    }
  }

  floating.sort(newestFirst);
  overflow.sort((a, b) => a.position - b.position || newestFirst(a.cover, b.cover));

  // Fill every unpinned slot: NULL/duplicate covers first (newest first), then
  // out-of-range pins. The counts always match, so no slot is left empty.
  const fillQueue = [...floating, ...overflow.map((item) => item.cover)];
  let next = 0;
  for (let i = 0; i < total; i += 1) {
    if (slots[i] === null) slots[i] = fillQueue[next++];
  }

  return slots;
}
