# Google Play 등록 이미지 생성과 규격 검사. 저장소 루트에서 실행: python3 docs/store/google-play/source/make_images.py
import os,sys
from PIL import Image,ImageDraw,ImageFont,ImageFilter
O='docs/store/google-play/images'; S='docs/store/google-play/source'; F=os.path.expanduser('~/Library/Fonts/Pretendard-%s.otf')
f=lambda w,s:ImageFont.truetype(F%w,s)
def clean(im):  # 에뮬레이터 알림 아이콘만 상태 표시줄 배경색으로 덮는다
    im=im.convert('RGB'); ImageDraw.Draw(im).rectangle((128,6,250,58),fill=im.getpixel((400,30))); return im
def rounded(im,r):
    m=Image.new('L',(im.width*2,im.height*2),0); ImageDraw.Draw(m).rounded_rectangle((0,0,im.width*2-1,im.height*2-1),r*2,fill=255); return m.resize(im.size,Image.LANCZOS)
def make(n,src,title,dark=False):
    bg,fg=((16,24,40),(255,255,255)) if dark else ((226,239,255),(25,31,40))
    c=Image.new('RGB',(1080,1920),bg); d=ImageDraw.Draw(c)
    for i,l in enumerate(title): d.text((540,104+i*92),l,font=f('Bold',74),fill=fg,anchor='mm')
    im=clean(Image.open(f'{S}/{src}.png')); w=700; im=im.resize((w,2400*w//1080),Image.LANCZOS); x,y=190,290; m=rounded(im,44)
    sh=Image.new('L',c.size,0); sh.paste(m.point(lambda v:v*0.22),(x,y+14)); sh=sh.filter(ImageFilter.GaussianBlur(26)); c.paste(Image.new('RGB',c.size,(10,40,90) if not dark else (0,0,0)),(0,0),sh)
    c.paste(im,(x,y),m); c.save(f'{O}/{n}.png',optimize=True)
make('phone-1-home','home',('함께 쓰는','공유 가계부'))
make('phone-2-add','add',('쓴 돈을','바로 기록'))
make('phone-3-list','list2',('날짜별로','한눈에 보는 내역'))
make('phone-4-member','filter',('누가 썼는지','멤버별로 보기'))
make('phone-5-invite','invite',('초대 코드로','가족과 함께'))
make('phone-6-search','search',('제목과 메모로','거래 찾기'))
make('phone-7-dark','dark',('눈이 편한','다크 모드'),True)
Image.open('apps/native/assets/images/icon.png').convert('RGBA').resize((512,512),Image.LANCZOS).save(f'{O}/icon-512.png',optimize=True)
g=Image.new('RGB',(1024,500)); d=ImageDraw.Draw(g)
for x in range(1024): d.line((x,0,x,500),fill=tuple(int(a+(b-a)*x/1023) for a,b in zip((49,130,246),(92,164,255))))
logo=Image.open('apps/native/assets/images/icon.png').convert('RGB').resize((250,250),Image.LANCZOS); g.paste(logo,(120,125),rounded(logo,56))
d.text((430,205),'부기',font=f('Bold',92),fill='white',anchor='lm'); d.text((432,302),'함께 쓰는 공유 가계부',font=f('SemiBold',46),fill='white',anchor='lm')
g.save(f'{O}/feature-1024x500.png',optimize=True)
for p in sorted(os.listdir(O)):
    i=Image.open(f'{O}/{p}'); k=os.path.getsize(f'{O}/{p}')//1024; W,H=i.size
    ok={'icon':i.size==(512,512) and i.mode=='RGBA' and k<=1024,'feat':i.size==(1024,500) and i.mode=='RGB'}.get(p[:4],i.mode=='RGB' and max(W,H)<=2*min(W,H) and min(W,H)>=1080); print(p,i.size,i.mode,f'{k}KB','OK' if ok else '규격 오류')
