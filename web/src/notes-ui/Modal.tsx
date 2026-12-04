/* ============================================================================
 *  가운데 창 틀 (React 버전) — 기존 공용 창(index.html #modal)과 같은 모양
 * ============================================================================
 *  클래스 이름(.modal-wrap, .modal, .modal-head …)을 기존 창과 똑같이 써서 CSS(styles/sheet.css)를 그대로 쓴다.
 *  닫기: 닫기 버튼 · 바깥(어두운 곳) 클릭 → closeModal(). Esc는 기존 단축키 코드(core/global-events.js)가
 *        modalOpen()으로 React 창도 보고 closeModal()을 부른다.
 *  NotesSlots가 document.body에 portal로 그린다 (기존 창과 같은 자리).
 * ========================================================================== */
import { useId, type CSSProperties, type HTMLAttributes, type ReactNode } from 'react';
import { closeModal } from './legacy';

interface Props {
  title: string;
  /** 창 폭(px). 좁은 화면에서는 CSS가 화면 폭에 맞춘다 */
  width?: number;
  children: ReactNode;
  /** 아래쪽 버튼 줄. 없으면 줄을 그리지 않는다 */
  foot?: ReactNode;
  /** 창 바깥(어두운 곳 포함) 전체에 붙일 이벤트 — 예: 창 어디에 놓아도 파일을 받는 끌어다 놓기 */
  wrapProps?: HTMLAttributes<HTMLDivElement>;
}

export default function Modal({ title, width = 440, children, foot, wrapProps }: Props) {
  const titleId = useId();
  return (
    <div {...wrapProps} className="modal-wrap" onClick={(e) => { if (e.target === e.currentTarget) closeModal(); }}>
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby={titleId} style={{ '--mw': width + 'px' } as CSSProperties}>
        <div className="modal-head">
          <h2 id={titleId}>{title}</h2>
          <button className="icon-btn" type="button" aria-label="닫기" title="닫기 (Esc)" onClick={closeModal}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              <path d="M6 6l12 12M18 6 6 18" />
            </svg>
          </button>
        </div>
        <div className="modal-body">{children}</div>
        {foot && <div className="modal-foot">{foot}</div>}
      </div>
    </div>
  );
}

/** 창을 열면 초점을 받을 요소에 붙인다: ref={focusOnMount}. (React의 autoFocus는 div에는 동작하지 않는다) */
export function focusOnMount(el: HTMLElement | null) { el?.focus(); }

/** 올리기 아이콘 (파일 보관함 · 프로필 이미지의 끌어다 놓기 칸) */
export function UploadIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 16V4M7 9l5-5 5 5" /><path d="M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3" />
    </svg>
  );
}

/** 기존 아이콘(ui/icons.js의 SVG 문자열)을 그대로 넣는다. display: contents라 감싼 상자 없이 SVG만 놓인다 */
export function LegacyIcon({ svg }: { svg: string }) {
  return <span style={{ display: 'contents' }} dangerouslySetInnerHTML={{ __html: svg }} />;
}
