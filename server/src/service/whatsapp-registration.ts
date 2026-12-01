import { BadRequestException, ConflictException } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { EntityManager } from 'typeorm';

export const REGISTRATION_CONSENT = 'admin-registration-v1';

export function registrationPhone(value: string): string {
  const raw = String(value ?? '').trim();
  if (!/^[+\d\s().-]+$/.test(raw)) throw new BadRequestException('Introduce un teléfono válido para WhatsApp.');
  let phone = raw.replace(/[^\d]/g, '');
  if (/^3\d{9}$/.test(phone)) phone = `57${phone}`;
  if (!/^[1-9]\d{7,14}$/.test(phone) || (phone.startsWith('57') && !/^573\d{9}$/.test(phone)) || /^(\d)\1+$/.test(phone)) {
    throw new BadRequestException('Introduce un celular colombiano de 10 dígitos o un número internacional con código de país.');
  }
  return phone;
}

// Enrollment is an administrative instruction, not a claim that the subscriber completed a verification challenge.
// Runs inside the caller's transaction, so an invalid/conflicting destination cannot leave a partial account.
export async function enrollRegistration(q: Pick<EntityManager, 'query'>, userId: number, personId: number, phone: string) {
  await q.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`wa-phone:${phone}`]);
  await q.query('SELECT pg_advisory_xact_lock(48100, $1)', [userId]);
  const occupied = await q.query('SELECT id FROM whatsapp_link WHERE phone=$1 AND user_id<>$2', [phone, userId]);
  if (occupied.length) throw new ConflictException('Ese WhatsApp ya pertenece a otra cuenta. Revisa el teléfono.');
  await q.query(`INSERT INTO whatsapp_link(id,user_id,person_id,phone,expires_at,notifications,consent_at,consent_version)
    VALUES($1,$2,$3,$4,'9999-12-31'::timestamptz,true,now(),$5)
    ON CONFLICT(user_id) DO UPDATE SET person_id=EXCLUDED.person_id,phone=EXCLUDED.phone,
    expires_at=EXCLUDED.expires_at,notifications=true,consent_at=now(),consent_version=EXCLUDED.consent_version`,
    [randomUUID(), userId, personId, phone, REGISTRATION_CONSENT]);
}
