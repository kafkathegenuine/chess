import { describe, test, expect } from 'vitest';
import { linkLabel } from '../../src/ui/action-links.js';

describe('linkLabel', () => {
  test('켜고 끄는 항목은 상태 글자를 붙인다', () => {
    expect(linkLabel({ label: '형세 보기', checked: true })).toBe('형세 보기 켜짐');
    expect(linkLabel({ label: '형세 보기', checked: false })).toBe('형세 보기 꺼짐');
  });
  test('일반 항목은 이름 그대로', () => {
    expect(linkLabel({ label: '기권' })).toBe('기권');
  });
});
