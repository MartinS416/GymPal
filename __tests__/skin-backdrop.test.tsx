import { describe, expect, it } from '@jest/globals';
import { render } from '@testing-library/react-native';

import { SkinBackdrop } from '@/skins/skin-backdrop';
import { skinById } from '@/skins/skins';

describe('the skin backdrop', () => {
  it('paints the Seigaiha motif over the canvas', async () => {
    const { toJSON } = await render(
      <SkinBackdrop skin={skinById('seigaiha')} />
    );
    const tree = JSON.stringify(toJSON());

    // The pattern definition, the paint layer that references it, and the
    // canvas wash must all be present, not just the skin's pattern flag.
    expect(tree).toContain('RNSVGPattern');
    expect(tree).toContain('"name":"gympal-skin-wave-seigaiha-');
    expect(tree).toContain('"brushRef":"gympal-skin-wave-seigaiha-');
    expect(tree).toContain('"name":"gympal-skin-seigaiha-');
    expect(tree).toContain('"opacity":0.58');
  });

  it('keeps two backdrops on the same screen collision-free', async () => {
    const { toJSON } = await render(
      <>
        <SkinBackdrop skin={skinById('seigaiha')} />
        <SkinBackdrop skin={skinById('seigaiha')} />
      </>
    );
    const tree = JSON.stringify(toJSON());
    const patternNames = Array.from(
      tree.matchAll(/"name":"(gympal-skin-wave-seigaiha-[^"]*)"/g),
      (match) => match[1]
    ).filter((name) => !name.endsWith('-fan'));

    expect(patternNames).toHaveLength(2);
    expect(new Set(patternNames).size).toBe(2);
  });

  it('draws nothing for a skin with no wash or motif', async () => {
    const { toJSON } = await render(<SkinBackdrop skin={skinById('mono')} />);
    expect(toJSON()).toBeNull();
  });
});
