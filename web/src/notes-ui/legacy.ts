/* ============================================================================
 *  React로 옮긴 notes 화면이 쓰는 기존 코드(src/app/*.js) 모음 — 타입을 붙이는 한곳
 * ============================================================================
 *  기존 코드는 JavaScript라 타입 검사를 하지 않는다. React 컴포넌트는 기존 함수를 직접 import하지 않고
 *  여기서 타입을 붙인 것을 쓴다 → 기존 함수의 모양이 바뀌면 이 파일만 고치면 된다.
 *
 *  데이터의 주인은 여전히 기존 코드다 (S.notes, S.trash, state …). React는 읽고, 바꿀 때는 기존 함수를 부른다
 *  (예: restoreNote). 바꾼 뒤 기존 코드가 render()를 부르면 → renderTrash() → 알림판 rev가 올라 React가 다시 그린다.
 * ========================================================================== */
import { S as rawS } from '../app/core/store.js';
import { state as rawState, TRASH_DAYS as rawTrashDays, DAY_MS as rawDayMs } from '../app/core/base.js';
import * as helpers from '../app/core/helpers.js';
import * as paginateMod from '../app/page/paginate.js';
import * as printMod from '../app/notes/print.js';
import * as apiMod from '../app/data/api.js';
import * as storage from '../app/data/storage.js';
import * as syncMod from '../app/data/sync.js';
import * as loginMod from '../app/account/login.js';
import * as renderMod from '../app/view/render.js';
import * as shareView from '../app/share/share-view.js';
import * as trashMod from '../app/notes/trash.js';
import * as modalMod from '../app/ui/modal.js';
import * as slotsMod from '../app/ui/react-slots.js';
import { ICON as rawIcon } from '../app/ui/icons.js';
import * as cloudMod from '../app/cloud/cloud-files.js';
import * as avatarMod from '../app/account/avatar.js';
import * as pageSetupMod from '../app/page/page-setup-dialog.js';
import * as pageSettings from '../app/page/page-settings.js';
import * as zoomMod from '../app/page/zoom.js';
import * as menusMod from '../app/list/menus.js';
import * as versionsMod from '../app/notes/versions.js';
import * as shareLinkMod from '../app/share/share-link.js';
import * as accountMod from '../app/account/account.js';

/** note 하나 (기존 코드의 모양, data/storage.js sanitizeNote) */
export interface LegacyNote {
  id: string;
  title: string;
  html: string;
  layout: 'doc' | 'blank';
  margin: string;
  lineHeight: number;
  updatedAt: number;
  deletedAt: number | null;
  pinned?: boolean;
  groupId?: string | null;
  [key: string]: unknown;
}

/** 쪽 나눔 결과 (page/paginate.js) */
interface PaginateResult { pages: unknown[]; pending: boolean }

/** 알림판 자리 (app/ui/react-slots.js) */
export type ModalSlot =
  | { kind: 'history'; props: { noteId: string } }
  | { kind: 'share'; props: { noteId: string; name: string } }
  | { kind: 'cloud' | 'avatar' | 'page'; props: Record<string, never> };
export interface MainSlot { kind: 'trash'; el: HTMLElement; rev: number }
/** 화면 크기 버튼 자리 (page/zoom.js syncZoomCtl). now = 지금 배율, manual = 직접 고른 배율인지, max = 지금 화면의 최대 배율 */
export interface ZoomSlot { el: HTMLElement; shown: boolean; now: number; manual: boolean; max: number }
/** 작은 메뉴 자리 (list/menus.js moreMenu). right · top = 메뉴 오른쪽 끝 · 위쪽 (화면 px) */
export type MenuSlot = { kind: 'more'; right: number; top: number }
  /** 계정 메뉴: left = 계정 버튼 왼쪽 끝, bottom = 메뉴 아래쪽 끝 (버튼 위) */
  | { kind: 'acct'; left: number; bottom: number };
