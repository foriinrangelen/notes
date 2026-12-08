/* ============================================================================
 *  머리글 · 바닥글 창 (예전 page/page-setup-dialog.js의 창 부분을 React로 옮김)
 * ============================================================================
 *  머리글(각 장 위쪽 가운데) · 바닥글(자동 / 직접 입력 / 없음, 아래쪽 왼쪽) · 쪽 번호 모양(아래쪽 오른쪽)
 *  + 오른쪽 작은 A4 미리보기 (여백 · 줄 간격은 서식 막대에서 고른 값으로 그린다). 휴대폰(560px 이하)은 미리보기 숨김.
 *  적용(버튼 · 입력 칸에서 Enter) → applyPageSetup()(기존 코드)이 편집 용지에 바로 반영. 저장은 Ctrl+S / 저장 버튼.
 *  여는 곳: 서식 막대 "머리글·바닥글" 버튼(data-act="page") → openPageSetup() → openReactModal('page')
 * ========================================================================== */
import { useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import Modal from './Modal';
import { MARGINS, applyPageSetup, closeModal, footerText, footerValue, pageNumText, pageSetupInfo, type FootMode } from './legacy';

export default function PageSetupDialog() {
  const [info] = useState(pageSetupInfo); // 창을 열 때 한 번 읽는다
  const [header, setHeader] = useState(info.header);
  const [footMode, setFootMode] = useState<FootMode>(info.footer === null ? 'auto' : info.footer === '' ? 'none' : 'custom');
  const [footText, setFootText] = useState(info.footer || '');
  const [pageNum, setPageNum] = useState(info.pageNum);
  const footInput = useRef<HTMLInputElement>(null);

  const apply = () => applyPageSetup({ header, footMode, footText, pageNum });
  const onEnter = (e: KeyboardEvent<HTMLInputElement>) => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) { e.preventDefault(); apply(); } };
  const chooseFoot = (v: FootMode) => {
    setFootMode(v);
    if (v === 'custom') requestAnimationFrame(() => footInput.current?.focus()); // 입력 칸이 보이게 된 뒤에 초점
  };

  return (
    <Modal title="머리글 · 바닥글" width={560}
      foot={<>
        <span className="hint">적용한 뒤 저장해야 남습니다 (Ctrl+S)</span>
        <button className="btn" type="button" onClick={closeModal}>취소</button>
        <button className="btn primary" type="button" onClick={apply}>적용</button>
      </>}>
      <div className="ps">
        <div className="ps-form">
          <label className="form-row">머리글 <small>각 장 위쪽 가운데</small>
            <input className="field" maxLength={100} placeholder="비우면 없음" autoComplete="off" autoFocus
              value={header} onChange={(e) => setHeader(e.target.value)} onKeyDown={onEnter} />
          </label>
          <div className="form-row">바닥글 <small>각 장 아래쪽 왼쪽</small>
            <Seg value={footMode} onChange={chooseFoot}
              items={[['auto', '자동', info.blank ? '첫 줄' : '제목'], ['custom', '직접 입력'], ['none', '없음']]} />
            <input ref={footInput} className="field" maxLength={100} placeholder="바닥글에 넣을 글자" autoComplete="off" aria-label="바닥글 글자"
              hidden={footMode !== 'custom'} value={footText} onChange={(e) => setFootText(e.target.value)} onKeyDown={onEnter} />
          </div>
          <div className="form-row">쪽 번호 <small>각 장 아래쪽 오른쪽</small>
            <Seg value={pageNum} onChange={setPageNum} items={[['total', '1 / 3'], ['plain', '1'], ['dash', '- 1 -'], ['none', '없음']]} />
          </div>
        </div>
        <div className="ps-preview" aria-hidden="true">
          <PagePreview margin={info.margin} lineHeight={info.lineHeight} header={header.replace(/\s+/g, ' ').trim()}
            left={footerText({ footer: footerValue(footMode, footText) }, info.autoFoot)} num={pageNumText(pageNum, 1, 3)} dash={pageNum === 'dash'} />
          <span>미리보기</span>
        </div>
      </div>
    </Modal>
  );
}

/** 두세 칸 고르기 버튼 (role=radiogroup, 기존 .opt-seg 모양) */
function Seg<T extends string>({ value, onChange, items }: { value: T; onChange: (v: T) => void; items: [T, string, string?][] }) {
  return (
    <div className="opt-seg" role="radiogroup">
      {items.map(([v, label, sub]) => (
        <button key={v} type="button" role="radio" aria-checked={v === value} onClick={() => onChange(v)}>
          {label}{sub && <small>{sub}</small>}
        </button>
      ))}
    </div>
  );
}

/** 작은 A4 그림: 여백만큼 안쪽에 본문 줄(줄 간격만큼 띄움), 위에 머리글, 아래에 바닥글 · 쪽 번호 */
function PagePreview({ margin, lineHeight, header, left, num, dash }:
  { margin: string; lineHeight: number; header: string; left: string; num: string; dash: boolean }) {
  const W = 150, scale = W / 210, pad = (MARGINS[margin] ?? MARGINS.normal) * scale;
  const gap = 3.2 * lineHeight, lines: number[] = [];
  for (let y = 0; y + 2 < 212 - pad * 2 - 12; y += gap) lines.push(y);
  const widths = [100, 94, 98, 72, 100, 88];
  return (
    <div className="ps-sheet" style={{ '--pad': pad.toFixed(1) + 'px' } as CSSProperties}>
      {header && <div className="ps-head">{header}</div>}
      <div className="ps-body">{lines.map((y, i) => <i key={i} style={{ top: y.toFixed(1) + 'px', width: widths[i % 6] + '%' }} />)}</div>
      {(left || num) && <div className={'ps-foot' + (dash && !left ? ' c' : '')}><span>{left}</span><span>{num}</span></div>}
    </div>
  );
}
