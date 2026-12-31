import UserProfileSchema from '../validation/UserProfileSchema.js';

const check = (body) => UserProfileSchema.validate(body);

describe('bio and link validation', () => {
  it('trims the bio and limits it to 150 characters', () => {
    expect(check({ bio: '  سلام 👋  ' }).value.bio).toBe('سلام 👋');
    expect(check({ bio: 'a'.repeat(150) }).error).toBeUndefined();
    expect(check({ bio: 'a'.repeat(151) }).error.message).toBe('Bio must be at most 150 characters long');
  });

  it('lets both be cleared, and leaves them out when not sent', () => {
    expect(check({ bio: null, link: null }).value).toEqual({ bio: null, link: null });
    expect(check({ first_name: 'A' }).value).toEqual({ first_name: 'A' });
  });

  it.each(['https://example.com', 'http://example.com/a?b=c#d', 'https://www.instagram.com/me/', 'https://youtube.com/@me'])(
    'accepts %s', (link) => { expect(check({ link }).error).toBeUndefined(); }
  );

  it.each(['example.com', 'javascript:alert(1)', 'intent://x.com', 'ftp://example.com', 'https://hello', 'https://two words.com'])(
    'rejects %s', (link) => { expect(check({ link }).error.message).toBe('Link must be a valid web address'); }
  );
});
