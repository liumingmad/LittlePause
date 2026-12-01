from PIL import Image, ImageDraw
from pathlib import Path
root = Path(__file__).resolve().parents[1] / 'extension' / 'assets'
for size in [16,32,48,128]:
    scale=4
    im=Image.new('RGBA',(size*scale,size*scale),(0,0,0,0))
    d=ImageDraw.Draw(im);s=size*scale
    d.rounded_rectangle((0,0,s-1,s-1),radius=s*.27,fill='#3f826e')
    # A small leaf: a pause in a busy day.
    d.ellipse((s*.23,s*.23,s*.78,s*.75),fill='#f2f5dc')
    d.polygon([(s*.22,s*.62),(s*.26,s*.28),(s*.63,s*.23)],fill='#f2f5dc')
    d.line([(s*.29,s*.73),(s*.65,s*.36)],fill='#6a9d7e',width=max(2,int(s*.045)))
    im.resize((size,size),Image.Resampling.LANCZOS).save(root/f'icon-{size}.png')