/** 로그인 화면 자리 (account/login.js showAuth). rev는 부를 때마다 새 번호 */
export type AuthMode = 'login' | 'signup' | 'forgot' | 'reset';
export interface AuthSlot { mode: AuthMode; message: string; ok: string; rev: number }
export interface Slots { modal: ModalSlot | null; main: MainSlot | null; zoom: ZoomSlot | null; menu: MenuSlot | null; auth: AuthSlot | null }

/** 여러 파일이 함께 쓰는 값 (core/store.js) — 필요한 것만 */
export const S = rawS as unknown as {
  notes: LegacyNote[]; trash: LegacyNote[];
  currentUser: { id: string; username: string; displayName?: string; image?: string | null } | null;
  config: { passwordReset: boolean; images: boolean; files: boolean };
};
/** 화면 상태 (core/base.js) — 필요한 것만 */
export const state = rawState as unknown as { trashSel: string | null; editing: boolean };
export const TRASH_DAYS = rawTrashDays as number;
export const DAY_MS = rawDayMs as number;
/** 아이콘 SVG 문자열 (ui/icons.js) */
export const ICON = rawIcon as Record<string, string>;

export const noteName = helpers.noteName as (n: LegacyNote) => string;
export const footLabel = helpers.footLabel as (n: LegacyNote) => string;
export const docHtml = helpers.docHtml as (n: LegacyNote) => string;
/** "3분 전" 같은 상대 시각 */
export const rel = helpers.rel as (ts: number) => string;

export const paginate = paginateMod.paginate as (html: string, blank: boolean, note: LegacyNote) => PaginateResult;
export const renderSheets = paginateMod.renderSheets as (el: HTMLElement, pages: unknown[], foot: string, blank: boolean, note: LegacyNote) => void;
/** 이미지가 다 불러와지면 cb (크기가 정해져야 쪽 나눔이 맞는다) */
export const waitImages = paginateMod.waitImages as (html: string, cb: () => void) => void;
/** 오른쪽 화면(.desk)의 용지를 폭에 맞게 확대/축소 */
export const fit = paginateMod.fit as () => void;
/** 창 안 미리보기 용지를 그 상자 폭에 맞게 */
export const fitInto = printMod.fitInto as (sheets: HTMLElement) => void;

/** 서버 API (X-Requested-With · 오류 메시지 처리 포함). 오류에는 offline 표시가 있을 수 있다 */
export const api = apiMod.api as <T = unknown>(method: string, path: string, body?: unknown) => Promise<T>;
export type ApiError = Error & { offline?: boolean };
export const sanitizeNote = storage.sanitizeNote as (x: Partial<LegacyNote>) => LegacyNote;
export const persist = syncMod.persist as () => void;
export const sync = syncMod.sync as unknown as { snapshot: Set<string> };
/** 아직 서버에 안 보낸 변경을 먼저 보낸다 */
export const flushSync = loginMod.flushSync as () => Promise<void>;
export const render = renderMod.render as () => void;

/** 확인 창. true/false */
export const ask = shareView.ask as (o: { message: string; ok?: string; danger?: boolean }) => Promise<boolean>;
/** 아래쪽 알림 */
export const toast = shareView.toast as (msg: string) => void;

export const restoreNote = trashMod.restoreNote as (id: string) => void;
export const purgeNote = trashMod.purgeNote as (id: string) => Promise<void>;
export const emptyTrash = trashMod.emptyTrash as () => Promise<void>;
export const renderTrash = trashMod.renderTrash as () => void;

/** 창 닫기 (React 창 · 기존 창 모두) */
export const closeModal = modalMod.closeModal as () => void;

export const subscribeSlots = slotsMod.subscribeSlots as (fn: () => void) => () => void;
export const getSlots = slotsMod.getSlots as () => Slots;

