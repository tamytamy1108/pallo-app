import { fixStoryParagraph } from '@/lib/story-fix';

describe('because → because of', () => {
  it('명사만 오면 because of', () => {
    expect(fixStoryParagraph('I was scared because ghost.').fixed).toBe('I was scared because of a ghost.');
    expect(fixStoryParagraph('I stayed home because the rain.').fixed).toBe('I stayed home because of the rain.');
  });
  it('문장이 오면 그대로 (복수 주어 + 동사 · 3낱말 이상)', () => {
    const t = 'I think concerts should go phone-free because screens block the view.';
    expect(fixStoryParagraph(t).fixed).toBe(t);
    expect(fixStoryParagraph('I like it because dogs bark.').fixed).toBe('I like it because dogs bark.');
    expect(fixStoryParagraph('I left because sometimes I feel tired.').fixed).toBe('I left because sometimes I feel tired.');
  });
});
