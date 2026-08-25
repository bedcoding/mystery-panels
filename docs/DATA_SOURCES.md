# 공식 자료원과 수집 경로

> 최초 조사: 2026-08-23
> 상태: 공식 자료 12묶음 수동 선별, 출처 카드화 완료. 자동 크롤러는 아직 만들지 않음.

미국 전국의 살인사건 원문을 한 번에 제공하는 공식 데이터베이스는 없다. 대부분의 일반 살인사건은 주, 카운티 관할이고 기록 시스템과 자동수집 조건도 제각각이다.

권장 흐름은 **통계로 사건 골격 파악 → 종결 사건 후보 탐색 → 법원 원본 검증 → 수사 메커니즘만 추출**이다.

## 자료원 지도

| 자료원 | 얻을 수 있는 것 | 권장 용도 | 주요 한계 |
|---|---|---|---|
| [FBI Crime Data Explorer](https://cde.ucr.cjis.gov/) / NIBRS | 사건 유형, 장소 유형, 무기, 피해자, 가해자 관계, 체포, 해결 여부 등 비식별 통계 | 허구 사건 골격과 빈도 분포 | 이름, 진술, 증거, 수사 타임라인이 없음. 지역별 제출 편차가 있음 |
| [Supplementary Homicide Reports](https://www.icpsr.umich.edu/web/NACJD/studies/39667) | 살인 상황, 무기, 관계, 피해자, 가해자 기본 정보 | 살인 시나리오 분포와 개연성 확인 | 개별 사건 서사 공급원이 아님 |
| [FBI 역사 사건](https://www.fbi.gov/history/cases-and-criminals) | 오래된 유명 사건의 수사 흐름과 종결 개요 | 후보 발굴과 메커니즘 파악 | 수사기관 관점의 요약이며 독립적인 전체 기록이 아님 |
| [FBI Vault](https://vault.fbi.gov/) | FOIA 공개 FBI 파일, 인터뷰 메모, 리드, 서신, 감정 자료 일부 | 오래된 종결 사건의 문서 구조 연구 | 스캔, OCR 품질과 삭제 범위가 일정하지 않으며 확인되지 않은 제보도 포함 |
| [DOJ News API](https://www.justice.gov/developer/api-documentation/api_v1) | 연방 사건 보도자료, 사건번호, 혐의, 압수, 선고 개요 | 후보와 docket 식별 | 기소 단계 내용은 검찰 주장이지 확정 사실이 아님. 연방 관할에 편향 |
| [CourtListener RECAP](https://www.courtlistener.com/recap/) / [API 문서](https://wiki.free.law/c/courtlistener/help/api/rest/v4) | 연방 docket, PACER 기증 문서, OCR 검색 | 사건 발굴과 문서 검색 | 자료가 불완전하며 공식 원본은 PACER, clerk에서 다시 확인해야 함 |
| [PACER](https://pacer.uscourts.gov/) / [개발자 자료](https://pacer.uscourts.gov/file-case/developer-resources) | 연방법원 공식 docket, 제출문서, 명령, 일부 녹취 | 선별된 연방 사건 원본 검증 | 계정, 비용, 자동화 제한이 있고 주법원 사건은 없음 |
| 주법원 포털, 법원 clerk | 고소장, probable-cause affidavit, suppression motion, 판결, 녹취, 증거 일부 | 일반 살인사건의 핵심 원문 | 관할별 접근, 요금, 봇 정책이 다름. 수동 또는 건별 요청이 현실적 |
| [NARA 법원기록](https://www.archives.gov/research/court-records) / [Catalog API](https://www.archives.gov/research/catalog/help/api) | 오래된 연방 수사, 재판 기록 메타데이터와 일부 디지털 파일 | 역사적 종결 사건 보강 | 전체가 디지털화되지 않았고 대량 이용은 별도 데이터 경로와 약관을 따라야 함 |
| [LOC Chronicling America API](https://www.loc.gov/apis/additional-apis/chronicling-america-api/) | 역사 신문 메타데이터와 OCR | 당시 공개 인식, 시간표 보조 | 보도 오류와 저작권, 표현 복제 문제. 사실 확정 출처로 사용하지 않음 |
| [NamUs](https://namus.nij.ojp.gov/) | 실종, 신원불명, 무연고 사망 공개 필드 | 데이터 필드와 신원확인 흐름 참고 | 대부분 실제 활성 사건이므로 게임 원재료로 사용하지 않음 |
| FBI [ViCAP 공개 사건](https://www.fbi.gov/wanted/vicap/homicides-and-sexual-assaults) | 미해결 강력사건 요약, 공개 포스터 | UI 필드 참고 | 활성, 미제 사건이므로 인물, 서사를 사용하지 않음 |

## 수집 순서

1. CDE/NIBRS, SHR에서 식별정보가 없는 범행 유형과 분포를 확인한다.
2. FBI 역사 사건, Vault와 DOJ API에서 오래된 종결 후보를 찾는다.
3. 사건번호와 최종 상태를 공식 판결문, PACER 또는 법원 clerk 기록으로 확인한다.
4. `수사기관 주장 / 검찰 주장 / 피고 주장 / 증거채택 / 법원 인정 / 평결`을 분리해 기록한다.
5. 현장, 법과학 설명은 일반 사건 기사보다 공식 실무 지침으로 검증한다.
6. 사람, 장소, 희귀 물증을 버리고 타임라인 충돌, 증거 유형, 수사 의사결정만 메커니즘 카드로 만든다.

## 게임 설계에 가치가 높은 문서

1. **Probable-cause complaint, search-warrant affidavit**
   현장, 시간선, 목격자, 용의자 진술과 물리, 디지털 증거가 압축돼 있다. 단, 수사기관의 혐의 서술로 표시한다.

2. **Suppression motion, hearing transcript, 법원 결정**
   실제 심문, 진술 번복, 증거 발견 경위와 위법수집 논쟁을 함께 볼 수 있다.

3. **항소심 양측 brief와 opinion**
   상반된 사건 해석과 법원이 받아들인 내용을 분리하기 좋다.

4. **Trial transcript, exhibits**
   대화와 증거가 풍부하지만 온라인 누락, 비용, 민감정보, 제3자 저작권 검토가 필요하다.

5. **종결 경찰파일, 검시관 보고서**
   증거 수집 설계에는 유용하지만 공개기록 청구와 강한 비식별화가 필요하다.

기소장 하나만으로 사건을 사실 확정 자료처럼 사용하지 않는다.

## 수사, 법과학 검증 자료

- [NIJ Crime Scene Investigation Guide](https://nij.ojp.gov/library/publications/crime-scene-investigation-guide-law-enforcement)
- [NIJ Death Investigation Guide, 2024](https://nij.ojp.gov/library/publications/death-investigation-guide-scene-investigator-2024)
- [FBI Handbook of Forensic Services](https://www.fbi.gov/file-repository/laboratory/handbook-of-forensic-services-pdf.pdf/view)
- [FBI HIG 연구, 자료](https://www.fbi.gov/investigate/terrorism/high-value-detainee-interrogation-group)
- [NIJ 오판 연구](https://nij.ojp.gov/library/publications/wrongful-convictions-latest-scientific-research-and-implications-law)

## 자동수집 전 확인 사항

- `robots.txt`는 기술적 선호 표시이지 이용 허가가 아니다. 이용약관, API 조건, 라이선스를 별도로 확인한다.
- 로그인, CAPTCHA, 차단 또는 중지 요청을 우회하지 않는다.
- [PACER 자동화 지침](https://pacer.uscourts.gov/announcements/2024/10/09/reminder-and-tips-automated-script-users)에 따라 대량 작업 시간과 시스템 부하 제한을 지킨다.
- CourtListener는 기본 API 제한과 누락을 감안해 후보 검색에 사용하고 공식 원본으로 재검증한다.
- NARA Catalog API는 전체 스크래핑, API 결과 캐싱 대신 안내된 bulk 경로를 사용해야 한다. [NARA API 이용조건](https://www.archives.gov/research/catalog/help/api)
- 원문 PDF, 사진, 음성은 저장소에 미러링하지 않고 공식 URL, 확인일, 필요한 페이지, 문단만 기록한다.

## 내부 출처대장 필드

상세 사건 카드는 [SOURCE_TEMPLATE.md](SOURCE_TEMPLATE.md)를 복제한다. 최소 필드는 다음과 같다.

```text
source_id
internal_case_name
publisher
source_url
document_type
publication_date
retrieved_at
case_status
status_checked_at
claim_status        # 수사기관 주장 / 검찰 주장 / 피고 주장 / 증거채택 / 법원 인정 / 평결
rights_status       # 연방 직무저작물 / 제3자 자료 / 불명 / 사용 불가
terms_snapshot
sensitivity         # low / medium / high / reject
allowed_use         # statistics_only / mechanics_only / legal_rule_only
extracted_mechanic
prohibited_details
review_notes
```
