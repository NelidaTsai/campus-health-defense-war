"""產生每一關的主畫面插圖（扁平風格、含 CSS 動畫的 SVG 占位圖）。

執行：python3 tools/make_scenes.py
輸出：assets/scenes/01.svg … 14-one.svg、14-two.svg
組員之後可以直接用手繪圖（PNG/JPG/SVG）覆蓋同名檔案，或修改 data/levels.json 的 image 欄位。
"""
import os

W, H = 800, 360
OUT = os.path.join(os.path.dirname(__file__), '..', 'assets', 'scenes')
FONT = "font-family=\"'Noto Sans TC','PingFang TC','Microsoft JhengHei',sans-serif\""

# ---------- 角色外觀 ----------
CHAR = {
    'me':      dict(name='你',     shirt='#3a86ff', hair='#2b2b2b', style='short'),
    'yu':      dict(name='小宇',   shirt='#2a9d8f', hair='#4a3426', style='spiky'),
    'hao':     dict(name='阿豪',   shirt='#f4a261', hair='#1f1f1f', style='buzz', number='23'),
    'qing':    dict(name='小晴',   shirt='#ff8fab', hair='#4a2c2a', style='long'),
    'qingm':   dict(name='小陽',   shirt='#ffb703', hair='#5a3825', style='spiky'),   # 曖昧對象（男生版）
    'ya':      dict(name='小雅',   shirt='#9b5de5', hair='#2d1b14', style='pony'),
    'zhe':     dict(name='阿哲',   shirt='#8d99ae', hair='#262626', style='short', glasses=True),
    'teacher': dict(name='班導',   shirt='#e76f51', hair='#5a4a42', style='bun', glasses=True, adult=True),
    'math':    dict(name='數學老師', shirt='#264653', hair='#8a8a8a', style='short', tie=True, adult=True),
    'mom':     dict(name='家人',   shirt='#e9c46a', hair='#3a2a22', style='bob', adult=True),
}
SKIN = '#ffd9b8'


