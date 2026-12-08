/* ============================================================================
 *  notes 화면 코드의 시작점 (main.tsx가 React보다 먼저 불러온다)
 * ============================================================================
 *  예전 index.html 안의 큰 스크립트 하나를 섹션별 파일로 나눈 것이라, 원래 순서대로 불러온다.
 *  파일마다 맨 위(최상위) 코드가 불러오는 순간 실행된다: 이벤트 걸기, 막대 HTML 만들기 등.
 *  마지막의 init.js가 로그인 확인 → notes 불러오기를 시작한다.
 *
 *  주의: 순서를 바꾸면 "Cannot access X before initialization" 오류가 날 수 있다.
 *        새 파일을 추가하면 여기에도 import 한 줄을 넣는다 (init.js보다 위에).
 * ========================================================================== */
import './core/base.js';
import './ui/icons.js';
import './lib/sanitize.js';
import './lib/markdown.js';
import './data/storage.js';
import './data/api.js';
import './data/sync.js';
import './data/offline.js';
import './account/account.js';
import './core/helpers.js';
import './page/measure.js';
import './page/page-settings.js';
import './page/paginate.js';
import './view/render.js';
import './list/groups.js';
import './list/menus.js';
import './list/drag-order.js';
import './editor/toolbar.js';
import './view/page-view.js';
import './view/carousel.js';
import './view/screens.js';
import './editor/editor.js';
import './page/page-setup-dialog.js';
import './editor/edit-layout.js';
import './editor/insert-now.js';
import './editor/history.js';
import './editor/quick-input.js';
import './editor/table-bar.js';
import './editor/font-size.js';
import './editor/size-input.js';
import './editor/insert-image.js';
import './editor/table.js';
import './notes/actions.js';
import './notes/trash.js';
import './notes/print.js';
import './notes/versions.js';
import './share/share-link.js';
import './share/share-view.js';
import './core/theme.js';
import './core/events.js';
import './editor/image-resize.js';
import './ui/modal.js';
import './account/avatar.js';
import './cloud/cloud-files.js';
import './core/global-events.js';
import './account/login.js';
import './init.js';
