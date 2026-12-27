# Leitor de FBX binário (só biblioteca padrão). Uso, na pasta do projeto:
#   python -I tools/modelos/fbx.py            lê modelos/*.fbx e grava modelos/bruto/*.bin (para a oficina)
#   python -I tools/modelos/fbx.py a.fbx ...  mostra o que há em cada arquivo
# .bin: nº de pontos e de triângulos (uint32), pontos (float32 ×3), índices (uint32 ×3).
import array, os, struct, sys, zlib
def le(caminho):
    d = open(caminho, 'rb').read()
    if d[:20] != b'Kaydara FBX Binary  ': raise ValueError('não é FBX binário: %r' % d[:20])
    ver = struct.unpack_from('<I', d, 23)[0]; grande = ver >= 7500; cab = '<QQQB' if grande else '<IIIB'; tc = struct.calcsize(cab)
    def prop(o):
        t = chr(d[o]); o += 1
        if t in 'YCIFDLB':
            f = {'Y': '<h', 'C': '<?', 'B': '<?', 'I': '<i', 'F': '<f', 'D': '<d', 'L': '<q'}[t]; return struct.unpack_from(f, d, o)[0], o + struct.calcsize(f)
        if t in 'fdlib':
            n, enc, tam = struct.unpack_from('<III', d, o); o += 12; b = d[o:o + tam]; o += tam
            if enc: b = zlib.decompress(b)
            a = array.array({'f': 'f', 'd': 'd', 'l': 'q', 'i': 'i', 'b': 'b'}[t]); a.frombytes(b); return a, o
        if t in 'SR':
            n = struct.unpack_from('<I', d, o)[0]; o += 4; b = d[o:o + n]; return (b.decode('utf-8', 'replace') if t == 'S' else b), o + n
        raise ValueError('propriedade ' + t)
    def no(o):
        fim, np, lp, ln = struct.unpack_from(cab, d, o); o += tc
        if fim == 0: return None, o
        nome = d[o:o + ln].decode('ascii', 'replace'); o += ln; fp = o + lp; ps = []
        for _ in range(np):
            v, o = prop(o); ps.append(v)
        o = fp; fs = []
        while o < fim:
            f, o = no(o)
            if f is None: break
            fs.append(f)
        return (nome, ps, fs), fim
    o, raiz = 27, []
    while o < len(d) - 200:
        n, o = no(o)
        if n is None: break
        raiz.append(n)
    return ver, raiz
def acha(l, nome): return [n for n in l if n[0] == nome]
def um(l, nome):
    a = acha(l, nome); return a[0] if a else None
def mostra(c):
    ver, r = le(c); print('==', os.path.basename(c), 'versão', ver)
    for n in um(r, 'Objects')[2]:
        if n[0] == 'Geometry':
            vs, idx = um(n[2], 'Vertices')[1][0], um(n[2], 'PolygonVertexIndex')[1][0]; polis = sum(1 for x in idx if x < 0)
            print('  malha: pontos', len(vs) // 3, 'faces', polis, 'lados por face %.2f' % (len(idx) / polis), 'caixa', ['%.3f..%.3f' % (min(vs[k::3]), max(vs[k::3])) for k in range(3)], '| tem', [k[0][12:] for k in n[2] if k[0].startswith('LayerElement')])
        else: print('  ' + n[0], [x for x in n[1] if isinstance(x, str)])
def bruto(c, sai):
    g = um(um(le(c)[1], 'Objects')[2], 'Geometry'); vs, idx = um(g[2], 'Vertices')[1][0], um(g[2], 'PolygonVertexIndex')[1][0]
    p, k, face = array.array('f', vs), array.array('I'), []
    for x in idx:
        face.append(x if x >= 0 else -x - 1)
        if x < 0:
            for j in range(1, len(face) - 1): k.extend((face[0], face[j], face[j + 1]))
            face = []
    with open(sai, 'wb') as f: f.write(struct.pack('<II', len(p) // 3, len(k) // 3)); f.write(p.tobytes()); f.write(k.tobytes())
    print(os.path.basename(sai), len(p) // 3, 'pontos,', len(k) // 3, 'triângulos')
if __name__ == '__main__':
    if len(sys.argv) > 1:
        for c in sys.argv[1:]: mostra(c)
    else:
        base = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'modelos'); os.makedirs(os.path.join(base, 'bruto'), exist_ok=True)
        for n in sorted(os.listdir(base)):
            if n.lower().endswith('.fbx'): bruto(os.path.join(base, n), os.path.join(base, 'bruto', os.path.splitext(n)[0] + '.bin'))