def person(cid, x, base, s=1.0, mood='smile', sick=False, mask=False, sneeze=False, cough=False,
           hand=None, label=True, act='', delay=0.0, hand_cls=''):
    """畫一個半身角色。x＝中心、base＝身體底部 y、s＝縮放。"""
    c = CHAR[cid]
    hr = 34 * s                      # 頭半徑
    bw, bh = 96 * s, 70 * s          # 身體
    hy = base - bh - hr * 0.75       # 頭中心
    if not act:
        act = 'sneeze' if sneeze else 'cough' if cough else ''
    g = [f'<g class="char char-{cid}" style="animation-delay:{delay}s"><g class="act {act}">']
    # 身體
    g.append(f'<path d="M{x-bw/2},{base} Q{x-bw/2},{base-bh} {x},{base-bh} Q{x+bw/2},{base-bh} {x+bw/2},{base} Z" fill="{c["shirt"]}"/>')
    if c.get('number'):
        g.append(f'<text x="{x}" y="{base-bh*0.52}" text-anchor="middle" font-size="{20*s}" font-weight="900" fill="#fff" {FONT}>{c["number"]}</text>')
    if c.get('tie'):
        g.append(f'<path d="M{x},{base-bh+4*s} l{-7*s},{12*s} l{7*s},{34*s} l{7*s},{-34*s} Z" fill="#e63946"/>')
    if cid == 'yu':  # 帽 T 的帽繩
        g.append(f'<path d="M{x-10*s},{base-bh+6*s} v{22*s} M{x+10*s},{base-bh+6*s} v{22*s}" stroke="#fff" stroke-width="{3*s}" stroke-linecap="round"/>')
    # 後髮
    st = c['style']
    if st in ('long', 'bob'):
        ln = 1.25 if st == 'long' else 0.6
        g.append(f'<rect x="{x-hr*1.08}" y="{hy-hr*0.2}" width="{hr*2.16}" height="{hr*(0.9+ln)}" rx="{hr*0.6}" fill="{c["hair"]}"/>')
    if st == 'pony':
        g.append(f'<ellipse cx="{x+hr*1.05}" cy="{hy+hr*0.2}" rx="{hr*0.35}" ry="{hr*0.8}" fill="{c["hair"]}"/>')
    if st == 'bun':
        g.append(f'<circle cx="{x}" cy="{hy-hr*1.0}" r="{hr*0.42}" fill="{c["hair"]}"/>')
    # 臉
    face = '#f6e7d8' if sick else SKIN
    g.append(f'<circle cx="{x}" cy="{hy}" r="{hr}" fill="{face}"/>')
    # 前髮
    if st == 'spiky':
        g.append(f'<path d="M{x-hr},{hy-hr*0.15} L{x-hr*0.9},{hy-hr*1.05} L{x-hr*0.45},{hy-hr*0.75} L{x-hr*0.2},{hy-hr*1.25} L{x+hr*0.15},{hy-hr*0.8} L{x+hr*0.5},{hy-hr*1.2} L{x+hr*0.7},{hy-hr*0.7} L{x+hr*1.05},{hy-hr*0.9} L{x+hr},{hy-hr*0.15} Q{x},{hy-hr*0.55} {x-hr},{hy-hr*0.15} Z" fill="{c["hair"]}"/>')
    elif st == 'buzz':
        g.append(f'<path d="M{x-hr},{hy-hr*0.1} A{hr},{hr} 0 0 1 {x+hr},{hy-hr*0.1} Q{x},{hy-hr*0.6} {x-hr},{hy-hr*0.1} Z" fill="{c["hair"]}"/>')
    else:
        g.append(f'<path d="M{x-hr*1.02},{hy+hr*0.05} A{hr*1.02},{hr*1.02} 0 0 1 {x+hr*1.02},{hy+hr*0.05} Q{x+hr*0.3},{hy-hr*0.55} {x-hr*0.2},{hy-hr*0.35} Q{x-hr*0.7},{hy-hr*0.2} {x-hr*1.02},{hy+hr*0.05} Z" fill="{c["hair"]}"/>')
    if st == 'long':
        g.append(f'<rect x="{x+hr*0.35}" y="{hy-hr*0.62}" width="{hr*0.32}" height="{hr*0.14}" rx="{hr*0.07}" fill="#ffd166"/>')
    # 眼睛
    ey = hy + hr * 0.08
    if sneeze or mood == 'shut':
        for dx in (-0.38, 0.38):
            g.append(f'<path d="M{x+dx*hr-6*s},{ey} q{6*s},{-6*s} {12*s},0" stroke="#2b2b2b" stroke-width="{3*s}" fill="none" stroke-linecap="round"/>')
    else:
        g.append(f'<g class="eyes" style="animation-delay:{delay*1.7:.2f}s">')
        for dx in (-0.38, 0.38):
            g.append(f'<circle cx="{x+dx*hr}" cy="{ey}" r="{4.2*s}" fill="#2b2b2b"/>')
        g.append('</g>')
    if c.get('glasses'):
        for dx in (-0.38, 0.38):
            g.append(f'<circle cx="{x+dx*hr}" cy="{ey}" r="{11*s}" fill="none" stroke="#333" stroke-width="{2.5*s}"/>')
        g.append(f'<path d="M{x-0.38*hr+11*s},{ey} H{x+0.38*hr-11*s}" stroke="#333" stroke-width="{2.5*s}"/>')
    # 臉頰、嘴、口罩
    cheek = '#ff8a8a' if sick else '#ffb4a2'
    for dx in (-0.6, 0.6):
        g.append(f'<ellipse cx="{x+dx*hr}" cy="{hy+hr*0.38}" rx="{6*s}" ry="{3.5*s}" fill="{cheek}" opacity="{0.9 if sick else 0.6}"/>')
    my = hy + hr * 0.5
    if mask:
        g.append(f'<rect x="{x-hr*0.62}" y="{hy+hr*0.22}" width="{hr*1.24}" height="{hr*0.6}" rx="{hr*0.15}" fill="#cfe8ff" stroke="#8fb8de" stroke-width="{1.5*s}"/>')
    elif sneeze:
        g.append(f'<ellipse cx="{x}" cy="{my}" rx="{7*s}" ry="{8*s}" fill="#7a2e2e"/>')
    elif cough:
        g.append(f'<ellipse cx="{x+4*s}" cy="{my}" rx="{6*s}" ry="{5*s}" fill="#7a2e2e"/>')
    elif mood == 'sad':
        g.append(f'<path d="M{x-9*s},{my+5*s} q{9*s},{-8*s} {18*s},0" stroke="#7a2e2e" stroke-width="{3*s}" fill="none" stroke-linecap="round"/>')
    elif mood == 'flat':
        g.append(f'<path d="M{x-8*s},{my+2*s} h{16*s}" stroke="#7a2e2e" stroke-width="{3*s}" stroke-linecap="round"/>')
    else:
        g.append(f'<path d="M{x-10*s},{my} q{10*s},{10*s} {20*s},0" stroke="#7a2e2e" stroke-width="{3*s}" fill="none" stroke-linecap="round"/>')
    if sick:
        g.append(f'<path class="drop" d="M{x+hr*0.85},{hy-hr*0.5} q{6*s},{10*s} 0,{14*s} q{-6*s},{-4*s} 0,{-14*s} Z" fill="#8ecae6"/>')
    if sneeze or cough:
        sx = x - hr * 1.15 if sneeze else x + hr * 1.1
        d = -1 if sneeze else 1
        g.append('<g class="puff">')
        for k in range(3):
            g.append(f'<path d="M{sx},{my-10*s+k*10*s} l{d*22*s},{(k-1)*8*s}" stroke="#adb5bd" stroke-width="{3*s}" stroke-linecap="round" stroke-dasharray="{4*s} {4*s}"/>')
        g.append('</g>')
    # 手上的東西
    if hand:
        hx, hy2 = x + bw * 0.42, base - bh * 0.45
        g.append(f'<circle cx="{hx}" cy="{hy2}" r="{9*s}" fill="{SKIN}"/>')
        g.append(f'<g class="{hand_cls}">' + prop(hand, hx + 4 * s, hy2 - 8 * s, s * 0.8) + '</g>')
    # 名牌
    if label:
        tw = 22 * s * len(c['name']) + 18 * s
        g.append(f'<rect x="{x-tw/2}" y="{base-24*s}" width="{tw}" height="{22*s}" rx="{11*s}" fill="#ffffff" opacity="0.92"/>')
        g.append(f'<text x="{x}" y="{base-8*s}" text-anchor="middle" font-size="{15*s}" font-weight="700" fill="#1f2933" {FONT}>{c["name"]}</text>')
    g.append('</g></g>')
    return ''.join(g)


