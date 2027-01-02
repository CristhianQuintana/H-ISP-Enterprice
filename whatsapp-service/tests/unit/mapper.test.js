import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { normalizePhone, phoneFromJid, whatsappJid } from '../../src/infrastructure/providers/baileys/baileys-mapper.js';

describe('baileys mapper', () => {
  it('normalizes phones and JIDs', () => {
    assert.equal(normalizePhone('+51 987 654 321'), '+51987654321');
    assert.equal(whatsappJid('+51987654321'), '51987654321@s.whatsapp.net');
    assert.equal(phoneFromJid('51987654321:12@s.whatsapp.net'), '+51987654321');
  });
});
