"""Package an installable unpacked extension; Python standard library only."""
from pathlib import Path
import json
import hashlib
import zipfile
import wave
import re
root = Path(__file__).resolve().parents[1]
source = root / 'extension'
manifest = json.loads((source / 'manifest.json').read_text())
assert manifest['manifest_version'] == 3
for path in [manifest['background']['service_worker'], manifest['action']['default_popup'], *manifest['icons'].values()]:
    assert (source / path).is_file(), f'Missing extension file: {path}'
# Verify local resources so a package cannot silently ship missing pet heads/audio.
for file in source.glob('*'):
    if file.suffix not in {'.html', '.js'}:
        continue
    text = file.read_text()
    paths = re.findall(r"(?:src|href)=[\"']([^\"']+)[\"']", text) if file.suffix == '.html' else re.findall(r"from\s+[\"']([^\"']+)[\"']", text)
    paths += re.findall(r"[\"'](assets/[^\"'${}]+)[\"']", text)
    for relative in paths:
        if relative.startswith(('https:', '#')):
            continue
        assert (file.parent / relative).is_file(), f'Missing resource referenced by {file.name}: {relative}'
for recording in (source / 'assets/pets').glob('*.wav'):
    with wave.open(str(recording)) as audio:
        assert audio.getnframes() / audio.getframerate() > 1, f'Narration must contain audio: {recording.name}'
# Pin the local ML runtime and model; never package a missing or partial download.
vendor = source / 'vendor/mediapipe'
for line in (vendor / 'SHA256SUMS').read_text().splitlines():
    expected, relative = line.split('  ', 1)
    asset = vendor / relative
    assert asset.is_file() and hashlib.sha256(asset.read_bytes()).hexdigest() == expected, f'Invalid bundled model/runtime: {relative}'
dest = root / 'dist'
dest.mkdir(exist_ok=True)
archive = dest / f"片刻提醒-Chrome-v{manifest['version']}.zip"
with zipfile.ZipFile(archive, 'w', zipfile.ZIP_DEFLATED) as z:
    for file in sorted(source.rglob('*')):
        if file.is_file() and not file.name.startswith('.'):
            z.write(file, 'pianke-reminder/' + file.relative_to(source).as_posix())
    z.writestr('安装说明.txt', '片刻 · 日常提醒\n\n1. 解压本压缩包。\n2. Chrome 打开 chrome://extensions\n3. 打开右上角「开发者模式」。\n4. 点击「加载已解压的扩展程序」。\n5. 选择解压出来的 pianke-reminder 文件夹。\n6. 将插件固定到工具栏，点击图标即可使用。\n\n点提醒右侧的「预览」可以立即查看弹窗。点击「个性设置」可切换五套皮肤，皮肤点击后自动保存；也可搜索或上传头像并本地抠图、编辑提醒台词、试听和选择语音。保存过的头像会出现在「固定伙伴」中，供随时切换。搜索与下载照片需要联网；国际来源不可访问时会自动改用 360 国内搜索。已选头像与默认录音均可离线使用；自定义台词由本机可用的中文音色朗读。提醒、饮水记录和配置保存在本机 Chrome 中。\n需要 Chrome 保持运行；电脑休眠可能延迟提醒。\n')
    z.write(root / 'README.md', '使用说明.md')
with zipfile.ZipFile(archive) as z:
    assert z.testzip() is None
    assert 'pianke-reminder/manifest.json' in z.namelist()
digest = hashlib.sha256(archive.read_bytes()).hexdigest()
(dest / 'SHA256SUMS.txt').write_text(f'{digest}  {archive.name}\n')
print(f'Created: {archive}\nSize: {archive.stat().st_size:,} bytes\nSHA256: {digest}')
