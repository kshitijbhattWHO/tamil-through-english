"""Pre-record every Tamil sentence the course uses, so the listen buttons work in any browser.

Collects Tamil text from course/drills.json (targets, q), course/gloss.json (keys), and data-say / data-say-auto /
data-targets / data-question / data-answers in course/lessons/*.html and learner/lessons/*.html. Only texts with
Tamil letters are recorded, and only the missing ones. Writes course/audio/<hash>.<ext> and course/audio/manifest.json.

Run from the repo root:
    python3 -I scripts/make-audio.py --backend mac        # macOS: needs a Tamil system voice (setup-check page tells how)
    python3 -I scripts/make-audio.py --backend windows    # Windows or WSL: needs the Windows Tamil voice
    python3 -I scripts/make-audio.py --backend edge       # Microsoft's ONLINE voices via the edge-tts package
    add --list to see which Tamil voices the backend has, --voice NAME to pick one, --dry-run to only count.

Privacy: mac and windows run on this computer. **edge sends every sentence to an online Microsoft service.**
It is off unless you choose it, and it needs `pip install edge-tts`. Course sentences only: learner/today.json
(personal phrases) is never sent anywhere; the browser voice reads those.
A synthetic voice is not a native speaker. Prefer real recordings (the book's audio, a friend) where you have them:
put them in course/audio/ and add them to manifest.json by hand; this script never overwrites an existing entry.
"""
import argparse, html, json, os, re, shutil, subprocess, sys, tempfile

ROOT = os.getcwd()
AUDIO = os.path.join(ROOT, 'course', 'audio')
MANIFEST = os.path.join(AUDIO, 'manifest.json')
TAMIL = re.compile('[஀-௿]')


def norm(s):
    return re.sub(r'\s+', ' ', html.unescape(s)).strip()


def fnv1a(s):
    h = 0x811c9dc5
    for b in s.encode('utf-8'):
        h = ((h ^ b) * 0x01000193) & 0xffffffff
    return f'{h:08x}'


def collect():
    texts = set()
    def add(t):
        t = norm(str(t or ''))
        if t and TAMIL.search(t):
            texts.add(t)
    try:
        drills = json.load(open(os.path.join(ROOT, 'course', 'drills.json'), encoding='utf-8')).get('drills', [])
    except FileNotFoundError:
        drills = []
    for d in drills:
        for t in d.get('targets', []):
            add(t)
        add(d.get('q'))
    try:
        for k in json.load(open(os.path.join(ROOT, 'course', 'gloss.json'), encoding='utf-8')):
            add(k)
    except FileNotFoundError:
        pass
    for folder in ('course/lessons', 'learner/lessons'):
        d = os.path.join(ROOT, folder)
        if not os.path.isdir(d):
            continue
        for n in sorted(os.listdir(d)):
            if not n.endswith('.html'):
                continue
            src = open(os.path.join(d, n), encoding='utf-8').read()
            for attr in ('data-say', 'data-say-auto', 'data-question', 'data-say-after'):
                for m in re.finditer(attr + r'="([^"]*)"', src):
                    add(m.group(1))
            for attr in ('data-targets', 'data-answers'):
                for m in re.finditer(attr + r'="([^"]*)"', src):
                    for t in m.group(1).split('|'):
                        add(t)
            for m in re.finditer(r'<(\w+)[^>]*\bdata-say-auto\b(?!=)[^>]*>(.*?)</\1>', src, re.S):
                add(re.sub(r'<[^>]+>', '', m.group(2)))
    return sorted(texts)


# ---------- backends: each has list() -> [names] and say(text, voice, out_path_without_ext) -> written path ----------
def mac_list():
    out = subprocess.run(['say', '-v', '?'], capture_output=True, text=True, check=True).stdout
    return [re.split(r'\s{2,}', l.strip())[0] for l in out.splitlines() if re.search(r'\bta[_-]', l)]


def mac_say(text, voice, base):
    path = base + '.wav'
    subprocess.run(['say', '-v', voice, '-r', '160', '--file-format=WAVE', '--data-format=LEI16@22050', '-o', path, text], check=True)
    return path


PS = r'''
# WinRT voices (the ones in Settings > Speech, the same ones Edge uses). System.Speech would only see old "desktop" voices.
param([string]$Json, [string]$OutDir, [string]$Voice, [string]$Lang = 'ta', [switch]$List, [double]$Rate = 0.9)
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$asTask = [System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
  $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' } | Select-Object -First 1
function Await($op, [type]$t) { $task = $asTask.MakeGenericMethod($t).Invoke($null, @($op)); $task.Wait(-1) | Out-Null; $task.Result }
[Windows.Media.SpeechSynthesis.SpeechSynthesizer, Windows.Media.SpeechSynthesis, ContentType = WindowsRuntime] > $null
[Windows.Storage.Streams.DataReader, Windows.Storage.Streams, ContentType = WindowsRuntime] > $null
$all = [Windows.Media.SpeechSynthesis.SpeechSynthesizer]::AllVoices | Where-Object { $_.Language -like "$Lang*" }
if ($List) { $all | ForEach-Object { $_.DisplayName }; exit 0 }
$v = if ($Voice) { $all | Where-Object { $_.DisplayName -eq $Voice } | Select-Object -First 1 } else { $all | Select-Object -First 1 }
if (-not $v) { throw "No $Lang voice installed (Settings > Time & language > Speech > Add voices)." }
$synth = New-Object Windows.Media.SpeechSynthesis.SpeechSynthesizer
$synth.Voice = $v
try { $synth.Options.SpeakingRate = $Rate } catch {}
$items = Get-Content -Raw -Encoding UTF8 $Json | ConvertFrom-Json
foreach ($p in $items.PSObject.Properties) {
  $stream = Await ($synth.SynthesizeTextToStreamAsync($p.Value)) ([Windows.Media.SpeechSynthesis.SpeechSynthesisStream])
  $reader = New-Object Windows.Storage.Streams.DataReader($stream.GetInputStreamAt(0))
  $size = [uint32]$stream.Size
  Await ($reader.LoadAsync($size)) ([uint32]) | Out-Null
  $bytes = New-Object byte[] $size; $reader.ReadBytes($bytes)
  [IO.File]::WriteAllBytes((Join-Path $OutDir $p.Name), $bytes)
}
'''


