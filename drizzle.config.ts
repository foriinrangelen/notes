/**
 * Drizzle Kit 설정 — DB 구조(스키마)를 바꿨을 때 SQL 마이그레이션 파일을 만드는 도구
 *
 *  사용법
 *    1) src/db/schema.ts 수정
 *    2) npm run db:generate -- --name 바꾼_내용   → migrations/000N_바꾼_내용.sql 생성
 *    3) npm run db:migrate:local                  → 로컬 DB에 적용해서 확인
 *    4) npm run deploy                            → 운영 DB에도 적용 + 배포
 *
 *  migrations/meta/ 폴더는 Drizzle이 "지금 스키마 상태"를 기억하는 곳이라 지우거나 고치지 않는다.
 *  이미 적용된 .sql 파일도 고치지 않는다 (바꿀 게 있으면 새 마이그레이션을 만든다).
 */
import { defineConfig } from 'drizzle-kit';

export default defineConfig({
  dialect: 'sqlite',             // D1은 SQLite
  schema: './src/db/schema.ts',  // 테이블 정의 파일
  out: './migrations',           // SQL을 만들 폴더 (wrangler.jsonc의 migrations_dir과 같아야 함)
});