def wrap(cls, inner, delay=0.0):
    return f'<g class="{cls}" style="animation-delay:{delay}s">{inner}</g>'


# ---------- 道具 ----------
def prop(kind, x, y, s=1.0):
    if kind == 'cup':
        return (f'<g><path d="M{x-14*s},{y-20*s} L{x+14*s},{y-20*s} L{x+10*s},{y+18*s} L{x-10*s},{y+18*s} Z" fill="#f8edeb" stroke="#c9ada7" stroke-width="{2*s}"/>'
                f'<rect x="{x-12*s}" y="{y-6*s}" width="{24*s}" height="{20*s}" fill="#c08552" opacity=".8"/>'
                f'<rect x="{x-16*s}" y="{y-24*s}" width="{32*s}" height="{6*s}" rx="{3*s}" fill="#e5989b"/>'
                f'<path d="M{x+3*s},{y-24*s} L{x+9*s},{y-44*s}" stroke="#ef476f" stroke-width="{4*s}" stroke-linecap="round"/></g>')
    if kind == 'tissue':
        return (f'<g><rect x="{x-20*s}" y="{y-10*s}" width="{40*s}" height="{20*s}" rx="{4*s}" fill="#90e0ef"/>'
                f'<path d="M{x-6*s},{y-10*s} q{6*s},{-16*s} {12*s},0" fill="#fff" stroke="#ddd"/></g>')
    if kind == 'phone':
        return (f'<g><rect x="{x-10*s}" y="{y-17*s}" width="{20*s}" height="{34*s}" rx="{4*s}" fill="#222"/>'
                f'<rect x="{x-8*s}" y="{y-14*s}" width="{16*s}" height="{26*s}" rx="{2*s}" fill="#9bf6ff"/></g>')
    if kind == 'bottle':
        return (f'<g><rect x="{x-9*s}" y="{y-22*s}" width="{18*s}" height="{40*s}" rx="{6*s}" fill="#e0f2fe" stroke="#7dd3fc" stroke-width="{2*s}"/>'
                f'<rect x="{x-6*s}" y="{y-30*s}" width="{12*s}" height="{8*s}" rx="{2*s}" fill="#38bdf8"/></g>')
    if kind == 'snack':
        return (f'<g><path d="M{x-22*s},{y-26*s} L{x+22*s},{y-26*s} L{x+18*s},{y+18*s} L{x-18*s},{y+18*s} Z" fill="#ffd166" stroke="#f4a261" stroke-width="{2*s}"/>'
                f'<circle cx="{x}" cy="{y-4*s}" r="{9*s}" fill="#ef476f"/><path d="M{x-22*s},{y-26*s} l{6*s},{-6*s} l{6*s},{6*s} l{6*s},{-6*s} l{6*s},{6*s} l{6*s},{-6*s} l{6*s},{6*s} l{6*s},{-6*s}" fill="none" stroke="#f4a261" stroke-width="{2*s}"/></g>')
    if kind == 'papers':
        return ''.join(f'<rect x="{x-24*s+k*3*s}" y="{y-16*s-k*4*s}" width="{48*s}" height="{34*s}" rx="{2*s}" fill="#fff" stroke="#adb5bd"/>' for k in range(4)) + \
               ''.join(f'<path d="M{x-14*s+9*s},{y-20*s+k*7*s} h{30*s}" stroke="#ced4da" stroke-width="{2*s}"/>' for k in range(3))
    if kind == 'sticks':
        return f'<path d="M{x-6*s},{y+10*s} L{x+16*s},{y-24*s} M{x+2*s},{y+12*s} L{x+24*s},{y-20*s}" stroke="#d4a373" stroke-width="{5*s}" stroke-linecap="round"/>'
    if kind == 'ball':
        return (f'<g><circle cx="{x}" cy="{y}" r="{18*s}" fill="#f77f00"/>'
                f'<path d="M{x-18*s},{y} H{x+18*s} M{x},{y-18*s} V{y+18*s} M{x-12*s},{y-13*s} q{10*s},{13*s} 0,{26*s} M{x+12*s},{y-13*s} q{-10*s},{13*s} 0,{26*s}" stroke="#3d2c1e" stroke-width="{2*s}" fill="none"/></g>')
    if kind == 'shoe':
        return (f'<g><path d="M{x-24*s},{y} q0,{-16*s} {16*s},{-16*s} l{10*s},0 q{4*s},{8*s} {20*s},{10*s} l0,{6*s} Z" fill="#fff" stroke="#adb5bd" stroke-width="{2*s}"/>'
                f'<path d="M{x-4*s},{y-14*s} q{-10*s},{14*s} {-24*s},{20*s} M{x+2*s},{y-12*s} q{8*s},{14*s} {22*s},{18*s}" stroke="#e63946" stroke-width="{2*s}" fill="none"/></g>')
    return ''


