/**
 * ============================================================================
 *  매일 한 번 도는 정리 작업 (Cron Trigger, wrangler.jsonc의 triggers.crons)
 * ============================================================================
 *
 *  1) 휴지통에 들어간 지 30일 지난 note를 완전히 지운다 (버전 기록·공유 링크 포함)
 *  2) 어떤 note·버전 기록에도 쓰이지 않는 이미지를 KV와 DB에서 지운다 (KV 무료 삭제는 하루 1,000번 → 회차마다 100개까지)
 *     (올린 지 하루 안 된 이미지는 아직 저장 전일 수 있어서 건드리지 않는다)
 *  3) 만료된 토큰(비밀번호 재설정 등)과 오래된 시도 횟수 기록을 지운다
 *
 *  한 번에 너무 많이 하면 Workers 실행 한도를 넘을 수 있어서 회차마다 개수를 제한한다.
 *  남은 것은 다음 날 이어서 지운다.
 *
 *  로컬에서 시험하기:  npx wrangler dev --test-scheduled  → http://localhost:8787/__scheduled 열기
 * ============================================================================
 */
import { and, eq, inArray, isNotNull, like, lt } from 'drizzle-orm';
import type { BatchItem } from 'drizzle-orm/batch';
import { drizzle } from 'drizzle-orm/d1';
import * as schema from '../db/schema';
import { image, note, noteVersion, rateLimit, verification } from '../db/schema';
import { deleteImage } from '../routes/images';
import { purgeNoteOps } from '../routes/notes';

const DAY = 24 * 60 * 60 * 1000;
export const TRASH_DAYS = 30;

export async function cleanup(env: Env) {
  const db = drizzle(env.DB, { schema });
  const now = Date.now();
  const result = { trash: 0, images: 0 };

  // 1) 30일 지난 휴지통 note
  const old = await db.select({ userId: note.userId, id: note.id }).from(note)
    .where(and(isNotNull(note.deletedAt), lt(note.deletedAt, now - TRASH_DAYS * DAY))).limit(300);
  if (old.length) {
    const ops = old.flatMap((n) => purgeNoteOps(db, n.userId, n.id));
    await db.batch(ops as [BatchItem<'sqlite'>, ...BatchItem<'sqlite'>[]]);
    result.trash = old.length;
  }

  // 2) 쓰이지 않는 이미지: 같은 사용자의 note·버전 기록 본문에 "/img/<id>"가 없으면 지운다
  if (env.BLOBS) {
    // 확인한 지 가장 오래된 것부터 100개씩 돌아가며 확인한다
    const candidates = await db.select({ id: image.id, userId: image.userId }).from(image)
      .where(lt(image.createdAt, now - DAY)).orderBy(image.checkedAt).limit(100);
    const kept: string[] = [];
    for (const img of candidates) {
      const pattern = `%/img/${img.id}%`;
      const [inNote, inVersion] = await db.batch([
        db.select({ id: note.id }).from(note).where(and(eq(note.userId, img.userId), like(note.html, pattern))).limit(1),
        db.select({ id: noteVersion.id }).from(noteVersion).where(and(eq(noteVersion.userId, img.userId), like(noteVersion.html, pattern))).limit(1),
      ]);
      if (!inNote.length && !inVersion.length) { await deleteImage(env, img.userId, img.id); result.images++; }
      else kept.push(img.id);
    }
    if (kept.length) await db.update(image).set({ checkedAt: now }).where(inArray(image.id, kept));
  }

  // 3) 만료된 토큰, 하루 지난 시도 횟수 기록
  await db.batch([
    db.delete(verification).where(lt(verification.expiresAt, new Date(now))),
    db.delete(rateLimit).where(lt(rateLimit.lastRequest, now - DAY)),
  ]);

  console.log('정리 작업 완료', result);
  return result;
}
