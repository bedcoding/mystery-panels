"use client";

import Image from "next/image";
import type { AccusationResult } from "@mystery-panels/domain";
import type { MouseEventHandler } from "react";
import type { CaseVisualAsset } from "../../lib/case-visuals";

export interface CaseResultDialogProps {
  result: AccusationResult;
  primaryLabel: string;
  visual?: CaseVisualAsset | undefined;
  onPrimaryClick: MouseEventHandler<HTMLButtonElement>;
  onDismiss: () => void;
}

export function CaseResultDialog({
  result,
  primaryLabel,
  visual,
  onPrimaryClick,
  onDismiss,
}: CaseResultDialogProps) {
  return (
    <div
      className="result-modal"
      role="dialog"
      aria-modal="true"
      aria-labelledby="result-title"
    >
      <div
        className={`result-card ${result.solved ? "solved" : "failed"} ${result.solved && visual ? "with-case-visual" : ""}`}
      >
        {result.solved && visual && (
          <div className="case-result-art">
            <Image
              src={visual.src}
              alt={visual.alt}
              fill
              sizes="(max-width: 680px) 100vw, 640px"
              style={{ objectPosition: visual.objectPosition }}
              priority
            />
          </div>
        )}
        <p className="eyebrow">CASE CLOSED, 판정 완료</p>
        <div className="result-seal">{result.solved ? "✓" : "×"}</div>
        <h2 id="result-title">
          {result.tier === "solved-complete"
            ? "완전 입증"
            : result.solved
              ? "사건 해결"
              : result.tier === "weak-case"
                ? "입증 부족"
                : "잘못된 고발"}
        </h2>
        <p>
          {result.solved
            ? "모든 핵심 연결이 확보되었습니다. 고발 내용과 제출 근거가 사건의 진상을 입증합니다."
            : "지목과 근거 사이에 아직 설명되지 않은 틈이 있습니다."}
        </p>
        <div className="score-ring">
          <strong>{result.score}</strong>
          <span>/ {result.maxScore}</span>
        </div>
        <div className="result-stats">
          <span>
            범인 <b>{result.correctSlots.suspect ? "✓" : "×"}</b>
          </span>
          <span>
            수단 <b>{result.correctSlots.method ? "✓" : "×"}</b>
          </span>
          <span>
            시각 <b>{result.correctSlots.time ? "✓" : "×"}</b>
          </span>
          <span>
            동기 <b>{result.correctSlots.motive ? "✓" : "×"}</b>
          </span>
        </div>
        <div className="result-actions">
          <button
            className="button ghost"
            type="button"
            autoFocus
            onClick={onDismiss}
          >
            결과 닫기
          </button>
          <button className="button primary" type="button" onClick={onPrimaryClick}>
            {primaryLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

export interface ResetConfirmationDialogProps {
  caseTitle: string;
  onCancel: () => void;
  onConfirm: () => void;
}

export function ResetConfirmationDialog({
  caseTitle,
  onCancel,
  onConfirm,
}: ResetConfirmationDialogProps) {
  return (
    <div
      className="result-modal reset-confirmation"
      role="dialog"
      aria-modal="true"
      aria-labelledby="reset-title"
      aria-describedby="reset-description"
    >
      <div className="result-card">
        <p className="eyebrow">RESET LOCAL PROGRESS</p>
        <h2 id="reset-title">이 사건을 처음부터 시작할까요?</h2>
        <p id="reset-description">
          <strong>{caseTitle}</strong>의 이 브라우저 저장 기록만 삭제합니다. 다른
          사건의 진행 기록은 유지됩니다.
        </p>
        <div className="reset-actions">
          <button className="button ghost" type="button" autoFocus onClick={onCancel}>
            취소
          </button>
          <button className="button danger" type="button" onClick={onConfirm}>
            기록 삭제 후 처음부터
          </button>
        </div>
      </div>
    </div>
  );
}