def text(x, y, t, size=16, color='#1f2933', weight=700, anchor='middle'):
    return f'<text x="{x}" y="{y}" text-anchor="{anchor}" font-size="{size}" font-weight="{weight}" fill="{color}" {FONT}>{t}</text>'


def bubble(x, y, w, t, mine=False, size=15):
    h = 34
    fill = '#dcf8c6' if mine else '#ffffff'
    return (f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="14" fill="{fill}" stroke="#d0d7de"/>'
            + text(x + 14, y + 22, t, size, '#1f2933', 500, 'start'))


# ---------- 背景 ----------
def bg_classroom(board='小考範圍 p.32–40'):
    s = ['<rect width="800" height="360" fill="#fdf1dc"/>',
         '<rect x="50" y="34" width="360" height="150" rx="6" fill="#2f5d50" stroke="#8b5a2b" stroke-width="8"/>',
         text(230, 120, board, 24, '#f1faee', 500),
         '<rect x="540" y="34" width="210" height="150" rx="6" fill="#bde0fe" stroke="#fff" stroke-width="8"/>',
         '<path d="M645,34 V184 M540,109 H750" stroke="#fff" stroke-width="6"/>',
         '<circle class="glow" cx="700" cy="70" r="18" fill="#fff3b0"/>',
         '<rect y="292" width="800" height="68" fill="#e0b98a"/>']
    return ''.join(s)


def desk(x, w=220, y=282):
    return f'<rect x="{x}" y="{y}" width="{w}" height="22" rx="4" fill="#c08552"/><rect x="{x+10}" y="{y+22}" width="10" height="56" fill="#9c6644"/><rect x="{x+w-20}" y="{y+22}" width="10" height="56" fill="#9c6644"/>'


def bg_library():
    s = ['<rect width="800" height="360" fill="#f6efe6"/>']
    cols = ['#e76f51', '#2a9d8f', '#e9c46a', '#264653', '#f4a261', '#8ab17d', '#b56576', '#457b9d']
    for row, y in enumerate((30, 110, 190)):
        s.append(f'<rect x="20" y="{y+62}" width="760" height="10" fill="#8b5e3c"/>')
        x, k = 30, row
        while x < 770:
            w = 14 + (k * 7) % 12
            h = 44 + (k * 13) % 18
            s.append(f'<rect x="{x}" y="{y+62-h}" width="{w}" height="{h}" rx="2" fill="{cols[k % len(cols)]}"/>')
            x += w + 3; k += 1
    s.append('<rect y="292" width="800" height="68" fill="#d4a373"/>')
    return ''.join(s)


