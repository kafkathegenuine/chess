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

import { refocusIndex } from '../../src/ui/action-links.js';

describe('refocusIndex (다시 그린 뒤 포커스를 돌려줄 자리)', () => {
  test('같은 이름의 링크로 돌아간다(켜짐/꺼짐이 바뀌어도)', () => {
    expect(refocusIndex(['무르기', '형세 보기', '기권'], 1, ['무르기', '형세 보기', '기권'])).toBe(1);
    expect(refocusIndex(['무르기', '기권'], 1, ['복기하기', '다시 하기', '무르기', '기권'])).toBe(3);
  });
  test('그 링크가 없어지면 같은 자리(끝을 넘으면 마지막)', () => {
    expect(refocusIndex(['복기하기', '다시 하기', '무르기'], 2, ['무르기'])).toBe(0);
    expect(refocusIndex(['a', 'b', 'c'], 1, ['x', 'y', 'z'])).toBe(1);
  });
  test('포커스가 없었거나 링크가 하나도 없으면 -1', () => {
    expect(refocusIndex(['a'], -1, ['a'])).toBe(-1);
    expect(refocusIndex(['a'], 0, [])).toBe(-1);
  });
});
