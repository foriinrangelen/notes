/* ============================================================================
 *  여러 기기 저장 충돌 (다른 기기에서 먼저 고친 note를 이 기기에서 덮어쓰려 할 때)
 * ============================================================================
 *  2026-12-08 사용자 요청. 예전에는 나중에 저장한 쪽이 앞의 내용을 말없이 덮어썼다.
 *    onConflicts(list)  서버가 /api/sync 응답의 conflicts로 돌려준 note들(서버에 있는 내용)을 하나씩 묻는다 (data/sync.js)
 *
 *  흐름: sync.js가 note마다 base(마지막으로 서버와 맞춘 updatedAt)를 같이 보낸다 → 서버의 updatedAt이 다르고 내용도 다르면
 *  서버는 덮어쓰지 않고 돌려준다 → 이 note는 sync.hold에 넣어 묻는 동안 보내지 않는다 → 사용자가 고르면
 *    - 둘 다 남기기(기본 · Esc): 서버 내용을 새 note "제목 (다른 기기)"로 만들고, 이 기기 내용으로 원래 note를 저장
 *    - 내 것으로 덮어쓰기: 이 기기 내용만 저장 (서버 내용은 snapshot으로 버전 기록에 남는다)
 *  둘 다 sync.force에 서버 updatedAt을 넣어 다음 보낼 때 충돌 없이 저장되게 한다. 편집 화면은 건드리지 않는다.
 * ========================================================================== */
import { S } from '../core/store.js';
import { state } from '../core/base.js';
import { noteName, rel } from '../core/helpers.js';
import { sanitizeNote, uid } from '../data/storage.js';
import { persist, sync } from '../data/sync.js';
import { render, renderSidebar } from '../view/render.js';
import { ask, toast } from '../share/share-view.js';
import { updateStatus } from '../account/account.js';

const queue = [];
let asking = false;

// 충돌한 note들을 하나씩 묻는다 (이미 묻고 있으면 뒤에 붙인다)
export function onConflicts(list) {
  for (const c of list) if (c && c.id && !queue.some((q) => q.id === c.id)) queue.push(c);
  if (!asking) next();
}
// 다음 충돌 묻기
async function next() {
  asking = true;
  while (queue.length) {
    const srv = queue.shift();
    const mine = [...S.notes, ...S.trash].find((n) => n.id === srv.id);
    if (!mine) { sync.hold.delete(srv.id); continue; }
    const name = noteName(mine) || noteName(srv) || '제목 없음';
    const copyTitle = (srv.title || noteName(srv) || '제목 없음') + ' (다른 기기)'; // 빈 문서는 제목 칸이 없지만 목록 · 바닥글에서 구분되게 붙인다
    const overwrite = await ask({
      message: `"${name}" note를 다른 기기에서 먼저 고쳐 저장했습니다 (${rel(srv.updatedAt)}).\n\n`
        + `· 둘 다 남기기: 다른 기기의 내용을 새 note "${copyTitle}"로 따로 남기고, 이 기기에서 고친 내용을 저장합니다.\n`
        + '· 내 것으로 덮어쓰기: 이 기기의 내용만 남깁니다. 다른 기기의 내용은 버전 기록에서 볼 수 있습니다.',
      ok: '내 것으로 덮어쓰기', cancel: '둘 다 남기기', danger: true,
    });
    if (!overwrite) keepCopy(srv, mine, copyTitle);
    updateStatus();
    sync.force.set(srv.id, srv.updatedAt); // 다음 저장은 서버의 지금 내용을 알고 덮어쓰는 것
    sync.snapshot.add(srv.id);             // 덮어쓰기 전 서버 내용을 버전 기록에 꼭 남긴다
    sync.hold.delete(srv.id);
    persist();
  }
  asking = false;
}
// 서버(다른 기기)의 내용을 새 note로 남긴다 (원래 note 바로 아래)
function keepCopy(srv, mine, title) {
  const copy = sanitizeNote({ ...srv, id: uid(), title, pinned: false, groupId: mine.groupId, createdAt: Date.now(), updatedAt: srv.updatedAt, deletedAt: null });
  if (!copy) return;
  const i = S.notes.indexOf(mine);
  if (i >= 0) S.notes.splice(i + 1, 0, copy); else S.notes.unshift(copy);
  if (state.editing) renderSidebar(); else render(); // 편집 중이면 편집 화면은 그대로
  toast(`다른 기기의 내용을 새 note "${noteName(copy)}"로 남겼습니다.`);
}