def bg_bandroom():
    s = ['<rect width="800" height="360" fill="#3d2c5a"/>']
    for k in range(6):
        s.append(f'<rect x="{30+k*130}" y="30" width="100" height="80" rx="8" fill="#4d3a70"/>')
    s += ['<rect x="610" y="160" width="140" height="120" rx="10" fill="#222"/>', '<circle cx="680" cy="220" r="42" fill="#444"/><circle cx="680" cy="220" r="18" fill="#666"/>',
          '<ellipse cx="90" cy="250" rx="60" ry="24" fill="#e63946"/><rect x="30" y="250" width="120" height="40" fill="#c1121f"/><ellipse cx="90" cy="290" rx="60" ry="24" fill="#9d0208"/>',
          '<ellipse cx="60" cy="170" rx="36" ry="8" fill="#ffd166"/><path d="M60,170 V250" stroke="#999" stroke-width="4"/>',
          '<rect y="292" width="800" height="68" fill="#2b1f3d"/>',
          '<path class="swing" d="M200,0 L150,120 L250,120 Z" fill="#ffd166" opacity=".14"/><path class="swing" style="animation-delay:-2s" d="M600,0 L550,120 L650,120 Z" fill="#9bf6ff" opacity=".14"/>']
    return ''.join(s)


def bg_cram():
    return ''.join(['<rect width="800" height="360" fill="#e8f1f8"/>',
                    '<rect x="60" y="30" width="400" height="160" rx="6" fill="#fff" stroke="#adb5bd" stroke-width="6"/>',
                    text(260, 100, 'x² + 3x − 10 = 0', 28, '#1d3557', 500), text(260, 150, '(x + 5)(x − 2) = ?', 22, '#e63946', 500),
                    '<rect x="560" y="34" width="190" height="140" rx="6" fill="#1d3557" stroke="#fff" stroke-width="6"/>',
                    '<circle class="twinkle" cx="610" cy="70" r="3" fill="#fff"/><circle class="twinkle" style="animation-delay:-1s" cx="700" cy="110" r="2" fill="#fff"/><circle class="twinkle" style="animation-delay:-2s" cx="660" cy="60" r="2" fill="#fff"/><circle class="glow" cx="720" cy="70" r="14" fill="#fefae0"/>',
                    '<circle cx="510" cy="60" r="22" fill="#fff" stroke="#333" stroke-width="3"/><path d="M510,60 H520" stroke="#333" stroke-width="3"/><path class="spin" d="M510,60 V44" stroke="#e63946" stroke-width="3" stroke-linecap="round"/>',
                    '<rect y="292" width="800" height="68" fill="#b8c4d0"/>'])


def bg_court():
    return ''.join(['<defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffb4a2"/><stop offset="1" stop-color="#ffe5d9"/></linearGradient></defs>',
                    '<rect width="800" height="360" fill="url(#sky)"/>',
                    '<rect y="200" width="800" height="160" fill="#e76f51"/>',
                    '<path d="M0,260 H800 M400,200 V360" stroke="#fff" stroke-width="4" opacity=".8"/>',
                    '<ellipse cx="400" cy="260" rx="70" ry="22" fill="none" stroke="#fff" stroke-width="4" opacity=".8"/>',
                    '<rect x="700" y="60" width="10" height="150" fill="#6c757d"/><rect x="640" y="50" width="90" height="56" fill="#fff" stroke="#333" stroke-width="3"/><ellipse cx="660" cy="112" rx="20" ry="6" fill="none" stroke="#e63946" stroke-width="4"/>',
                    '<g opacity=".55"><g class="hop"><circle cx="520" cy="150" r="12" fill="#264653"/><rect x="508" y="162" width="24" height="40" rx="8" fill="#264653"/></g>'
                    '<g class="hop" style="animation-delay:-.5s"><circle cx="590" cy="140" r="12" fill="#264653"/><rect x="578" y="152" width="24" height="44" rx="8" fill="#264653"/></g>'
                    '<circle class="arc" cx="610" cy="120" r="9" fill="#f77f00"/></g>',
                    '<rect x="60" y="272" width="380" height="16" rx="4" fill="#8b5e3c"/><rect x="80" y="288" width="10" height="40" fill="#6b4226"/><rect x="410" y="288" width="10" height="40" fill="#6b4226"/>'])


def bg_home(night=True):
    win = '#1d3557' if night else '#bde0fe'
    s = ['<rect width="800" height="360" fill="#fef6e4"/>',
         f'<rect x="560" y="40" width="180" height="140" rx="8" fill="{win}" stroke="#fff" stroke-width="8"/>',
         '<path d="M650,40 V180" stroke="#fff" stroke-width="6"/>',
         '<circle class="glow" cx="700" cy="80" r="18" fill="#fefae0"/>' if night else '<circle class="glow" cx="700" cy="80" r="16" fill="#fff3b0"/>',
         '<path d="M70,40 v40 M50,80 h40 l-10,30 h-20 Z" stroke="#bc6c25" stroke-width="4" fill="#ffd166"/>',
         '<rect x="70" y="200" width="180" height="20" rx="6" fill="#b5838d"/>',
         '<rect y="292" width="800" height="68" fill="#ddb892"/>']
    return ''.join(s)