/* ---------- 파일 보관함 (cloud/cloud-files.js) — 데이터 · 올리기 엔진 ---------- */
export interface CloudFile { id: string; name: string; size: number; createdAt: number }
export interface CloudUpload { key: string; file: File; pct: number; started: boolean }
/** 목록 · 사용량 · 한도 · 올리기 대기열. 읽기만 하고, 바꿀 때는 아래 함수를 부른다 */
export const cloud = cloudMod.cloud as unknown as {
  files: CloudFile[] | null; used: number; limits: { file: number; total: number; count: number }; queue: CloudUpload[]; error: string;
};
export const subscribeCloud = cloudMod.subscribeCloud as (fn: () => void) => () => void;
export const getCloudRev = cloudMod.getCloudRev as () => number;
export const queueCloud = cloudMod.queueCloud as (files: File[]) => void;
export const cancelUpload = cloudMod.cancelUpload as (key: string) => void;
export const deleteCloudFile = cloudMod.deleteCloudFile as (id: string) => Promise<void>;
/** 1234567 → "1.2MB" */
export const fmtBytes = cloudMod.fmtBytes as (b: number) => string;

/* ---------- 프로필 이미지 (account/avatar.js) ---------- */
export const saveAvatarImage = avatarMod.saveAvatarImage as (dataUrl: string) => Promise<void>;
export const removeAvatarImage = avatarMod.removeAvatarImage as () => Promise<void>;

/* ---------- 머리글 · 바닥글 (page/page-setup-dialog.js) ---------- */
export type FootMode = 'auto' | 'custom' | 'none';
export type PageNum = 'total' | 'plain' | 'dash' | 'none';
export const pageSetupInfo = pageSetupMod.pageSetupInfo as () => {
  header: string; footer: string | null; pageNum: PageNum; blank: boolean; margin: string; lineHeight: number; autoFoot: string;
};
export const applyPageSetup = pageSetupMod.applyPageSetup as (p: { header: string; footMode: FootMode; footText: string; pageNum: PageNum }) => void;
/** 바닥글 값: 자동 = null, 없음 = '', 직접 입력 = 그 글자 */
export const footerValue = pageSetupMod.footerValue as (mode: FootMode, text: string) => string | null;
/** 바닥글 왼쪽 글자 (footer가 null이면 title) */
export const footerText = paginateMod.footerText as (page: { footer: string | null }, title: string) => string;
export const pageNumText = paginateMod.pageNumText as (fmt: string, i: number, total: number) => string;
/** A4 여백(mm) */
export const MARGINS = pageSettings.MARGINS as Record<string, number>;

/* ---------- 화면 크기 (page/zoom.js) ---------- */
export const ZOOM_MIN = zoomMod.ZOOM_MIN as number;
/** null = 화면에 맞춤 */
export const setZoom = zoomMod.setZoom as (z: number | null) => void;
export const zoomStep = zoomMod.zoomStep as (dir: 1 | -1) => void;

/* ---------- ⋯ 메뉴 (list/menus.js) 와 메뉴 항목이 부르는 것 ---------- */
export const closeCtx = menusMod.closeCtx as () => void;
export const openHistory = versionsMod.openHistory as () => void;
export const openShare = shareLinkMod.openShare as () => void;
export const savePdf = printMod.savePdf as () => void;
/** 지금 고른 note를 휴지통으로 */
export const removeNote = trashMod.removeNote as (id?: string) => void;

/* ---------- 계정 메뉴 (account/account.js) ---------- */
export type AcctAct = 'rename' | 'avatar' | 'password' | 'export' | 'import' | 'theme' | 'help' | 'logout';
/** 계정 메뉴 항목 실행 (메뉴를 닫고 실행) */
export const onAcct = accountMod.onAcct as (act: AcctAct) => Promise<void>;

/* ---------- 로그인 화면 (account/login.js) — 서버 요청. 실패하면 오류를 던진다 ---------- */
export const signIn = loginMod.signIn as (p: { signup: boolean; username: string; password: string; email: string; rememberMe: boolean }) => Promise<void>;
export const requestPasswordReset = loginMod.requestPasswordReset as (login: string) => Promise<void>;
export const resetPassword = loginMod.resetPassword as (password: string) => Promise<void>;
export const clearResetToken = loginMod.clearResetToken as () => void;
/** 이 기기에서 마지막으로 로그인한 아이디 */
export const lastUsername = loginMod.lastUsername as () => string;
