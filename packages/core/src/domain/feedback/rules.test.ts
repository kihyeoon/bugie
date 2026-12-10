import { describe, expect, it } from 'vitest';
import { BusinessRuleViolationError } from '../shared/errors';
import { FeedbackRules } from './rules';
import type { FeedbackInput } from './types';

function input(overrides: Partial<FeedbackInput> = {}): FeedbackInput {
  return {
    message: '고정 지출을 넣고 싶어요',
    contactEmail: null,
    platform: 'ios',
    appVersion: '1.7.0',
    osVersion: '26.5',
    source: 'menu',
    ...overrides,
  };
}

describe('FeedbackRules.normalize', () => {
  it('의견 앞뒤 공백·줄바꿈을 자르고 가운데 줄바꿈은 둔다', () => {
    const result = FeedbackRules.normalize(input({ message: '\n  첫 줄\n둘째 줄  \n' }));
    expect(result.message).toBe('첫 줄\n둘째 줄');
  });

  it('이메일 앞뒤 공백을 자르고, 비면 null', () => {
    expect(FeedbackRules.normalize(input({ contactEmail: '  a@b.com ' })).contactEmail).toBe('a@b.com');
    expect(FeedbackRules.normalize(input({ contactEmail: '   ' })).contactEmail).toBeNull();
  });
});

describe('FeedbackRules.validate', () => {
  it('정상 입력은 통과한다', () => {
    expect(() => FeedbackRules.validate(input())).not.toThrow();
  });

  it('빈 의견은 막는다', () => {
    expect(() => FeedbackRules.validate(input({ message: '' }))).toThrow(BusinessRuleViolationError);
  });

  it('1,000자까지 받고 1,001자는 막는다', () => {
    expect(() => FeedbackRules.validate(input({ message: '가'.repeat(1000) }))).not.toThrow();
    expect(() => FeedbackRules.validate(input({ message: '가'.repeat(1001) }))).toThrow(
      BusinessRuleViolationError
    );
  });

  it('형식이 틀린 이메일은 막는다', () => {
    expect(() => FeedbackRules.validate(input({ contactEmail: 'a@gmail' }))).toThrow(
      BusinessRuleViolationError
    );
  });
});

describe('FeedbackRules.isValidEmail', () => {
  it.each(['a@b.com', 'kim.chulsoo+bugie@gmail.com', 'x@sub.domain.kr'])('%s는 맞다', (email) => {
    expect(FeedbackRules.isValidEmail(email)).toBe(true);
  });

  it.each(['', 'a@gmail', 'a b@c.com', '@b.com', 'a@', 'a@b.'])('"%s"는 틀리다', (email) => {
    expect(FeedbackRules.isValidEmail(email)).toBe(false);
  });

  it('254자를 넘으면 틀리다', () => {
    expect(FeedbackRules.isValidEmail(`${'a'.repeat(250)}@b.com`)).toBe(false);
  });
});

describe('FeedbackRules.isSendable', () => {
  it('공백만 있는 의견은 보낼 수 없다', () => {
    expect(FeedbackRules.isSendable({ message: ' \n ', contactEmail: '' })).toBe(false);
  });

  it('이메일이 비어 있으면 의견만으로 보낼 수 있다', () => {
    expect(FeedbackRules.isSendable({ message: '좋아요', contactEmail: '  ' })).toBe(true);
  });

  it('이메일이 있는데 형식이 틀리면 보낼 수 없다', () => {
    expect(FeedbackRules.isSendable({ message: '좋아요', contactEmail: 'a@gmail' })).toBe(false);
  });
});

describe('FeedbackRules.prefillContactEmail', () => {
  it('계정 이메일을 그대로 채운다', () => {
    expect(FeedbackRules.prefillContactEmail('kim@gmail.com')).toBe('kim@gmail.com');
  });

  it('애플 가리기 이메일은 채우지 않는다(대소문자 무시)', () => {
    expect(FeedbackRules.prefillContactEmail('abc123@privaterelay.appleid.com')).toBeNull();
    expect(FeedbackRules.prefillContactEmail('ABC@PrivateRelay.AppleID.com')).toBeNull();
  });

  it('없으면 채우지 않는다', () => {
    expect(FeedbackRules.prefillContactEmail(undefined)).toBeNull();
    expect(FeedbackRules.prefillContactEmail(null)).toBeNull();
    expect(FeedbackRules.prefillContactEmail('')).toBeNull();
  });
});

describe('FeedbackRules.parseSource', () => {
  it('nudge만 nudge로, 나머지는 모두 menu로 본다', () => {
    expect(FeedbackRules.parseSource('nudge')).toBe('nudge');
    expect(FeedbackRules.parseSource('menu')).toBe('menu');
    expect(FeedbackRules.parseSource(undefined)).toBe('menu');
    expect(FeedbackRules.parseSource(['nudge'])).toBe('menu');
    expect(FeedbackRules.parseSource('etc')).toBe('menu');
  });
});