def phone_frame(x, y, w, h, title):
    return (f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="28" fill="#111"/>'
            f'<rect x="{x+10}" y="{y+12}" width="{w-20}" height="{h-24}" rx="20" fill="#f5f7fb"/>'
            f'<rect x="{x+10}" y="{y+12}" width="{w-20}" height="40" rx="20" fill="#e2557a"/>'
            f'<rect x="{x+10}" y="{y+32}" width="{w-20}" height="20" fill="#e2557a"/>'
            + text(x + w / 2, y + 38, title, 15, '#fff'))


STYLE = '''<style>
.char{animation:bob 3.2s ease-in-out infinite;transform-box:fill-box;transform-origin:50% 100%}
@keyframes bob{0%,100%{transform:translateY(0)}50%{transform:translateY(-5px)}}
.eyes{animation:blink 4.2s infinite;transform-box:fill-box;transform-origin:center}
@keyframes blink{0%,92%,100%{transform:scaleY(1)}95%{transform:scaleY(.1)}}
.act{transform-box:fill-box;transform-origin:50% 100%}
.sneeze{animation:sneeze 2.6s ease-in-out infinite}
@keyframes sneeze{0%,58%,100%{transform:none}66%{transform:rotate(-5deg) translateX(-8px)}74%{transform:rotate(3deg) translateX(4px)}82%{transform:none}}
.cough{animation:cough 2.4s ease-in-out infinite}
@keyframes cough{0%,60%,100%{transform:none}66%{transform:translateY(3px) rotate(2deg)}72%{transform:translateY(-1px)}78%{transform:translateY(3px) rotate(2deg)}84%{transform:none}}
.puff{animation:puff 2.5s ease-out infinite}
@keyframes puff{0%,58%{opacity:0}68%{opacity:1}100%{opacity:0}}
.shiver{animation:shiver .18s linear infinite alternate}
@keyframes shiver{from{transform:translateX(-1px)}to{transform:translateX(1px)}}
.lean{animation:lean 2.6s ease-in-out infinite}
@keyframes lean{0%,100%{transform:none}50%{transform:rotate(4deg) translateX(8px)}}
.nod{animation:nod 3s ease-in-out infinite}
@keyframes nod{0%,100%{transform:none}50%{transform:rotate(-3deg)}}
.drop{animation:drop 1.8s ease-in infinite}
@keyframes drop{0%{transform:translateY(0);opacity:1}100%{transform:translateY(18px);opacity:0}}
.slide{animation:slide 3.4s ease-in-out infinite}
@keyframes slide{0%,20%{transform:translateX(-40px)}60%,100%{transform:translateX(20px)}}
.glow{animation:glow 3s ease-in-out infinite}
@keyframes glow{0%,100%{opacity:.75}50%{opacity:1}}
.twinkle{animation:glow 1.6s ease-in-out infinite}
.swing{animation:swing 5s ease-in-out infinite;transform-box:fill-box;transform-origin:50% 0}
@keyframes swing{0%,100%{transform:rotate(-10deg)}50%{transform:rotate(10deg)}}
.spin{animation:spin 6s linear infinite;transform-box:view-box;transform-origin:510px 60px}
@keyframes spin{to{transform:rotate(360deg)}}
.bounce{animation:bounce .9s cubic-bezier(.3,0,.7,1) infinite alternate}
@keyframes bounce{to{transform:translateY(-26px)}}
.hop{animation:bounce .8s ease-in-out infinite alternate}
.arc{animation:arc 2s ease-in-out infinite}
@keyframes arc{0%{transform:translate(-60px,30px)}50%{transform:translate(-20px,-30px)}100%{transform:translate(40px,-4px)}}
.pop{animation:pop 5s ease-out infinite both;transform-box:fill-box;transform-origin:0 100%}
@keyframes pop{0%{opacity:0;transform:scale(.7)}8%{opacity:1;transform:scale(1.04)}12%{transform:scale(1)}88%{opacity:1}100%{opacity:0}}
.wobble{animation:wobble 1.6s ease-in-out infinite;transform-box:fill-box;transform-origin:center}
@keyframes wobble{0%,100%{transform:rotate(-8deg)}50%{transform:rotate(8deg)}}
.pulse{animation:pulse 1.4s ease-in-out infinite;transform-box:fill-box;transform-origin:center}
@keyframes pulse{0%,100%{transform:scale(1)}50%{transform:scale(1.08)}}
.blink{animation:blinkText 1s steps(1) infinite}
@keyframes blinkText{50%{opacity:.25}}
.buzz{animation:buzz 2.4s ease-in-out infinite;transform-box:fill-box;transform-origin:center}
@keyframes buzz{0%,80%,100%{transform:none}84%{transform:rotate(-2deg)}88%{transform:rotate(2deg)}92%{transform:rotate(-2deg)}96%{transform:rotate(1deg)}}
.tap{animation:tap .5s ease-in-out infinite alternate;transform-box:fill-box;transform-origin:20% 90%}
@keyframes tap{to{transform:rotate(-18deg)}}
.march{animation:march 1s linear infinite}
@keyframes march{to{stroke-dashoffset:-24}}
@media (prefers-reduced-motion: reduce){*{animation:none!important}}
</style>'''


