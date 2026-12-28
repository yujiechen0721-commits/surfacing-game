"""把 Cubic 11 縮成只含本遊戲用字。用法：python3 tools/make_font.py Cubic_11.ttf"""
import glob, os, subprocess, sys
os.chdir(os.path.join(os.path.dirname(__file__), '..'))
t = ''.join(open(f, encoding='utf8').read() for f in ['index.html', *glob.glob('src/**/*.js', recursive=True)])
t = ''.join(sorted(set(t) | set(map(chr, range(32, 127)))))
subprocess.run(['pyftsubset', os.path.abspath(sys.argv[1]) if not sys.argv[1].startswith('/') else sys.argv[1], f'--text={t}', '--flavor=woff2', '--output-file=public/fonts/cubic11-subset.woff2'], check=True)