def win_run(args_extra, payload=None):
    in_wsl = 'microsoft' in open('/proc/version').read().lower() if os.path.exists('/proc/version') else False
    exe = shutil.which('powershell.exe') or shutil.which('powershell')
    if not exe:
        sys.exit('PowerShell not found: the windows backend needs Windows or WSL.')
    tmp = tempfile.mkdtemp(prefix='tamil-tts-')
    if in_wsl:   # PowerShell needs a Windows path; use the Windows temp folder
        wtemp = subprocess.run(['cmd.exe', '/c', 'echo %TEMP%'], capture_output=True, text=True).stdout.strip()
        tmp_unix = subprocess.run(['wslpath', '-u', wtemp], capture_output=True, text=True).stdout.strip()
        tmp = tempfile.mkdtemp(prefix='tamil-tts-', dir=tmp_unix)
    script = os.path.join(tmp, 'tts.ps1')
    open(script, 'w', encoding='utf-8-sig').write(PS)
    winp = (lambda p: subprocess.run(['wslpath', '-w', p], capture_output=True, text=True).stdout.strip()) if in_wsl else (lambda p: p)
    args = [exe, '-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', winp(script)]
    if payload is not None:
        jp = os.path.join(tmp, 'items.json')
        json.dump(payload, open(jp, 'w', encoding='utf-8'), ensure_ascii=False)
        args += ['-Json', winp(jp), '-OutDir', winp(tmp)]
    r = subprocess.run(args + args_extra, capture_output=True, text=True)
    return tmp, r


WIN_LANG = os.environ.get('TAMIL_TTS_LANG', 'ta')   # only for testing the backend with another installed language


def win_list():
    tmp, r = win_run(['-List', '-Lang', WIN_LANG])
    shutil.rmtree(tmp, ignore_errors=True)
    if r.returncode:
        sys.exit('PowerShell failed while listing voices:\n' + (r.stderr.strip() or r.stdout.strip()))
    return [l.strip() for l in r.stdout.splitlines() if l.strip()]


def edge_list():
    out = subprocess.run([sys.executable, '-m', 'edge_tts', '--list-voices'], capture_output=True, text=True, check=True).stdout
    return [l.split()[0] for l in out.splitlines() if l.startswith('ta-')]


def edge_say(text, voice, base):
    path = base + '.mp3'
    subprocess.run([sys.executable, '-m', 'edge_tts', '--voice', voice, '--rate', '-10%', '--text', text, '--write-media', path],
                   check=True, capture_output=True)
    return path


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--backend', choices=['mac', 'windows', 'edge'], required=True)
    ap.add_argument('--voice')
    ap.add_argument('--list', action='store_true')
    ap.add_argument('--dry-run', action='store_true')
    a = ap.parse_args()

    if a.backend == 'edge':
        try:
            import edge_tts  # noqa: F401
        except ImportError:
            sys.exit('edge-tts is not installed. It sends text to an online Microsoft service. If that is OK: pip install edge-tts')
    lister = {'mac': mac_list, 'windows': win_list, 'edge': edge_list}[a.backend]
    voices = lister()
    if a.list:
        print('\n'.join(voices) or 'No Tamil voice found for this backend.')
        return
    voice = a.voice or (voices[0] if voices else None)
    manifest = json.load(open(MANIFEST, encoding='utf-8')) if os.path.exists(MANIFEST) else {}
    todo = [t for t in collect() if t not in manifest]
    print(f'{len(todo)} new sentence(s) to record with {a.backend} / {voice or "no Tamil voice"}' + (' (dry run)' if a.dry_run else ''))
    if a.dry_run or not todo:
        return
    if not voice:
        sys.exit('No Tamil voice found for this backend. Run with --list, and see practice/setup-check.html for how to add one.')
    os.makedirs(AUDIO, exist_ok=True)
    if a.backend == 'edge':
        print('Sending these sentences to the online Microsoft voice service (you chose --backend edge).')

    if a.backend == 'windows':
        items = {fnv1a(t) + '.wav': t for t in todo}
        tmp, r = win_run(['-Lang', WIN_LANG] + (['-Voice', voice] if a.voice else []), payload=items)
        if r.returncode:
            sys.exit(r.stderr.strip() or 'PowerShell failed')
        for name, t in items.items():
            src = os.path.join(tmp, name)
            if os.path.exists(src) and os.path.getsize(src) > 2000:
                shutil.move(src, os.path.join(AUDIO, name)); manifest[t] = name
            else:   # a voice that can't read Tamil script writes an empty file
                print(f'  skipped (empty recording): {t}')
        shutil.rmtree(tmp, ignore_errors=True)
    else:
        say = mac_say if a.backend == 'mac' else edge_say
        for i, t in enumerate(todo, 1):
            path = say(t, voice, os.path.join(AUDIO, fnv1a(t)))
            manifest[t] = os.path.basename(path)
            print(f'  {i}/{len(todo)} {t}')
    json.dump(manifest, open(MANIFEST, 'w', encoding='utf-8'), ensure_ascii=False, indent=1, sort_keys=True)
    print(f'manifest: {len(manifest)} recordings')


if __name__ == '__main__':
    main()