def svg(body):
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W}" height="{H}" role="img">' + STYLE +
            f'<clipPath id="r"><rect width="{W}" height="{H}" rx="18"/></clipPath><g clip-path="url(#r)">{body}</g></svg>')


# ---------- 各關場景 ----------
S = {}
S['01'] = bg_classroom('午休') + desk(250, 380) + person('yu', 300, 300, hand='cup', act='lean') + person('me', 540, 300, delay=-1.1) + \
    wrap('slide', prop('cup', 430, 266)) + wrap('puff', '<path d="M372,250 h22 M376,262 h18" stroke="#adb5bd" stroke-width="4" stroke-linecap="round"/>')
S['02'] = bg_home() + '<rect x="560" y="196" width="180" height="96" rx="6" fill="#9c6644"/>' + prop('papers', 610, 180) + \
    person('me', 470, 300, mood='flat', act='nod') + wrap('buzz', phone_frame(80, 20, 220, 320, '遊戲邀請') + \
    '<circle cx="190" cy="120" r="34" fill="#2a9d8f"/>' + text(190, 128, '宇', 26, '#fff') + \
    text(190, 185, '小宇 邀請你組隊', 16) + text(190, 210, '再一場就升段！', 14, '#637083', 500) + \
    wrap('pulse', '<rect x="110" y="240" width="72" height="34" rx="17" fill="#2a9d8f"/>' + text(146, 262, '接受', 15, '#fff')) + \
    '<rect x="196" y="240" width="72" height="34" rx="17" fill="#ced4da"/>' + text(232, 262, '拒絕', 15)) + \
    '<rect x="620" y="200" width="100" height="44" rx="10" fill="#111"/>' + wrap('blink', text(670, 230, '23:00', 22, '#ff6b6b'))
S['03'] = bg_classroom() + desk(120, 400) + person('hao', 250, 300, sneeze=True, hand='phone') + wrap('wobble', prop('tissue', 360, 268)) + \
    person('me', 450, 300, delay=-0.8, mood='flat') + person('teacher', 650, 300, s=1.15, hand='papers', act='nod', delay=-1.6)
def s04(cid):
    return bg_library() + desk(180, 460) + person(cid, 320, 300, mood='flat', cough=True) + person('me', 520, 300, delay=-1) + \
        prop('papers', 420, 268) + wrap('wobble', prop('bottle', 250, 262)) + wrap('blink', text(250, 222, '空的…', 14, '#637083', 500))


S['04'] = s04('qing')
S['04-m'] = s04('qingm')
S['05'] = bg_bandroom() + person('ya', 210, 300, hand='sticks', hand_cls='tap') + person('yu', 400, 300, hand='snack', act='lean', delay=-0.7) + \
    person('me', 590, 300, mood='flat', delay=-1.4) + \
    wrap('pulse', '<rect x="676" y="296" width="110" height="38" rx="8" fill="#fff"/>' + text(731, 321, '洗手台 →', 16, '#2a9d8f'))
S['06'] = bg_cram() + desk(180, 460) + person('zhe', 300, 300, cough=True) + person('me', 520, 300, mood='flat', delay=-1.2) + prop('papers', 410, 268)
S['07'] = bg_court() + person('yu', 250, 290, mood='sad', sick=True, act='shiver') + person('me', 420, 290, mood='flat', delay=-1) + \
    prop('shoe', 230, 330) + wrap('bounce', prop('ball', 150, 318))
S['08'] = bg_home() + person('me', 600, 300, mood='flat', act='nod') + wrap('buzz', phone_frame(180, 10, 300, 340, '小宇')) + \
    wrap('pulse', '<rect x="210" y="70" width="240" height="120" rx="10" fill="#dee2e6"/>' + text(330, 120, '⚠ 明天全校停課 ⚠', 18, '#c1121f') + \
    text(330, 150, '（日期？發布者？）', 14, '#637083', 500)) + wrap('pop', bubble(210, 210, 220, '這是真的嗎？我們要不要轉？'), 0.6) + \
    wrap('wobble', text(250, 300, '?', 40, '#e2557a')) + wrap('wobble', text(410, 290, '?', 30, '#e2557a'), -0.8)
