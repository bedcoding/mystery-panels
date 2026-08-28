"use client";

import type { DomainErrorCode } from "@mystery-panels/domain";

export type PersistenceBlockingStateProps =
  | { status: "restoring" }
  | {
      status: "invalid";
      errorCode?: DomainErrorCode | undefined;
      onRetry: () => void;
      onReset: () => void;
    }
  | {
      status: "conflict";
      subject?: "investigation" | "accusation-draft" | undefined;
      errorCode?: DomainErrorCode | undefined;
      canLoadOtherTab: boolean;
      onLoadOtherTab: () => void;
      onOverwrite: () => void;
    };

export function PersistenceBlockingState(props: PersistenceBlockingStateProps) {
  if (props.status === "restoring") {
    return (
      <section className="storage-state" role="status" aria-live="polite">
        <p className="eyebrow">LOCAL SAVE, VERIFYING</p>
        <h1>저장된 조사 기록을 확인하고 있습니다.</h1>
        <p>검증이 끝나기 전에는 빈 사건 상태를 저장하지 않습니다.</p>
      </section>
    );
  }

  if (props.status === "invalid") {
    return (
      <section className="storage-state storage-recovery" role="alert">
        <p className="eyebrow">LOCAL SAVE, RECOVERY REQUIRED</p>
        <h1>이 사건의 저장 기록을 읽을 수 없습니다.</h1>
        <p>
          손상되었거나 현재 사건 리비전과 맞지 않는 기록은 자동으로 덮어쓰지
          않습니다. 다시 확인하거나 이 사건 기록만 삭제한 뒤 처음부터 시작할 수
          있습니다.
        </p>
        <small>{props.errorCode ?? "INVALID_SAVE_DATA"}</small>
        <div className="storage-actions">
          <button className="button ghost" type="button" onClick={props.onRetry}>
            다시 확인
          </button>
          <button className="button danger" type="button" onClick={props.onReset}>
            기록 삭제 후 처음부터
          </button>
        </div>
        <p className="storage-hint">다른 사건은 상단 사건 선택기에서 열 수 있습니다.</p>
      </section>
    );
  }

  const draftConflict = props.subject === "accusation-draft";
  return (
    <section className="storage-state storage-conflict" role="alert">
      <p className="eyebrow">LOCAL SAVE, CONFLICT</p>
      <h1>
        다른 탭에서 이 사건의 {draftConflict ? "고발 초안" : "조사 기록"}이
        바뀌었습니다.
      </h1>
      <p>
        현재 탭은 자동 저장을 멈췄습니다. 다른 탭의
        {draftConflict ? " 초안" : " 기록"}을 불러오거나 현재 탭의
        {draftConflict ? " 초안" : " 기록"}으로 명시적으로 덮어쓸 수 있습니다.
      </p>
      {props.errorCode && <small>{props.errorCode}</small>}
      <div className="storage-actions">
        <button
          className="button ghost"
          type="button"
          disabled={!props.canLoadOtherTab}
          onClick={props.onLoadOtherTab}
        >
          다른 탭 {draftConflict ? "초안" : "기록"} 불러오기
        </button>
        <button className="button danger" type="button" onClick={props.onOverwrite}>
          현재 탭 {draftConflict ? "초안" : "기록"} 덮어쓰기
        </button>
      </div>
      <p className="storage-hint">
        충돌을 해결하기 전에는 이 탭에서 사건을 전환하지 않습니다.
      </p>
    </section>
  );
}
