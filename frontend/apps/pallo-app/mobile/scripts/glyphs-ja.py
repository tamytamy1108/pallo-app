"""
일본어 간판 글자를 glyph-data.json 의 'jp' 글꼴로 넣어요 (폰 그림판 soft-canvas 가 sans 글꼴에 없는 글자를 여기서 찾아요).

쓰는 법 (일본어 간판 글자를 바꿨을 때):
  python3 -m venv /tmp/gv && /tmp/gv/bin/pip install fonttools
  curl -L -o /tmp/NotoSansJP.ttf "https://github.com/google/fonts/raw/main/ofl/notosansjp/NotoSansJP%5Bwght%5D.ttf"
  /tmp/gv/bin/python scripts/glyphs-ja.py /tmp/NotoSansJP.ttf

scenes.js 안의 가나 · 한자를 모두 모아 Noto Sans JP 800 굵기 모양으로 바꿔요. 글꼴 저작권: OFL (glyph-data.LICENSE.txt).
"""
import json
import re
import sys
from pathlib import Path

from fontTools.pens.basePen import BasePen
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

WORLD = Path(__file__).resolve().parent.parent / 'src/components/library/world'
JA = re.compile(r'[々぀-ヿ㐀-鿿]')


class PathPen(BasePen):
    """soft-canvas 가 읽는 모양: 'M x yL x yQ x y x yC … Z' (정수 · 띄어쓰기 하나)"""

    def __init__(self, glyphset):
        super().__init__(glyphset)
        self.out = []

    def _pt(self, *pts):
        return ' '.join(f'{round(x)} {round(y)}' for x, y in pts)

    def _moveTo(self, p):
        self.out.append('M' + self._pt(p))

    def _lineTo(self, p):
        self.out.append('L' + self._pt(p))

    def _qCurveToOne(self, p1, p2):
        self.out.append('Q' + self._pt(p1, p2))

    def _curveToOne(self, p1, p2, p3):
        self.out.append('C' + self._pt(p1, p2, p3))

    def _closePath(self):
        self.out.append('Z')


def main(font_path):
    chars = sorted(set(JA.findall((WORLD / 'scenes.js').read_text(encoding='utf-8'))))
    font = instantiateVariableFont(TTFont(font_path), {'wght': 800})
    cmap, gs, hmtx = font.getBestCmap(), font.getGlyphSet(), font['hmtx']
    g = {}
    for ch in chars:
        name = cmap.get(ord(ch))
        if not name:
            print('글꼴에 없는 글자:', ch)
            continue
        pen = PathPen(gs)
        gs[name].draw(pen)
        g[ch] = [hmtx[name][0], ''.join(pen.out)]
    data_path = WORLD / 'glyph-data.json'
    data = json.loads(data_path.read_text(encoding='utf-8'))
    data['jp'] = {'upm': font['head'].unitsPerEm, 'asc': 880, 'desc': -120, 'g': g}
    data_path.write_text(json.dumps(data, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
    print(f'jp 글꼴: {len(g)}자')


if __name__ == '__main__':
    main(sys.argv[1])