S['09'] = bg_classroom('數學小考') + desk(40, 180) + desk(300, 180) + desk(560, 200) + \
    '<rect class="march" x="320" y="230" width="140" height="52" rx="6" fill="#e9ecef" stroke="#adb5bd" stroke-width="2" stroke-dasharray="6 6"/>' + text(390, 262, '空位', 16, '#868e96', 500) + \
    person('teacher', 140, 300, s=0.9, act='lean') + person('me', 230, 300, s=0.95, delay=-0.9) + person('math', 660, 300, s=1.15, hand='papers', hand_cls='wobble', delay=-1.8)
S['10'] = bg_bandroom() + person('ya', 200, 300, hand='phone', act='nod') + person('yu', 390, 300, mood='flat', hand='phone', delay=-1) + \
    '<rect x="520" y="40" width="250" height="190" rx="16" fill="#f5f7fb"/>' + text(645, 68, '熱音社群組', 15, '#e2557a') + \
    wrap('pop', bubble(535, 84, 220, '今天聚餐 18:30 有誰？'), 0) + wrap('pop', bubble(535, 128, 220, '我今天還是不太舒服…'), 0.8) + \
    wrap('pop', bubble(535, 172, 180, '那…怎麼辦？', True), 1.6)
def s11(name):
    return bg_home(night=False) + person('me', 620, 300, act='nod') + phone_frame(170, 10, 320, 340, name) + \
        '<rect x="200" y="66" width="260" height="140" rx="10" fill="#ffe5ec"/>' + \
        wrap('pulse', '<rect x="270" y="90" width="120" height="60" rx="6" fill="#e2557a"/>' + text(330, 126, '週末表演', 16, '#fff')) + \
        ''.join(wrap('hop', f'<circle cx="{212+k*19}" cy="{180+(k%3)*6}" r="7" fill="#6c757d"/>', -k * 0.17) for k in range(13)) + \
        wrap('pop', bubble(200, 220, 260, '下午要不要一起去看？'), 0.3) + wrap('pop', bubble(250, 266, 210, '（還沒回覆…）', True), 1.2)


S['11'] = s11('小晴')
S['11-m'] = s11('小陽')
S['12'] = bg_home() + '<rect x="160" y="210" width="460" height="82" rx="20" fill="#b5838d"/>' + \
    person('mom', 300, 300, s=1.1, act='lean') + person('me', 480, 300, mood='flat', delay=-1.2) + \
    wrap('buzz', phone_frame(600, 120, 150, 220, '小宇') + bubble(616, 186, 120, '明天打球？', size=13)) + wrap('bounce', prop('ball', 676, 270, 0.9))
S['13'] = bg_home(night=False) + person('me', 640, 300, mood='flat', act='nod') + phone_frame(180, 10, 320, 340, '班級群組') + \
    text(340, 86, '返校前健康調查', 18) + \
    ''.join(f'<rect x="214" y="{106+k*36}" width="18" height="18" rx="3" fill="#fff" stroke="#495057" stroke-width="2"/>' + text(242, 121 + k * 36, t, 15, '#1f2933', 500, 'start')
            for k, t in enumerate(['發燒', '咳嗽、喉嚨痛', '腹瀉、腸胃不適', '目前一切正常'])) + \
    text(214, 268, '補充說明：', 14, '#637083', 500, 'start') + '<rect x="214" y="278" width="252" height="40" rx="6" fill="#fff" stroke="#adb5bd"/>' + \
    wrap('blink', '<rect x="224" y="288" width="3" height="20" fill="#e2557a"/>')


def s14(two):
    cups = wrap('pop', prop('cup', 300, 170, 1.6), 0) + (wrap('pop', prop('cup', 380, 170, 1.6), 0.5) if two else '')
    return bg_home() + person('me', 620, 300, mood='smile' if two else 'flat', act='nod') + phone_frame(180, 10, 300, 340, '小宇') + \
        '<rect x="210" y="66" width="240" height="160" rx="10" fill="#fff1e6"/>' + cups + \
        text(330, 212, '福利社新口味', 14, '#bc6c25') + wrap('pop', bubble(210, 244, 240, '下次要不要一起去買？'), 1.0)


S['14-one'] = s14(False)
S['14-two'] = s14(True)

os.makedirs(OUT, exist_ok=True)
for k, body in S.items():
    with open(os.path.join(OUT, f'{k}.svg'), 'w', encoding='utf8') as f:
        f.write(svg(body))
print('已輸出', len(S), '張插圖到 assets/scenes/')
